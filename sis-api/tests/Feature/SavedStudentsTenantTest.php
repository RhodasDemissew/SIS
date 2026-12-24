<?php

namespace Tests\Feature;

use App\Models\Student;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Tests\TestCase;

class SavedStudentsTenantTest extends TestCase
{
    use FakesMoodle, RefreshDatabase;

    public function test_admins_only_reach_students_saved_for_their_own_lms(): void
    {
        $this->fakeMoodle();
        $this->actingAsRole('admin', 'ecamel')->postJson('/api/students', ['name' => 'A', 'email' => 'a@x.test'])->assertCreated();
        $id = Student::sole()->id;
        Student::whereKey($id)->update(['moodle_user_id' => 101]);

        $this->getJson('/api/students')->assertOk()->assertJsonCount(1, 'students');

        $this->actingAsRole('admin', 'etss')->getJson('/api/students')->assertOk()->assertJsonCount(0, 'students');
        $this->getJson("/api/students/{$id}/grades")->assertNotFound();
        $this->getJson("/api/moodle/course-grades/{$id}/11")->assertNotFound();
        $this->postJson("/api/moodle/fetch-grades/{$id}")->assertNotFound();
        $this->postJson("/api/students/{$id}/link-moodle")->assertNotFound();
        $this->deleteJson("/api/students/{$id}")->assertNotFound();
        $this->assertSame(1, Student::count());
    }
}
