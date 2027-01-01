<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class MoodleSyncTest extends TestCase
{
    use FakesMoodle, RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeMoodle();
    }

    public function test_sync_counts_each_student_once_and_leaves_out_teachers(): void
    {
        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk()
            ->assertJsonPath('total_students', 3)
            ->assertJsonPath('total_courses', 3)
            ->assertJsonPath('total_categories', 3)
            ->assertJsonPath('students_per_category.0.student_count', 2)
            ->assertJsonPath('students_per_category.1.student_count', 1);
    }

    public function test_a_briefly_busy_moodle_is_retried_and_gives_the_full_count(): void
    {
        $this->busy = ['core_enrol_get_enrolled_users:21' => 2];

        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk()->assertJsonPath('total_students', 3);
    }

    public function test_an_incomplete_sync_keeps_the_last_complete_numbers(): void
    {
        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk();
        $this->busy = ['core_enrol_get_enrolled_users:21' => 99];

        $this->postJson('/api/moodle/sync')->assertStatus(502);

        $this->getJson('/api/moodle/overview-metrics')->assertOk()
            ->assertJsonPath('total_students', 3)
            ->assertJsonPath('sync.last_failed', true)
            ->assertJsonPath('sync.running', false);
    }

    public function test_a_course_moodle_refuses_to_share_is_reported_and_does_not_block_the_sync(): void
    {
        $this->denied = [12 => 'nopermissions'];

        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk()
            ->assertJsonPath('total_students', 3)
            ->assertJsonPath('unreadable_courses', 1);
        $this->assertSame(1, $this->timesCalled('core_enrol_get_enrolled_users:12'));
    }

    public function test_opening_the_dashboard_never_calls_moodle(): void
    {
        $this->actingAsRole()->getJson('/api/moodle/overview-metrics')->assertOk()
            ->assertJsonPath('total_students', null)
            ->assertJsonPath('sync.due', true);

        $this->assertSame([], $this->calls);
    }

    public function test_a_sync_becomes_due_again_once_the_numbers_are_old(): void
    {
        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk()->assertJsonPath('sync.due', false);

        $this->travel(61)->minutes();

        $this->getJson('/api/moodle/overview-metrics')->assertJsonPath('sync.due', true);
    }

    public function test_a_failed_sync_is_not_retried_straight_away(): void
    {
        $this->busy = ['core_course_get_categories:0' => 99];
        $this->actingAsRole()->postJson('/api/moodle/sync')->assertStatus(502);

        $this->getJson('/api/moodle/overview-metrics')->assertJsonPath('sync.due', false);
        $this->travel(6)->minutes();
        $this->getJson('/api/moodle/overview-metrics')->assertJsonPath('sync.due', true);
    }

    public function test_only_one_sync_runs_at_a_time(): void
    {
        \App\Models\MoodleSnapshot::create(['tenant' => 'ecamel', 'sync_started_at' => now()]);

        $this->actingAsRole()->postJson('/api/moodle/sync')->assertStatus(202)->assertJsonPath('sync.running', true);
        $this->assertSame([], $this->calls);
    }

    public function test_a_sync_that_died_does_not_block_later_ones(): void
    {
        \App\Models\MoodleSnapshot::create(['tenant' => 'ecamel', 'sync_started_at' => now()->subMinutes(11)]);

        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk();
    }

    public function test_sync_gives_up_early_when_moodle_is_down(): void
    {
        config(['moodle.max_concurrency' => 1]);
        foreach ([11, 12, 21] as $course) {
            $this->busy["core_enrol_get_enrolled_users:{$course}"] = 99;
        }

        $this->actingAsRole()->postJson('/api/moodle/sync')->assertStatus(502);
        $this->assertCount(5, array_filter($this->calls, fn ($c) => str_starts_with($c, 'core_enrol')));
    }

    public function test_a_short_overload_that_refuses_everyone_is_survived(): void
    {
        config(['moodle.max_concurrency' => 1]);
        foreach ([11, 12, 21] as $course) {
            $this->busy["core_enrol_get_enrolled_users:{$course}"] = 1;
        }

        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk()->assertJsonPath('total_students', 3);
    }

    public function test_students_cannot_sync_or_list_students(): void
    {
        $this->actingAsRole('student')->postJson('/api/moodle/sync')->assertForbidden();
        $this->getJson('/api/moodle/site-students')->assertForbidden();
    }

    public function test_each_lms_keeps_its_own_numbers(): void
    {
        $this->actingAsRole('admin', 'ecamel')->postJson('/api/moodle/sync')->assertOk();

        $this->actingAsRole('admin', 'etss')->getJson('/api/moodle/overview-metrics')->assertJsonPath('total_students', null);
    }

    public function test_lists_come_from_the_saved_sync(): void
    {
        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk();
        $this->calls = [];

        $this->getJson('/api/moodle/site-students')->assertOk()->assertJsonCount(3, 'students');
        $this->getJson('/api/moodle/categories')->assertOk()->assertJsonCount(3, 'categories')
            ->assertJsonPath('categories.1.name', 'Health & Safety');
        $this->getJson('/api/moodle/courses/1')->assertOk()
            ->assertJsonCount(2, 'courses')
            ->assertJsonPath('courses.0.student_count', 2);
        $this->assertSame([], $this->calls);
    }

    public function test_students_do_not_see_course_head_counts(): void
    {
        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk();

        $this->actingAsRole('student')->getJson('/api/moodle/courses/1')->assertOk()
            ->assertJsonMissingPath('courses.0.student_count');
    }

    public function test_the_sync_command_updates_the_saved_numbers(): void
    {
        $this->artisan('sis:sync', ['tenant' => 'ecamel'])->assertSuccessful();
        $this->busy = ['core_course_get_categories:0' => 99];
        $this->artisan('sis:sync', ['tenant' => 'ecamel'])->assertFailed();

        $this->actingAsRole()->getJson('/api/moodle/overview-metrics')->assertJsonPath('total_students', 3);
    }

    public function test_a_site_wide_refusal_never_replaces_good_numbers(): void
    {
        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk();

        foreach ([[21 => 'sitemaintenance'], [11 => 'nopermissions', 12 => 'nopermissions', 21 => 'nopermissions']] as $denied) {
            $this->denied = $denied;
            $this->postJson('/api/moodle/sync')->assertStatus(502)->assertJsonPath('total_students', 3);
        }
    }

    public function test_one_timeout_does_not_fail_the_sync(): void
    {
        $this->timeouts = ['core_course_get_categories:0' => 1];

        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk()->assertJsonPath('total_students', 3);
    }

    public function test_a_sync_that_lost_its_turn_does_not_overwrite_the_newer_one(): void
    {
        $newer = now()->addMinutes(11)->startOfSecond();
        $this->duringSync = fn () => \App\Models\MoodleSnapshot::where('tenant', 'ecamel')->update(['sync_started_at' => $newer]);

        $this->actingAsRole()->postJson('/api/moodle/sync')->assertStatus(202)->assertJsonPath('total_students', null);
        $this->assertTrue(\App\Models\MoodleSnapshot::first()->sync_started_at->equalTo($newer));
    }

    public function test_each_day_keeps_one_row_of_totals_for_the_growth_graph(): void
    {
        $this->travelTo('2027-01-04 08:00:00');
        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk();
        $this->travel(2)->hours();
        $this->postJson('/api/moodle/sync')->assertOk();
        $this->travelTo('2027-01-05 08:00:00');

        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk()->assertJsonPath('history', [
            ['day' => '2027-01-04', 'students' => 3, 'courses' => 3],
            ['day' => '2027-01-05', 'students' => 3, 'courses' => 3],
        ]);
    }

    public function test_the_day_in_the_growth_graph_is_the_day_at_the_school(): void
    {
        $this->travelTo('2027-01-04 22:30:00'); // already 5 January in Addis Ababa

        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk()->assertJsonPath('history.0.day', '2027-01-05');
    }

    public function test_a_failed_sync_adds_nothing_to_the_growth_graph(): void
    {
        $this->busy = ['core_enrol_get_enrolled_users:21' => 99];
        $this->actingAsRole()->postJson('/api/moodle/sync')->assertStatus(502);

        $this->getJson('/api/moodle/overview-metrics')->assertOk()->assertJsonPath('history', []);
    }

    public function test_a_count_with_courses_missing_is_left_out_of_the_growth_graph(): void
    {
        $this->denied = [21 => 'nopermissions'];

        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk()
            ->assertJsonPath('unreadable_courses', 1)
            ->assertJsonPath('history', []);
    }

    public function test_growth_is_kept_apart_for_each_lms(): void
    {
        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk();

        $this->flushHeaders()->actingAsRole('admin', 'etss')->getJson('/api/moodle/overview-metrics')->assertOk()
            ->assertJsonPath('history', [])
            ->assertJsonPath('largest_courses', []);
    }

    public function test_the_dashboard_gets_the_largest_courses_and_how_full_courses_are(): void
    {
        $this->actingAsRole()->postJson('/api/moodle/sync')->assertOk()
            ->assertJsonPath('largest_courses.0', ['id' => 11, 'name' => 'Maths 1', 'category_id' => 1, 'student_count' => 2])
            ->assertJsonCount(3, 'largest_courses')
            ->assertJsonPath('course_sizes', [
                ['min' => 1, 'max' => 10, 'courses' => 3],
                ['min' => 11, 'max' => 25, 'courses' => 0],
                ['min' => 26, 'max' => 50, 'courses' => 0],
                ['min' => 51, 'max' => 100, 'courses' => 0],
                ['min' => 101, 'max' => null, 'courses' => 0],
            ]);
    }
}
