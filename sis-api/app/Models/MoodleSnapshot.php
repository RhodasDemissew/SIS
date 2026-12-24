<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

/** The last complete copy of one LMS's grade levels, courses and students. */
class MoodleSnapshot extends Model
{
    protected $fillable = ['tenant', 'payload', 'synced_at', 'sync_started_at', 'last_failed_at', 'last_error'];

    protected function casts(): array
    {
        return [
            'payload' => 'array',
            'synced_at' => 'datetime',
            'sync_started_at' => 'datetime',
            'last_failed_at' => 'datetime',
        ];
    }

    public static function forTenant(string $tenant): self
    {
        return self::firstOrCreate(['tenant' => $tenant]);
    }

    /** A sync that started too long ago is treated as dead, so it cannot block later ones. */
    public function isRunning(): bool
    {
        return $this->sync_started_at !== null
            && $this->sync_started_at->gt(now()->subMinutes((int) config('moodle.sync.timeout_minutes')));
    }

    public function lastAttemptFailed(): bool
    {
        return $this->last_failed_at !== null;
    }

    public function isDue(): bool
    {
        if ($this->isRunning()) {
            return false;
        }
        if ($this->last_failed_at?->gt(now()->subMinutes((int) config('moodle.sync.retry_after_minutes')))) {
            return false;
        }

        return $this->synced_at === null
            || $this->synced_at->lt(now()->subMinutes((int) config('moodle.sync.stale_minutes')));
    }
}
