<?php

$list = static fn (string $value): array => array_values(array_filter(array_map(
    static fn (string $item): string => strtolower(trim($item)),
    explode(',', $value)
)));

return [
    // Who gets the admin role at sign-in, besides Moodle site administrators.
    // Write "ecamel:name" to list someone on one LMS only. A plain "name" counts on every LMS.
    'admin_usernames' => $list((string) env('SIS_ADMIN_USERNAMES', '')),
    'admin_emails' => $list((string) env('SIS_ADMIN_EMAILS', '')),
    'admin_moodle_role_shortnames' => $list((string) env('SIS_ADMIN_MOODLE_ROLE_SHORTNAMES', 'manager,admin,editingteacher,teacher')),

    /*
    |--------------------------------------------------------------------------
    | API token session limits
    |--------------------------------------------------------------------------
    |
    | idle: logout after this many minutes without API activity (last_used_at).
    | max_lifetime: hard cap from token creation (expires_at).
    |
    */
    'token_idle_minutes' => (int) env('SIS_API_TOKEN_IDLE_MINUTES', 360),
    'token_max_lifetime_minutes' => (int) env('SIS_API_TOKEN_MAX_LIFETIME_MINUTES', 10080),
];
