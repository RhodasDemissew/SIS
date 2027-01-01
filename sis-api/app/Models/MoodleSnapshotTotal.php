<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** How many students and courses one LMS had on one day, for the growth graph. */
class MoodleSnapshotTotal extends Model
{
    private const DAYS_SHOWN = 365;

    public $timestamps = false;

    protected $fillable = ['tenant', 'day', 'students', 'courses'];

    /** Later updates on the same day replace the earlier numbers. */
    public static function record(string $tenant, int $students, int $courses): void
    {
        $day = now(config('moodle.sync.school_timezone'))->toDateString();

        self::upsert([compact('tenant', 'day', 'students', 'courses')], ['tenant', 'day'], ['students', 'courses']);
    }

    /** @return list<array{day: string, students: int, courses: int}> oldest first */
    public static function history(string $tenant): array
    {
        return self::where('tenant', $tenant)->orderByDesc('day')->limit(self::DAYS_SHOWN)
            ->get(['day', 'students', 'courses'])->reverse()->values()->toArray();
    }
}
