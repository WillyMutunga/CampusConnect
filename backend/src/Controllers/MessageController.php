<?php
declare(strict_types=1);

namespace CampusConnect\Controllers;

use CampusConnect\Database;
use CampusConnect\Auth\AuthMiddleware;
use CampusConnect\Services\EventBroadcaster;
use CampusConnect\Services\WebPushService;
use Exception;

class MessageController
{
    private static bool $schemaChecked = false;

    public static function ensureExtendedSchema(): void
    {
        if (self::$schemaChecked) {
            return;
        }
        try {
            $pdo = Database::getConnection();
            $pdo->exec("ALTER TABLE messages ADD COLUMN IF NOT EXISTS reply_to_id UUID REFERENCES messages(id) ON DELETE SET NULL");
            $pdo->exec("ALTER TABLE messages ADD COLUMN IF NOT EXISTS is_edited BOOLEAN NOT NULL DEFAULT FALSE");
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS memo_acknowledgments (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    message_id UUID NOT NULL REFERENCES messages(id) ON DELETE CASCADE,
                    staff_id UUID NOT NULL REFERENCES staff_profiles(id) ON DELETE CASCADE,
                    acknowledged_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    CONSTRAINT uq_memo_ack UNIQUE (message_id, staff_id)
                )
            ");
            $pdo->exec("CREATE INDEX IF NOT EXISTS idx_memo_ack_msg ON memo_acknowledgments (message_id)");
        } catch (\Throwable $e) {
            // ignore if already present
        }
        self::$schemaChecked = true;
    }

