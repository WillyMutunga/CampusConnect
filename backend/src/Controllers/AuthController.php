<?php
declare(strict_types=1);

namespace CampusConnect\Controllers;

use CampusConnect\Database;
use CampusConnect\Auth\JWT;
use CampusConnect\Services\MailService;
use Throwable;

class AuthController
{
    private const MAX_FAILED_ATTEMPTS = 10;
    private const LOCKOUT_MINUTES = 15;

    private function ensureLoginAttemptsTable(): void
    {
        try {
            Database::getConnection()->exec("
                CREATE TABLE IF NOT EXISTS login_attempts (
                    id BIGSERIAL PRIMARY KEY,
                    identifier VARCHAR(255) NOT NULL,
                    ip_address VARCHAR(64) NOT NULL,
                    attempted_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
            ");
        } catch (Throwable $e) {
            // ignore if already exists
        }
    }

    private function getClientIp(): string
    {
        $forwarded = $_SERVER['HTTP_X_FORWARDED_FOR'] ?? '';
        if ($forwarded !== '') {
            return substr(trim(explode(',', $forwarded)[0]), 0, 64);
        }
        return substr((string)($_SERVER['REMOTE_ADDR'] ?? '0.0.0.0'), 0, 64);
    }

    /**
     * POST /api/auth/login
     * Accepts: { identifier: "PAY-1001" or email, password: "..." }
     */
    public function login(array $params, array $input): array
    {
        $identifier = trim((string)($input['identifier'] ?? $input['payroll_number'] ?? $input['email'] ?? ''));
        $password = (string)($input['password'] ?? '');

        if ($identifier === '' || $password === '') {
            http_response_code(422);
            return [
                'success' => false,
                'error' => 'Payroll number/email and password are required'
            ];
        }

        $this->ensureLoginAttemptsTable();
        $ip = $this->getClientIp();

        // Check brute-force rate limit
        $recentFails = Database::fetchOne("
            SELECT COUNT(*) as cnt
            FROM login_attempts
            WHERE ip_address = :ip
              AND attempted_at > NOW() - INTERVAL '" . self::LOCKOUT_MINUTES . " minutes'
        ", ['ip' => $ip]);

        if ((int)($recentFails['cnt'] ?? 0) >= self::MAX_FAILED_ATTEMPTS) {
            http_response_code(429);
            return [
                'success' => false,
                'error' => 'Too many failed sign-in attempts. Please wait 15 minutes and try again.'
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

        if (!$userStaff || !password_verify($password, $userStaff['password_hash'])) {
            Database::execute("
                INSERT INTO login_attempts (identifier, ip_address, attempted_at)
                VALUES (:identifier, :ip, NOW())
            ", [
                'identifier' => substr($identifier, 0, 250),
                'ip' => $ip
            ]);

            http_response_code(401);
            return [
                'success' => false,
                'error' => !$userStaff
                    ? 'Invalid payroll number/email or inactive staff record'
                    : 'Incorrect password provided'
            ];
        }

        // Clear rate limit records for this IP on successful login
        Database::execute("DELETE FROM login_attempts WHERE ip_address = :ip", ['ip' => $ip]);

        $tokenPayload = [
            'user_id' => $userStaff['user_id'],
            'staff_id' => $userStaff['staff_id'],
            'payroll_number' => $userStaff['payroll_number'],
            'role' => $userStaff['user_role']
        ];
        $token = JWT::generate($tokenPayload);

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
     * POST /api/auth/change-password
     * Allows any authenticated user to change their own password
     */
    public function changePassword(array $params, array $input, array $currentStaff): array
    {
        $currentPassword = (string)($input['current_password'] ?? '');
        $newPassword = (string)($input['new_password'] ?? '');

        if ($currentPassword === '' || strlen($newPassword) < 6) {
            http_response_code(422);
            return [
                'success' => false,
                'error' => 'Current password and a new password (at least 6 characters) are required.'
            ];
        }

        $user = Database::fetchOne("SELECT id, password_hash FROM users WHERE id = :id", [
            'id' => $currentStaff['user_id']
        ]);

        if (!$user || !password_verify($currentPassword, $user['password_hash'])) {
            http_response_code(401);
            return ['success' => false, 'error' => 'Current password is incorrect.'];
        }

        $newHash = password_hash($newPassword, PASSWORD_BCRYPT);
        Database::execute("UPDATE users SET password_hash = :hash WHERE id = :id", [
            'hash' => $newHash,
            'id' => $user['id']
        ]);

        return [
            'success' => true,
            'message' => 'Your password has been updated successfully.'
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
     * Controlled by SHOW_DEMO_LOGIN env var (defaults to true for evaluation)
     */
    public function demoAccounts(): array
    {
        $envLoader = __DIR__ . '/../../config/env.php';
        if (is_file($envLoader)) {
            ($load = require $envLoader)();
        }

        $showDemo = strtolower((string)(getenv('SHOW_DEMO_LOGIN') ?: 'true'));
        if ($showDemo === 'false' || $showDemo === '0') {
            return ['success' => true, 'accounts' => []];
        }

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
              AND sp.is_active = TRUE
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

    private function ensurePasswordResetsTable(): void
    {
        try {
            Database::getConnection()->exec("
                CREATE TABLE IF NOT EXISTS password_resets (
                    id BIGSERIAL PRIMARY KEY,
                    user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
                    reset_code VARCHAR(16) NOT NULL,
                    expires_at TIMESTAMPTZ NOT NULL,
                    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
                )
            ");
        } catch (Throwable $e) {
            // ignore
        }
    }

    /**
     * POST /api/auth/forgot-password
     * Generates a 6-digit password reset code and emails it via server mail()
     */
    public function forgotPassword(array $params, array $input): array
    {
        $identifier = trim((string)($input['identifier'] ?? ''));
        if ($identifier === '') {
            http_response_code(422);
            return ['success' => false, 'error' => 'Please enter your payroll number or email address.'];
        }

        $this->ensurePasswordResetsTable();

        $user = Database::fetchOne("
            SELECT u.id as user_id, u.email, sp.first_name, sp.payroll_number
            FROM users u
            JOIN staff_profiles sp ON sp.user_id = u.id
            WHERE (LOWER(sp.payroll_number) = LOWER(:id1) OR LOWER(u.email) = LOWER(:id2))
              AND sp.is_active = TRUE
        ", ['id1' => $identifier, 'id2' => $identifier]);

        if (!$user) {
            // Return generic success message to avoid account enumeration
            return [
                'success' => true,
                'message' => 'If an active account matches that payroll number or email, a 6-digit reset code has been emailed.'
            ];
        }

        $code = str_pad((string)random_int(0, 999999), 6, '0', STR_PAD_LEFT);
        Database::execute("DELETE FROM password_resets WHERE user_id = :uid", ['uid' => $user['user_id']]);
        Database::execute("
            INSERT INTO password_resets (user_id, reset_code, expires_at)
            VALUES (:uid, :code, NOW() + INTERVAL '15 minutes')
        ", [
            'uid' => $user['user_id'],
            'code' => $code
        ]);

        $subject = 'CampusConnect Password Reset Code';
        $safeName = htmlspecialchars((string)$user['first_name'], ENT_QUOTES, 'UTF-8');
        $html = "<div style=\"font-family:sans-serif;max-width:480px;margin:16px auto;padding:20px;border:1px solid #e2e8f0;border-radius:12px;\">"
            . "<h2 style=\"margin-top:0;color:#312e81;\">CampusConnect Password Reset</h2>"
            . "<p>Hello <strong>{$safeName}</strong>,</p>"
            . "<p>Your 6-digit password reset code is:</p>"
            . "<div style=\"font-size:24px;font-weight:bold;letter-spacing:4px;font-family:monospace;background:#f8fafc;padding:12px 16px;border-radius:8px;border:1px solid #cbd5e1;text-align:center;\">{$code}</div>"
            . "<p style=\"font-size:12px;color:#64748b;margin-top:16px;\">This code expires in 15 minutes. If you did not request this, you can safely ignore this email.</p>"
            . "</div>";
        $plain = "Hello {$user['first_name']},\n\nYour CampusConnect password reset code is: {$code}\nThis code expires in 15 minutes.\n";

        $mailRes = MailService::sendHtml($user['email'], $subject, $html, $plain);
        $sent = !empty($mailRes['sent']);

        return [
            'success' => true,
            'email_sent' => (bool)$sent,
            'message' => $sent
                ? "A 6-digit reset code has been sent to {$user['email']}. Check your inbox (and spam folder)."
                : "Reset code generated, but email delivery is not configured on this server. Please ask your Dean or System Admin to reset your password from the Directory."
        ];
    }

    /**
     * POST /api/auth/reset-password-confirm
     * Verifies 6-digit reset code and sets a new password
     */
    public function resetPasswordConfirm(array $params, array $input): array
    {
        $identifier = trim((string)($input['identifier'] ?? ''));
        $code = trim((string)($input['code'] ?? ''));
        $newPassword = (string)($input['new_password'] ?? '');

        if ($identifier === '' || $code === '' || strlen($newPassword) < 6) {
            http_response_code(422);
            return ['success' => false, 'error' => 'Identifier, 6-digit reset code, and a new password (6+ characters) are required.'];
        }

        $this->ensurePasswordResetsTable();

        $record = Database::fetchOne("
            SELECT pr.id, pr.user_id
            FROM password_resets pr
            JOIN users u ON u.id = pr.user_id
            JOIN staff_profiles sp ON sp.user_id = u.id
            WHERE (LOWER(sp.payroll_number) = LOWER(:id1) OR LOWER(u.email) = LOWER(:id2))
              AND pr.reset_code = :code
              AND pr.expires_at > NOW()
            ORDER BY pr.created_at DESC
            LIMIT 1
        ", [
            'id1' => $identifier,
            'id2' => $identifier,
            'code' => $code
        ]);

        if (!$record) {
            http_response_code(400);
            return ['success' => false, 'error' => 'Invalid or expired reset code. Please request a new code or contact your Admin.'];
        }

        Database::execute("UPDATE users SET password_hash = :hash WHERE id = :uid", [
            'hash' => password_hash($newPassword, PASSWORD_BCRYPT),
            'uid' => $record['user_id']
        ]);
        Database::execute("DELETE FROM password_resets WHERE user_id = :uid", ['uid' => $record['user_id']]);

        return [
            'success' => true,
            'message' => 'Your password has been reset. You can now sign in with your new password.'
        ];
    }
}
