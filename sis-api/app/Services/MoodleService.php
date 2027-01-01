<?php

namespace App\Services;

use Illuminate\Http\Client\ConnectionException;
use Illuminate\Http\Client\Response;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Sleep;

class MoodleService
{
    /** Moodle error codes that mean "too busy, try again" rather than "no". */
    private const TRANSIENT_ERRORS = ['dbconnectionfailed', 'dmlreadexception', 'dmlwriteexception', 'ddlexception'];

    /** A whole course's grade report can take much longer than an ordinary call. */
    private const BULK_GRADES_TIMEOUT_SECONDS = 60;

    /** Give up after this many groups of calls in a row get no usable answer: Moodle is down, not busy. */
    private const MAX_DEAD_GROUPS = 5;

    /** Smaller enrolment payloads (faster over slow links). */
    private const ENROLLED_USER_FIELDS = 'id,fullname,firstname,lastname,email,username,roles';

    /** Whether Moodle answered the last call() with a permanent refusal, such as a missing permission. */
    private bool $lastCallRefused = false;

    protected string $baseUrl;

    protected ?string $token;

    protected int $timeoutSeconds;

    protected int $connectTimeoutSeconds;

    protected string $loginService;

    /** @var array<string, mixed>|null Last login/token.php error (no password stored). */
    protected ?array $lastAuthError = null;

    public function __construct(
        string $baseUrl = '',
        ?string $token = null,
        int $timeoutSeconds = 20,
        int $connectTimeoutSeconds = 8,
        string $loginService = '',
        protected int $maxConcurrency = 4,
        protected int $maxAttempts = 4,
        protected int $retryDelayMs = 750,
    ) {
        $this->baseUrl = rtrim($baseUrl, '/');
        $this->token = $token;
        $this->timeoutSeconds = $timeoutSeconds;
        $this->connectTimeoutSeconds = $connectTimeoutSeconds;
        $this->loginService = trim($loginService);
    }

    public function isConfigured(): bool
    {
        return ! empty($this->baseUrl) && ! empty($this->token);
    }

    /**
     * @return array<string, mixed>|null Last login/token.php error (no password).
     */
    public function lastAuthError(): ?array
    {
        return $this->lastAuthError;
    }

