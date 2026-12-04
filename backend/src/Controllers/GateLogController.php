<?php
declare(strict_types=1);

namespace CampusConnect\Controllers;

use CampusConnect\Database;
use CampusConnect\Auth\AuthMiddleware;
use CampusConnect\Services\EventBroadcaster;
use CampusConnect\Services\WebPushService;
use Exception;

class GateLogController
{
    /**
     * GET /api/gate-alerts
     * Lists visitor alerts:
     * - Security desk and admin see all campus visitors.
     * - Faculty members see visitors designated for them.
     */
    public function index(array $params, array $input, array $currentStaff): array
    {
        $isSecurityOrAdmin = in_array($currentStaff['user_role'], ['SECURITY_DESK', 'SUPER_ADMIN', 'DEAN'], true);
        $filterStatus = $_GET['status'] ?? null;

        $where = [];
        $queryParams = [];

        if (!$isSecurityOrAdmin) {
            $where[] = "gva.host_staff_id = :host_id";
            $queryParams['host_id'] = $currentStaff['id'];
        }

        if (!empty($filterStatus)) {
            $where[] = "gva.status = :status";
            $queryParams['status'] = $filterStatus;
        }

        $whereSql = !empty($where) ? ('WHERE ' . implode(' AND ', $where)) : '';

        $sql = "
            SELECT 
                gva.*,
                host.first_name as host_first_name,
                host.last_name as host_last_name,
                host.designation as host_designation,
                host.office_room as host_office_room,
                host.phone as host_phone,
                d.name as host_department_name,
                d.code as host_department_code,
                officer.first_name || ' ' || officer.last_name as logged_by_name
            FROM gate_visitor_alerts gva
            JOIN staff_profiles host ON host.id = gva.host_staff_id
            LEFT JOIN departments d ON d.id = host.department_id
            LEFT JOIN staff_profiles officer ON officer.id = gva.logged_by
            {$whereSql}
            ORDER BY gva.arrival_time DESC
            LIMIT 50
        ";

        $alerts = Database::fetchAll($sql, $queryParams);

        return [
            'success' => true,
            'alerts' => $alerts,
            'is_security_desk' => $isSecurityOrAdmin
        ];
    }

    /**
     * POST /api/gate-alerts
     * Security registers visitor arrival -> dispatches instant notification to host staff
     */
    public function store(array $params, array $input, array $currentStaff): array
    {
        if (!AuthMiddleware::isSecurityDesk($currentStaff)) {
            http_response_code(403);
            return [
                'success' => false,
                'error' => 'Permission Denied: Only Campus Security Gate Desk personnel can log visitor entries.'
            ];
        }

        $visitorName = trim($input['visitor_name'] ?? '');
        $visitorIdNo = trim($input['visitor_id_no'] ?? '');
        $vehicleReg = trim($input['vehicle_reg'] ?? '');
        $hostStaffId = trim($input['host_staff_id'] ?? '');
        $purpose = trim($input['purpose'] ?? '');
        $badgeNumber = trim($input['badge_number'] ?? '');

        if (empty($visitorName) || empty($visitorIdNo) || empty($hostStaffId) || empty($purpose)) {
            http_response_code(422);
            return [
                'success' => false,
                'error' => 'Visitor Name, National ID / Passport, Host Staff Member, and Purpose of Visit are required.'
            ];
        }

        if (empty($badgeNumber)) {
            $badgeNumber = 'V-' . str_pad((string)random_int(101, 999), 3, '0', STR_PAD_LEFT);
        }

        // Verify host exists
        $host = Database::fetchOne("
            SELECT sp.*, d.name as department_name, d.code as department_code
            FROM staff_profiles sp
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE sp.id = :id
        ", ['id' => $hostStaffId]);

        if (!$host) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Designated host staff member not found'];
        }

        $alertId = Database::insertAndReturnId("
            INSERT INTO gate_visitor_alerts (
                visitor_name, visitor_id_no, vehicle_reg, host_staff_id,
                purpose, status, badge_number, arrival_time, logged_by
            ) VALUES (
                :name, :id_no, :veh, :host_id,
                :purpose, 'CHECKED_IN', :badge, NOW(), :logged_by
            ) RETURNING id
        ", [
            'name' => $visitorName,
            'id_no' => $visitorIdNo,
            'veh' => $vehicleReg ?: null,
            'host_id' => $hostStaffId,
            'purpose' => $purpose,
            'badge' => $badgeNumber,
            'logged_by' => $currentStaff['id']
        ]);

