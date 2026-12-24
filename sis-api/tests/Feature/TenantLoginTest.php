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
            if ($this->unreachable !== '' && str_contains($request->url(), $this->unreachable)) {
                throw new ConnectionException('timed out for '.$request->url());
            }
            $tenant = explode('.', (string) parse_url($request->url(), PHP_URL_HOST))[0];
            if (str_contains($request->url(), '/login/token.php')) {
                return Http::response(['token' => 'user-token']);
            }
            parse_str((string) parse_url($request->url(), PHP_URL_QUERY), $q);

            return match ($q['wsfunction']) {
                'core_user_get_users_by_field' => Http::response([$this->people[$tenant] + ['fullname' => "Person on {$tenant}"]]),
                'core_webservice_get_site_info' => Http::response(['userissiteadmin' => in_array($tenant, $this->siteAdmins, true)]),
                default => Http::response([]),
            };
        });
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

    public function test_an_account_without_roles_is_not_an_admin(): void
    {
        $this->assertSame(['student'], $this->oldAccount(5, 'x@x.test', null)->roleList());
    }

    private function oldAccount(int $moodleId, string $email, ?array $roles): User
    {
        return User::create(['name' => 'Old', 'email' => $email, 'password' => 'x', 'moodle_user_id' => $moodleId, 'roles' => $roles]);
    }
}
