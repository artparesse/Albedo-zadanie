<?php

$host = getenv('DB_HOST') ?: 'postgres';
$port = getenv('DB_PORT') ?: '5432';
$user = getenv('DB_USERNAME') ?: 'booking_user';
$password = getenv('DB_PASSWORD') ?: '';
$database = getenv('DB_TEST_DATABASE') ?: 'booking_app_testing';

$pdo = new PDO("pgsql:host={$host};port={$port};dbname=postgres", $user, $password);
$exists = $pdo
    ->query('SELECT 1 FROM pg_database WHERE datname = '.$pdo->quote($database))
    ->fetchColumn();

if (! $exists) {
    $quotedDatabase = str_replace('"', '""', $database);
    $pdo->exec("CREATE DATABASE \"{$quotedDatabase}\"");
}
