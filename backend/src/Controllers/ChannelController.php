<?php
declare(strict_types=1);

namespace CampusConnect\Controllers;

use CampusConnect\Database;
use CampusConnect\Auth\AuthMiddleware;
use CampusConnect\Services\EventBroadcaster;
use Exception;

class ChannelController
{
    /**
     * Strict channel visibility check:
     * - CAMPUS_BROADCAST: visible to all active staff
     * - DEPT_PUBLIC: visible only to same-department staff or explicitly enrolled members (or SUPER_ADMIN)
     * - COMMITTEE_PRIVATE: visible strictly to enrolled members (or SUPER_ADMIN)
     */
    public static function canAccessChannel(string $channelId, array $currentStaff): ?array
    {
        $staffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');
        $deptId = $currentStaff['department_id'] ?? null;
        $isSuperAdmin = ($currentStaff['user_role'] ?? '') === 'SUPER_ADMIN';

        $channel = Database::fetchOne("
            SELECT 
                c.*,
                d.name as department_name,
                d.code as department_code,
                cm.role as my_role,
                (cm.staff_id IS NOT NULL) as is_member
            FROM channels c
            LEFT JOIN departments d ON d.id = c.department_id
            LEFT JOIN channel_members cm ON cm.channel_id = c.id AND cm.staff_id = :staff_id
            WHERE c.id = :channel_id AND c.is_archived = FALSE
        ", [
            'channel_id' => $channelId,
            'staff_id' => $staffId
        ]);

        if (!$channel) {
            return null;
        }

        $isStudent = ($currentStaff['user_role'] ?? '') === 'STUDENT';

        if ($isSuperAdmin || $channel['type'] === 'CAMPUS_BROADCAST' || !empty($channel['is_member'])) {
            return $channel;
        }

        // Staff-only DEPT_PUBLIC channels are accessible to same-department staff (never students!)
        if (!$isStudent && $channel['type'] === 'DEPT_PUBLIC' && ($channel['department_id'] === null || $channel['department_id'] === $deptId)) {
            return $channel;
        }

