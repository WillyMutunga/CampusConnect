<?php
declare(strict_types=1);

// Keep API JSON strictly valid without inline HTML warnings
error_reporting(E_ALL);
ini_set('display_errors', '0');

// If running under PHP built-in web server and static file exists in document root, let PHP serve it
if (php_sapi_name() === 'cli-server') {
    $path = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);
    $fullPath = __DIR__ . $path;
    if ($path !== '/' && is_file($fullPath)) {
        return false;
    }
}

// Simple PSR-4 compatible autoloader for CampusConnect namespace
spl_autoload_register(function ($class) {
    $prefix = 'CampusConnect\\';
    $baseDir = __DIR__ . '/../src/';

    $len = strlen($prefix);
    if (strncmp($prefix, $class, $len) !== 0) {
        return;
    }

    $relativeClass = substr($class, $len);
    $file = $baseDir . str_replace('\\', '/', $relativeClass) . '.php';

    if (file_exists($file)) {
        require_once $file;
    }
});

use CampusConnect\Router;
use CampusConnect\Services\EventBroadcaster;
use CampusConnect\Auth\AuthMiddleware;
use CampusConnect\Controllers\AuthController;
use CampusConnect\Controllers\ChannelController;
use CampusConnect\Controllers\MessageController;
use CampusConnect\Controllers\DirectoryController;
use CampusConnect\Controllers\GateLogController;
use CampusConnect\Controllers\PushController;

$router = new Router();

// ============================================================================
// 1. AUTHENTICATION ROUTES
// ============================================================================
$router->post('/api/auth/login', [AuthController::class, 'login'], false);
$router->get('/api/auth/demo-accounts', [AuthController::class, 'demoAccounts'], false);
$router->post('/api/auth/forgot-password', [AuthController::class, 'forgotPassword'], false);
$router->post('/api/auth/reset-password-confirm', [AuthController::class, 'resetPasswordConfirm'], false);
$router->get('/api/auth/me', [AuthController::class, 'me'], true);
$router->post('/api/auth/change-password', [AuthController::class, 'changePassword'], true);

// ============================================================================
// 2. CHANNELS
// ============================================================================
$router->get('/api/channels', [ChannelController::class, 'index'], true);
$router->post('/api/channels', [ChannelController::class, 'store'], true);
$router->get('/api/channels/{id}', [ChannelController::class, 'show'], true);
$router->put('/api/channels/{id}', [ChannelController::class, 'update'], true);
$router->delete('/api/channels/{id}', [ChannelController::class, 'destroy'], true);
$router->post('/api/channels/{id}/join', [ChannelController::class, 'join'], true);
$router->post('/api/channels/{id}/leave', [ChannelController::class, 'leave'], true);
$router->post('/api/channels/{id}/members', [ChannelController::class, 'addMembers'], true);
$router->delete('/api/channels/{id}/members/{staffId}', [ChannelController::class, 'removeMember'], true);
$router->post('/api/channels/{id}/read', [ChannelController::class, 'markRead'], true);
$router->get('/api/channels/{id}/pinned', [ChannelController::class, 'pinned'], true);
$router->get('/api/channels/{id}/files', [ChannelController::class, 'files'], true);

// ============================================================================
// 3. MESSAGES & MEMOS
// ============================================================================
$router->get('/api/messages/search', [MessageController::class, 'search'], true);
$router->get('/api/channels/{id}/messages', [MessageController::class, 'index'], true);
$router->post('/api/channels/{id}/messages', [MessageController::class, 'store'], true);
$router->get('/api/direct-messages/{staffId}', [MessageController::class, 'directMessages'], true);
$router->post('/api/direct-messages/{staffId}', [MessageController::class, 'sendDirectMessage'], true);
$router->post('/api/direct-messages/{staffId}/read', [MessageController::class, 'markDirectMessagesRead'], true);
$router->put('/api/messages/{id}', [MessageController::class, 'update'], true);
$router->delete('/api/messages/{id}', [MessageController::class, 'destroy'], true);
$router->post('/api/messages/{id}/pin', [MessageController::class, 'togglePin'], true);
$router->post('/api/messages/{id}/reactions', [MessageController::class, 'toggleReaction'], true);
$router->post('/api/messages/{id}/acknowledge', [MessageController::class, 'acknowledge'], true);
$router->post('/api/messages/{id}/forward', [MessageController::class, 'forward'], true);
$router->post('/api/typing', [MessageController::class, 'typing'], true);
$router->get('/api/attachments/{id}', [MessageController::class, 'downloadAttachment'], false);

