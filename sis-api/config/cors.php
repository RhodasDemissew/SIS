<?php

$rawOrigins = (string) env('CORS_ALLOWED_ORIGINS', 'http://localhost:5173');
$allowedOrigins = array_values(array_filter(array_map(
    static fn (string $origin): string => trim($origin),
    explode(',', $rawOrigins)
)));

return [

    'paths' => ['api/*'],

    'allowed_methods' => ['*'],

    'allowed_origins' => $allowedOrigins,

    'allowed_origins_patterns' => [],

    'allowed_headers' => ['*'],

    'exposed_headers' => [],

    // The browser asks permission before each kind of request. Remembering the answer saves a round trip.
    'max_age' => 7200,

    'supports_credentials' => true,

];
