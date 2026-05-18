<?php

$csv = static fn (string $key, string $default): array => array_values(array_filter(array_map(
    'trim',
    explode(',', env($key, $default))
)));

return [
    'paths' => $csv('CORS_PATHS', 'api/*,sanctum/csrf-cookie'),

    'allowed_methods' => $csv('CORS_ALLOWED_METHODS', 'GET,POST,PATCH,OPTIONS'),

    'allowed_origins' => $csv('CORS_ALLOWED_ORIGINS', 'http://localhost:5173'),

    'allowed_origins_patterns' => [],

    'allowed_headers' => $csv('CORS_ALLOWED_HEADERS', 'Accept,Content-Type,X-XSRF-TOKEN,X-Requested-With'),

    'exposed_headers' => [],

    'max_age' => 0,

    'supports_credentials' => filter_var(env('CORS_SUPPORTS_CREDENTIALS', true), FILTER_VALIDATE_BOOL),
];
