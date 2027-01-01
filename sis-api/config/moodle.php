<?php

/**
 * Multi-tenant Moodle configuration (ECAMEL + ETSS).
 *
 * Legacy env vars MOODLE_URL, MOODLE_TOKEN, MOODLE_LOGIN_SERVICE map to the etss tenant when MOODLE_ETSS_* are unset.
 */
return [

    'default_tenant' => strtolower(trim((string) env('SIS_DEFAULT_TENANT', 'ecamel'))),

    // Moodle's database refuses connections when the SIS asks for too much at once. Raise with care.
    'max_concurrency' => (int) env('MOODLE_MAX_CONCURRENCY', 4),
    'max_attempts' => (int) env('MOODLE_MAX_ATTEMPTS', 4),
    'retry_delay_ms' => (int) env('MOODLE_RETRY_DELAY_MS', 750),

    // Moodle role short names that count as a student.
    'student_roles' => array_values(array_filter(array_map(
        fn (string $role) => strtolower(trim($role)),
        explode(',', (string) env('MOODLE_STUDENT_ROLE_SHORTNAMES', 'student'))
    ))),

    'sync' => [
        // Opening the dashboard starts a new sync once the saved numbers are this old.
        'stale_minutes' => (int) env('MOODLE_SYNC_STALE_MINUTES', 60),
        'retry_after_minutes' => 5,
        'timeout_minutes' => 10,
        // Decides which day an update belongs to in the growth graph.
        'school_timezone' => env('SIS_SCHOOL_TIMEZONE', 'Africa/Addis_Ababa'),
    ],

    'tenants' => [
        'ecamel' => [
            'label' => env('MOODLE_ECAMEL_LABEL', 'DNEC ECAMEL LMS'),
            'enabled' => filter_var(env('MOODLE_ECAMEL_ENABLED', true), FILTER_VALIDATE_BOOLEAN),
            'url' => rtrim(trim((string) env('MOODLE_ECAMEL_URL', '')), '/'),
            'token' => env('MOODLE_ECAMEL_TOKEN'),
            'login_service' => (string) env('MOODLE_ECAMEL_LOGIN_SERVICE', 'SIS'),
            'timeout' => (int) env('MOODLE_ECAMEL_TIMEOUT', env('MOODLE_TIMEOUT', 20)),
            'connect_timeout' => (int) env('MOODLE_ECAMEL_CONNECT_TIMEOUT', env('MOODLE_CONNECT_TIMEOUT', 8)),
        ],
        'etss' => [
            'label' => env('MOODLE_ETSS_LABEL', 'DNEC ETSS LMS'),
            'enabled' => filter_var(env('MOODLE_ETSS_ENABLED', true), FILTER_VALIDATE_BOOLEAN),
            'url' => rtrim(trim((string) env('MOODLE_ETSS_URL', env('MOODLE_URL', ''))), '/'),
            'token' => env('MOODLE_ETSS_TOKEN', env('MOODLE_TOKEN')),
            'login_service' => (string) env('MOODLE_ETSS_LOGIN_SERVICE', env('MOODLE_LOGIN_SERVICE', 'SIS')),
            'timeout' => (int) env('MOODLE_TIMEOUT', 20),
            'connect_timeout' => (int) env('MOODLE_CONNECT_TIMEOUT', 8),
        ],
    ],

];
