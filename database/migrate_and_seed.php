<?php
declare(strict_types=1);

$envLoaderFile = __DIR__ . '/../backend/config/env.php';
if (is_file($envLoaderFile)) {
    ($loadEnv = require $envLoaderFile)();
}

$dbHost = getenv('DB_HOST') ?: 'localhost';
$dbPort = getenv('DB_PORT') ?: '5432';
$dbUser = getenv('DB_USER') ?: 'postgres';
$dbPass = getenv('DB_PASS') ?: 'postgres';
$dbName = getenv('DB_NAME') ?: 'campus_connect';

echo "========================================================\n";
echo " CampusConnect: PostgreSQL Database Migration & Seeder\n";
echo "========================================================\n\n";

try {
    // 1. Try connecting directly to target database (works on cPanel shared hosting)
    try {
        $pdo = new PDO("pgsql:host={$dbHost};port={$dbPort};dbname={$dbName}", $dbUser, $dbPass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
        ]);
        echo "Connected directly to database '{$dbName}'.\n";
    } catch (PDOException $connectErr) {
        // Fallback: connect to default postgres DB to create database locally
        $rootPdo = new PDO("pgsql:host={$dbHost};port={$dbPort};dbname=postgres", $dbUser, $dbPass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
        ]);
        $stmt = $rootPdo->prepare("SELECT 1 FROM pg_database WHERE datname = :dbname");
        $stmt->execute(['dbname' => $dbName]);
        if (!$stmt->fetch()) {
            echo "Creating database '{$dbName}'...\n";
            $rootPdo->exec("CREATE DATABASE \"{$dbName}\";");
            echo "Database created successfully.\n";
        }
        $pdo = new PDO("pgsql:host={$dbHost};port={$dbPort};dbname={$dbName}", $dbUser, $dbPass, [
            PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION
        ]);
    }

    // 3. Run schema
    echo "Applying schema (database/schema.sql)...\n";
    $schemaSql = file_get_contents(__DIR__ . '/schema.sql');
    $pdo->exec($schemaSql);
    echo "Schema applied successfully.\n";

    // 4. Run seed
    echo "Seeding initial academic departments, faculty, channels & memos...\n";
    $seedSql = file_get_contents(__DIR__ . '/seed.sql');
    
    // Hash password 'campus123' properly with current PHP version
    $passwordHash = password_hash('campus123', PASSWORD_BCRYPT);
    $seedSql = str_replace(
        "'__PASSWORD_HASH__'",
        $pdo->quote($passwordHash),
        $seedSql
    );

    $pdo->exec($seedSql);
    echo "Seed data inserted successfully.\n\n";

    // 5. Verification checks
    $deptCount = $pdo->query("SELECT count(*) FROM departments")->fetchColumn();
    $staffCount = $pdo->query("SELECT count(*) FROM staff_profiles")->fetchColumn();
    $channelCount = $pdo->query("SELECT count(*) FROM channels")->fetchColumn();
    $messageCount = $pdo->query("SELECT count(*) FROM messages")->fetchColumn();
    $gateCount = $pdo->query("SELECT count(*) FROM gate_visitor_alerts")->fetchColumn();

    echo "--- Verification Summary ---\n";
    echo "Departments:    {$deptCount}\n";
    echo "Staff Profiles: {$staffCount}\n";
    echo "Channels:       {$channelCount}\n";
    echo "Messages:       {$messageCount}\n";
    echo "Gate Alerts:    {$gateCount}\n";
    echo "========================================================\n";
    echo "All database migrations completed with 100% success!\n";

} catch (Throwable $e) {
    echo "ERROR: Migration failed: " . $e->getMessage() . "\n";
    echo $e->getTraceAsString() . "\n";
    exit(1);
}
