<?php
declare(strict_types=1);

namespace CampusConnect\Controllers;

use CampusConnect\Database;
use CampusConnect\Services\WebPushService;

class PushController
{
    /**
     * GET /api/push/vapid-public-key
     */
    public function vapidPublicKey(): array
    {
        $vapid = WebPushService::getVapidKeys();
        return [
            'success' => true,
            'public_key' => $vapid['public_key']
        ];
    }

    /**
     * POST /api/push/subscribe
     * Saves or updates a staff member's browser/device Web Push subscription
     */
    public function subscribe(array $params, array $input, array $currentStaff): array
    {
        WebPushService::ensureTables();

        $endpoint = trim((string)($input['endpoint'] ?? ''));
        $p256dh = trim((string)($input['keys']['p256dh'] ?? $input['p256dh'] ?? ''));
        $auth = trim((string)($input['keys']['auth'] ?? $input['auth'] ?? ''));
        $userAgent = substr((string)($_SERVER['HTTP_USER_AGENT'] ?? ''), 0, 250);
        $staffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        if ($endpoint === '' || $p256dh === '' || $auth === '') {
            http_response_code(422);
            return ['success' => false, 'error' => 'Invalid push subscription payload (endpoint, p256dh, and auth are required).'];
        }

        Database::execute("
            INSERT INTO push_subscriptions (staff_id, endpoint, p256dh, auth, user_agent, updated_at)
            VALUES (:staff_id, :endpoint, :p256dh, :auth, :ua, NOW())
            ON CONFLICT (endpoint) DO UPDATE SET
                staff_id = EXCLUDED.staff_id,
                p256dh = EXCLUDED.p256dh,
                auth = EXCLUDED.auth,
                user_agent = EXCLUDED.user_agent,
                updated_at = NOW()
        ", [
            'staff_id' => $staffId,
            'endpoint' => $endpoint,
            'p256dh' => $p256dh,
            'auth' => $auth,
            'ua' => $userAgent
        ]);

        return [
            'success' => true,
            'message' => 'Push notifications enabled for this device.'
        ];
    }

    /**
     * POST /api/push/unsubscribe
     */
    public function unsubscribe(array $params, array $input, array $currentStaff): array
    {
        WebPushService::ensureTables();

        $endpoint = trim((string)($input['endpoint'] ?? ''));
        $staffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');

        if ($endpoint !== '') {
            Database::execute("
                DELETE FROM push_subscriptions
                WHERE endpoint = :endpoint AND staff_id = :staff_id
            ", [
                'endpoint' => $endpoint,
                'staff_id' => $staffId
            ]);
        }

        return ['success' => true, 'message' => 'Push subscription removed.'];
    }

    /**
     * POST /api/push/test
     * Sends a live background push test to all devices of the logged-in staff member
     */
    public function testPush(array $params, array $input, array $currentStaff): array
    {
        $staffId = (string)($currentStaff['id'] ?? $currentStaff['staff_id'] ?? '');
        $name = trim(($currentStaff['first_name'] ?? '') . ' ' . ($currentStaff['last_name'] ?? ''));

        $result = WebPushService::sendToStaffIds([$staffId], [
            'title' => 'CampusConnect Alerts Active',
            'body' => "Hi {$name}, you will now receive instant alerts even when CampusConnect is closed.",
            'tag' => 'campus-test-' . time(),
            'kind' => 'test',
            'urgent' => false,
            'url' => '/'
        ]);

        return [
            'success' => true,
            'delivery' => $result
        ];
    }
}