        $createdAlert = Database::fetchOne("
            SELECT 
                gva.*,
                host.first_name as host_first_name,
                host.last_name as host_last_name,
                host.designation as host_designation,
                host.office_room as host_office_room,
                host.phone as host_phone,
                d.name as host_department_name,
                officer.first_name || ' ' || officer.last_name as logged_by_name
            FROM gate_visitor_alerts gva
            JOIN staff_profiles host ON host.id = gva.host_staff_id
            LEFT JOIN departments d ON d.id = host.department_id
            LEFT JOIN staff_profiles officer ON officer.id = gva.logged_by
            WHERE gva.id = :id
        ", ['id' => $alertId]);

        // Automatically insert a system visitor notification message to the host staff member
        $vehicleInfo = $vehicleReg ? ", Vehicle: {$vehicleReg}" : '';
        $officeRoom = $host['office_room'] ?: 'their office';
        $hostFullName = trim("{$host['first_name']} {$host['last_name']}");
        $systemContent = "Gate Desk: Visitor {$visitorName} (Badge #{$badgeNumber}{$vehicleInfo}) checked in to visit {$hostFullName} at {$officeRoom}. Purpose: {$purpose}";

        $sysMsgId = Database::insertAndReturnId("
            INSERT INTO messages (
                channel_id, sender_id, recipient_id, content, message_type,
                is_official_memo, is_pinned, is_read, memo_reference_no, memo_priority, created_at
            ) VALUES (
                NULL, :sender_id, :recipient_id, :content, 'GATE_ALERT',
                FALSE, FALSE, FALSE, :badge_ref, 'HIGH', NOW()
            ) RETURNING id
        ", [
            'sender_id' => $currentStaff['id'],
            'recipient_id' => $hostStaffId,
            'content' => $systemContent,
            'badge_ref' => "BADGE: {$badgeNumber}"
        ]);

        if ($sysMsgId) {
            $sysMsg = Database::fetchOne("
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
            ", ['id' => $sysMsgId]);

            if ($sysMsg) {
                $sysMsg['attachments'] = [];
                $sysMsg['reactions'] = [];
                EventBroadcaster::broadcastMessage($sysMsg);
            }
        }

        // Dispatch real-time gate alert via event broadcaster
        EventBroadcaster::broadcastGateAlert($createdAlert);

        // Dispatch high-priority background Web Push to the host staff member
        WebPushService::sendToStaffIds([$hostStaffId], [
            'title' => "Gate Desk: Visitor {$visitorName}",
            'body' => "Badge #{$badgeNumber} arrived for {$officeRoom}. Purpose: " . mb_substr($purpose, 0, 100),
            'tag' => "gate-{$alertId}",
            'kind' => 'gate',
            'urgent' => true,
            'target_type' => 'dm',
            'target_id' => $currentStaff['id'],
            'url' => "/?dm={$currentStaff['id']}"
        ]);

        return [
            'success' => true,
            'message' => "Visitor {$visitorName} checked in. Host {$hostFullName} notified.",
            'alert' => $createdAlert
        ];
    }

    /**
     * POST /api/gate-alerts/{id}/checkout
     */
    public function checkout(array $params, array $input, array $currentStaff): array
    {
        if (!AuthMiddleware::isSecurityDesk($currentStaff)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only Security Desk personnel can record departures'];
        }

        $id = $params['id'];
        Database::execute("
            UPDATE gate_visitor_alerts 
            SET status = 'CHECKED_OUT', departure_time = NOW() 
            WHERE id = :id
        ", ['id' => $id]);

        $updatedAlert = Database::fetchOne("
            SELECT 
                gva.*,
                host.first_name as host_first_name,
                host.last_name as host_last_name,
                host.designation as host_designation,
                host.office_room as host_office_room,
                host.phone as host_phone,
                d.name as host_department_name,
                officer.first_name || ' ' || officer.last_name as logged_by_name
            FROM gate_visitor_alerts gva
            JOIN staff_profiles host ON host.id = gva.host_staff_id
            LEFT JOIN departments d ON d.id = host.department_id
            LEFT JOIN staff_profiles officer ON officer.id = gva.logged_by
            WHERE gva.id = :id
        ", ['id' => $id]);

        if ($updatedAlert) {
            EventBroadcaster::broadcastGateCheckout($updatedAlert);
        }

        return [
            'success' => true,
            'message' => 'Visitor recorded as checked out',
            'alert' => $updatedAlert
        ];
    }
}