    /**
     * Helper to load attachments, reaction pills, quoted replies, and official memo acknowledgments
     */
    private function enrichMessages(array $messages, string $currentStaffId): array
    {
        if (empty($messages)) {
            return [];
        }

        self::ensureExtendedSchema();

        $messageIds = array_column($messages, 'id');
        $placeholders = implode(',', array_fill(0, count($messageIds), '?'));

        // Fetch attachments
        $attachments = Database::fetchAll("
            SELECT id, message_id, file_name, file_url, file_size, mime_type, uploaded_at
            FROM message_attachments
            WHERE message_id IN ({$placeholders})
            ORDER BY uploaded_at ASC
        ", $messageIds);

        $attachmentsByMsg = [];
        foreach ($attachments as $att) {
            $att['download_url'] = '/api/attachments/' . $att['id'];
            $attachmentsByMsg[$att['message_id']][] = $att;
        }

        // Fetch reactions with counts and who reacted
        $reactions = Database::fetchAll("
            SELECT 
                mr.message_id,
                mr.emoji,
                COUNT(*) as count,
                bool_or(mr.staff_id = ?) as user_reacted,
                string_agg(sp.first_name || ' ' || sp.last_name, ', ') as reactor_names
            FROM message_reactions mr
            JOIN staff_profiles sp ON sp.id = mr.staff_id
            WHERE mr.message_id IN ({$placeholders})
            GROUP BY mr.message_id, mr.emoji
        ", array_merge([$currentStaffId], $messageIds));

        $reactionsByMsg = [];
        foreach ($reactions as $rx) {
            $reactionsByMsg[$rx['message_id']][] = [
                'emoji' => $rx['emoji'],
                'count' => (int)$rx['count'],
                'user_reacted' => (bool)$rx['user_reacted'],
                'reactors' => $rx['reactor_names']
            ];
        }

        // Fetch quoted replies
        $replyIds = array_values(array_unique(array_filter(array_column($messages, 'reply_to_id'))));
        $repliesById = [];
        if (!empty($replyIds)) {
            $rPlace = implode(',', array_fill(0, count($replyIds), '?'));
            $replyRows = Database::fetchAll("
                SELECT m.id, SUBSTRING(m.content, 1, 140) as content, sp.first_name || ' ' || sp.last_name as sender_name
                FROM messages m
                JOIN staff_profiles sp ON sp.id = m.sender_id
                WHERE m.id IN ({$rPlace})
            ", $replyIds);
            foreach ($replyRows as $r) {
                $repliesById[$r['id']] = $r;
            }
        }

        // Fetch Official Memo Acknowledgments
        $acks = Database::fetchAll("
            SELECT 
                ma.message_id,
                COUNT(*) as count,
                bool_or(ma.staff_id = ?) as user_acknowledged,
                string_agg(sp.first_name || ' ' || sp.last_name, ', ') as names
            FROM memo_acknowledgments ma
            JOIN staff_profiles sp ON sp.id = ma.staff_id
            WHERE ma.message_id IN ({$placeholders})
            GROUP BY ma.message_id
        ", array_merge([$currentStaffId], $messageIds));

        $acksByMsg = [];
        foreach ($acks as $ak) {
            $acksByMsg[$ak['message_id']] = [
                'count' => (int)$ak['count'],
                'user_acknowledged' => (bool)$ak['user_acknowledged'],
                'names' => $ak['names'] ?? ''
            ];
        }

        foreach ($messages as &$msg) {
            $msg['attachments'] = $attachmentsByMsg[$msg['id']] ?? [];
            $msg['reactions'] = $reactionsByMsg[$msg['id']] ?? [];
            $msg['reply_to'] = !empty($msg['reply_to_id']) ? ($repliesById[$msg['reply_to_id']] ?? null) : null;
            $msg['acknowledgments'] = $acksByMsg[$msg['id']] ?? [
                'count' => 0,
                'user_acknowledged' => false,
                'names' => ''
            ];
            $msg['is_mine'] = ($msg['sender_id'] === $currentStaffId);
        }

        return $messages;
    }

    /**
     * GET /api/channels/{id}/messages?cursor=...&limit=30
     */
    public function index(array $params, array $input, array $currentStaff): array
    {
        self::ensureExtendedSchema();
        $channelId = $params['id'];
        if (!ChannelController::canAccessChannel($channelId, $currentStaff)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Access denied to this channel'];
        }
        $limit = min((int)($_GET['limit'] ?? 40), 100);
        $cursor = $_GET['cursor'] ?? null; // ISO timestamp or message id

        $where = "m.channel_id = :channel_id";
        $queryParams = ['channel_id' => $channelId];

        if ($cursor) {
            $where .= " AND m.created_at < :cursor";
            $queryParams['cursor'] = $cursor;
        }

        $sql = "
            SELECT 
                m.id,
                m.channel_id,
                m.sender_id,
                m.recipient_id,
                m.content,
                m.reply_to_id,
                m.message_type,
                m.is_official_memo,
                m.is_pinned,
                m.is_edited,
                m.is_read,
                m.memo_reference_no,
                m.memo_priority,
                m.created_at,
                m.updated_at,
                sp.first_name as sender_first_name,
                sp.last_name as sender_last_name,
                sp.designation as sender_designation,
                sp.avatar_url as sender_avatar_url,
                sp.payroll_number as sender_payroll_number,
                d.name as sender_department_name,
                d.code as sender_department_code,
                u.role as sender_role
            FROM messages m
            JOIN staff_profiles sp ON sp.id = m.sender_id
            JOIN users u ON u.id = sp.user_id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE {$where}
            ORDER BY m.created_at DESC
            LIMIT :limit
        ";

        $stmt = Database::getConnection()->prepare($sql);
        foreach ($queryParams as $key => $val) {
            $stmt->bindValue(":{$key}", $val);
        }
        $stmt->bindValue(':limit', $limit + 1, \PDO::PARAM_INT);
        $stmt->execute();
        $rows = $stmt->fetchAll();

        $hasMore = count($rows) > $limit;
        if ($hasMore) {
            array_pop($rows);
        }

        $nextCursor = null;
        if (!empty($rows)) {
            $lastItem = end($rows);
            $nextCursor = $hasMore ? $lastItem['created_at'] : null;
        }

        // Reverse so chronological for chat stream
        $messages = array_reverse($rows);
        $staffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');
        $messages = $this->enrichMessages($messages, $staffId);

        // Update read pointer when loading latest page
        if (!$cursor && $staffId !== '') {
            Database::execute("
                UPDATE channel_members
                SET last_read_at = NOW()
                WHERE channel_id = :channel_id AND staff_id = :staff_id
            ", [
                'channel_id' => $channelId,
                'staff_id' => $staffId
            ]);
        }

        return [
            'success' => true,
            'messages' => $messages,
            'next_cursor' => $nextCursor,
            'has_more' => $hasMore
        ];
    }

    /**
     * Sanitize message content: strip null bytes & unsafe control characters while keeping newlines
     */
    private function sanitizeContent(string $raw): string
    {
        $clean = str_replace("\0", '', $raw);
        $clean = preg_replace('/[\x01-\x08\x0B\x0C\x0E-\x1F\x7F]/u', '', $clean) ?? $clean;
        return trim($clean);
    }

    /**
     * POST /api/channels/{id}/messages
     * Post a new message with optional attachments & memo flag
     */
    public function store(array $params, array $input, array $currentStaff): array
    {
        $channelId = $params['id'];
        $content = $this->sanitizeContent((string)($input['content'] ?? ''));
        $isOfficial = !empty($input['is_official_memo']);
        $memoRef = $this->sanitizeContent((string)($input['memo_reference_no'] ?? ''));
        $memoPriority = in_array($input['memo_priority'] ?? 'NORMAL', ['NORMAL', 'HIGH', 'URGENT'], true)
            ? $input['memo_priority']
            : 'NORMAL';
        $attachments = is_array($input['attachments'] ?? null) ? $input['attachments'] : [];

        if (empty($content) && empty($attachments)) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Message content or attachment is required'];
        }

        // Verify channel exists and current staff has access to it
        $channel = ChannelController::canAccessChannel($channelId, $currentStaff);
        if (!$channel) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Channel not found or you do not have access to post here'];
        }

        if ($channel['type'] === 'CAMPUS_BROADCAST' && !AuthMiddleware::canPostOfficialMemo($currentStaff)) {
            http_response_code(403);
            return [
                'success' => false,
                'error' => 'Read-Only Channel: Only Deans, Heads of Department, and the Academic Registrar may post to Campus Broadcast channels.'
            ];
        }

        // Validate Official Memo posting authority
        if ($isOfficial) {
            if (!AuthMiddleware::canPostOfficialMemo($currentStaff)) {
                http_response_code(403);
                return [
                    'success' => false,
                    'error' => 'Permission Denied: Only Deans, Heads of Department, and Academic Registrars can publish Official University Circulars / Memos.'
                ];
            }

            if (empty($memoRef)) {
                $deptCode = $currentStaff['department_code'] ?? 'ADMIN';
                $year = date('Y');
                $randomSeq = str_pad((string)random_int(10, 999), 3, '0', STR_PAD_LEFT);
                $memoRef = "REF: {$deptCode}/MEMO/{$year}/{$randomSeq}";
            }
        } else {
            $memoRef = null;
            $memoPriority = 'NORMAL';
        }

        // Validate attachments before creating the message
        $validationError = $this->validateAttachments($attachments);
        if ($validationError !== null) {
            http_response_code(422);
            return ['success' => false, 'error' => $validationError];
        }

        self::ensureExtendedSchema();
        $staffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');
        $messageType = $isOfficial ? 'OFFICIAL_MEMO' : 'STANDARD';
        $replyToId = !empty($input['reply_to_id']) ? trim((string)$input['reply_to_id']) : null;

        // Insert message
        $sql = "
            INSERT INTO messages (
                channel_id, sender_id, recipient_id, content, reply_to_id, message_type,
                is_official_memo, is_pinned, memo_reference_no, memo_priority, created_at
            ) VALUES (
                :channel_id, :sender_id, NULL, :content, :reply_to_id, :message_type,
                :is_official, :is_pinned, :memo_ref, :memo_priority, NOW()
            ) RETURNING id, created_at
        ";

        $msgRow = Database::fetchOne($sql, [
            'channel_id' => $channelId,
            'sender_id' => $staffId,
            'content' => $content,
            'reply_to_id' => $replyToId,
            'message_type' => $messageType,
            'is_official' => $isOfficial ? 'TRUE' : 'FALSE',
            'is_pinned' => $isOfficial ? 'TRUE' : 'FALSE',
            'memo_ref' => $memoRef,
            'memo_priority' => $memoPriority
        ]);

        $messageId = $msgRow['id'];

        // Update sender's last_read_at
        Database::execute("
            UPDATE channel_members
            SET last_read_at = NOW()
            WHERE channel_id = :channel_id AND staff_id = :staff_id
        ", [
            'channel_id' => $channelId,
            'staff_id' => $staffId
        ]);

        // Handle attachments if provided
        $this->saveAttachments($messageId, $attachments);

        // Fetch full newly created message payload for broadcasting
        $fullMsg = Database::fetchOne("
            SELECT 
                m.*,
                sp.first_name as sender_first_name,
                sp.last_name as sender_last_name,
                sp.designation as sender_designation,
                sp.avatar_url as sender_avatar_url,
                sp.payroll_number as sender_payroll_number,
                d.name as sender_department_name,
                d.code as sender_department_code,
                u.role as sender_role
            FROM messages m
            JOIN staff_profiles sp ON sp.id = m.sender_id
            JOIN users u ON u.id = sp.user_id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE m.id = :id
        ", ['id' => $messageId]);

        $fullMsg = $this->enrichMessages([$fullMsg], $staffId)[0];

        // Broadcast real-time event
        EventBroadcaster::broadcastMessage($fullMsg);

        // Dispatch background Web Push to channel members (excluding sender), prioritizing @mentioned staff
        $recipientRows = Database::fetchAll("
            SELECT cm.staff_id, sp.first_name, sp.last_name, sp.payroll_number
            FROM channel_members cm
            JOIN staff_profiles sp ON sp.id = cm.staff_id
            WHERE cm.channel_id = :cid AND cm.staff_id <> :sid
        ", [
            'cid' => $channelId,
            'sid' => $staffId
        ]);
        $mentionedIds = [];
        $otherIds = [];
        $lowerContent = strtolower($content);
        $mentionAll = (strpos($lowerContent, '@all') !== false || strpos($lowerContent, '@channel') !== false);

        foreach ($recipientRows as $r) {
            $firstTag = '@' . strtolower((string)$r['first_name']);
            $fullTag = '@' . strtolower(trim($r['first_name'] . ' ' . $r['last_name']));
            $payTag = '@' . strtolower((string)$r['payroll_number']);
            if (
                $mentionAll ||
                ($firstTag !== '@' && strpos($lowerContent, $firstTag) !== false) ||
                strpos($lowerContent, $fullTag) !== false ||
                ($payTag !== '@' && strpos($lowerContent, $payTag) !== false)
            ) {
                $mentionedIds[] = $r['staff_id'];
            } else {
                $otherIds[] = $r['staff_id'];
            }
        }

        $senderName = trim($fullMsg['sender_first_name'] . ' ' . $fullMsg['sender_last_name']);
        $preview = $content !== '' ? mb_substr($content, 0, 140) : 'Sent an attachment';

        if (!empty($mentionedIds)) {
            WebPushService::sendToStaffIds($mentionedIds, [
                'title' => "{$senderName} mentioned you in #{$channel['name']}",
                'body' => $preview,
                'tag' => "msg-{$messageId}",
                'kind' => 'mention',
                'urgent' => true,
                'target_type' => 'channel',
                'target_id' => $channelId,
                'url' => "/?channel={$channelId}"
            ]);
        }
        if (!empty($otherIds)) {
            WebPushService::sendToStaffIds($otherIds, [
                'title' => $isOfficial
                    ? "Official Circular ({$memoRef})"
                    : "#{$channel['name']} — {$senderName}",
                'body' => $preview,
                'tag' => "msg-{$messageId}",
                'kind' => $isOfficial ? 'memo' : 'channel',
                'urgent' => $isOfficial && $memoPriority === 'URGENT',
                'target_type' => 'channel',
                'target_id' => $channelId,
                'url' => "/?channel={$channelId}"
            ]);
        }

        return [
            'success' => true,
            'message' => $fullMsg
        ];
    }

