<?php

namespace App\Providers;

use App\Services\MoodleService;
use App\Services\MoodleServiceFactory;
use App\Support\SisTenant;
use Illuminate\Cache\RateLimiting\Limit;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Support\ServiceProvider;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        $this->app->bind(MoodleService::class, function ($app) {
            /** @var Request $request */
            $request = $app->make(Request::class);
            $tenant = (string) $request->attributes->get('sis_tenant', SisTenant::defaultId());

            try {
                return MoodleServiceFactory::forTenant($tenant);
            } catch (\InvalidArgumentException $e) {
                abort(503, $e->getMessage());
            }
        });
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        // Everyone can appear to share one address behind the host's proxy or a school network, so the
        // tight limit is per username and only a generous one is per address.
        RateLimiter::for('login', function (Request $request) {
            $username = strtolower(trim((string) $request->input('username')));

            return [
                Limit::perMinute(10)->by('login:'.$request->attributes->get('sis_tenant').':'.$username.':'.$request->ip()),
                Limit::perMinute(120)->by('login:'.$request->ip()),
            ];
        });

        // Laravel checks this before it knows who is signed in, so the session token stands for the person.
        // The address comes first: once it is blocked, made-up tokens no longer leave counters behind.
        RateLimiter::for('api', fn (Request $request) => [
            Limit::perMinute(600)->by('api:'.$request->ip()),
            Limit::perMinute(60)->by('api:'.hash('sha256', (string) $request->bearerToken())),
        ]);
    }
}
