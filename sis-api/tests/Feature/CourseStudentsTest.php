<?php

namespace Tests\Feature;

use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class CourseStudentsTest extends TestCase
{
    use FakesMoodle, RefreshDatabase;

    private const GRADES = 'gradereport_user_get_grades_table:11';

    protected function setUp(): void
    {
        parent::setUp();
        $this->fakeMoodle();
    }

    public function test_whole_course_grades_take_one_request_and_exclude_teachers(): void
    {
        $this->actingAsRole()->getJson('/api/moodle/course-students/11')->assertOk()
            ->assertJsonCount(2, 'students')
            ->assertJsonPath('students.0.moodle_user_id', 102)
            ->assertJsonPath('students.0.course_total_percentage', 62)
            ->assertJsonPath('students.1.course_total_percentage', 61)
            ->assertJsonPath('incomplete', false);

        $this->assertSame(1, $this->timesCalled(self::GRADES));
    }

    public function test_students_missing_from_the_course_report_are_fetched_individually(): void
    {
        $this->missingFromBulk = [101];

        $this->actingAsRole()->getJson('/api/moodle/course-students/11')->assertOk()
            ->assertJsonPath('students.1.course_total_percentage', 61);
        $this->assertSame(2, $this->timesCalled(self::GRADES));
    }

    public function test_missing_grades_are_flagged_and_not_remembered(): void
    {
        $this->busy = [self::GRADES => 9];
        $this->actingAsRole()->getJson('/api/moodle/course-students/11')->assertOk()->assertJsonPath('incomplete', true);

        $this->busy = [];
        $this->getJson('/api/moodle/course-students/11')->assertOk()
            ->assertJsonPath('incomplete', false)
            ->assertJsonPath('students.0.course_total_percentage', 62);
    }

    public function test_a_student_report_with_missing_grades_is_flagged_and_not_remembered(): void
    {
        $this->busy = [self::GRADES => 9];
        $this->actingAsRole()->getJson('/api/moodle/site-students/101/grades')->assertOk()->assertJsonPath('incomplete', true);

        $this->busy = [];
        $this->getJson('/api/moodle/site-students/101/grades')->assertOk()
            ->assertJsonPath('incomplete', false)
            ->assertJsonPath('grades.0.course_total_percentage', 61);
    }

    public function test_a_refused_grade_report_is_not_asked_for_again_student_by_student(): void
    {
        $this->deniedGrades = 'nopermissions';

        $this->actingAsRole()->getJson('/api/moodle/course-students/11')->assertOk()->assertJsonPath('incomplete', true);
        $this->assertSame(1, $this->timesCalled(self::GRADES));
    }

    public function test_a_course_too_big_for_one_report_goes_straight_to_individual_students(): void
    {
        $this->deniedGrades = 'http_504';

        $this->actingAsRole()->getJson('/api/moodle/course-students/11')->assertOk()
            ->assertJsonPath('incomplete', false)
            ->assertJsonPath('students.0.course_total_percentage', 62);
        $this->assertSame(3, $this->timesCalled(self::GRADES));
    }

    public function test_courses_are_not_asked_for_again_when_the_grades_cannot_be_read(): void
    {
        $this->busy = ['gradereport_overview_get_course_grades:0' => 99, 'core_enrol_get_users_courses:0' => 99];

        $this->actingAsRole()->getJson('/api/moodle/site-students/101/grades')->assertStatus(502);

        $this->assertCount(1, array_keys($this->calls, 'core_enrol_get_users_courses:0'));
    }
}
