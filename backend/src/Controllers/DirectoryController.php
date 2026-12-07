<?php
declare(strict_types=1);

namespace CampusConnect\Controllers;

use CampusConnect\Database;
use CampusConnect\Auth\AuthMiddleware;
use CampusConnect\Services\EventBroadcaster;
use CampusConnect\Services\MailService;
use Exception;
use Throwable;

class DirectoryController
{
    private static bool $schemaChecked = false;

    public static function ensurePresenceSchema(): void
    {
        if (self::$schemaChecked) return;
        try {
            $pdo = Database::getConnection();
            $pdo->exec("ALTER TABLE staff_profiles ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ");
            $pdo->exec("ALTER TABLE departments ADD COLUMN IF NOT EXISTS department_type VARCHAR(30) NOT NULL DEFAULT 'STAFF'");
            $pdo->exec("ALTER TABLE users DROP CONSTRAINT IF EXISTS users_role_check");
            $pdo->exec("ALTER TABLE users ADD CONSTRAINT users_role_check CHECK (role IN ('SUPER_ADMIN', 'DEAN', 'HOD', 'LECTURER', 'REGISTRAR', 'SECURITY_DESK', 'STUDENT'))");
            $pdo->exec("ALTER TABLE staff_profiles DROP CONSTRAINT IF EXISTS staff_profiles_staff_type_check");
            $pdo->exec("ALTER TABLE staff_profiles ADD CONSTRAINT staff_profiles_staff_type_check CHECK (staff_type IN ('Teaching', 'Non-Teaching', 'Adjunct', 'Student'))");
            $pdo->exec("ALTER TABLE channels DROP CONSTRAINT IF EXISTS channels_type_check");
            $pdo->exec("ALTER TABLE channels ADD CONSTRAINT channels_type_check CHECK (type IN ('CAMPUS_BROADCAST', 'DEPT_PUBLIC', 'COMMITTEE_PRIVATE', 'STUDENT_CLASS'))");
            $pdo->exec("
                CREATE TABLE IF NOT EXISTS academic_classes (
                    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
                    department_id UUID NOT NULL REFERENCES departments(id) ON DELETE CASCADE,
                    name VARCHAR(150) NOT NULL,
                    code VARCHAR(30) NOT NULL UNIQUE,
                    academic_year VARCHAR(30),
                    channel_id UUID REFERENCES channels(id) ON DELETE SET NULL,
                    created_by UUID REFERENCES staff_profiles(id) ON DELETE SET NULL,
                    is_archived BOOLEAN NOT NULL DEFAULT FALSE,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
            ");
            $pdo->exec("ALTER TABLE staff_profiles ADD COLUMN IF NOT EXISTS class_id UUID REFERENCES academic_classes(id) ON DELETE SET NULL");
        } catch (Throwable $e) {
            // ignore if already upgraded
        }
        self::$schemaChecked = true;
    }

    /**
     * GET /api/staff
     * Filterable & searchable staff directory
     */
    public function index(array $params, array $input, array $currentStaff): array
    {
        self::ensurePresenceSchema();
        $q = trim($_GET['q'] ?? '');
        $deptId = $_GET['department_id'] ?? null;
        $staffType = $_GET['staff_type'] ?? null;
        $status = $_GET['status'] ?? null;
        $includeInactive = !empty($_GET['include_inactive'])
            && in_array($currentStaff['user_role'] ?? '', ['SUPER_ADMIN', 'DEAN', 'REGISTRAR'], true);
        $currentStaffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        $where = $includeInactive ? ["1=1"] : ["sp.is_active = TRUE"];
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

        // Strict student visibility: students only see classmates in their department, tutors in their channels, or active DM peers
        if (($currentStaff['user_role'] ?? '') === 'STUDENT') {
            $myDept = $currentStaff['department_id'] ?? null;
            $where[] = "(
                sp.id = :stu_self
                OR (:stu_dept::uuid IS NOT NULL AND sp.department_id = :stu_dept2::uuid)
                OR EXISTS (
                    SELECT 1 FROM channel_members cm1
                    JOIN channel_members cm2 ON cm2.channel_id = cm1.channel_id
                    JOIN channels c ON c.id = cm1.channel_id
                    WHERE cm1.staff_id = :stu_cm_me
                      AND cm2.staff_id = sp.id
                      AND c.type <> 'CAMPUS_BROADCAST'
                      AND c.is_archived = FALSE
                )
                OR EXISTS (
                    SELECT 1 FROM messages m
                    WHERE m.channel_id IS NULL
                      AND ((m.sender_id = :stu_dm1 AND m.recipient_id = sp.id) OR (m.sender_id = sp.id AND m.recipient_id = :stu_dm2))
                )
            )";
            $queryParams['stu_self'] = $currentStaffId;
            $queryParams['stu_dept'] = $myDept;
            $queryParams['stu_dept2'] = $myDept;
            $queryParams['stu_cm_me'] = $currentStaffId;
            $queryParams['stu_dm1'] = $currentStaffId;
            $queryParams['stu_dm2'] = $currentStaffId;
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
                sp.is_active,
                sp.last_seen_at,
                sp.department_id,
                sp.class_id,
                ac.name as class_name,
                ac.code as class_code,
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
            LEFT JOIN academic_classes ac ON ac.id = sp.class_id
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
            $member['is_active'] = (bool)($member['is_active'] ?? true);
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
        self::ensurePresenceSchema();
        $depts = Database::fetchAll("
            SELECT 
                d.*,
                sp.first_name as hod_first_name,
                sp.last_name as hod_last_name,
                sp.designation as hod_designation,
                (SELECT count(*) FROM staff_profiles WHERE department_id = d.id AND is_active = TRUE) as staff_count,
                (SELECT count(*) FROM staff_profiles sp2 JOIN users u2 ON u2.id = sp2.user_id WHERE sp2.department_id = d.id AND sp2.is_active = TRUE AND u2.role = 'STUDENT') as student_count
            FROM departments d
            LEFT JOIN staff_profiles sp ON sp.id = d.hod_id
            ORDER BY d.department_type ASC, d.name ASC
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
        self::ensurePresenceSchema();
        if (!AuthMiddleware::canPostOfficialMemo($currentStaff)) {
            http_response_code(403);
            return [
                'success' => false,
                'error' => 'Permission Denied: Only Deans, HODs, Registrars, or SuperAdmins can onboard new accounts.'
            ];
        }

        $firstName = trim((string)($input['first_name'] ?? ''));
        $lastName = trim((string)($input['last_name'] ?? ''));
        $email = strtolower(trim((string)($input['email'] ?? '')));
        $payrollNumber = strtoupper(trim((string)($input['payroll_number'] ?? '')));
        $password = (string)($input['password'] ?? '');
        $role = strtoupper(trim((string)($input['role'] ?? 'LECTURER')));
        $departmentId = !empty($input['department_id']) ? trim((string)$input['department_id']) : ($currentStaff['department_id'] ?? null);
        $classId = !empty($input['class_id']) ? trim((string)$input['class_id']) : null;
        $designation = trim((string)($input['designation'] ?? ($role === 'STUDENT' ? 'Student' : 'Lecturer')));
        $staffType = trim((string)($input['staff_type'] ?? ($role === 'STUDENT' ? 'Student' : 'Teaching')));
        $phone = trim((string)($input['phone'] ?? ''));
        $officeRoom = trim((string)($input['office_room'] ?? ''));
        $consultationHours = trim((string)($input['consultation_hours'] ?? ''));
        $teachingUnits = trim((string)($input['teaching_units'] ?? ''));
        $sendWelcomeEmail = !isset($input['send_email']) || (bool)$input['send_email'];

        $validRoles = ['SUPER_ADMIN', 'DEAN', 'HOD', 'LECTURER', 'REGISTRAR', 'SECURITY_DESK', 'STUDENT'];
        $validTypes = ['Teaching', 'Non-Teaching', 'Adjunct', 'Student'];

        if ($firstName === '' || $lastName === '' || $email === '' || $payrollNumber === '' || $password === '') {
            http_response_code(422);
            return ['success' => false, 'error' => 'First name, last name, email, payroll/admission number, and password are required.'];
        }

        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Please enter a valid email address.'];
        }

        if (strlen($password) < 6) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Password must be at least 6 characters long.'];
        }

        if (!in_array($role, $validRoles, true)) {
            $role = 'LECTURER';
        }
        if ($role === 'STUDENT') {
            $staffType = 'Student';
            if ($designation === '') $designation = 'Student';
        } elseif (!in_array($staffType, $validTypes, true)) {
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

        // If student is assigned to a class, align department_id with the class's parent department
        $classChannelId = null;
        if ($classId !== null) {
            $classRow = Database::fetchOne("SELECT id, department_id, channel_id, name FROM academic_classes WHERE id = :cid AND is_archived = FALSE", ['cid' => $classId]);
            if ($classRow) {
                $departmentId = $classRow['department_id'];
                $classChannelId = $classRow['channel_id'];
                if ($role === 'STUDENT' && ($designation === '' || $designation === 'Student')) {
                    $designation = "Student — {$classRow['name']}";
                }
            } else {
                $classId = null;
            }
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
                    user_id, payroll_number, department_id, class_id, first_name, last_name,
                    designation, staff_type, phone, office_room, consultation_hours,
                    teaching_units, status, avatar_url, is_active
                ) VALUES (
                    :user_id, :payroll_number, :department_id, :class_id, :first_name, :last_name,
                    :designation, :staff_type, :phone, :office_room, :consultation_hours,
                    :teaching_units, 'Online', :avatar_url, TRUE
                ) RETURNING id
            ", [
                'user_id' => $userId,
                'payroll_number' => $payrollNumber,
                'department_id' => $departmentId ?: null,
                'class_id' => ($role === 'STUDENT') ? $classId : null,
                'first_name' => $firstName,
                'last_name' => $lastName,
                'designation' => $designation !== '' ? $designation : ($role === 'STUDENT' ? 'Student' : 'Faculty Member'),
                'staff_type' => $staffType,
                'phone' => $phone !== '' ? $phone : null,
                'office_room' => $officeRoom !== '' ? $officeRoom : null,
                'consultation_hours' => $consultationHours !== '' ? $consultationHours : null,
                'teaching_units' => $teachingUnits !== '' ? $teachingUnits : null,
                'avatar_url' => $avatarUrl
            ]);

            // Auto-enroll in Campus Broadcasts; Staff also join their Department Public channel; Students ONLY join their Class channel (never staff-only Dept channels!)
            if ($role === 'STUDENT') {
                $autoChannels = Database::fetchAll("
                    SELECT id FROM channels
                    WHERE is_archived = FALSE AND type = 'CAMPUS_BROADCAST'
                ");
                if ($classChannelId) {
                    $autoChannels[] = ['id' => $classChannelId];
                }
            } else {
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
            }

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

            // If onboarding a Tutor/Lecturer with assigned classes, enroll them as MODERATOR in each class channel
            $tutorClassIds = is_array($input['tutor_class_ids'] ?? null) ? $input['tutor_class_ids'] : [];
            if ($role !== 'STUDENT' && !empty($tutorClassIds)) {
                foreach ($tutorClassIds as $tcid) {
                    $tc = Database::fetchOne("SELECT channel_id FROM academic_classes WHERE id = :id", ['id' => trim((string)$tcid)]);
                    if (!empty($tc['channel_id'])) {
                        Database::execute("
                            INSERT INTO channel_members (channel_id, staff_id, role)
                            VALUES (:channel_id, :staff_id, 'MODERATOR')
                            ON CONFLICT (channel_id, staff_id) DO NOTHING
                        ", [
                            'channel_id' => $tc['channel_id'],
                            'staff_id' => $staffId
                        ]);
                    }
                }
            }

            // Also enroll in any explicitly selected channels / committees
            $extraChannelIds = is_array($input['channel_ids'] ?? null) ? $input['channel_ids'] : [];
            foreach ($extraChannelIds as $cid) {
                $cid = trim((string)$cid);
                if ($cid === '') continue;
                Database::execute("
                    INSERT INTO channel_members (channel_id, staff_id, role)
                    VALUES (:channel_id, :staff_id, 'MEMBER')
                    ON CONFLICT (channel_id, staff_id) DO NOTHING
                ", [
                    'channel_id' => $cid,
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

        $emailSent = false;
        if ($sendWelcomeEmail && $createdStaff) {
            $mailRes = MailService::sendWelcomeEmail($createdStaff, $password);
            $emailSent = !empty($mailRes['sent']);
        }

        return [
            'success' => true,
            'email_sent' => $emailSent,
            'message' => "{$firstName} {$lastName} ({$payrollNumber}) onboarded successfully" . ($emailSent ? " and welcome email dispatched to {$email}." : '.'),
            'staff' => $createdStaff
        ];
    }

    /**
     * POST /api/departments
     * Create a new academic department or student cohort department (with optional assigned tutors)
     */
    public function storeDepartment(array $params, array $input, array $currentStaff): array
    {
        self::ensurePresenceSchema();
        if (!in_array($currentStaff['user_role'] ?? '', ['SUPER_ADMIN', 'DEAN', 'REGISTRAR'], true)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only Deans, Academic Registrars, or SuperAdmins can create departments.'];
        }

        $name = trim((string)($input['name'] ?? ''));
        $code = strtoupper(trim((string)($input['code'] ?? '')));
        $description = trim((string)($input['description'] ?? ''));
        $deptType = strtoupper(trim((string)($input['department_type'] ?? 'STAFF')));
        if (!in_array($deptType, ['STAFF', 'STUDENT_COHORT'], true)) {
            $deptType = 'STAFF';
        }
        $createChannel = !isset($input['create_channel']) || (bool)$input['create_channel'];
        $tutorIds = is_array($input['tutor_ids'] ?? null) ? $input['tutor_ids'] : [];

        if ($name === '' || $code === '') {
            http_response_code(422);
            return ['success' => false, 'error' => 'Department name and short code (e.g. BUS, CS-Y2) are required.'];
        }

        $dup = Database::fetchOne("SELECT id FROM departments WHERE UPPER(code) = UPPER(:code)", ['code' => $code]);
        if ($dup) {
            http_response_code(409);
            return ['success' => false, 'error' => "Department code '{$code}' already exists."];
        }

        $deptId = Database::insertAndReturnId("
            INSERT INTO departments (name, code, description, department_type)
            VALUES (:name, :code, :description, :dept_type)
            RETURNING id
        ", [
            'name' => $name,
            'code' => $code,
            'description' => $description !== '' ? $description : null,
            'dept_type' => $deptType
        ]);

        if ($createChannel) {
            $chanCode = strtolower(preg_replace('/[^a-zA-Z0-9]+/', '-', $name));
            $chanCode = trim($chanCode, '-');
            $existingChan = Database::fetchOne("SELECT id FROM channels WHERE code = :c", ['c' => $chanCode]);
            if ($existingChan) {
                $chanCode .= '-' . strtolower($code);
            }
            $chanName = ($deptType === 'STUDENT_COHORT') ? $name : "{$name} Faculty";
            $defaultDesc = ($deptType === 'STUDENT_COHORT')
                ? "Student cohort & tutor discussion channel for {$name}"
                : "Official departmental channel for {$name}";

            $chanId = Database::insertAndReturnId("
                INSERT INTO channels (name, code, description, department_id, type, created_by)
                VALUES (:name, :code, :desc, :dept_id, 'DEPT_PUBLIC', :created_by)
                RETURNING id
            ", [
                'name' => $chanName,
                'code' => $chanCode,
                'desc' => $description !== '' ? $description : $defaultDesc,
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

            // Enroll any assigned tutors/lecturers as MODERATORs in this student department's channel
            foreach ($tutorIds as $tid) {
                $tid = trim((string)$tid);
                if ($tid === '' || $tid === $currentStaff['id']) continue;
                Database::execute("
                    INSERT INTO channel_members (channel_id, staff_id, role)
                    VALUES (:cid, :sid, 'MODERATOR')
                    ON CONFLICT (channel_id, staff_id) DO NOTHING
                ", [
                    'cid' => $chanId,
                    'sid' => $tid
                ]);
            }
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

        $firstName = isset($input['first_name']) && trim((string)$input['first_name']) !== '' ? trim((string)$input['first_name']) : $existing['first_name'];
        $lastName = isset($input['last_name']) && trim((string)$input['last_name']) !== '' ? trim((string)$input['last_name']) : $existing['last_name'];
        $designation = isset($input['designation']) ? trim((string)$input['designation']) : $existing['designation'];
        $staffType = isset($input['staff_type']) && in_array($input['staff_type'], ['Teaching', 'Non-Teaching', 'Adjunct', 'Student'], true) ? $input['staff_type'] : $existing['staff_type'];
        $phone = array_key_exists('phone', $input) ? (trim((string)$input['phone']) ?: null) : $existing['phone'];
        $officeRoom = array_key_exists('office_room', $input) ? (trim((string)$input['office_room']) ?: null) : $existing['office_room'];
        $departmentId = array_key_exists('department_id', $input) ? ($input['department_id'] ?: null) : $existing['department_id'];
        $classId = array_key_exists('class_id', $input) ? ($input['class_id'] ?: null) : ($existing['class_id'] ?? null);
        $isActive = array_key_exists('is_active', $input) ? (bool)$input['is_active'] : (bool)$existing['is_active'];

        Database::execute("
            UPDATE staff_profiles
            SET first_name = :first_name,
                last_name = :last_name,
                designation = :designation,
                staff_type = :staff_type,
                phone = :phone,
                office_room = :office_room,
                department_id = :department_id,
                class_id = :class_id,
                is_active = :is_active
            WHERE id = :id
        ", [
            'first_name' => $firstName,
            'last_name' => $lastName,
            'designation' => $designation,
            'staff_type' => $staffType,
            'phone' => $phone,
            'office_room' => $officeRoom,
            'department_id' => $departmentId,
            'class_id' => $classId,
            'is_active' => $isActive ? 'TRUE' : 'FALSE',
            'id' => $targetStaffId
        ]);

        // If student moved to a new class, enroll them in that class's channel
        if ($classId && $classId !== ($existing['class_id'] ?? null)) {
            $newClass = Database::fetchOne("SELECT channel_id FROM academic_classes WHERE id = :cid", ['cid' => $classId]);
            if (!empty($newClass['channel_id'])) {
                Database::execute("
                    INSERT INTO channel_members (channel_id, staff_id, role)
                    VALUES (:cid, :sid, 'MEMBER')
                    ON CONFLICT (channel_id, staff_id) DO NOTHING
                ", ['cid' => $newClass['channel_id'], 'sid' => $targetStaffId]);
            }
        }

        if (!empty($input['role'])) {
            $role = strtoupper(trim((string)$input['role']));
            $validRoles = ['SUPER_ADMIN', 'DEAN', 'HOD', 'LECTURER', 'REGISTRAR', 'SECURITY_DESK', 'STUDENT'];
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

    /**
     * POST /api/staff/me/avatar
     * Upload a real profile headshot (base64 image, max 5 MB)
     */
    public function uploadAvatar(array $params, array $input, array $currentStaff): array
    {
        $staffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');
        $base64 = trim((string)($input['base64_data'] ?? ''));
        $fileName = basename((string)($input['file_name'] ?? 'avatar.jpg'));
        $mimeType = strtolower(trim((string)($input['mime_type'] ?? '')));

        if ($base64 === '') {
            http_response_code(422);
            return ['success' => false, 'error' => 'Image data is required.'];
        }

        // Strip data URI prefix if sent directly
        if (str_contains($base64, ',')) {
            $parts = explode(',', $base64, 2);
            $base64 = $parts[1];
        }

        $ext = strtolower(pathinfo($fileName, PATHINFO_EXTENSION));
        if (!in_array($ext, ['png', 'jpg', 'jpeg', 'webp'], true)) {
            $mimeToExt = [
                'image/jpeg' => 'jpg',
                'image/jpg' => 'jpg',
                'image/png' => 'png',
                'image/webp' => 'webp',
            ];
            $ext = $mimeToExt[$mimeType] ?? '';
        }
        if ($ext === '') {
            http_response_code(422);
            return ['success' => false, 'error' => 'Only PNG, JPG, JPEG, or WEBP photos are allowed.'];
        }

        $raw = base64_decode($base64, true);
        if ($raw === false || strlen($raw) === 0) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Invalid image data.'];
        }
        if (strlen($raw) > 5 * 1024 * 1024) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Profile photo must be 5 MB or smaller.'];
        }

        $appConfig = require __DIR__ . '/../../config/app.php';
        $avatarDir = rtrim($appConfig['upload_dir'], '/\\') . '/avatars';
        if (!is_dir($avatarDir) && !@mkdir($avatarDir, 0755, true) && !is_dir($avatarDir)) {
            http_response_code(500);
            return ['success' => false, 'error' => 'Could not prepare avatar storage directory on server.'];
        }

        $uniqueName = 'avatar_' . substr(preg_replace('/[^a-zA-Z0-9]/', '', $staffId), 0, 12) . '_' . time() . '.' . $ext;
        $targetPath = $avatarDir . '/' . $uniqueName;
        if (@file_put_contents($targetPath, $raw) === false) {
            http_response_code(500);
            return ['success' => false, 'error' => 'Failed to save profile photo to server storage.'];
        }

        // Serve via /api/avatars/{filename} so it works reliably behind cPanel/LiteSpeed SPA routing
        $avatarUrl = '/api/avatars/' . $uniqueName;

        Database::execute("UPDATE staff_profiles SET avatar_url = :url WHERE id = :id", [
            'url' => $avatarUrl,
            'id' => $staffId
        ]);

        return [
            'success' => true,
            'avatar_url' => $avatarUrl,
            'message' => 'Profile photo updated.'
        ];
    }

    /**
     * GET /api/avatars/{filename}
     * Serves uploaded profile photos cleanly with caching headers
     */
    public function serveAvatar(array $params): void
    {
        $filename = basename((string)($params['filename'] ?? ''));
        if ($filename === '' || !preg_match('/^[a-zA-Z0-9_.-]+\.(png|jpe?g|webp)$/i', $filename)) {
            http_response_code(404);
            header('Content-Type: application/json');
            echo json_encode(['success' => false, 'error' => 'Avatar not found']);
            exit;
        }

        $appConfig = require __DIR__ . '/../../config/app.php';
        $candidates = [
            rtrim($appConfig['upload_dir'], '/\\') . '/avatars/' . $filename,
            __DIR__ . '/../../../uploads/avatars/' . $filename,
            __DIR__ . '/../../public/uploads/avatars/' . $filename,
        ];

        $filePath = null;
        foreach ($candidates as $cand) {
            if (is_file($cand) && is_readable($cand)) {
                $filePath = $cand;
                break;
            }
        }

        if ($filePath === null) {
            http_response_code(404);
            header('Content-Type: application/json');
            echo json_encode(['success' => false, 'error' => 'Avatar file not found']);
            exit;
        }

        $ext = strtolower(pathinfo($filePath, PATHINFO_EXTENSION));
        $mimeMap = [
            'jpg' => 'image/jpeg',
            'jpeg' => 'image/jpeg',
            'png' => 'image/png',
            'webp' => 'image/webp',
        ];

        header('Content-Type: ' . ($mimeMap[$ext] ?? 'application/octet-stream'));
        header('Content-Length: ' . filesize($filePath));
        header('Cache-Control: public, max-age=31536000, immutable');
        readfile($filePath);
        exit;
    }

    /**
     * POST /api/staff/heartbeat
     * Auto-presence heartbeat: records last_seen_at and marks Offline users back Online
     */
    public function heartbeat(array $params, array $input, array $currentStaff): array
    {
        self::ensurePresenceSchema();
        $staffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');
        $away = !empty($input['away']);

        Database::execute("UPDATE staff_profiles SET last_seen_at = NOW() WHERE id = :id", ['id' => $staffId]);

        $currentStatus = (string)($currentStaff['status'] ?? 'Online');
        if (!$away && $currentStatus === 'Offline') {
            Database::execute("UPDATE staff_profiles SET status = 'Online' WHERE id = :id", ['id' => $staffId]);
            EventBroadcaster::broadcastStatusChange($staffId, 'Online');
            $currentStatus = 'Online';
        } elseif ($away && $currentStatus === 'Online') {
            Database::execute("UPDATE staff_profiles SET status = 'Offline' WHERE id = :id", ['id' => $staffId]);
            EventBroadcaster::broadcastStatusChange($staffId, 'Offline');
            $currentStatus = 'Offline';
        }

        return ['success' => true, 'status' => $currentStatus];
    }

    /**
     * POST /api/staff/bulk-import
     * Bulk onboard staff from parsed CSV rows
     */
    public function bulkImport(array $params, array $input, array $currentStaff): array
    {
        if (!AuthMiddleware::canPostOfficialMemo($currentStaff)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only Deans, HODs, Registrars, or SuperAdmins can bulk-import staff.'];
        }

        $rows = is_array($input['rows'] ?? null) ? $input['rows'] : [];
        if (empty($rows)) {
            http_response_code(422);
            return ['success' => false, 'error' => 'No staff rows provided for import.'];
        }
        if (count($rows) > 200) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Please import at most 200 staff rows at a time.'];
        }

        $deptRows = Database::fetchAll("SELECT id, UPPER(code) as code FROM departments");
        $deptMap = [];
        foreach ($deptRows as $d) {
            $deptMap[$d['code']] = $d['id'];
        }
        $classRows = Database::fetchAll("SELECT id, UPPER(code) as code FROM academic_classes WHERE is_archived = FALSE");
        $classMap = [];
        foreach ($classRows as $cl) {
            $classMap[$cl['code']] = $cl['id'];
        }

        $created = 0;
        $skipped = 0;
        $errors = [];

        foreach ($rows as $idx => $row) {
            $rowNum = $idx + 1;
            $deptCode = strtoupper(trim((string)($row['department_code'] ?? '')));
            $classCode = strtoupper(trim((string)($row['class_code'] ?? '')));
            $rowInput = [
                'first_name' => $row['first_name'] ?? '',
                'last_name' => $row['last_name'] ?? '',
                'email' => $row['email'] ?? '',
                'payroll_number' => $row['payroll_number'] ?? '',
                'password' => !empty($row['password']) ? $row['password'] : 'Campus@2026',
                'role' => $row['role'] ?? 'LECTURER',
                'department_id' => $deptMap[$deptCode] ?? ($currentStaff['department_id'] ?? null),
                'class_id' => $classMap[$classCode] ?? null,
                'designation' => $row['designation'] ?? 'Lecturer',
                'staff_type' => $row['staff_type'] ?? 'Teaching',
                'phone' => $row['phone'] ?? '',
                'office_room' => $row['office_room'] ?? ''
            ];

            $res = $this->storeStaff([], $rowInput, $currentStaff);
            if (!empty($res['success'])) {
                $created++;
            } else {
                $skipped++;
                $errors[] = "Row {$rowNum} (" . ($row['payroll_number'] ?? $row['email'] ?? '?') . "): " . ($res['error'] ?? 'Invalid row');
            }
        }

        http_response_code(200);
        return [
            'success' => true,
            'created_count' => $created,
            'skipped_count' => $skipped,
            'errors' => array_slice($errors, 0, 20),
            'message' => "Imported {$created} staff account(s)" . ($skipped > 0 ? " ({$skipped} skipped)." : '.')
        ];
    }

    /**
     * PUT /api/departments/{id}
     * Edit department details & assign HOD
     */
    public function updateDepartment(array $params, array $input, array $currentStaff): array
    {
        if (!in_array($currentStaff['user_role'] ?? '', ['SUPER_ADMIN', 'DEAN', 'REGISTRAR'], true)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only Deans, Academic Registrars, or SuperAdmins can edit departments.'];
        }

        $deptId = $params['id'];
        $existing = Database::fetchOne("SELECT * FROM departments WHERE id = :id", ['id' => $deptId]);
        if (!$existing) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Department not found.'];
        }

        $name = isset($input['name']) && trim((string)$input['name']) !== '' ? trim((string)$input['name']) : $existing['name'];
        $code = isset($input['code']) && trim((string)$input['code']) !== '' ? strtoupper(trim((string)$input['code'])) : $existing['code'];
        $description = array_key_exists('description', $input) ? (trim((string)$input['description']) ?: null) : $existing['description'];
        $deptType = isset($input['department_type']) && in_array(strtoupper((string)$input['department_type']), ['STAFF', 'STUDENT_COHORT'], true)
            ? strtoupper((string)$input['department_type'])
            : ($existing['department_type'] ?? 'STAFF');
        $hodId = array_key_exists('hod_id', $input) ? ($input['hod_id'] ?: null) : $existing['hod_id'];

        $dup = Database::fetchOne("SELECT id FROM departments WHERE UPPER(code) = UPPER(:code) AND id <> :id", [
            'code' => $code,
            'id' => $deptId
        ]);
        if ($dup) {
            http_response_code(409);
            return ['success' => false, 'error' => "Department code '{$code}' is already in use."];
        }

        Database::execute("
            UPDATE departments
            SET name = :name, code = :code, description = :description, department_type = :dept_type, hod_id = :hod_id
            WHERE id = :id
        ", [
            'name' => $name,
            'code' => $code,
            'description' => $description,
            'dept_type' => $deptType,
            'hod_id' => $hodId,
            'id' => $deptId
        ]);

