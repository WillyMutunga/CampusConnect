<?php
declare(strict_types=1);

namespace CampusConnect\Controllers;

use CampusConnect\Database;
use CampusConnect\Auth\AuthMiddleware;
use CampusConnect\Services\EventBroadcaster;
use Exception;
use Throwable;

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
        $queryParams = [
            'me_staff_id' => $currentStaffId,
            'me_dm_1' => $currentStaffId,
            'me_dm_2' => $currentStaffId
        ];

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
                ) as unread_dm_count,
                (
                    SELECT MAX(m.created_at)
                    FROM messages m
                    WHERE m.channel_id IS NULL
                      AND (
                          (m.sender_id = sp.id AND m.recipient_id = :me_dm_1)
                          OR (m.sender_id = :me_dm_2 AND m.recipient_id = sp.id)
                      )
                ) as last_dm_at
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
            $member['has_dm_history'] = !empty($member['last_dm_at']);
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

    /**
     * POST /api/staff
     * Onboard a new real staff member (Dean, HOD, Registrar, SuperAdmin only)
     */
    public function storeStaff(array $params, array $input, array $currentStaff): array
    {
        if (!AuthMiddleware::canPostOfficialMemo($currentStaff)) {
            http_response_code(403);
            return [
                'success' => false,
                'error' => 'Permission Denied: Only Deans, HODs, Registrars, or SuperAdmins can onboard new staff accounts.'
            ];
        }

        $firstName = trim((string)($input['first_name'] ?? ''));
        $lastName = trim((string)($input['last_name'] ?? ''));
        $email = strtolower(trim((string)($input['email'] ?? '')));
        $payrollNumber = strtoupper(trim((string)($input['payroll_number'] ?? '')));
        $password = (string)($input['password'] ?? '');
        $role = strtoupper(trim((string)($input['role'] ?? 'LECTURER')));
        $departmentId = !empty($input['department_id']) ? trim((string)$input['department_id']) : ($currentStaff['department_id'] ?? null);
        $designation = trim((string)($input['designation'] ?? 'Lecturer'));
        $staffType = trim((string)($input['staff_type'] ?? 'Teaching'));
        $phone = trim((string)($input['phone'] ?? ''));
        $officeRoom = trim((string)($input['office_room'] ?? ''));
        $consultationHours = trim((string)($input['consultation_hours'] ?? ''));
        $teachingUnits = trim((string)($input['teaching_units'] ?? ''));

        $validRoles = ['SUPER_ADMIN', 'DEAN', 'HOD', 'LECTURER', 'REGISTRAR', 'SECURITY_DESK'];
        $validTypes = ['Teaching', 'Non-Teaching', 'Adjunct'];

        if ($firstName === '' || $lastName === '' || $email === '' || $payrollNumber === '' || $password === '') {
            http_response_code(422);
            return ['success' => false, 'error' => 'First name, last name, email, payroll number, and password are required.'];
        }

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Please enter a valid institutional email address.'];
        }

        if (strlen($password) < 6) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Password must be at least 6 characters long.'];
        }

        if (!in_array($role, $validRoles, true)) {
            $role = 'LECTURER';
        }
        if (!in_array($staffType, $validTypes, true)) {
            $staffType = 'Teaching';
        }

        // Check duplicates
        $dupEmail = Database::fetchOne("SELECT id FROM users WHERE LOWER(email) = LOWER(:email)", ['email' => $email]);
        if ($dupEmail) {
            http_response_code(409);
            return ['success' => false, 'error' => "A staff account with email '{$email}' already exists."];
        }

        $dupPayroll = Database::fetchOne("SELECT id FROM staff_profiles WHERE LOWER(payroll_number) = LOWER(:p)", ['p' => $payrollNumber]);
        if ($dupPayroll) {
            http_response_code(409);
            return ['success' => false, 'error' => "Payroll number '{$payrollNumber}' is already assigned to another staff member."];
        }

        $avatarUrl = trim((string)($input['avatar_url'] ?? ''));
        if ($avatarUrl === '') {
            $initials = urlencode("{$firstName} {$lastName}");
            $avatarUrl = "https://ui-avatars.com/api/?name={$initials}&background=3730a3&color=ffffff&bold=true&size=128";
        }

        $pdo = Database::getConnection();
        $pdo->beginTransaction();

        try {
            $passwordHash = password_hash($password, PASSWORD_BCRYPT);

            $userId = Database::insertAndReturnId("
                INSERT INTO users (email, password_hash, role)
                VALUES (:email, :password_hash, :role)
                RETURNING id
            ", [
                'email' => $email,
                'password_hash' => $passwordHash,
                'role' => $role
            ]);

            $staffId = Database::insertAndReturnId("
                INSERT INTO staff_profiles (
                    user_id, payroll_number, department_id, first_name, last_name,
                    designation, staff_type, phone, office_room, consultation_hours,
                    teaching_units, status, avatar_url, is_active
                ) VALUES (
                    :user_id, :payroll_number, :department_id, :first_name, :last_name,
                    :designation, :staff_type, :phone, :office_room, :consultation_hours,
                    :teaching_units, 'Online', :avatar_url, TRUE
                ) RETURNING id
            ", [
                'user_id' => $userId,
                'payroll_number' => $payrollNumber,
                'department_id' => $departmentId ?: null,
                'first_name' => $firstName,
                'last_name' => $lastName,
                'designation' => $designation !== '' ? $designation : 'Faculty Member',
                'staff_type' => $staffType,
                'phone' => $phone !== '' ? $phone : null,
                'office_room' => $officeRoom !== '' ? $officeRoom : null,
                'consultation_hours' => $consultationHours !== '' ? $consultationHours : null,
                'teaching_units' => $teachingUnits !== '' ? $teachingUnits : null,
                'avatar_url' => $avatarUrl
            ]);

            // Auto-enroll in all Campus Broadcasts and their Department Public channels
            $autoChannels = Database::fetchAll("
                SELECT id FROM channels
                WHERE is_archived = FALSE
                  AND (
                      type = 'CAMPUS_BROADCAST'
                      OR (type = 'DEPT_PUBLIC' AND (:dept_id::uuid IS NOT NULL AND department_id = :dept_id2::uuid))
                  )
            ", [
                'dept_id' => $departmentId ?: null,
                'dept_id2' => $departmentId ?: null
            ]);

            foreach ($autoChannels as $ch) {
                Database::execute("
                    INSERT INTO channel_members (channel_id, staff_id, role)
                    VALUES (:channel_id, :staff_id, 'MEMBER')
                    ON CONFLICT (channel_id, staff_id) DO NOTHING
                ", [
                    'channel_id' => $ch['id'],
                    'staff_id' => $staffId
                ]);
            }

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) {
                $pdo->rollBack();
            }
            throw $e;
        }

        $createdStaff = Database::fetchOne("
            SELECT 
                sp.*,
                d.name as department_name,
                d.code as department_code,
                u.email,
                u.role as user_role,
                0 as unread_dm_count
            FROM staff_profiles sp
            JOIN users u ON u.id = sp.user_id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE sp.id = :id
        ", ['id' => $staffId]);

        EventBroadcaster::dispatch('staff.created', $createdStaff);

        return [
            'success' => true,
            'message' => "{$firstName} {$lastName} ({$payrollNumber}) onboarded successfully.",
            'staff' => $createdStaff
        ];
    }

    /**
     * POST /api/departments
     * Create a new academic department (Dean, Registrar, SuperAdmin only)
     */
    public function storeDepartment(array $params, array $input, array $currentStaff): array
    {
        if (!in_array($currentStaff['user_role'] ?? '', ['SUPER_ADMIN', 'DEAN', 'REGISTRAR'], true)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only Deans, Academic Registrars, or SuperAdmins can create departments.'];
        }

        $name = trim((string)($input['name'] ?? ''));
        $code = strtoupper(trim((string)($input['code'] ?? '')));
        $description = trim((string)($input['description'] ?? ''));
        $createChannel = !isset($input['create_channel']) || (bool)$input['create_channel'];

        if ($name === '' || $code === '') {
            http_response_code(422);
            return ['success' => false, 'error' => 'Department name and short code (e.g. BUS, MED) are required.'];
        }

        $dup = Database::fetchOne("SELECT id FROM departments WHERE UPPER(code) = UPPER(:code)", ['code' => $code]);
        if ($dup) {
            http_response_code(409);
            return ['success' => false, 'error' => "Department code '{$code}' already exists."];
        }

        $deptId = Database::insertAndReturnId("
            INSERT INTO departments (name, code, description)
            VALUES (:name, :code, :description)
            RETURNING id
        ", [
            'name' => $name,
            'code' => $code,
            'description' => $description !== '' ? $description : null
        ]);

        if ($createChannel) {
            $chanCode = strtolower(preg_replace('/[^a-zA-Z0-9]+/', '-', $name));
            $chanCode = trim($chanCode, '-');
            $existingChan = Database::fetchOne("SELECT id FROM channels WHERE code = :c", ['c' => $chanCode]);
            if ($existingChan) {
                $chanCode .= '-' . strtolower($code);
            }
            $chanId = Database::insertAndReturnId("
                INSERT INTO channels (name, code, description, department_id, type, created_by)
                VALUES (:name, :code, :desc, :dept_id, 'DEPT_PUBLIC', :created_by)
                RETURNING id
            ", [
                'name' => "{$name} Faculty",
                'code' => $chanCode,
                'desc' => $description !== '' ? $description : "Official departmental channel for {$name}",
                'dept_id' => $deptId,
                'created_by' => $currentStaff['id']
            ]);

            Database::execute("
                INSERT INTO channel_members (channel_id, staff_id, role)
                VALUES (:cid, :sid, 'ADMIN')
                ON CONFLICT DO NOTHING
            ", [
                'cid' => $chanId,
                'sid' => $currentStaff['id']
            ]);
        }

        $dept = Database::fetchOne("SELECT * FROM departments WHERE id = :id", ['id' => $deptId]);

        return [
            'success' => true,
            'message' => "Department '{$name}' ({$code}) created successfully.",
            'department' => $dept
        ];
    }

    /**
     * PUT /api/staff/me
     * Self-service profile update for the logged-in staff member
     */
    public function updateMyProfile(array $params, array $input, array $currentStaff): array
    {
        $staffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');
        $phone = trim((string)($input['phone'] ?? $currentStaff['phone'] ?? ''));
        $officeRoom = trim((string)($input['office_room'] ?? $currentStaff['office_room'] ?? ''));
        $consultationHours = trim((string)($input['consultation_hours'] ?? $currentStaff['consultation_hours'] ?? ''));
        $teachingUnits = trim((string)($input['teaching_units'] ?? $currentStaff['teaching_units'] ?? ''));
        $avatarUrl = trim((string)($input['avatar_url'] ?? $currentStaff['avatar_url'] ?? ''));

        Database::execute("
            UPDATE staff_profiles
            SET phone = :phone,
                office_room = :office_room,
                consultation_hours = :consultation_hours,
                teaching_units = :teaching_units,
                avatar_url = :avatar_url
            WHERE id = :id
        ", [
            'phone' => $phone !== '' ? $phone : null,
            'office_room' => $officeRoom !== '' ? $officeRoom : null,
            'consultation_hours' => $consultationHours !== '' ? $consultationHours : null,
            'teaching_units' => $teachingUnits !== '' ? $teachingUnits : null,
            'avatar_url' => $avatarUrl !== '' ? $avatarUrl : null,
            'id' => $staffId
        ]);

        $updated = Database::fetchOne("
            SELECT 
                sp.*,
                u.email,
                u.role as user_role,
                d.name as department_name,
                d.code as department_code
            FROM staff_profiles sp
            JOIN users u ON u.id = sp.user_id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE sp.id = :id
        ", ['id' => $staffId]);

        return [
            'success' => true,
            'message' => 'Profile updated successfully.',
            'staff' => $updated
        ];
    }

    /**
     * PUT /api/staff/{id}
     * Admin / Dean / Registrar staff record management (role, department, designation, active status)
     */
    public function updateStaff(array $params, array $input, array $currentStaff): array
    {
        if (!in_array($currentStaff['user_role'] ?? '', ['SUPER_ADMIN', 'DEAN', 'REGISTRAR'], true)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only Deans, Academic Registrars, or SuperAdmins can modify staff accounts.'];
        }

        $targetStaffId = $params['id'];
        $existing = Database::fetchOne("SELECT * FROM staff_profiles WHERE id = :id", ['id' => $targetStaffId]);
        if (!$existing) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Staff profile not found.'];
        }

        $designation = isset($input['designation']) ? trim((string)$input['designation']) : $existing['designation'];
        $departmentId = array_key_exists('department_id', $input) ? ($input['department_id'] ?: null) : $existing['department_id'];
        $isActive = array_key_exists('is_active', $input) ? (bool)$input['is_active'] : (bool)$existing['is_active'];

        Database::execute("
            UPDATE staff_profiles
            SET designation = :designation,
                department_id = :department_id,
                is_active = :is_active
            WHERE id = :id
        ", [
            'designation' => $designation,
            'department_id' => $departmentId,
            'is_active' => $isActive ? 'TRUE' : 'FALSE',
            'id' => $targetStaffId
        ]);

        if (!empty($input['role'])) {
            $role = strtoupper(trim((string)$input['role']));
            $validRoles = ['SUPER_ADMIN', 'DEAN', 'HOD', 'LECTURER', 'REGISTRAR', 'SECURITY_DESK'];
            if (in_array($role, $validRoles, true)) {
                Database::execute("UPDATE users SET role = :role WHERE id = :uid", [
                    'role' => $role,
                    'uid' => $existing['user_id']
                ]);
            }
        }

        return ['success' => true, 'message' => 'Staff record updated successfully.'];
    }

    /**
     * POST /api/staff/{id}/reset-password
     * Admin / Dean / Registrar password reset for a colleague
     */
    public function resetPassword(array $params, array $input, array $currentStaff): array
    {
        if (!in_array($currentStaff['user_role'] ?? '', ['SUPER_ADMIN', 'DEAN', 'REGISTRAR'], true)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only Deans, Academic Registrars, or SuperAdmins can reset staff passwords.'];
        }

        $targetStaffId = $params['id'];
        $newPassword = (string)($input['new_password'] ?? '');
        if (strlen($newPassword) < 6) {
            http_response_code(422);
            return ['success' => false, 'error' => 'New password must be at least 6 characters.'];
        }

        $existing = Database::fetchOne("SELECT user_id FROM staff_profiles WHERE id = :id", ['id' => $targetStaffId]);
        if (!$existing) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Staff profile not found.'];
        }

        Database::execute("UPDATE users SET password_hash = :hash WHERE id = :uid", [
            'hash' => password_hash($newPassword, PASSWORD_BCRYPT),
            'uid' => $existing['user_id']
        ]);

        return ['success' => true, 'message' => 'Staff password has been reset.'];
    }
}
