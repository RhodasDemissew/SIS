<?php

namespace Tests\Feature;

use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\Client\ConnectionException;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Route;
use Tests\TestCase;

class TenantLoginTest extends TestCase
{
    use RefreshDatabase;

    /** @var array<string, array{id: int, email: string}> tenant => the person who signs in there */
    private array $people = [];

    private array $siteAdmins = [];

    /** Part of the URL of a call that gets no answer. */
    private string $unreachable = '';

    private bool $wrongPassword = false;

    private ?int $tokenOwner = null;

    private int $busyLookups = 0;

    /** @var list<string> */
    private array $urls = [];

    protected function setUp(): void
    {
        parent::setUp();
        foreach (['ecamel', 'etss'] as $tenant) {
            config([
                "moodle.tenants.{$tenant}.enabled" => true,
                "moodle.tenants.{$tenant}.url" => "https://{$tenant}.test",
                "moodle.tenants.{$tenant}.token" => 'service-token',
            ]);
        }
        config(['moodle.retry_delay_ms' => 0, 'sis.admin_usernames' => [], 'sis.admin_emails' => []]);

        Http::fake(function ($request) {
            $this->urls[] = $request->url();
            if ($this->unreachable !== '' && str_contains($request->url(), $this->unreachable)) {
                throw new ConnectionException('timed out for '.$request->url());
            }
            $tenant = explode('.', (string) parse_url($request->url(), PHP_URL_HOST))[0];
            if (str_contains($request->url(), '/login/token.php')) {
                return Http::response($this->wrongPassword
                    ? ['error' => 'Invalid login', 'errorcode' => 'invalidlogin']
                    : array_filter(['token' => 'user-token', 'userid' => $this->tokenOwner]));
            }
            parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $q);
            if ($q['wsfunction'] === 'core_user_get_users_by_field' && $this->busyLookups-- > 0) {
                return Http::response(['exception' => 'x', 'errorcode' => 'dbconnectionfailed', 'message' => 'busy']);
            }

            return match ($q['wsfunction']) {
                'core_user_get_users_by_field' => Http::response($this->people[$tenant] === []
                    ? []
                    : [$this->people[$tenant] + ['fullname' => "Person on {$tenant}"]]),
                'core_webservice_get_site_info' => Http::response(['userissiteadmin' => in_array($tenant, $this->siteAdmins, true)]),
                default => Http::response([]),
            };
        });
    }

    private function callsTo(string $part): int
    {
        return count(array_filter($this->urls, fn (string $url) => str_contains($url, $part)));
    }

    private function signIn(string $tenant, string $username = 'someone')
    {
        // Tests reuse controllers between requests; a real request always gets one for its own LMS.
        foreach (Route::getRoutes() as $route) {
            $route->flushController();
        }

        return $this->postJson('/api/login', ['username' => $username, 'password' => 'pw', 'tenant' => $tenant]);
    }

    public function test_same_moodle_id_on_another_lms_does_not_inherit_admin(): void
    {
        $this->people = ['ecamel' => ['id' => 5, 'email' => 'boss@x.test'], 'etss' => ['id' => 5, 'email' => 'pupil@x.test']];
        $this->siteAdmins = ['ecamel'];

        $this->signIn('ecamel')->assertOk()->assertJsonPath('user.roles', ['admin', 'student']);
        $this->signIn('etss')->assertOk()->assertJsonPath('user.roles', ['student']);
    }

    public function test_same_email_on_both_lms_keeps_separate_accounts_and_open_sessions(): void
    {
        $this->people = ['ecamel' => ['id' => 5, 'email' => 'same@x.test'], 'etss' => ['id' => 77, 'email' => 'same@x.test']];
        $this->siteAdmins = ['ecamel'];

        $token = $this->signIn('ecamel')->json('token');
        $this->signIn('etss')->assertOk()->assertJsonPath('user.roles', ['student']);

        $this->withToken($token)->getJson('/api/me', ['X-SIS-Tenant' => 'ecamel'])->assertOk()
            ->assertJsonPath('user.moodle_user_id', 5);
    }

    public function test_an_admin_role_from_before_sites_were_recorded_is_not_trusted(): void
    {
        $this->oldAccount(5, 'boss@x.test', ['admin', 'student']);
        $this->people = ['ecamel' => ['id' => 5, 'email' => 'boss@x.test'], 'etss' => ['id' => 5, 'email' => 'boss@x.test']];
        $this->siteAdmins = ['ecamel'];

        $this->signIn('etss')->assertOk()->assertJsonPath('user.roles', ['student']);
        $this->signIn('ecamel')->assertOk()->assertJsonPath('user.roles', ['admin', 'student']);
    }

    public function test_an_admin_can_be_listed_for_one_lms_only(): void
    {
        config(['sis.admin_usernames' => ['ecamel:someone']]);
        $this->people = ['ecamel' => ['id' => 5, 'email' => 'a@x.test'], 'etss' => ['id' => 6, 'email' => 'b@x.test']];

        $this->signIn('ecamel')->assertOk()->assertJsonPath('user.roles', ['admin', 'student']);
        $this->signIn('etss')->assertOk()->assertJsonPath('user.roles', ['student']);
    }

    public function test_an_unreachable_lms_is_not_reported_as_a_wrong_password_and_nothing_secret_is_logged(): void
    {
        $this->people = ['ecamel' => ['id' => 5, 'email' => 'a@x.test']];
        Log::spy();

        foreach (['core_user_get_users_by_field', 'token.php'] as $down) {
            $this->unreachable = $down;
            $this->signIn('ecamel')->assertStatus(503);
        }
        // Twice while the lookup was down, once while only the password check was: nobody waits for long retries.
        $this->assertSame(3, $this->callsTo('core_user_get_users_by_field'));
        Log::shouldNotHaveReceived('error');
    }

    public function test_many_people_behind_one_address_can_sign_in_but_guessing_one_password_is_limited(): void
    {
        $this->people = ['ecamel' => ['id' => 5, 'email' => 'a@x.test']];
        for ($i = 0; $i < 15; $i++) {
            $this->signIn('ecamel', "person{$i}")->assertOk();
        }
        for ($i = 0; $i < 10; $i++) {
            $this->signIn('ecamel', 'target')->assertOk();
        }
        $this->signIn('ecamel', 'Target ')->assertStatus(429);
    }

    public function test_the_person_and_the_password_are_checked_together_and_no_courses_are_read(): void
    {
        $this->people = ['ecamel' => ['id' => 5, 'email' => 'a@x.test']];
        $this->signIn('ecamel')->assertOk()->assertJsonPath('user.roles', ['student']);

        $this->assertSame(1, $this->callsTo('core_user_get_users_by_field'));
        $this->assertSame(1, $this->callsTo('token.php'));
        $this->assertSame(0, $this->callsTo('core_enrol_'));

        // The password goes out without waiting for the lookup, and an unknown person still cannot sign in.
        $this->people = ['ecamel' => []];
        $this->signIn('ecamel', 'nobody')->assertStatus(422)->assertJsonMissingPath('token');
        $this->assertSame(2, $this->callsTo('token.php'));
    }

    public function test_a_wrong_password_is_refused(): void
    {
        $this->people = ['ecamel' => ['id' => 5, 'email' => 'a@x.test']];
        $this->wrongPassword = true;

        $this->signIn('ecamel')->assertStatus(422)->assertJsonMissingPath('token');
        $this->assertDatabaseCount('users', 0);
        $this->assertDatabaseCount('api_tokens', 0);
    }

    public function test_a_password_for_someone_else_is_refused(): void
    {
        $this->people = ['ecamel' => ['id' => 5, 'email' => 'a@x.test']];
        $this->tokenOwner = 6;

        $this->signIn('ecamel')->assertStatus(422)->assertJsonMissingPath('token');
    }

    public function test_a_known_admin_signs_in_without_another_admin_check(): void
    {
        $this->people = ['ecamel' => ['id' => 5, 'email' => 'boss@x.test']];
        $this->siteAdmins = ['ecamel'];

        $this->signIn('ecamel')->assertOk()->assertJsonPath('user.roles', ['admin', 'student']);
        $this->signIn('ecamel')->assertOk()->assertJsonPath('user.roles', ['admin', 'student']);
        $this->assertSame(1, $this->callsTo('core_webservice_get_site_info'));
    }

    public function test_a_student_who_became_a_site_admin_gets_the_admin_pages(): void
    {
        $this->people = ['ecamel' => ['id' => 5, 'email' => 'a@x.test']];
        $this->signIn('ecamel')->assertOk()->assertJsonPath('user.roles', ['student']);

        $this->siteAdmins = ['ecamel'];
        $this->signIn('ecamel')->assertOk()->assertJsonPath('user.roles', ['admin', 'student']);
    }

    public function test_the_unused_local_password_is_only_made_once(): void
    {
        $this->people = ['ecamel' => ['id' => 5, 'email' => 'a@x.test']];
        $this->signIn('ecamel')->assertOk();
        $first = User::sole()->password;
        $this->signIn('ecamel')->assertOk();

        $this->assertNotEmpty($first);
        $this->assertSame($first, User::sole()->password);
    }

    public function test_a_busy_lookup_is_tried_again(): void
    {
        $this->people = ['ecamel' => ['id' => 5, 'email' => 'a@x.test']];
        $this->busyLookups = 1;

        $this->signIn('ecamel')->assertOk();
        $this->assertSame(1, $this->callsTo('token.php'));
    }

    public function test_an_account_without_roles_is_not_an_admin(): void
    {
        $this->assertSame(['student'], $this->oldAccount(5, 'x@x.test', null)->roleList());
    }

    private function oldAccount(int $moodleId, string $email, ?array $roles): User
    {
        return User::create(['name' => 'Old', 'email' => $email, 'password' => 'x', 'moodle_user_id' => $moodleId, 'roles' => $roles]);
    }
}