    /**
     * GET /api/direct-messages/{staffId}?cursor=...&limit=40
     * Retrieve DM thread between current staff and recipient (cursor-paginated)
     */
    public function directMessages(array $params, array $input, array $currentStaff): array
    {
        $recipientStaffId = $params['staffId'];
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');
        $limit = min((int)($_GET['limit'] ?? 40), 100);
        $cursor = $_GET['cursor'] ?? null;

        // Verify recipient exists
        $recipient = Database::fetchOne("
            SELECT 
                sp.*,
                d.name as department_name,
                d.code as department_code,
                u.role as user_role
            FROM staff_profiles sp
            JOIN users u ON u.id = sp.user_id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE sp.id = :id
        ", ['id' => $recipientStaffId]);

        if (!$recipient) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Recipient staff profile not found'];
        }

        $cursorWhere = '';
        if ($cursor) {
            $cursorWhere = ' AND m.created_at < :cursor';
        }

        $sql = "
            SELECT 
                m.*,
                sp.first_name as sender_first_name,
                sp.last_name as sender_last_name,
                sp.designation as sender_designation,
                sp.avatar_url as sender_avatar_url,
                sp.payroll_number as sender_payroll_number,
                d.name as sender_department_name,
                d.code as sender_department_code,
                u.role as sender_role
            FROM messages m
            JOIN staff_profiles sp ON sp.id = m.sender_id
            JOIN users u ON u.id = sp.user_id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE (
                (m.sender_id = :s1 AND m.recipient_id = :r1)
                OR (m.sender_id = :r2 AND m.recipient_id = :s2)
            )
            {$cursorWhere}
            ORDER BY m.created_at DESC
            LIMIT :limit
        ";

        $stmt = Database::getConnection()->prepare($sql);
        $stmt->bindValue(':s1', $currentStaffId);
        $stmt->bindValue(':r1', $recipientStaffId);
        $stmt->bindValue(':r2', $recipientStaffId);
        $stmt->bindValue(':s2', $currentStaffId);
        if ($cursor) {
            $stmt->bindValue(':cursor', $cursor);
        }
        $stmt->bindValue(':limit', $limit + 1, \PDO::PARAM_INT);
        $stmt->execute();
        $rows = $stmt->fetchAll();

        $hasMore = count($rows) > $limit;
        if ($hasMore) {
            array_pop($rows);
        }

        $nextCursor = null;
        if (!empty($rows)) {
            $lastItem = end($rows);
            $nextCursor = $hasMore ? $lastItem['created_at'] : null;
        }

        $messages = array_reverse($rows);
        $messages = $this->enrichMessages($messages, $currentStaffId);

        // Mark incoming unread DMs from this colleague as read & notify sender for ✓✓ read receipt
        if (!$cursor) {
            $stmtRead = Database::getConnection()->prepare("
                UPDATE messages
                SET is_read = TRUE
                WHERE channel_id IS NULL
                  AND sender_id = :sender_id
                  AND recipient_id = :recipient_id
                  AND is_read = FALSE
            ");
            $stmtRead->execute([
                'sender_id' => $recipientStaffId,
                'recipient_id' => $currentStaffId
            ]);
            if ($stmtRead->rowCount() > 0) {
                EventBroadcaster::dispatch('dm.read', [
                    'reader_id' => $currentStaffId,
                    'sender_id' => $recipientStaffId
                ], $recipientStaffId);
            }
        }

        return [
            'success' => true,
            'recipient' => $recipient,
            'messages' => $messages,
            'next_cursor' => $nextCursor,
            'has_more' => $hasMore
        ];
    }

    /**
     * POST /api/direct-messages/{staffId}/read
     */
    public function markDirectMessagesRead(array $params, array $input, array $currentStaff): array
    {
        $senderStaffId = $params['staffId'];
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        $stmtRead = Database::getConnection()->prepare("
            UPDATE messages
            SET is_read = TRUE
            WHERE channel_id IS NULL
              AND sender_id = :sender_id
              AND recipient_id = :recipient_id
              AND is_read = FALSE
        ");
        $stmtRead->execute([
            'sender_id' => $senderStaffId,
            'recipient_id' => $currentStaffId
        ]);
        if ($stmtRead->rowCount() > 0) {
            EventBroadcaster::dispatch('dm.read', [
                'reader_id' => $currentStaffId,
                'sender_id' => $senderStaffId
            ], $senderStaffId);
        }

        return ['success' => true];
    }

    /**
     * POST /api/direct-messages/{staffId}
     * Send DM
     */
    public function sendDirectMessage(array $params, array $input, array $currentStaff): array
    {
        self::ensureExtendedSchema();
        $recipientStaffId = $params['staffId'];
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');
        $content = $this->sanitizeContent((string)($input['content'] ?? ''));
        $replyToId = !empty($input['reply_to_id']) ? trim((string)$input['reply_to_id']) : null;
        $attachments = is_array($input['attachments'] ?? null) ? $input['attachments'] : [];

        if (empty($content) && empty($attachments)) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Message content or attachment is required'];
        }

        $validationError = $this->validateAttachments($attachments);
        if ($validationError !== null) {
            http_response_code(422);
            return ['success' => false, 'error' => $validationError];
        }

        $sql = "
            INSERT INTO messages (
                channel_id, sender_id, recipient_id, content, reply_to_id, message_type,
                is_official_memo, is_pinned, is_read, created_at
            ) VALUES (
                NULL, :sender_id, :recipient_id, :content, :reply_to_id, 'STANDARD',
                FALSE, FALSE, FALSE, NOW()
            ) RETURNING id, created_at
        ";

        $msgRow = Database::fetchOne($sql, [
            'sender_id' => $currentStaffId,
            'recipient_id' => $recipientStaffId,
            'content' => $content,
            'reply_to_id' => $replyToId
        ]);

        $messageId = $msgRow['id'];
        $this->saveAttachments($messageId, $attachments);

        $fullMsg = Database::fetchOne("
            SELECT 
                m.*,
                sp.first_name as sender_first_name,
                sp.last_name as sender_last_name,
                sp.designation as sender_designation,
                sp.avatar_url as sender_avatar_url,
                sp.payroll_number as sender_payroll_number,
                d.name as sender_department_name,
                d.code as sender_department_code,
                u.role as sender_role
            FROM messages m
            JOIN staff_profiles sp ON sp.id = m.sender_id
            JOIN users u ON u.id = sp.user_id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE m.id = :id
        ", ['id' => $messageId]);

        $fullMsg = $this->enrichMessages([$fullMsg], $currentStaffId)[0];

        EventBroadcaster::broadcastMessage($fullMsg);

        // Dispatch background Web Push to DM recipient
        if ($recipientStaffId !== $currentStaffId) {
            $senderName = trim($fullMsg['sender_first_name'] . ' ' . $fullMsg['sender_last_name']);
            $preview = $content !== '' ? mb_substr($content, 0, 140) : 'Sent an attachment';
            WebPushService::sendToStaffIds([$recipientStaffId], [
                'title' => $senderName,
                'body' => $preview,
                'tag' => "msg-{$messageId}",
                'kind' => 'dm',
                'urgent' => false,
                'target_type' => 'dm',
                'target_id' => $currentStaffId,
                'url' => "/?dm={$currentStaffId}"
            ]);
        }

        return [
            'success' => true,
            'message' => $fullMsg
        ];
    }

    /**
     * POST /api/messages/{id}/pin
     * Toggle pinned status
     */
    public function togglePin(array $params, array $input, array $currentStaff): array
    {
        $messageId = $params['id'];

        $msg = Database::fetchOne("SELECT * FROM messages WHERE id = :id", ['id' => $messageId]);
        if (!$msg) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Message not found'];
        }

        $newPinned = !$msg['is_pinned'];

        Database::execute("
            UPDATE messages SET is_pinned = :pinned, updated_at = NOW() WHERE id = :id
        ", [
            'pinned' => $newPinned ? 'TRUE' : 'FALSE',
            'id' => $messageId
        ]);

        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        $pinData = [
            'message_id' => $messageId,
            'channel_id' => $msg['channel_id'],
            'is_pinned' => $newPinned,
            'pinned_by' => $currentStaffId
        ];

        EventBroadcaster::broadcastPinToggle($pinData);

        return [
            'success' => true,
            'is_pinned' => $newPinned,
            'message' => $newPinned ? 'Message pinned to channel notices' : 'Message unpinned'
        ];
    }