// ============================================================================
// 4. DIRECTORY & PRESENCE
// ============================================================================
$router->get('/api/staff', [DirectoryController::class, 'index'], true);
$router->post('/api/staff', [DirectoryController::class, 'storeStaff'], true);
$router->post('/api/staff/bulk-import', [DirectoryController::class, 'bulkImport'], true);
$router->post('/api/staff/heartbeat', [DirectoryController::class, 'heartbeat'], true);
$router->post('/api/staff/me/avatar', [DirectoryController::class, 'uploadAvatar'], true);
$router->get('/api/avatars/{filename}', [DirectoryController::class, 'serveAvatar'], false);
$router->get('/uploads/avatars/{filename}', [DirectoryController::class, 'serveAvatar'], false);
$router->put('/api/staff/me', [DirectoryController::class, 'updateMyProfile'], true);
$router->put('/api/staff/{id}', [DirectoryController::class, 'updateStaff'], true);
$router->post('/api/staff/{id}/reset-password', [DirectoryController::class, 'resetPassword'], true);
$router->get('/api/departments', [DirectoryController::class, 'departments'], true);
$router->post('/api/departments', [DirectoryController::class, 'storeDepartment'], true);
$router->put('/api/departments/{id}', [DirectoryController::class, 'updateDepartment'], true);
$router->delete('/api/departments/{id}', [DirectoryController::class, 'deleteDepartment'], true);
$router->get('/api/classes', [DirectoryController::class, 'classes'], true);
$router->post('/api/classes', [DirectoryController::class, 'storeClass'], true);
$router->put('/api/classes/{id}', [DirectoryController::class, 'updateClass'], true);
$router->delete('/api/classes/{id}', [DirectoryController::class, 'deleteClass'], true);
$router->post('/api/staff/status', [DirectoryController::class, 'updateStatus'], true);

// ============================================================================
// 5. CAMPUS GATE VISITOR ALERTS
// ============================================================================
$router->get('/api/gate-alerts', [GateLogController::class, 'index'], true);
$router->post('/api/gate-alerts', [GateLogController::class, 'store'], true);
$router->post('/api/gate-alerts/{id}/checkout', [GateLogController::class, 'checkout'], true);

// ============================================================================
// 5B. WEB PUSH NOTIFICATIONS (VAPID)
// ============================================================================
$router->get('/api/push/vapid-public-key', [PushController::class, 'vapidPublicKey'], true);
$router->post('/api/push/subscribe', [PushController::class, 'subscribe'], true);
$router->post('/api/push/unsubscribe', [PushController::class, 'unsubscribe'], true);
$router->post('/api/push/test', [PushController::class, 'testPush'], true);

// ============================================================================
// 6. REAL-TIME EVENT STREAM (Server-Sent Events / EventSource)
// ============================================================================
$router->get('/api/events/stream', function ($params, $input, $staff) {
    EventBroadcaster::handleEventStream($staff['id'] ?? null);
    exit;
}, true);

$router->get('/api/events/poll', function ($params, $input, $staff) {
    $sinceId = isset($_GET['since_id']) ? (int)$_GET['since_id'] : -1;
    $latest = \CampusConnect\Database::fetchOne("SELECT COALESCE(MAX(id), 0) as max_id FROM system_events");
    $latestId = (int)($latest['max_id'] ?? 0);

    if ($sinceId < 0) {
        return [
            'success' => true,
            'latest_id' => $latestId,
            'events' => []
        ];
    }
    $events = EventBroadcaster::getEventsSince($sinceId, $staff['id'] ?? null, 50, $staff);
    return [
        'success' => true,
        'latest_id' => $latestId,
        'events' => $events
    ];
}, true);

// ============================================================================
// 7. SYSTEM HEALTH CHECK
// ============================================================================
$router->get('/api/health', function () {
    return [
        'status' => 'operational',
        'system' => 'CampusConnect Academic Intranet Suite',
        'php_version' => PHP_VERSION,
        'server_time' => date('c')
    ];
}, false);

// Dispatch incoming request
$uri = parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH);

// If the request is not for /api or /uploads, attempt to serve SPA from frontend/dist
if (!str_starts_with($uri, '/api') && !str_starts_with($uri, '/uploads')) {
    $distDir = realpath(__DIR__ . '/../../frontend/dist');
    if ($distDir) {
        $filePath = realpath($distDir . $uri);
        if ($filePath && str_starts_with($filePath, $distDir) && is_file($filePath)) {
            $ext = pathinfo($filePath, PATHINFO_EXTENSION);
            $mimeMap = [
                'js' => 'application/javascript',
                'css' => 'text/css',
                'html' => 'text/html',
                'svg' => 'image/svg+xml',
                'png' => 'image/png',
                'jpg' => 'image/jpeg',
                'woff2' => 'font/woff2',
                'json' => 'application/json'
            ];
            header('Content-Type: ' . ($mimeMap[$ext] ?? 'text/plain'));
            readfile($filePath);
            exit;
        }

        // Fallback to index.html for SPA client-side routes
        $spaIndex = $distDir . '/index.html';
        if (is_file($spaIndex)) {
            header('Content-Type: text/html; charset=utf-8');
            readfile($spaIndex);
            exit;
        }
    }
}

$router->dispatch();