        return null;
    }

    /**
     * GET /api/channels
     * Returns ONLY channels relevant to the current staff member
     */
    public function index(array $params, array $input, array $currentStaff): array
    {
        $staffId = $currentStaff['id'] ?? $currentStaff['staff_id'] ?? '';
        $deptId = $currentStaff['department_id'] ?? null;
        $canBroadcast = AuthMiddleware::canPostOfficialMemo($currentStaff);
        $isSuperAdmin = ($currentStaff['user_role'] ?? '') === 'SUPER_ADMIN';
        $isStudent = ($currentStaff['user_role'] ?? '') === 'STUDENT';

        $sql = "
            SELECT 
                c.id,
                c.name,
                c.code,
                c.description,
                c.department_id,
                c.type,
                c.created_by,
                c.created_at,
                d.name as department_name,
                d.code as department_code,
                cm.role as my_role,
                (cm.staff_id IS NOT NULL) as is_member,
                (SELECT COUNT(*) FROM channel_members WHERE channel_id = c.id) as member_count,
                (SELECT COUNT(*) FROM messages WHERE channel_id = c.id AND is_pinned = TRUE) as pinned_count,
                (
                    SELECT COUNT(*)
                    FROM messages m
                    WHERE m.channel_id = c.id
                      AND m.sender_id <> :staff_id_unread
                      AND m.created_at > COALESCE(cm.last_read_at, '1970-01-01'::timestamptz)
                ) as unread_count,
                (
                    SELECT json_build_object(
                        'id', m.id,
                        'content', SUBSTRING(m.content, 1, 120),
                        'is_official_memo', m.is_official_memo,
                        'memo_reference_no', m.memo_reference_no,
                        'created_at', m.created_at,
                        'sender_name', sp.first_name || ' ' || sp.last_name
                    )
                    FROM messages m
                    JOIN staff_profiles sp ON sp.id = m.sender_id
                    WHERE m.channel_id = c.id
                    ORDER BY m.created_at DESC
                    LIMIT 1
                ) as latest_message
            FROM channels c
            LEFT JOIN departments d ON d.id = c.department_id
            LEFT JOIN channel_members cm ON cm.channel_id = c.id AND cm.staff_id = :staff_id_join
            WHERE c.is_archived = FALSE
              AND (
                  c.type = 'CAMPUS_BROADCAST'
                  OR (:is_student = FALSE AND c.type = 'DEPT_PUBLIC' AND (c.department_id = :dept_id OR c.department_id IS NULL))
                  OR cm.staff_id IS NOT NULL
                  OR :is_super_admin = TRUE
              )
            ORDER BY 
                CASE c.type
                    WHEN 'CAMPUS_BROADCAST' THEN 1
                    WHEN 'DEPT_PUBLIC' THEN 2
                    WHEN 'STUDENT_CLASS' THEN 3
                    WHEN 'COMMITTEE_PRIVATE' THEN 4
                    ELSE 5
                END,
                c.name ASC
        ";

        $channels = Database::fetchAll($sql, [
            'staff_id_unread' => $staffId,
            'staff_id_join' => $staffId,
            'dept_id' => $deptId,
            'is_student' => $isStudent ? 'TRUE' : 'FALSE',
            'is_super_admin' => $isSuperAdmin ? 'TRUE' : 'FALSE'
        ]);

        foreach ($channels as &$channel) {
            if (is_string($channel['latest_message'])) {
                $channel['latest_message'] = json_decode($channel['latest_message'], true);
            }
            $channel['is_member'] = (bool)$channel['is_member'];
            $channel['unread_count'] = (int)$channel['unread_count'];
            $channel['member_count'] = (int)$channel['member_count'];
            $channel['pinned_count'] = (int)$channel['pinned_count'];
            $channel['can_post'] = ($channel['type'] !== 'CAMPUS_BROADCAST') || $canBroadcast;
        }

        return [
            'success' => true,
            'channels' => $channels
        ];
    }

    /**
     * GET /api/channels/{id}
     * Returns channel detail and member roster (enforces visibility)
     */
    public function show(array $params, array $input, array $currentStaff): array
    {
        $channelId = $params['id'];
        $channel = self::canAccessChannel($channelId, $currentStaff);

        if (!$channel) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Channel not found or you do not have access to it'];
        }

        // Get members
        $members = Database::fetchAll("
            SELECT 
                sp.id,
                sp.first_name,
                sp.last_name,
                sp.designation,
                sp.status,
                sp.avatar_url,
                sp.payroll_number,
                cm.role,
                cm.joined_at,
                d.code as department_code
            FROM channel_members cm
            JOIN staff_profiles sp ON sp.id = cm.staff_id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE cm.channel_id = :channel_id
            ORDER BY 
                CASE cm.role WHEN 'ADMIN' THEN 1 WHEN 'MODERATOR' THEN 2 ELSE 3 END,
                sp.first_name ASC
        ", ['channel_id' => $channelId]);

        return [
            'success' => true,
            'channel' => $channel,
            'members' => $members
        ];
    }

    /**
     * POST /api/channels
     * Create a new channel
     */
    public function store(array $params, array $input, array $currentStaff): array
    {
        if (($currentStaff['user_role'] ?? '') === 'STUDENT') {
            http_response_code(403);
            return ['success' => false, 'error' => 'Students cannot create channels. Please ask your tutor or department admin.'];
        }
        $name = trim($input['name'] ?? '');
        $description = trim($input['description'] ?? '');
        $type = $input['type'] ?? 'DEPT_PUBLIC';
        $deptId = !empty($input['department_id']) ? $input['department_id'] : $currentStaff['department_id'];

        if (empty($name)) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Channel name is required'];
        }

        $code = strtolower(preg_replace('/[^a-zA-Z0-9]+/', '-', $name));
        $code = trim($code, '-');

        // Check if code exists, append random if needed
        $existing = Database::fetchOne("SELECT id FROM channels WHERE code = :code", ['code' => $code]);
        if ($existing) {
            $code .= '-' . substr(bin2hex(random_bytes(2)), 0, 4);
        }

        // Validate permissions for broadcasts
        if ($type === 'CAMPUS_BROADCAST' && !in_array($currentStaff['user_role'], ['SUPER_ADMIN', 'DEAN', 'REGISTRAR'], true)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only University Executive / Registrar can create Campus Broadcast channels'];
        }

        $channelId = Database::insertAndReturnId("
            INSERT INTO channels (name, code, description, department_id, type, created_by)
            VALUES (:name, :code, :description, :dept_id, :type, :created_by)
            RETURNING id
        ", [
            'name' => $name,
            'code' => $code,
            'description' => $description,
            'dept_id' => ($type === 'CAMPUS_BROADCAST') ? null : $deptId,
            'type' => $type,
            'created_by' => $currentStaff['id']
        ]);

        // Automatically add creator as ADMIN
        Database::execute("
            INSERT INTO channel_members (channel_id, staff_id, role)
            VALUES (:channel_id, :staff_id, 'ADMIN')
        ", [
            'channel_id' => $channelId,
            'staff_id' => $currentStaff['id']
        ]);

        // Add any initial invited members selected during creation
        $memberIds = is_array($input['member_ids'] ?? null) ? $input['member_ids'] : [];
        $addedCount = 0;
        foreach ($memberIds as $memberId) {
            $memberId = trim((string)$memberId);
            if ($memberId === '' || $memberId === $currentStaff['id']) {
                continue;
            }
            Database::execute("
                INSERT INTO channel_members (channel_id, staff_id, role)
                VALUES (:channel_id, :staff_id, 'MEMBER')
                ON CONFLICT (channel_id, staff_id) DO NOTHING
            ", [
                'channel_id' => $channelId,
                'staff_id' => $memberId
            ]);
            $addedCount++;
        }

        // Notify clients so invited staff see the new channel immediately
        EventBroadcaster::dispatch('channel.members_updated', [
            'channel_id' => $channelId,
            'channel_name' => $name,
            'action' => 'created',
            'added_staff_ids' => $memberIds
        ]);

        return [
            'success' => true,
            'message' => 'Channel created successfully',
            'channel_id' => $channelId,
            'code' => $code,
            'added_members_count' => $addedCount
        ];
    }

    /**
     * PUT /api/channels/{id}
     * Rename or update description of a channel
     */
    public function update(array $params, array $input, array $currentStaff): array
    {
        $channelId = $params['id'];
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        $channel = Database::fetchOne("SELECT * FROM channels WHERE id = :id AND is_archived = FALSE", ['id' => $channelId]);
        if (!$channel) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Channel not found'];
        }

        $membership = Database::fetchOne("
            SELECT role FROM channel_members WHERE channel_id = :cid AND staff_id = :sid
        ", ['cid' => $channelId, 'sid' => $currentStaffId]);

        $isAllowed = in_array($currentStaff['user_role'] ?? '', ['SUPER_ADMIN', 'DEAN', 'HOD'], true)
            || ($membership['role'] ?? '') === 'ADMIN'
            || ($channel['created_by'] === $currentStaffId);

        if (!$isAllowed) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only channel Admins, Deans, or HODs can edit this channel'];
        }

        $name = isset($input['name']) ? trim((string)$input['name']) : $channel['name'];
        $description = isset($input['description']) ? trim((string)$input['description']) : (string)($channel['description'] ?? '');

        if ($name === '') {
            http_response_code(422);
            return ['success' => false, 'error' => 'Channel name cannot be empty'];
        }

        Database::execute("
            UPDATE channels
            SET name = :name, description = :description
            WHERE id = :id
        ", [
            'name' => $name,
            'description' => $description,
            'id' => $channelId
        ]);

        EventBroadcaster::dispatch('channel.updated', [
            'channel_id' => $channelId,
            'name' => $name,
            'description' => $description
        ]);

        return [
            'success' => true,
            'message' => 'Channel updated successfully',
            'channel' => array_merge($channel, ['name' => $name, 'description' => $description])
        ];
    }

    /**
     * DELETE /api/channels/{id}
     * Archive (soft-delete) a channel so it no longer appears
     */
    public function destroy(array $params, array $input, array $currentStaff): array
    {
        $channelId = $params['id'];
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        $channel = Database::fetchOne("SELECT * FROM channels WHERE id = :id AND is_archived = FALSE", ['id' => $channelId]);
        if (!$channel) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Channel not found'];
        }

        $membership = Database::fetchOne("
            SELECT role FROM channel_members WHERE channel_id = :cid AND staff_id = :sid
        ", ['cid' => $channelId, 'sid' => $currentStaffId]);

        $isAllowed = in_array($currentStaff['user_role'] ?? '', ['SUPER_ADMIN', 'DEAN'], true)
            || ($membership['role'] ?? '') === 'ADMIN'
            || ($channel['created_by'] === $currentStaffId);

        if (!$isAllowed) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only channel Admins, Deans, or SuperAdmins can archive/delete channels'];
        }

        Database::execute("UPDATE channels SET is_archived = TRUE WHERE id = :id", ['id' => $channelId]);

        EventBroadcaster::dispatch('channel.deleted', [
            'channel_id' => $channelId,
            'name' => $channel['name']
        ]);

        return [
            'success' => true,
            'message' => "Channel '#{$channel['name']}' has been archived."
        ];
    }

    /**
     * POST /api/channels/{id}/members
     * Invite / add one or more staff members to a channel
     */
    public function addMembers(array $params, array $input, array $currentStaff): array
    {
        $channelId = $params['id'];
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        $channel = Database::fetchOne("SELECT * FROM channels WHERE id = :id", ['id' => $channelId]);
        if (!$channel) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Channel not found'];
        }

        // Check permission: channel ADMIN/MODERATOR, creator, or SUPER_ADMIN/DEAN/HOD
        $membership = Database::fetchOne("
            SELECT role FROM channel_members WHERE channel_id = :cid AND staff_id = :sid
        ", ['cid' => $channelId, 'sid' => $currentStaffId]);

        $isGlobalPrivileged = in_array($currentStaff['user_role'] ?? '', ['SUPER_ADMIN', 'DEAN', 'HOD'], true);
        $isChannelManager = in_array($membership['role'] ?? '', ['ADMIN', 'MODERATOR'], true)
            || ($channel['created_by'] === $currentStaffId);

        if (!$isGlobalPrivileged && !$isChannelManager) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only channel Admins, Moderators, Deans, or HODs can add members'];
        }

        $staffIds = [];
        if (!empty($input['staff_ids']) && is_array($input['staff_ids'])) {
            $staffIds = $input['staff_ids'];
        } elseif (!empty($input['staff_id'])) {
            $staffIds = [(string)$input['staff_id']];
        }

        if (empty($staffIds)) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Please select at least one staff member to add'];
        }

        $requestedRole = (string)($input['role'] ?? 'MEMBER');
        $role = in_array($requestedRole, ['MEMBER', 'MODERATOR', 'ADMIN'], true)
            ? $requestedRole
            : 'MEMBER';

        $added = [];
        foreach ($staffIds as $sid) {
            $sid = trim((string)$sid);
            if ($sid === '') continue;

            Database::execute("
                INSERT INTO channel_members (channel_id, staff_id, role)
                VALUES (:channel_id, :staff_id, :role)
                ON CONFLICT (channel_id, staff_id) DO NOTHING
            ", [
                'channel_id' => $channelId,
                'staff_id' => $sid,
                'role' => $role
            ]);
            $added[] = $sid;
        }

        $members = Database::fetchAll("
            SELECT 
                sp.id,
                sp.first_name,
                sp.last_name,
                sp.designation,
                sp.status,
                sp.avatar_url,
                sp.payroll_number,
                cm.role,
                cm.joined_at,
                d.code as department_code
            FROM channel_members cm
            JOIN staff_profiles sp ON sp.id = cm.staff_id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE cm.channel_id = :channel_id
            ORDER BY 
                CASE cm.role WHEN 'ADMIN' THEN 1 WHEN 'MODERATOR' THEN 2 ELSE 3 END,
                sp.first_name ASC
        ", ['channel_id' => $channelId]);

        EventBroadcaster::dispatch('channel.members_updated', [
            'channel_id' => $channelId,
            'channel_name' => $channel['name'],
            'action' => 'added',
            'added_staff_ids' => $added
        ]);

        return [
            'success' => true,
            'message' => count($added) . ' member(s) added to channel',
            'members' => $members
        ];
    }

    /**
     * DELETE /api/channels/{id}/members/{staffId}
     * Remove a member from a channel
     */
    public function removeMember(array $params, array $input, array $currentStaff): array
    {
        $channelId = $params['id'];
        $targetStaffId = $params['staffId'];
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        $membership = Database::fetchOne("
            SELECT role FROM channel_members WHERE channel_id = :cid AND staff_id = :sid
        ", ['cid' => $channelId, 'sid' => $currentStaffId]);

        $isAllowed = in_array($currentStaff['user_role'] ?? '', ['SUPER_ADMIN', 'DEAN'], true)
            || ($membership['role'] ?? '') === 'ADMIN';

        if (!$isAllowed) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only channel Admins or Deans can remove members'];
        }

        if ($targetStaffId === $currentStaffId) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Use Leave Channel to remove yourself'];
        }

        Database::execute("
            DELETE FROM channel_members
            WHERE channel_id = :channel_id AND staff_id = :staff_id
        ", [
            'channel_id' => $channelId,
            'staff_id' => $targetStaffId
        ]);

        EventBroadcaster::dispatch('channel.members_updated', [
            'channel_id' => $channelId,
            'action' => 'removed',
            'removed_staff_id' => $targetStaffId
        ]);

        return ['success' => true, 'message' => 'Member removed from channel'];
    }

    /**
     * POST /api/channels/{id}/join
     */
    public function join(array $params, array $input, array $currentStaff): array
    {
        $channelId = $params['id'];

        $channel = Database::fetchOne("SELECT * FROM channels WHERE id = :id", ['id' => $channelId]);
        if (!$channel) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Channel not found'];
        }

        if ($channel['type'] === 'COMMITTEE_PRIVATE' && !in_array($currentStaff['user_role'], ['SUPER_ADMIN', 'DEAN'], true)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Private committee channels require formal invitation'];
        }

        Database::execute("
            INSERT INTO channel_members (channel_id, staff_id, role)
            VALUES (:channel_id, :staff_id, 'MEMBER')
            ON CONFLICT (channel_id, staff_id) DO NOTHING
        ", [
            'channel_id' => $channelId,
            'staff_id' => $currentStaff['id']
        ]);

        return ['success' => true, 'message' => 'Joined channel successfully'];
    }

    /**
     * POST /api/channels/{id}/leave
     */
    public function leave(array $params, array $input, array $currentStaff): array
    {
        $channelId = $params['id'];
        Database::execute("
            DELETE FROM channel_members 
            WHERE channel_id = :channel_id AND staff_id = :staff_id
        ", [
            'channel_id' => $channelId,
            'staff_id' => $currentStaff['id']
        ]);

        return ['success' => true, 'message' => 'Left channel'];
    }

    /**
     * POST /api/channels/{id}/read
     * Mark channel messages as read for the current staff member
     */
    public function markRead(array $params, array $input, array $currentStaff): array
    {
        $channelId = $params['id'];
        $staffId = $currentStaff['id'] ?? $currentStaff['staff_id'] ?? '';

        Database::execute("
            UPDATE channel_members
            SET last_read_at = NOW()
            WHERE channel_id = :channel_id AND staff_id = :staff_id
        ", [
            'channel_id' => $channelId,
            'staff_id' => $staffId
        ]);

        return ['success' => true];
    }

    /**
     * GET /api/channels/{id}/pinned
     * Fetch pinned memos & circulars for the channel
     */
    public function pinned(array $params, array $input, array $currentStaff): array
    {
        $channelId = $params['id'];
        if (!self::canAccessChannel($channelId, $currentStaff)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Access denied to this channel'];
        }

        $pinned = Database::fetchAll("
            SELECT 
                m.*,
                sp.first_name,
                sp.last_name,
                sp.designation,
                sp.avatar_url,
                d.name as department_name,
                d.code as department_code
            FROM messages m
            JOIN staff_profiles sp ON sp.id = m.sender_id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE m.channel_id = :channel_id AND m.is_pinned = TRUE
            ORDER BY m.created_at DESC
        ", ['channel_id' => $channelId]);

        return ['success' => true, 'pinned_messages' => $pinned];
    }

    /**
     * GET /api/channels/{id}/files
     * Fetch all media & attachments shared in this channel
     */
    public function files(array $params, array $input, array $currentStaff): array
    {
        $channelId = $params['id'];
        if (!self::canAccessChannel($channelId, $currentStaff)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Access denied to this channel'];
        }

        $files = Database::fetchAll("
            SELECT 
                ma.*,
                m.is_official_memo,
                m.memo_reference_no,
                m.created_at as message_created_at,
                sp.first_name || ' ' || sp.last_name as uploaded_by_name
            FROM message_attachments ma
            JOIN messages m ON m.id = ma.message_id
            JOIN staff_profiles sp ON sp.id = m.sender_id
            WHERE m.channel_id = :channel_id
            ORDER BY ma.uploaded_at DESC
        ", ['channel_id' => $channelId]);

        foreach ($files as &$f) {
            $f['download_url'] = '/api/attachments/' . $f['id'];
        }

        return ['success' => true, 'files' => $files];
    }
}
