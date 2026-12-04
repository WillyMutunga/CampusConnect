<?php
declare(strict_types=1);

namespace CampusConnect\Controllers;

use CampusConnect\Database;
use CampusConnect\Auth\JWT;
use Exception;

class AuthController
{
    /**
     * POST /api/auth/login
     * Accepts: { identifier: "PAY-1001" or email, password: "..." }
     */
    public function login(array $params, array $input): array
    {
        $identifier = trim($input['identifier'] ?? $input['payroll_number'] ?? $input['email'] ?? '');
        $password = trim($input['password'] ?? '');

        if (empty($identifier) || empty($password)) {
            http_response_code(422);
            return [
                'success' => false,
                'error' => 'Payroll number/email and password are required'
            ];
        }

        $userStaff = Database::fetchOne("
            SELECT 
                u.id as user_id,
                u.email,
                u.password_hash,
                u.role as user_role,
                sp.id,
                sp.id as staff_id,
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
                d.code as department_code
            FROM users u
            JOIN staff_profiles sp ON sp.user_id = u.id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE (LOWER(sp.payroll_number) = LOWER(:id1) OR LOWER(u.email) = LOWER(:id2))
              AND sp.is_active = TRUE
        ", ['id1' => $identifier, 'id2' => $identifier]);

        if (!$userStaff) {
            http_response_code(401);
            return [
                'success' => false,
                'error' => 'Invalid payroll number/email or inactive staff record'
            ];
        }

        // Verify password strictly using bcrypt hash
        if (!password_verify($password, $userStaff['password_hash'])) {
            http_response_code(401);
            return [
                'success' => false,
                'error' => 'Incorrect password provided'
            ];
        }

        // Generate JWT token
        $tokenPayload = [
            'user_id' => $userStaff['user_id'],
            'staff_id' => $userStaff['staff_id'],
            'payroll_number' => $userStaff['payroll_number'],
            'role' => $userStaff['user_role']
        ];
        $token = JWT::generate($tokenPayload);

        // Remove sensitive fields
        unset($userStaff['password_hash']);

        return [
            'success' => true,
            'token' => $token,
            'staff' => $userStaff,
            'permissions' => [
                'can_post_official_memo' => in_array($userStaff['user_role'], ['SUPER_ADMIN', 'DEAN', 'HOD', 'REGISTRAR'], true),
                'is_security_desk' => in_array($userStaff['user_role'], ['SECURITY_DESK', 'SUPER_ADMIN'], true),
                'role' => $userStaff['user_role']
            ]
        ];
    }

    /**
     * GET /api/auth/me
     */
    public function me(array $params, array $input, ?array $currentStaff): array
    {
        return [
            'success' => true,
            'staff' => $currentStaff,
            'permissions' => [
                'can_post_official_memo' => in_array($currentStaff['user_role'], ['SUPER_ADMIN', 'DEAN', 'HOD', 'REGISTRAR'], true),
                'is_security_desk' => in_array($currentStaff['user_role'], ['SECURITY_DESK', 'SUPER_ADMIN'], true),
                'role' => $currentStaff['user_role']
            ]
        ];
    }

    /**
     * GET /api/auth/demo-accounts
     * Preloaded personas for 1-click evaluation
     */
    public function demoAccounts(): array
    {
        $accounts = Database::fetchAll("
            SELECT 
                sp.id as staff_id,
                sp.payroll_number,
                sp.first_name,
                sp.last_name,
                sp.designation,
                sp.status,
                sp.avatar_url,
                u.email,
                u.role as user_role,
                d.name as department_name,
                d.code as department_code
            FROM staff_profiles sp
            JOIN users u ON u.id = sp.user_id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE sp.payroll_number IN ('PAY-1000', 'PAY-1001', 'PAY-1002', 'PAY-1003', 'PAY-1004', 'PAY-9001')
            ORDER BY 
                CASE u.role 
                    WHEN 'DEAN' THEN 1
                    WHEN 'REGISTRAR' THEN 2
                    WHEN 'HOD' THEN 3
                    WHEN 'LECTURER' THEN 4
                    WHEN 'SECURITY_DESK' THEN 5
                    ELSE 6
                END, sp.first_name ASC
        ");

        return [
            'success' => true,
            'accounts' => $accounts
        ];
    }
}
