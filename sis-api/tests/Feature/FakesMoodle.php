<?php

namespace Tests\Feature;

use App\Models\ApiToken;
use App\Models\User;
use Illuminate\Support\Facades\Http;

/**
 * A small in-memory Moodle: two grade levels, three courses, three students and one teacher.
 */
trait FakesMoodle
{
    /** @var array<string, int> "function:courseid" => how many more times it fails with a busy database */
    protected array $busy = [];

    /** @var array<int, string> courseid => permanent Moodle error code */
    protected array $denied = [];

    /** @var array<string, int> "function:courseid" => how many more times it gets no answer */
    protected array $timeouts = [];

    /** How the whole-course grade report fails: a permanent Moodle error code, or http_504 */
    protected string $deniedGrades = '';

    /** Runs once, while the first enrolment list is being read. */
    protected ?\Closure $duringSync = null;

    /** @var list<string> every web service call made, in order */
    protected array $calls = [];

    /** @var list<int> students Moodle leaves out of the whole-course grade report */
    protected array $missingFromBulk = [];

    protected function fakeMoodle(): void
    {
        foreach (['ecamel', 'etss'] as $tenant) {
            config([
                "moodle.tenants.{$tenant}.enabled" => true,
                "moodle.tenants.{$tenant}.url" => "https://{$tenant}.test",
                "moodle.tenants.{$tenant}.token" => 'service-token',
            ]);
        }
        config(['moodle.retry_delay_ms' => 0, 'moodle.max_attempts' => 3]);

        Http::preventStrayRequests();
        Http::fake(function ($request) {
            parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $q);
            $function = $q['wsfunction'] ?? '';
            $course = (int) ($q['courseid'] ?? 0);
            $key = "{$function}:{$course}";
            $this->calls[] = $key;

            if (($this->timeouts[$key] ?? 0) > 0) {
                $this->timeouts[$key]--;

                throw new \Illuminate\Http\Client\ConnectionException('timed out');
            }
            if ($course && $this->duringSync) {
                ($this->duringSync)();
                $this->duringSync = null;
            }
            if (($this->busy[$key] ?? 0) > 0) {
                $this->busy[$key]--;

                return Http::response(['exception' => 'dml_connection_exception', 'errorcode' => 'dbconnectionfailed', 'message' => 'busy']);
            }
            if ($this->deniedGrades !== '' && $function === 'gradereport_user_get_grades_table') {
                if ($this->deniedGrades !== 'http_504') {
                    return Http::response(['exception' => 'x', 'errorcode' => $this->deniedGrades, 'message' => 'no']);
                }
                if ((int) $q['userid'] === 0) {
                    return Http::response('', 504);
                }
            }
            if (isset($this->denied[$course])) {
                return Http::response(['exception' => 'x', 'errorcode' => $this->denied[$course], 'message' => 'no']);
            }

            return match ($function) {
                'core_course_get_categories' => Http::response([
                    ['id' => 1, 'name' => 'Grade 1', 'parent' => 0, 'depth' => 1],
                    ['id' => 2, 'name' => 'Health &amp; Safety', 'parent' => 0, 'depth' => 1],
                    ['id' => 3, 'name' => 'Empty', 'parent' => 0, 'depth' => 1],
                ]),
                'core_course_get_courses_by_field' => Http::response(['courses' => [
                    ['id' => 1, 'fullname' => 'Site home', 'shortname' => 'site', 'categoryid' => 0],
                    ['id' => 11, 'fullname' => 'Maths 1', 'shortname' => 'M1', 'categoryid' => 1],
                    ['id' => 12, 'fullname' => 'Art 1', 'shortname' => 'A1', 'categoryid' => 1],
                    ['id' => 21, 'fullname' => 'Maths 2', 'shortname' => 'M2', 'categoryid' => 2],
                ]]),
                'core_enrol_get_enrolled_users' => Http::response(match ($course) {
                    11 => [$this->person(101, 'student'), $this->person(102, 'student'), $this->person(900, 'editingteacher')],
                    12 => [$this->person(102, 'student')],
                    21 => [$this->person(103, 'student')],
                    default => [],
                }),
                'gradereport_user_get_grades_table' => Http::response($this->gradeTables($course, (int) ($q['userid'] ?? 0))),
                'gradereport_overview_get_course_grades' => Http::response(['grades' => [['courseid' => 11, 'grade' => '61']]]),
                'core_enrol_get_users_courses' => Http::response([['id' => 11, 'fullname' => 'Maths 1']]),
                default => Http::response(['exception' => 'x', 'errorcode' => 'unknownfunction']),
            };
        });
    }

    private function person(int $id, string $role): array
    {
        return ['id' => $id, 'fullname' => "Person {$id}", 'email' => "p{$id}@x.test", 'username' => "p{$id}", 'roles' => [['shortname' => $role]]];
    }

    private function gradeTables(int $course, int $user): array
    {
        $ids = $user ? [$user] : array_diff([101, 102], $this->missingFromBulk);

        return ['tables' => array_map(fn (int $id) => [
            'courseid' => $course,
            'userid' => $id,
            'tabledata' => [['itemname' => ['content' => 'Course total'], 'percentage' => ['content' => ($id - 40).'.00 %']]],
        ], array_values($ids))];
    }

    protected function actingAsRole(string $role = 'admin', string $tenant = 'ecamel'): static
    {
        $user = User::create([
            'name' => 'Tester', 'email' => uniqid().'@x.test', 'password' => 'secret', 'tenant' => $tenant,
            'moodle_user_id' => random_int(100000, 999999), 'roles' => $role === 'admin' ? ['admin', 'student'] : [$role],
        ]);

        return $this->withHeaders([
            'Authorization' => 'Bearer '.ApiToken::createTokenFor($user, $tenant)->token,
            'X-SIS-Tenant' => $tenant,
            'X-SIS-ROLE' => $role,
        ]);
    }

    protected function timesCalled(string $key): int
    {
        return count(array_keys($this->calls, $key, true));
    }
}
