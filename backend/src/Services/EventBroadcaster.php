<?php
declare(strict_types=1);

namespace CampusConnect\Services;

use CampusConnect\Database;
use Exception;

class EventBroadcaster
{
    public static function dispatch(string $eventType, array $payload, ?string $recipientStaffId = null): int
    {
        $sql = "
            INSERT INTO system_events (event_type, payload, recipient_staff_id, created_at)
            VALUES (:event_type, :payload::jsonb, :recipient_staff_id, NOW())
            RETURNING id
        ";

        $stmt = Database::getConnection()->prepare($sql);
        $stmt->execute([
            'event_type' => $eventType,
            'payload' => json_encode($payload, JSON_UNESCAPED_UNICODE),
            'recipient_staff_id' => $recipientStaffId
        ]);

        return (int)$stmt->fetchColumn();
    }

    public static function broadcastMessage(array $messageData): int
    {
        $recipientId = $messageData['recipient_id'] ?? null;
        return self::dispatch('message.created', $messageData, $recipientId);
    }

    public static function broadcastReaction(array $reactionData): int
    {
        return self::dispatch('message.reaction', $reactionData);
    }

    public static function broadcastPinToggle(array $pinData): int
    {
        return self::dispatch('message.pinned', $pinData);
    }

    public static function broadcastStatusChange(string $staffId, string $status): int
    {
        return self::dispatch('staff.status_updated', [
            'staff_id' => $staffId,
            'status' => $status,
            'timestamp' => date('c')
        ]);
    }

    public static function broadcastGateAlert(array $gateAlert): int
    {
        return self::dispatch('gate.visitor_alert', $gateAlert, null);
    }

    public static function broadcastGateCheckout(array $gateAlert): int
    {
        return self::dispatch('gate.visitor_checkout', $gateAlert, null);
    }

    public static function getEventsSince(int $sinceId, ?string $staffId = null, int $limit = 50, ?array $currentStaff = null): array
    {
        $sql = "
            SELECT id, event_type, payload, recipient_staff_id, created_at
            FROM system_events
            WHERE id > :since_id
              AND (recipient_staff_id IS NULL OR recipient_staff_id = :staff_id)
            ORDER BY id ASC
            LIMIT :limit
        ";

        $stmt = Database::getConnection()->prepare($sql);
        $stmt->bindValue(':since_id', $sinceId, \PDO::PARAM_INT);
        $stmt->bindValue(':staff_id', $staffId, \PDO::PARAM_STR);
        $stmt->bindValue(':limit', $limit, \PDO::PARAM_INT);
        $stmt->execute();

        $rows = $stmt->fetchAll();

        // Load staff profile context if not provided so we can enforce strict per-user visibility
        if ($currentStaff === null && $staffId) {
            $currentStaff = Database::fetchOne("
                SELECT sp.*, u.role as user_role
                FROM staff_profiles sp
                JOIN users u ON u.id = sp.user_id
                WHERE sp.id = :id
            ", ['id' => $staffId]);
        }

        $isSecurityOrSuper = in_array($currentStaff['user_role'] ?? '', ['SECURITY_DESK', 'SUPER_ADMIN'], true);
        $channelAccessCache = [];
        $filtered = [];

        foreach ($rows as $row) {
            $eventType = $row['event_type'];
            $data = is_string($row['payload']) ? json_decode($row['payload'], true) : $row['payload'];
            if (!is_array($data)) {
                $data = [];
            }

            // 1. Strict gate visitor scoping: only host staff or Security Desk / SuperAdmin
            if ($eventType === 'gate.visitor_alert' || $eventType === 'gate.visitor_checkout') {
                if (!$isSecurityOrSuper && ($data['host_staff_id'] ?? '') !== $staffId) {
                    continue;
                }
            }

            // 2. Strict channel event scoping: only users with access to that channel
            $channelScopedEvents = ['message.created', 'message.pinned', 'message.updated', 'message.deleted', 'memo.acknowledged', 'typing.indicator'];
            if (in_array($eventType, $channelScopedEvents, true) && !empty($data['channel_id']) && $currentStaff) {
                $cid = (string)$data['channel_id'];
                if (!array_key_exists($cid, $channelAccessCache)) {
                    $channelAccessCache[$cid] = \CampusConnect\Controllers\ChannelController::canAccessChannel($cid, $currentStaff) !== null;
                }
                if (!$channelAccessCache[$cid]) {
                    continue;
                }
            }

            // Skip stale typing indicators (> 8 seconds old)
            if ($eventType === 'typing.indicator') {
                $createdTs = strtotime((string)$row['created_at']);
                if ($createdTs !== false && (time() - $createdTs) > 8) {
                    continue;
                }
            }

            $filtered[] = [
                'id' => (int)$row['id'],
                'event' => $eventType,
                'data' => $data,
                'recipient_staff_id' => $row['recipient_staff_id'],
                'created_at' => $row['created_at']
            ];
        }

        // Opportunistically prune old events (>24 hours) so polling stays fast forever
        if (random_int(1, 50) === 1) {
            try {
                Database::execute("DELETE FROM system_events WHERE created_at < NOW() - INTERVAL '24 hours'");
            } catch (\Throwable $e) {
                // non-critical cleanup
            }
        }

        return $filtered;
    }

    /**
     * Real-time Server-Sent Events (SSE) Stream
     * High performance, lightweight push connection.
     */
    public static function handleEventStream(?string $staffId): void
    {
        // Set proper SSE headers
        header('Content-Type: text/event-stream');
        header('Cache-Control: no-cache, no-transform');
        header('Connection: keep-alive');
        header('X-Accel-Buffering: no');
        header('Access-Control-Allow-Origin: *');

        // Prevent buffering
        if (function_exists('apache_setenv')) {
            @apache_setenv('no-gzip', '1');
        }
        @ini_set('zlib.output_compression', '0');
        @ini_set('implicit_flush', '1');
        while (ob_get_level() > 0) {
            ob_end_flush();
        }

        // Determine starting event ID
        $lastEventId = 0;
        if (isset($_SERVER['HTTP_LAST_EVENT_ID'])) {
            $lastEventId = (int)$_SERVER['HTTP_LAST_EVENT_ID'];
        } elseif (isset($_GET['last_id'])) {
            $lastEventId = (int)$_GET['last_id'];
        } else {
            // Default: start from current latest event
            $latest = Database::fetchOne("SELECT COALESCE(MAX(id), 0) as max_id FROM system_events");
            $lastEventId = (int)($latest['max_id'] ?? 0);
        }

        // Send initial connected acknowledgement and any immediate pending events, then close cleanly
        // so single-threaded development servers do not block subsequent requests.
        echo ": ping\n\n";
        echo "event: connected\n";
        echo "data: " . json_encode(['connected' => true, 'last_id' => $lastEventId, 'staff_id' => $staffId]) . "\n\n";

        $events = self::getEventsSince($lastEventId, $staffId, 25);
        if (!empty($events)) {
            foreach ($events as $event) {
                echo "id: {$event['id']}\n";
                echo "event: {$event['event']}\n";
                echo "data: " . json_encode($event['data'], JSON_UNESCAPED_UNICODE) . "\n\n";
            }
        }
        flush();
        return;
    }
}