        return ['success' => true, 'message' => "Department '{$name}' updated successfully."];
    }

    /**
     * DELETE /api/departments/{id}
     * Delete a department if it has no assigned staff
     */
    public function deleteDepartment(array $params, array $input, array $currentStaff): array
    {
        if (!in_array($currentStaff['user_role'] ?? '', ['SUPER_ADMIN', 'DEAN', 'REGISTRAR'], true)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only Deans, Academic Registrars, or SuperAdmins can delete departments.'];
        }

        $deptId = $params['id'];
        $staffCount = (int)(Database::fetchOne("SELECT COUNT(*) as cnt FROM staff_profiles WHERE department_id = :id AND is_active = TRUE", ['id' => $deptId])['cnt'] ?? 0);
        if ($staffCount > 0) {
            http_response_code(422);
            return ['success' => false, 'error' => "Cannot delete department while {$staffCount} active staff member(s) are assigned to it. Reassign them first."];
        }

        Database::execute("UPDATE staff_profiles SET department_id = NULL WHERE department_id = :id", ['id' => $deptId]);
        Database::execute("UPDATE channels SET department_id = NULL WHERE department_id = :id", ['id' => $deptId]);
        Database::execute("DELETE FROM departments WHERE id = :id", ['id' => $deptId]);

        return ['success' => true, 'message' => 'Department deleted successfully.'];
    }

    /**
     * GET /api/classes
     * List all active student classes/cohorts grouped under their parent departments
     */
    public function classes(array $params, array $input, array $currentStaff): array
    {
        self::ensurePresenceSchema();
        $deptId = $_GET['department_id'] ?? null;
        $where = "ac.is_archived = FALSE";
        $queryParams = [];
        if (!empty($deptId)) {
            $where .= " AND ac.department_id = :dept_id";
            $queryParams['dept_id'] = $deptId;
        }

        $classes = Database::fetchAll("
            SELECT
                ac.*,
                d.name as department_name,
                d.code as department_code,
                (SELECT COUNT(*) FROM staff_profiles sp JOIN users u ON u.id = sp.user_id WHERE sp.class_id = ac.id AND sp.is_active = TRUE AND u.role = 'STUDENT') as student_count,
                (SELECT COUNT(*) FROM channel_members cm JOIN staff_profiles sp ON sp.id = cm.staff_id JOIN users u ON u.id = sp.user_id WHERE cm.channel_id = ac.channel_id AND u.role <> 'STUDENT') as tutor_count
            FROM academic_classes ac
            JOIN departments d ON d.id = ac.department_id
            WHERE {$where}
            ORDER BY d.code ASC, ac.name ASC
        ", $queryParams);

        foreach ($classes as &$cl) {
            $cl['student_count'] = (int)($cl['student_count'] ?? 0);
            $cl['tutor_count'] = (int)($cl['tutor_count'] ?? 0);
        }

        return ['success' => true, 'classes' => $classes];
    }

    /**
     * POST /api/classes
     * Create a new Student Class inside a parent Department, auto-create its STUDENT_CLASS channel, and assign tutors
     */
    public function storeClass(array $params, array $input, array $currentStaff): array
    {
        self::ensurePresenceSchema();
        if (!AuthMiddleware::canPostOfficialMemo($currentStaff)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only Deans, HODs, Registrars, or SuperAdmins can create student classes.'];
        }

        $departmentId = trim((string)($input['department_id'] ?? ''));
        $name = trim((string)($input['name'] ?? ''));
        $code = strtoupper(trim((string)($input['code'] ?? '')));
        $academicYear = trim((string)($input['academic_year'] ?? date('Y') . '/' . (date('Y') + 1)));
        $tutorIds = is_array($input['tutor_ids'] ?? null) ? $input['tutor_ids'] : [];

        if ($departmentId === '' || $name === '' || $code === '') {
            http_response_code(422);
            return ['success' => false, 'error' => 'Parent department, class name, and short code (e.g. CS-Y2) are required.'];
        }

        $dept = Database::fetchOne("SELECT id, name, code FROM departments WHERE id = :id", ['id' => $departmentId]);
        if (!$dept) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Parent department not found.'];
        }

        $dup = Database::fetchOne("SELECT id FROM academic_classes WHERE UPPER(code) = UPPER(:code)", ['code' => $code]);
        if ($dup) {
            http_response_code(409);
            return ['success' => false, 'error' => "Class code '{$code}' already exists."];
        }

        $pdo = Database::getConnection();
        $pdo->beginTransaction();
        try {
            // Create dedicated STUDENT_CLASS channel for this class
            $chanCode = strtolower(preg_replace('/[^a-zA-Z0-9]+/', '-', $code . '-' . $name));
            $chanCode = trim(substr($chanCode, 0, 70), '-');
            $existingChan = Database::fetchOne("SELECT id FROM channels WHERE code = :c", ['c' => $chanCode]);
            if ($existingChan) {
                $chanCode .= '-' . substr(bin2hex(random_bytes(2)), 0, 4);
            }

            $channelId = Database::insertAndReturnId("
                INSERT INTO channels (name, code, description, department_id, type, created_by)
                VALUES (:name, :code, :desc, :dept_id, 'STUDENT_CLASS', :created_by)
                RETURNING id
            ", [
                'name' => "{$name} ({$code})",
                'code' => $chanCode,
                'desc' => "{$dept['name']} — Student Class ({$academicYear})",
                'dept_id' => $departmentId,
                'created_by' => $currentStaff['id']
            ]);

            $classId = Database::insertAndReturnId("
                INSERT INTO academic_classes (department_id, name, code, academic_year, channel_id, created_by)
                VALUES (:dept_id, :name, :code, :ay, :cid, :created_by)
                RETURNING id
            ", [
                'dept_id' => $departmentId,
                'name' => $name,
                'code' => $code,
                'ay' => $academicYear !== '' ? $academicYear : null,
                'cid' => $channelId,
                'created_by' => $currentStaff['id']
            ]);

            // Creator is ADMIN of the class channel
            Database::execute("
                INSERT INTO channel_members (channel_id, staff_id, role)
                VALUES (:cid, :sid, 'ADMIN')
                ON CONFLICT (channel_id, staff_id) DO NOTHING
            ", ['cid' => $channelId, 'sid' => $currentStaff['id']]);

            // Assigned Tutors/Lecturers join as MODERATORs
            foreach ($tutorIds as $tid) {
                $tid = trim((string)$tid);
                if ($tid === '' || $tid === $currentStaff['id']) continue;
                Database::execute("
                    INSERT INTO channel_members (channel_id, staff_id, role)
                    VALUES (:cid, :sid, 'MODERATOR')
                    ON CONFLICT (channel_id, staff_id) DO NOTHING
                ", ['cid' => $channelId, 'sid' => $tid]);
            }

            $pdo->commit();
        } catch (Throwable $e) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $e;
        }

        $created = Database::fetchOne("
            SELECT ac.*, d.name as department_name, d.code as department_code
            FROM academic_classes ac
            JOIN departments d ON d.id = ac.department_id
            WHERE ac.id = :id
        ", ['id' => $classId]);

        EventBroadcaster::dispatch('channel.members_updated', [
            'channel_id' => $channelId,
            'action' => 'class_created'
        ]);

        return [
            'success' => true,
            'message' => "Class '{$name}' ({$code}) created under {$dept['name']}.",
            'class' => $created
        ];
    }

    /**
     * PUT /api/classes/{id}
     * Rename/edit a class or move academic year
     */
    public function updateClass(array $params, array $input, array $currentStaff): array
    {
        self::ensurePresenceSchema();
        if (!AuthMiddleware::canPostOfficialMemo($currentStaff)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only Deans, HODs, Registrars, or SuperAdmins can edit classes.'];
        }

        $classId = $params['id'];
        $existing = Database::fetchOne("SELECT * FROM academic_classes WHERE id = :id", ['id' => $classId]);
        if (!$existing) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Class not found.'];
        }

        $name = isset($input['name']) && trim((string)$input['name']) !== '' ? trim((string)$input['name']) : $existing['name'];
        $code = isset($input['code']) && trim((string)$input['code']) !== '' ? strtoupper(trim((string)$input['code'])) : $existing['code'];
        $academicYear = array_key_exists('academic_year', $input) ? (trim((string)$input['academic_year']) ?: null) : $existing['academic_year'];
        $departmentId = !empty($input['department_id']) ? trim((string)$input['department_id']) : $existing['department_id'];

        Database::execute("
            UPDATE academic_classes
            SET name = :name, code = :code, academic_year = :ay, department_id = :dept_id
            WHERE id = :id
        ", [
            'name' => $name,
            'code' => $code,
            'ay' => $academicYear,
            'dept_id' => $departmentId,
            'id' => $classId
        ]);

        if (!empty($existing['channel_id'])) {
            Database::execute("UPDATE channels SET name = :cname, department_id = :dept_id WHERE id = :cid", [
                'cname' => "{$name} ({$code})",
                'dept_id' => $departmentId,
                'cid' => $existing['channel_id']
            ]);
        }

        return ['success' => true, 'message' => "Class '{$name}' updated successfully."];
    }

    /**
     * DELETE /api/classes/{id}
     * Archive a class and its class channel cleanly
     */
    public function deleteClass(array $params, array $input, array $currentStaff): array
    {
        self::ensurePresenceSchema();
        if (!in_array($currentStaff['user_role'] ?? '', ['SUPER_ADMIN', 'DEAN', 'REGISTRAR'], true)) {
            http_response_code(403);
            return ['success' => false, 'error' => 'Only Deans, Registrars, or SuperAdmins can archive classes.'];
        }

        $classId = $params['id'];
        $existing = Database::fetchOne("SELECT * FROM academic_classes WHERE id = :id", ['id' => $classId]);
        if (!$existing) {
            http_response_code(404);
            return ['success' => false, 'error' => 'Class not found.'];
        }

        Database::execute("UPDATE academic_classes SET is_archived = TRUE WHERE id = :id", ['id' => $classId]);
        if (!empty($existing['channel_id'])) {
            Database::execute("UPDATE channels SET is_archived = TRUE WHERE id = :cid", ['cid' => $existing['channel_id']]);
        }

        return ['success' => true, 'message' => "Class '{$existing['name']}' has been archived."];
    }
}