    /**
     * POST /api/messages/{id}/reactions
     * Toggle emoji reaction
     */
    public function toggleReaction(array $params, array $input, array $currentStaff): array
    {
        $messageId = $params['id'];
        $emoji = trim($input['emoji'] ?? '👍');
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        if (empty($emoji)) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Emoji is required'];
        }

        // Check if existing
        $existing = Database::fetchOne("
            SELECT id FROM message_reactions 
            WHERE message_id = :msg_id AND staff_id = :staff_id AND emoji = :emoji
        ", [
            'msg_id' => $messageId,
            'staff_id' => $currentStaffId,
            'emoji' => $emoji
        ]);

        $action = '';
        if ($existing) {
            Database::execute("DELETE FROM message_reactions WHERE id = :id", ['id' => $existing['id']]);
            $action = 'removed';
        } else {
            Database::execute("
                INSERT INTO message_reactions (message_id, staff_id, emoji)
                VALUES (:msg_id, :staff_id, :emoji)
            ", [
                'msg_id' => $messageId,
                'staff_id' => $currentStaffId,
                'emoji' => $emoji
            ]);
            $action = 'added';
        }

        // Return updated reaction summary for this message
        $reactions = Database::fetchAll("
            SELECT 
                mr.emoji,
                COUNT(*) as count,
                bool_or(mr.staff_id = :staff_id) as user_reacted,
                string_agg(sp.first_name || ' ' || sp.last_name, ', ') as reactor_names
            FROM message_reactions mr
            JOIN staff_profiles sp ON sp.id = mr.staff_id
            WHERE mr.message_id = :msg_id
            GROUP BY mr.emoji
        ", [
            'staff_id' => $currentStaffId,
            'msg_id' => $messageId
        ]);

        $payload = [
            'message_id' => $messageId,
            'action' => $action,
            'reactions' => array_map(function ($r) {
                return [
                    'emoji' => $r['emoji'],
                    'count' => (int)$r['count'],
                    'user_reacted' => (bool)$r['user_reacted'],
                    'reactors' => $r['reactor_names']
                ];
            }, $reactions)
        ];

        EventBroadcaster::broadcastReaction($payload);

        return [
            'success' => true,
            'data' => $payload
        ];
    }

    /**
     * PUT /api/messages/{id}
     * Edit own message content
     */
    public function update(array $params, array $input, array $currentStaff): array
    {
        self::ensureExtendedSchema();
        $messageId = $params['id'];
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');
        $content = $this->sanitizeContent((string)($input['content'] ?? ''));

        if ($content === '') {
            http_response_code(422);
            return ['success' => false, 'error' => 'Message content cannot be empty.'];
        }

        $msg = Database::fetchOne("SELECT * FROM messages WHERE id = :id", ['id' => $messageId]);
        if (!$msg) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Message not found.'];
        }

        if ($msg['sender_id'] !== $currentStaffId) {
            http_response_code(403);
            return ['success' => false, 'error' => 'You can only edit your own messages.'];
        }

        Database::execute("
            UPDATE messages
            SET content = :content, is_edited = TRUE, updated_at = NOW()
            WHERE id = :id
        ", [
            'content' => $content,
            'id' => $messageId
        ]);

        $payload = [
            'message_id' => $messageId,
            'channel_id' => $msg['channel_id'],
            'recipient_id' => $msg['recipient_id'],
            'content' => $content,
            'is_edited' => true,
            'updated_at' => date('c')
        ];

        $recipientTarget = $msg['channel_id'] ? null : $msg['recipient_id'];
        EventBroadcaster::dispatch('message.updated', $payload, $recipientTarget);

        return ['success' => true, 'data' => $payload];
    }

    /**
     * DELETE /api/messages/{id}
     * Delete own message (or channel ADMIN / SUPER_ADMIN moderation)
     */
    public function destroy(array $params, array $input, array $currentStaff): array
    {
        $messageId = $params['id'];
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        $msg = Database::fetchOne("SELECT * FROM messages WHERE id = :id", ['id' => $messageId]);
        if (!$msg) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Message not found.'];
        }

        $canDelete = ($msg['sender_id'] === $currentStaffId) || (($currentStaff['user_role'] ?? '') === 'SUPER_ADMIN');
        if (!$canDelete && !empty($msg['channel_id'])) {
            $member = Database::fetchOne("
                SELECT role FROM channel_members WHERE channel_id = :cid AND staff_id = :sid
            ", ['cid' => $msg['channel_id'], 'sid' => $currentStaffId]);
            if (($member['role'] ?? '') === 'ADMIN') {
                $canDelete = true;
            }
        }

        if (!$canDelete) {
            http_response_code(403);
            return ['success' => false, 'error' => 'You do not have permission to delete this message.'];
        }

        Database::execute("DELETE FROM messages WHERE id = :id", ['id' => $messageId]);

        $payload = [
            'message_id' => $messageId,
            'channel_id' => $msg['channel_id'],
            'recipient_id' => $msg['recipient_id']
        ];
        $recipientTarget = $msg['channel_id'] ? null : $msg['recipient_id'];
        EventBroadcaster::dispatch('message.deleted', $payload, $recipientTarget);

        return ['success' => true, 'message' => 'Message deleted.'];
    }

    /**
     * POST /api/messages/{id}/acknowledge
     * Record faculty read acknowledgment on an Official Circular
     */
    public function acknowledge(array $params, array $input, array $currentStaff): array
    {
        self::ensureExtendedSchema();
        $messageId = $params['id'];
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        $msg = Database::fetchOne("SELECT id, channel_id, is_official_memo FROM messages WHERE id = :id", ['id' => $messageId]);
        if (!$msg) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Circular message not found.'];
        }

        if (!empty($msg['channel_id']) && !ChannelController::canAccessChannel($msg['channel_id'], $currentStaff)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Access denied.'];
        }

        Database::execute("
            INSERT INTO memo_acknowledgments (message_id, staff_id, acknowledged_at)
            VALUES (:mid, :sid, NOW())
            ON CONFLICT (message_id, staff_id) DO NOTHING
        ", [
            'mid' => $messageId,
            'sid' => $currentStaffId
        ]);

        $summary = Database::fetchOne("
            SELECT 
                COUNT(*) as count,
                string_agg(sp.first_name || ' ' || sp.last_name, ', ') as names
            FROM memo_acknowledgments ma
            JOIN staff_profiles sp ON sp.id = ma.staff_id
            WHERE ma.message_id = :mid
        ", ['mid' => $messageId]);

        $ackData = [
            'message_id' => $messageId,
            'channel_id' => $msg['channel_id'],
            'count' => (int)($summary['count'] ?? 0),
            'names' => (string)($summary['names'] ?? ''),
            'acknowledged_by' => $currentStaffId
        ];

        EventBroadcaster::dispatch('memo.acknowledged', $ackData);

        return [
            'success' => true,
            'acknowledgments' => [
                'count' => $ackData['count'],
                'user_acknowledged' => true,
                'names' => $ackData['names']
            ]
        ];
    }

    /**
     * GET /api/messages/search?q=...
     * Search messages strictly within channels and DMs accessible to the current staff member
     */
    public function search(array $params, array $input, array $currentStaff): array
    {
        $q = trim((string)($_GET['q'] ?? ''));
        if (strlen($q) < 2) {
            return ['success' => true, 'results' => []];
        }

        $staffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');
        $deptId = $currentStaff['department_id'] ?? null;
        $isSuperAdmin = ($currentStaff['user_role'] ?? '') === 'SUPER_ADMIN';
        $pattern = '%' . strtolower($q) . '%';

        $rows = Database::fetchAll("
            SELECT 
                m.id,
                m.channel_id,
                m.sender_id,
                m.recipient_id,
                SUBSTRING(m.content, 1, 200) as content,
                m.is_official_memo,
                m.memo_reference_no,
                m.created_at,
                c.name as channel_name,
                sp.first_name || ' ' || sp.last_name as sender_name,
                rsp.first_name || ' ' || rsp.last_name as recipient_name
            FROM messages m
            JOIN staff_profiles sp ON sp.id = m.sender_id
            LEFT JOIN staff_profiles rsp ON rsp.id = m.recipient_id
            LEFT JOIN channels c ON c.id = m.channel_id
            LEFT JOIN channel_members cm ON cm.channel_id = m.channel_id AND cm.staff_id = :sid_cm
            WHERE (LOWER(m.content) LIKE :q1 OR LOWER(COALESCE(m.memo_reference_no, '')) LIKE :q2)
              AND (
                  (m.channel_id IS NULL AND (m.sender_id = :sid_dm1 OR m.recipient_id = :sid_dm2))
                  OR (
                      m.channel_id IS NOT NULL AND c.is_archived = FALSE AND (
                          c.type = 'CAMPUS_BROADCAST'
                          OR (c.type = 'DEPT_PUBLIC' AND (c.department_id = :dept_id OR c.department_id IS NULL))
                          OR cm.staff_id IS NOT NULL
                          OR :is_super = TRUE
                      )
                  )
              )
            ORDER BY m.created_at DESC
            LIMIT 25
        ", [
            'sid_cm' => $staffId,
            'q1' => $pattern,
            'q2' => $pattern,
            'sid_dm1' => $staffId,
            'sid_dm2' => $staffId,
            'dept_id' => $deptId,
            'is_super' => $isSuperAdmin ? 'TRUE' : 'FALSE'
        ]);

        return [
            'success' => true,
            'results' => $rows
        ];
    }

    private const MAX_ATTACHMENT_BYTES = 10485760; // 10 MB
    private const ALLOWED_EXTENSIONS = [
        'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
        'csv', 'txt', 'png', 'jpg', 'jpeg', 'webp',
        'webm', 'ogg', 'mp3', 'm4a', 'wav'
    ];

    /**
     * POST /api/messages/{id}/forward
     * Forward an existing message (and its attachments) to another accessible channel or colleague DM
     */
    public function forward(array $params, array $input, array $currentStaff): array
    {
        self::ensureExtendedSchema();
        $sourceId = $params['id'];
        $targetType = (string)($input['target_type'] ?? '');
        $targetId = trim((string)($input['target_id'] ?? ''));
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        if (!in_array($targetType, ['channel', 'dm'], true) || $targetId === '') {
            http_response_code(422);
            return ['success' => false, 'error' => 'Valid target_type (channel or dm) and target_id are required.'];
        }

        $source = Database::fetchOne("
            SELECT m.*, sp.first_name || ' ' || sp.last_name as orig_sender_name
            FROM messages m
            JOIN staff_profiles sp ON sp.id = m.sender_id
            WHERE m.id = :id
        ", ['id' => $sourceId]);

        if (!$source) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Original message not found.'];
        }

        // Verify caller can access source message
        if (!empty($source['channel_id'])) {
            if (!ChannelController::canAccessChannel($source['channel_id'], $currentStaff)) {
                http_response_code(403);
                return ['success' => false, 'error' => 'You do not have access to the original message.'];
            }
        } elseif ($source['sender_id'] !== $currentStaffId && $source['recipient_id'] !== $currentStaffId) {
            http_response_code(403);
            return ['success' => false, 'error' => 'You do not have access to the original direct message.'];
        }

        $sourceAttachments = Database::fetchAll("
            SELECT file_name, file_url, file_size, mime_type
            FROM message_attachments
            WHERE message_id = :mid
        ", ['mid' => $sourceId]);

        $fwdContent = $source['content'] !== ''
            ? "↪ Forwarded from {$source['orig_sender_name']}:\n{$source['content']}"
            : "↪ Forwarded attachment from {$source['orig_sender_name']}";

        $payload = [
            'content' => $fwdContent,
            'attachments' => $sourceAttachments
        ];

        if ($targetType === 'channel') {
            return $this->store(['id' => $targetId], $payload, $currentStaff);
        }
        return $this->sendDirectMessage(['staffId' => $targetId], $payload, $currentStaff);
    }

    /**
     * POST /api/typing
     * Broadcast lightweight typing indicator to channel members or DM peer
     */
    public function typing(array $params, array $input, array $currentStaff): array
    {
        $targetType = (string)($input['target_type'] ?? '');
        $targetId = trim((string)($input['target_id'] ?? ''));
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');
        $senderName = trim(($currentStaff['first_name'] ?? '') . ' ' . ($currentStaff['last_name'] ?? ''));

        if ($targetType === 'channel' && $targetId !== '') {
            if (!ChannelController::canAccessChannel($targetId, $currentStaff)) {
                http_response_code(403);
                return ['success' => false, 'error' => 'Access denied'];
            }
            EventBroadcaster::dispatch('typing.indicator', [
                'target_type' => 'channel',
                'channel_id' => $targetId,
                'staff_id' => $currentStaffId,
                'staff_name' => $senderName
            ]);
            return ['success' => true];
        }

        if ($targetType === 'dm' && $targetId !== '') {
            EventBroadcaster::dispatch('typing.indicator', [
                'target_type' => 'dm',
                'staff_id' => $currentStaffId,
                'staff_name' => $senderName
            ], $targetId);
            return ['success' => true];
        }

        http_response_code(422);
        return ['success' => false, 'error' => 'Invalid typing target'];
    }

    /**
     * GET /api/attachments/{id}
     * Authenticated, permission-checked file download/inline preview
     */
    public function downloadAttachment(array $params, array $input, ?array $currentStaff): void
    {
        // Support Bearer header OR ?token= query param for <img>, <audio>, and <a download>
        if (!$currentStaff && !empty($_GET['token'])) {
            $payload = \CampusConnect\Auth\JWT::verify((string)$_GET['token']);
            if ($payload && !empty($payload['staff_id'])) {
                $currentStaff = Database::fetchOne("
                    SELECT sp.*, u.email, u.role as user_role
                    FROM staff_profiles sp
                    JOIN users u ON u.id = sp.user_id
                    WHERE sp.id = :sid AND sp.is_active = TRUE
                ", ['sid' => $payload['staff_id']]);
            }
        }

        if (!$currentStaff) {
            http_response_code(401);
            header('Content-Type: application/json');
            echo json_encode(['success' => false, 'error' => 'Authentication required to download attachments.']);
            exit;
        }

        $attId = $params['id'];
        $att = Database::fetchOne("
            SELECT ma.*, m.channel_id, m.sender_id, m.recipient_id
            FROM message_attachments ma
            JOIN messages m ON m.id = ma.message_id
            WHERE ma.id = :id
        ", ['id' => $attId]);

        if (!$att) {
            http_response_code(404);
            header('Content-Type: application/json');
            echo json_encode(['success' => false, 'error' => 'Attachment not found.']);
            exit;
        }

        $staffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');
        if (!empty($att['channel_id'])) {
            if (!ChannelController::canAccessChannel($att['channel_id'], $currentStaff)) {
                http_response_code(403);
                header('Content-Type: application/json');
                echo json_encode(['success' => false, 'error' => 'Access denied to this attachment.']);
                exit;
            }
        } elseif ($att['sender_id'] !== $staffId && $att['recipient_id'] !== $staffId && ($currentStaff['user_role'] ?? '') !== 'SUPER_ADMIN') {
            http_response_code(403);
            header('Content-Type: application/json');
            echo json_encode(['success' => false, 'error' => 'Access denied to this attachment.']);
            exit;
        }

        $appConfig = require __DIR__ . '/../../config/app.php';
        $uploadDir = rtrim($appConfig['upload_dir'], '/\\');
        $fileNameOnDisk = basename((string)$att['file_url']);
        $fullPath = $uploadDir . DIRECTORY_SEPARATOR . $fileNameOnDisk;

        if (!is_file($fullPath)) {
            http_response_code(404);
            header('Content-Type: application/json');
            echo json_encode(['success' => false, 'error' => 'File not found on server storage.']);
            exit;
        }

        $mime = $att['mime_type'] ?: 'application/octet-stream';
        $safeDownloadName = preg_replace('/[^a-zA-Z0-9_\.\- ]/', '_', (string)$att['file_name']);
        $isInline = str_starts_with($mime, 'image/') || str_starts_with($mime, 'audio/') || $mime === 'application/pdf';
        $disposition = (!empty($_GET['download']) || !$isInline) ? 'attachment' : 'inline';

        header('Content-Type: ' . $mime);
        header('Content-Length: ' . filesize($fullPath));
        header('Content-Disposition: ' . $disposition . '; filename="' . $safeDownloadName . '"');
        header('Cache-Control: private, max-age=3600');
        readfile($fullPath);
        exit;
    }

    /**
     * Validate uploaded attachments against allowlisted extensions and size limits
     */
    private function validateAttachments(array $attachments): ?string
    {
        if (count($attachments) > 5) {
            return 'A maximum of 5 files can be attached per message.';
        }

        foreach ($attachments as $att) {
            $fileName = basename((string)($att['file_name'] ?? ''));
            if ($fileName === '') {
                return 'Attachment file name is missing.';
            }

            $ext = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));
            if (!in_array($ext, self::ALLOWED_EXTENSIONS, true)) {
                return "Unsupported file type '.{$ext}'. Allowed formats: " . implode(', ', self::ALLOWED_EXTENSIONS) . '.';
            }

            if (!empty($att['base64_data'])) {
                $decoded = base64_decode((string)$att['base64_data'], true);
                if ($decoded === false) {
                    return "Invalid encoded file payload for '{$fileName}'.";
                }
                if (strlen($decoded) > self::MAX_ATTACHMENT_BYTES) {
                    return "File '{$fileName}' exceeds the 10 MB upload limit.";
                }
            }
        }

        return null;
    }

    /**
     * File upload helper
     */
    private function saveAttachments(string $messageId, array $attachments): array
    {
        $saved = [];
        $appConfig = require __DIR__ . '/../../config/app.php';
        $uploadDir = $appConfig['upload_dir'];

        if (!is_dir($uploadDir)) {
            mkdir($uploadDir, 0755, true);
        }

        foreach ($attachments as $att) {
            $fileName = basename((string)($att['file_name'] ?? 'document.pdf'));
            $fileUrl = (string)($att['file_url'] ?? '');
            $fileSize = (int)($att['file_size'] ?? 1024);
            $mimeType = (string)($att['mime_type'] ?? 'application/octet-stream');

            // Support base64 data upload if provided
            if (!empty($att['base64_data'])) {
                $raw = base64_decode((string)$att['base64_data'], true);
                if ($raw === false) {
                    continue;
                }
                $cleanName = preg_replace('/[^a-zA-Z0-9_\.-]/', '_', $fileName);
                $uniqueName = time() . '_' . substr(bin2hex(random_bytes(4)), 0, 8) . '_' . $cleanName;
                $targetPath = $uploadDir . '/' . $uniqueName;
                file_put_contents($targetPath, $raw);
                $fileUrl = '/uploads/' . $uniqueName;
                $fileSize = strlen($raw);
            }

            if (empty($fileUrl)) {
                $fileUrl = '/uploads/' . preg_replace('/[^a-zA-Z0-9_\.-]/', '_', $fileName);
            }

            $attId = Database::insertAndReturnId("
                INSERT INTO message_attachments (message_id, file_name, file_url, file_size, mime_type)
                VALUES (:msg_id, :name, :url, :size, :mime)
                RETURNING id
            ", [
                'msg_id' => $messageId,
                'name' => $fileName,
                'url' => $fileUrl,
                'size' => $fileSize,
                'mime' => $mimeType
            ]);

            $saved[] = [
                'id' => $attId,
                'message_id' => $messageId,
                'file_name' => $fileName,
                'file_url' => $fileUrl,
                'file_size' => $fileSize,
                'mime_type' => $mimeType
            ];
        }

        return $saved;
    }
}