    /**
     * Look up the person and check their password in one go. Each trip to Moodle takes about a second,
     * so they do not wait for each other.
     *
     * @return array{users: array<int, array<string, mixed>>|null, auth: array<string, mixed>|null}
     */
    public function signIn(string $username, #[\SensitiveParameter] string $password): array
    {
        $this->lastAuthError = null;
        $service = trim(trim($this->loginService, '"')); // Common .env mistake: quotes or spaces around it.
        if (! $this->isConfigured() || $username === '') {
            return ['users' => null, 'auth' => null];
        }

        $lookup = ['field' => 'username', 'values' => [$username]];
        // The pool hands back connection errors instead of throwing them. They must not reach the log:
        // their details can include the password or the service token.
        $responses = Http::pool(function ($pool) use ($lookup, $username, $password, $service) {
            [$url, $query] = $this->buildCall('core_user_get_users_by_field', $lookup);
            $calls = [$pool->as('users')->connectTimeout($this->connectTimeoutSeconds)->timeout($this->timeoutSeconds)->get($url, $query)];
            if ($password !== '' && $service !== '') {
                $calls[] = $pool->as('auth')->asForm()
                    ->connectTimeout($this->connectTimeoutSeconds)
                    ->timeout($this->timeoutSeconds)
                    ->post($this->baseUrl.'/login/token.php', [
                        'username' => $username,
                        'password' => $password,
                        'service' => $service,
                    ]);
            }

            return $calls;
        });

        return [
            'users' => $this->usableOrRetried($responses['users'] ?? null, 'core_user_get_users_by_field', $lookup),
            'auth' => isset($responses['auth']) ? $this->readAuthAnswer($responses['auth']) : null,
        ];
    }

    /**
     * The answer to a call that was sent together with others. If Moodle was only busy, ask again.
     *
     * @param  array<string, mixed>  $params
     * @return array<mixed>|null
     */
    private function usableOrRetried(mixed $response, string $wsfunction, array $params): ?array
    {
        $failure = $this->failureIn($response);
        if ($failure === null) {
            return $response->json();
        }

        if (! $failure['transient']) {
            return null;
        }
        $this->waitBeforeRetry(1);

        return $this->call($wsfunction, $params, attempt: 2); // The shared call was the first try.
    }

    /** @return array<string, mixed>|null */
    private function readAuthAnswer(mixed $response): ?array
    {
        if (! $response instanceof Response) {
            $this->lastAuthError = ['error' => 'No answer from Moodle', 'errorcode' => 'connection'];

            return null;
        }

        if (! $response->successful()) {
            $this->lastAuthError = [
                'error' => 'HTTP request failed',
                'errorcode' => 'http_'.$response->status(),
                'http_status' => $response->status(),
            ];

            return null;
        }

        $body = $response->json();
        if (! is_array($body)) {
            $this->lastAuthError = ['error' => 'Invalid JSON from Moodle', 'errorcode' => 'invalid_response'];

            return null;
        }
        if (isset($body['error']) || isset($body['exception'])) {
            $this->lastAuthError = $body;

            return null;
        }

        return $body;
    }

    /**
     * Site info for the user who owns $userToken (includes userissiteadmin when Moodle supports it).
     * Requires core_webservice_get_site_info on the login external service.
     *
     * @return array<string, mixed>|null
     */
    public function getSiteInfoForUserToken(string $userToken): ?array
    {
        if ($this->baseUrl === '' || $userToken === '') {
            return null;
        }

        $url = $this->baseUrl.'/webservice/rest/server.php';
        try {
            $response = Http::connectTimeout($this->connectTimeoutSeconds)
                ->timeout($this->timeoutSeconds)
                ->get($url, [
                    'wstoken' => $userToken,
                    'wsfunction' => 'core_webservice_get_site_info',
                    'moodlewsrestformat' => 'json',
                ]);
        } catch (ConnectionException) {
            return null;
        }

        if (! $response->successful()) {
            return null;
        }

        $body = $response->json();
        if (! is_array($body) || isset($body['exception'])) {
            return null;
        }

        return $body;
    }

    /**
     * Call a Moodle web service function.
     *
     * @param  array<string, mixed>  $params
     * @return array<mixed>|null
     */
    protected function call(string $wsfunction, array $params = [], ?int $timeoutSeconds = null, int $attempt = 1): ?array
    {
        if (! $this->isConfigured()) {
            return null;
        }

        $url = $this->baseUrl.'/webservice/rest/server.php';
        $query = array_merge([
            'wstoken' => $this->token,
            'wsfunction' => $wsfunction,
            // Moodle expects this parameter name for REST JSON responses.
            'moodlewsrestformat' => 'json',
        ], $params);

        $this->lastCallRefused = false;
        for (; ; $attempt++) {
            // A connection error's message contains the service token, so it must not reach the log.
            try {
                $response = Http::connectTimeout($this->connectTimeoutSeconds)
                    ->timeout($timeoutSeconds ?? $this->timeoutSeconds)
                    ->get($url, $query);
            } catch (ConnectionException) {
                $response = null;
                // Waiting out more than one retry is too long for whoever is waiting for this page.
                if ($timeoutSeconds !== null || $attempt >= 2) {
                    return null;
                }
            }

            $failure = $this->failureIn($response);
            if ($failure === null) {
                return $response->json();
            }
            // A long call that ends in a server error was too much for Moodle, so repeating it will not help.
            $tooBig = $timeoutSeconds !== null && str_starts_with($failure['code'], 'http_');
            if (! $failure['transient'] || $tooBig || $attempt >= $this->maxAttempts) {
                $this->lastCallRefused = ! $failure['transient'];

                return null;
            }
            $this->waitBeforeRetry($attempt);
        }
    }

    /**
     * What went wrong with an answer, or null when it is usable.
     *
     * @return array{code: string, transient: bool}|null
     */
    private function failureIn(mixed $response): ?array
    {
        if (! $response instanceof Response) {
            return ['code' => 'connection', 'transient' => true];
        }
        if (! $response->successful()) {
            $status = $response->status();

            return ['code' => "http_{$status}", 'transient' => $status >= 500 || in_array($status, [408, 429], true)];
        }

        $body = $response->json();
        if (! is_array($body)) {
            return ['code' => 'invalid_response', 'transient' => true];
        }
        if (isset($body['exception'])) {
            $code = (string) ($body['errorcode'] ?? 'exception');

            return ['code' => $code, 'transient' => in_array($code, self::TRANSIENT_ERRORS, true)];
        }

        return null;
    }

    private function waitBeforeRetry(int $attempt): void
    {
        if ($this->retryDelayMs > 0) {
            Sleep::for($this->retryDelayMs * $attempt)->milliseconds();
        }
    }

    /**
     * Make many calls, a few at a time. Moodle's database refuses connections when it gets too many at
     * once, so refused calls are retried and anything still missing is reported instead of dropped.
     *
     * @param  array<int, array<string, mixed>>  $paramsByKey
     * @return array{data: array<int, array<mixed>>, failed: array<int, array{code: string, transient: bool}>}
     */
    private function callMany(string $wsfunction, array $paramsByKey): array
    {
        $data = [];
        $failed = [];
        $pending = $this->isConfigured() ? $paramsByKey : [];
        $deadGroups = 0;

        for ($attempt = 1; $pending !== []; $attempt++) {
            $failed = array_diff_key($failed, $pending);
            $retry = [];
            foreach (array_chunk($pending, max(1, $this->maxConcurrency), true) as $chunk) {
                $keys = array_keys($chunk);
                $responses = Http::pool(fn ($pool) => array_map(function (int $key) use ($pool, $chunk, $wsfunction) {
                    [$url, $query] = $this->buildCall($wsfunction, $chunk[$key]);

                    return $pool->connectTimeout($this->connectTimeoutSeconds)->timeout($this->timeoutSeconds)->get($url, $query);
                }, $keys));

                $answered = false;
                foreach ($keys as $index => $key) {
                    $response = $responses[$index] ?? null;
                    $failure = $this->failureIn($response);
                    $answered = $answered || ! ($failure['transient'] ?? false);
                    if ($failure === null) {
                        $data[$key] = $response->json();

                        continue;
                    }
                    $failed[$key] = $failure;
                    if ($failure['transient']) {
                        $retry[$key] = $chunk[$key];
                    }
                }

                $deadGroups = $answered ? 0 : $deadGroups + 1;
                if ($deadGroups > 0 && $deadGroups < self::MAX_DEAD_GROUPS) {
                    $this->waitBeforeRetry($deadGroups); // Give a busy Moodle time to recover.
                }
                if ($deadGroups >= self::MAX_DEAD_GROUPS) {
                    $unanswered = array_diff_key($pending, $data, $failed);

                    return ['data' => $data, 'failed' => $failed + array_map(fn () => ['code' => 'not_tried', 'transient' => true], $unanswered)];
                }
            }
            if ($attempt >= $this->maxAttempts) {
                break;
            }
            $pending = $retry;
            if ($pending !== []) {
                $this->waitBeforeRetry($attempt);
            }
        }

        return ['data' => $data, 'failed' => $failed];
    }

    /**
     * @param  array<int, int>  $ids
     * @param  callable(int): array<string, mixed>  $params
     * @return array<int, array<string, mixed>>
     */
    private static function paramsById(array $ids, callable $params): array
    {
        $out = [];
        foreach ($ids as $id) {
            $out[(int) $id] = $params((int) $id);
        }

        return $out;
    }

    /**
     * Build REST URL + query array for a Moodle WS call.
     *
     * @param  array<string, mixed>  $params
     * @return array{0: string, 1: array<string, mixed>}
     */
    protected function buildCall(string $wsfunction, array $params = []): array
    {
        $url = $this->baseUrl.'/webservice/rest/server.php';
        $query = array_merge([
            'wstoken' => $this->token,
            'wsfunction' => $wsfunction,
            'moodlewsrestformat' => 'json',
        ], $params);

        return [$url, $query];
    }

    /**
     * Get Moodle user(s) by a unique field (e.g. email).
     * Uses core_user_get_users_by_field.
     *
     * @return array<int, array<string, mixed>>|null
     */
    public function getUsersByField(string $field, array $values): ?array
    {
        $result = $this->call('core_user_get_users_by_field', [
            'field' => $field,
            'values' => $values,
        ]);

        // core_user_get_users_by_field returns a plain array of users,
        // not an object with a "users" key.
        if ($result === null || ! is_array($result)) {
            return null;
        }

        return $result;
    }

    /**
     * Get all Moodle users (or those matching simple criteria).
     *
     * @param  array<int, array<string, string>>  $criteria
     * @return array<int, array<string, mixed>>|null
     */
    public function getUsers(array $criteria = []): ?array
    {
        $result = $this->call('core_user_get_users', [
            'criteria' => $criteria,
        ]);

        if ($result === null || ! is_array($result)) {
            return null;
        }

        if (isset($result['users']) && is_array($result['users'])) {
            return $result['users'];
        }

        return null;
    }

    /**
     * Get Moodle user id by email. Returns null if not found.
     */
    public function getMoodleUserIdByEmail(string $email): ?int
    {
        $users = $this->getUsersByField('email', [$email]);
        if (empty($users) || ! isset($users[0]['id'])) {
            return null;
        }

        return (int) $users[0]['id'];
    }

    /**
     * Get the given user's course grades (final grades across courses).
     * Uses gradereport_overview_get_course_grades.
     *
     * @return array<string, mixed>|null
     */
    public function getCourseGrades(int $moodleUserId): ?array
    {
        return $this->call('gradereport_overview_get_course_grades', [
            'userid' => $moodleUserId,
        ]);
    }

    /**
     * Get list of courses a user is enrolled in.
     * Uses core_enrol_get_users_courses.
     *
     * @return array<int, array<string, mixed>>|null
     */
    public function getUserCourses(int $moodleUserId): ?array
    {
        $result = $this->call('core_enrol_get_users_courses', [
            'userid' => $moodleUserId,
        ]);

        if ($result === null || ! is_array($result)) {
            return null;
        }

        return $result;
    }

    /**
     * A student's final grades and their courses, asked for at the same time.
     *
     * @return array{grades: array<string, mixed>|null, courses: array<int, array<string, mixed>>|null}
     */
    public function getGradesAndCourses(int $moodleUserId): array
    {
        if (! $this->isConfigured()) {
            return ['grades' => null, 'courses' => null];
        }

        $functions = ['grades' => 'gradereport_overview_get_course_grades', 'courses' => 'core_enrol_get_users_courses'];
        $params = ['userid' => $moodleUserId];
        $responses = Http::pool(fn ($pool) => array_map(function (string $name) use ($pool, $functions, $params) {
            [$url, $query] = $this->buildCall($functions[$name], $params);

            return $pool->as($name)->connectTimeout($this->connectTimeoutSeconds)->timeout($this->timeoutSeconds)->get($url, $query);
        }, array_keys($functions)));

        $grades = $this->usableOrRetried($responses['grades'] ?? null, $functions['grades'], $params);
        if ($grades === null) {
            return ['grades' => null, 'courses' => null]; // Course names are no use without the grades.
        }

        return [
            'grades' => $grades,
            'courses' => $this->usableOrRetried($responses['courses'] ?? null, $functions['courses'], $params),
        ];
    }

    /**
     * Get the user's grades table for a specific course.
     * Uses gradereport_user_get_grades_table.
     *
     * @return array<string, mixed>|null
     */
    public function getGradesTable(int $moodleUserId, int $courseId): ?array
    {
        return $this->call('gradereport_user_get_grades_table', [
            'userid' => $moodleUserId,
            'courseid' => $courseId,
        ]);
    }

    /**
     * Get grades tables for many courses in parallel (same user).
     *
     * @param  array<int, int>  $courseIds
     * @return array<int, array<mixed>|null> map: courseId => grades table (or null)
     */
    public function getGradesTablesForCourses(int $moodleUserId, array $courseIds): array
    {
        $result = $this->callMany('gradereport_user_get_grades_table', self::paramsById(
            $courseIds,
            fn (int $id) => ['userid' => $moodleUserId, 'courseid' => $id],
        ));

        return $result['data'] + array_fill_keys(array_keys($result['failed']), null);
    }

    /**
     * Get grades table for several users (same course), one call each.
     * Prefer getGradesTablesForCourse, which gets the whole course in one call.
     *
     * @param  array<int, int>  $moodleUserIds
     * @return array<int, array<mixed>|null> map: moodleUserId => grades table (or null on failure)
     */
    public function getGradesTablesForUsers(int $courseId, array $moodleUserIds): array
    {
        $result = $this->callMany('gradereport_user_get_grades_table', self::paramsById(
            $moodleUserIds,
            fn (int $id) => ['courseid' => $courseId, 'userid' => $id],
        ));

        return $result['data'] + array_fill_keys(array_keys($result['failed']), null);
    }

    /**
     * Get course categories (e.g. KG, GRADE 1, GRADE 2...).
     * Uses core_course_get_categories.
     *
     * @return array<int, array<string, mixed>>|null
     */
    public function getCourseCategories(): ?array
    {
        $result = $this->call('core_course_get_categories', []);
        if ($result === null || ! is_array($result)) {
            return null;
        }

        return $result;
    }

    /**
     * Get courses by field (e.g. category id).
     * Uses core_course_get_courses_by_field.
     *
     * @return array<int, array<string, mixed>>|null
     */
    public function getCoursesByCategory(int $categoryId): ?array
    {
        $result = $this->call('core_course_get_courses_by_field', [
            'field' => 'category',
            'value' => $categoryId,
        ]);

        if ($result === null) {
            return null;
        }

        // Typical shape: { "courses": [ ... ] }
        if (isset($result['courses']) && is_array($result['courses'])) {
            return $result['courses'];
        }

        // Some installations may return a plain array.
        if (is_array($result)) {
            return $result;
        }

        return null;
    }

    /**
     * Every course on the site, in one call.
     *
     * @return array<int, array<string, mixed>>|null
     */
    public function getAllCourses(): ?array
    {
        $result = $this->call('core_course_get_courses_by_field');

        return is_array($result['courses'] ?? null) ? $result['courses'] : null;
    }

    /**
     * Grades tables for a whole course in one call. People Moodle leaves out are simply absent.
     *
     * @return array<int, array<mixed>>|null map: moodleUserId => grades table, or null when Moodle refuses
     */
    public function getGradesTablesForCourse(int $courseId): ?array
    {
        $result = $this->call('gradereport_user_get_grades_table', [
            'courseid' => $courseId,
            'userid' => 0,
        ], self::BULK_GRADES_TIMEOUT_SECONDS);
        if ($result === null && $this->lastCallRefused) {
            return null;
        }

        $out = [];
        foreach ($result['tables'] ?? [] as $table) {
            if (isset($table['userid'])) {
                $out[(int) $table['userid']] = ['tables' => [$table]];
            }
        }

        return $out;
    }

    /**
     * @return array<int, array<string, string>>
     */
    private function enrolledUsersOptions(): array
    {
        return [
            ['name' => 'onlyactive', 'value' => '1'],
            ['name' => 'userfields', 'value' => self::ENROLLED_USER_FIELDS],
        ];
    }

    /**
     * Enrolments with each person's roles, reporting any course that could not be read.
     *
     * @param  array<int, int>  $courseIds
     * @return array{data: array<int, array<mixed>>, failed: array<int, array{code: string, transient: bool}>}
     */
    public function getEnrolmentsForCourses(array $courseIds): array
    {
        return $this->callMany('core_enrol_get_enrolled_users', self::paramsById(
            $courseIds,
            fn (int $id) => ['courseid' => $id, 'options' => $this->enrolledUsersOptions()],
        ));
    }

    /**
     * Keep only people enrolled as students. If the LMS does not share roles, everyone is kept.
     *
     * @param  array<mixed>  $users
     * @return list<array<string, mixed>>
     */
    public static function onlyStudents(array $users): array
    {
        $studentRoles = config('moodle.student_roles');

        return array_values(array_filter($users, function ($user) use ($studentRoles) {
            if (! is_array($user) || ! isset($user['id'])) {
                return false;
            }
            if (! is_array($user['roles'] ?? null)) {
                return true;
            }

            return array_intersect(array_map('strtolower', array_column($user['roles'], 'shortname')), $studentRoles) !== [];
        }));
    }

    /** @param  array<string, mixed>  $user */
    public static function displayName(array $user): string
    {
        $name = trim((string) (($user['fullname'] ?? '') ?: (($user['firstname'] ?? '').' '.($user['lastname'] ?? ''))));

        return $name !== '' ? $name : 'User '.(int) $user['id'];
    }

    /**
     * Get enrolled users for a course, with their roles.
     * Uses core_enrol_get_enrolled_users.
     *
     * @return array<int, array<string, mixed>>|null
     */
    public function getEnrolledUsers(int $courseId): ?array
    {
        $result = $this->call('core_enrol_get_enrolled_users', [
            'courseid' => $courseId,
            'options' => $this->enrolledUsersOptions(),
        ]);

        if ($result === null || ! is_array($result)) {
            return null;
        }

        return $result;
    }
}
