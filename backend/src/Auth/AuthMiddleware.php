<?php
declare(strict_types=1);

namespace CampusConnect\Auth;

use CampusConnect\Database;
use Exception;

class AuthMiddleware
{
    private static ?array $currentStaff = null;
    private static ?array $currentUser = null;

    public static function authenticate(): array
    {
        $headers = function_exists('getallheaders') ? getallheaders() : [];
        $authHeader = $headers['Authorization']
            ?? $headers['authorization']
            ?? $_SERVER['HTTP_AUTHORIZATION']
            ?? $_SERVER['REDIRECT_HTTP_AUTHORIZATION']
            ?? '';

        if (!preg_match('/Bearer\s+(\S+)/i', $authHeader, $matches)) {
            // Also allow ?token= parameter for EventSource (SSE) connections
            $token = $_GET['token'] ?? null;
            if (!$token) {
                http_response_code(401);
                echo json_encode([
                    'success' => false,
                    'error' => 'Unauthorized: Missing or invalid Authorization Bearer token'
                ]);
                exit;
            }
        } else {
            $token = $matches[1];
        }

        $payload = JWT::verify($token);
        if (!$payload || !isset($payload['staff_id'])) {
            http_response_code(401);
            echo json_encode([
                'success' => false,
                'error' => 'Unauthorized: Invalid or expired token'
            ]);
            exit;
        }

        $staff = Database::fetchOne("
            SELECT 
                sp.*,
                u.email,
                u.role as user_role,
                d.name as department_name,
                d.code as department_code
            FROM staff_profiles sp
            JOIN users u ON u.id = sp.user_id
            LEFT JOIN departments d ON d.id = sp.department_id
            WHERE sp.id = :staff_id AND sp.is_active = TRUE
        ", ['staff_id' => $payload['staff_id']]);

        if (!$staff) {
            http_response_code(401);
            echo json_encode([
                'success' => false,
                'error' => 'Unauthorized: Staff profile inactive or not found'
            ]);
            exit;
        }

        self::$currentStaff = $staff;
        self::$currentUser = [
            'id' => $staff['user_id'],
            'email' => $staff['email'],
            'role' => $staff['user_role']
        ];

        return $staff;
    }

    public static function getCurrentStaff(): ?array
    {
        return self::$currentStaff;
    }

    public static function getCurrentUser(): ?array
    {
        return self::$currentUser;
    }

    public static function canPostOfficialMemo(array $staff): bool
    {
        $allowedRoles = ['SUPER_ADMIN', 'DEAN', 'HOD', 'REGISTRAR'];
        return in_array($staff['user_role'] ?? '', $allowedRoles, true);
    }

    public static function isSecurityDesk(array $staff): bool
    {
        return in_array($staff['user_role'] ?? '', ['SECURITY_DESK', 'SUPER_ADMIN'], true);
    }
}
