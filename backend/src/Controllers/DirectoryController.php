<?php
declare(strict_types=1);

namespace CampusConnect\Controllers;

use CampusConnect\Database;
use CampusConnect\Services\EventBroadcaster;
use Exception;

class DirectoryController
{
    /**
     * GET /api/staff
     * Filterable & searchable staff directory
     */
    public function index(array $params, array $input, array $currentStaff): array
    {
        $q = trim($_GET['q'] ?? '');
        $deptId = $_GET['department_id'] ?? null;
        $staffType = $_GET['staff_type'] ?? null;
        $status = $_GET['status'] ?? null;
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        $where = ["sp.is_active = TRUE"];
        $queryParams = ['me_staff_id' => $currentStaffId];

        if (!empty($q)) {
            $pattern = '%' . strtolower($q) . '%';
            $where[] = "(
                LOWER(sp.first_name || ' ' || sp.last_name) LIKE :q1
                OR LOWER(sp.designation) LIKE :q2
                OR LOWER(COALESCE(sp.office_room, '')) LIKE :q3
                OR LOWER(sp.payroll_number) LIKE :q4
                OR LOWER(COALESCE(sp.teaching_units, '')) LIKE :q5
                OR LOWER(COALESCE(d.name, '')) LIKE :q6
            )";
            $queryParams['q1'] = $pattern;
            $queryParams['q2'] = $pattern;
            $queryParams['q3'] = $pattern;
            $queryParams['q4'] = $pattern;
            $queryParams['q5'] = $pattern;
            $queryParams['q6'] = $pattern;
        }

        if (!empty($deptId)) {
            $where[] = "sp.department_id = :dept_id";
            $queryParams['dept_id'] = $deptId;
        }

        if (!empty($staffType)) {
            $where[] = "sp.staff_type = :staff_type";
            $queryParams['staff_type'] = $staffType;
        }

        if (!empty($status)) {
            $where[] = "sp.status = :status";
            $queryParams['status'] = $status;
        }

        $whereSql = implode(' AND ', $where);

        $sql = "
            SELECT 
                sp.id,
                sp.payroll_number,
                sp.first_name,
                sp.last_name,
                sp.designation,
                sp.staff_type,
                sp.phone,
                sp.office_room,
                sp.consultation_hours,
                sp.teaching_units,
                sp.status,
                sp.avatar_url,
                sp.department_id,
                d.name as department_name,
                d.code as department_code,
                u.email,
                u.role as user_role,
                (
                    SELECT COUNT(*)
                    FROM messages m
                    WHERE m.channel_id IS NULL
                      AND m.sender_id = sp.id
                      AND m.recipient_id = :me_staff_id
                      AND m.is_read = FALSE
                ) as unread_dm_count
            FROM staff_profiles sp
            JOIN users u ON u.id = sp.user_id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE {$whereSql}
            ORDER BY 
                CASE sp.status
                    WHEN 'Online' THEN 1
                    WHEN 'In Lecture' THEN 2
                    WHEN 'In Meeting' THEN 3
                    WHEN 'On Leave' THEN 4
                    ELSE 5
                END,
                sp.first_name ASC
        ";

        $staffList = Database::fetchAll($sql, $queryParams);
        foreach ($staffList as &$member) {
            $member['unread_dm_count'] = (int)$member['unread_dm_count'];
        }

        return [
            'success' => true,
            'total' => count($staffList),
            'staff' => $staffList
        ];
    }

    /**
     * GET /api/departments
     */
    public function departments(array $params, array $input, array $currentStaff): array
    {
        $depts = Database::fetchAll("
            SELECT 
                d.*,
                sp.first_name as hod_first_name,
                sp.last_name as hod_last_name,
                sp.designation as hod_designation,
                (SELECT count(*) FROM staff_profiles WHERE department_id = d.id AND is_active = TRUE) as staff_count
            FROM departments d
            LEFT JOIN staff_profiles sp ON sp.id = d.hod_id
            ORDER BY d.name ASC
        ");

        return [
            'success' => true,
            'departments' => $depts
        ];
    }

    /**
     * POST /api/staff/status
     * Update presence status: Online, In Lecture, In Meeting, On Leave
     */
    public function updateStatus(array $params, array $input, array $currentStaff): array
    {
        $status = trim($input['status'] ?? 'Online');
        $validStatuses = ['Online', 'In Lecture', 'In Meeting', 'On Leave', 'Offline'];

        if (!in_array($status, $validStatuses, true)) {
            http_response_code(422);
            return [
                'success' => false,
                'error' => 'Invalid status. Allowed values: ' . implode(', ', $validStatuses)
            ];
        }

        Database::execute("
            UPDATE staff_profiles 
            SET status = :status 
            WHERE id = :id
        ", [
            'status' => $status,
            'id' => $currentStaff['id']
        ]);

        EventBroadcaster::broadcastStatusChange($currentStaff['id'], $status);

        return [
            'success' => true,
            'status' => $status,
            'message' => "Presence status updated to {$status}"
        ];
    }
}
