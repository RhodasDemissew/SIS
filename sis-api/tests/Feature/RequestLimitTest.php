<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\RateLimiter;
use Tests\TestCase;

class RequestLimitTest extends TestCase
{
    use FakesMoodle, RefreshDatabase;

    public function test_one_busy_person_does_not_use_up_the_limit_of_others_at_the_same_address(): void
    {
        $this->actingAsRole();
        for ($i = 0; $i < 60; $i++) {
            $this->getJson('/api/me')->assertOk();
        }
        $this->getJson('/api/me')->assertStatus(429);

        $this->flushHeaders()->actingAsRole('student')->getJson('/api/me')->assertOk();
    }

    public function test_made_up_sessions_from_one_address_are_limited_too(): void
    {
        for ($i = 0; $i < 600; $i++) {
            $this->withToken("made-up-{$i}")->getJson('/api/me')->assertStatus(401);
        }

        $this->withToken('made-up-again')->getJson('/api/me')->assertStatus(429);

        // Once the address is blocked, more made-up sessions must not each leave a counter behind.
        $counter = md5('api'.'api:'.hash('sha256', 'made-up-again'));
        $this->assertSame(0, RateLimiter::attempts($counter));
        $this->assertSame(1, RateLimiter::attempts(md5('api'.'api:'.hash('sha256', 'made-up-5'))));
    }
}
