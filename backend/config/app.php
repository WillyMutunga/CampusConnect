<?php
declare(strict_types=1);

($loadEnv = require __DIR__ . '/env.php')();

$rootUploads = __DIR__ . '/../../uploads';
$uploadDir = is_dir($rootUploads) ? $rootUploads : (__DIR__ . '/../public/uploads');

return [
    'name' => 'CampusConnect',
    'env' => getenv('APP_ENV') ?: 'development',
    'jwt_secret' => getenv('JWT_SECRET') ?: 'campus_connect_academic_jwt_secret_key_2026_x89!',
    'jwt_ttl' => 86400 * 7, // 7 days
    'upload_dir' => $uploadDir,
    'base_url' => getenv('APP_URL') ?: 'https://campusconnect.skysoftsystems.co.ke',
    'cors_allowed_origins' => [
        'https://campusconnect.skysoftsystems.co.ke',
        'http://campusconnect.skysoftsystems.co.ke',
        'http://localhost:5173',
        'http://localhost:3000',
        'http://127.0.0.1:5173',
        'http://127.0.0.1:3000',
        'http://127.0.0.1:8000',
        'http://localhost:8000',
    ]
];
