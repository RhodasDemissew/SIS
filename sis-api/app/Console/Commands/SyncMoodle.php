<?php

namespace App\Console\Commands;

use App\Services\MoodleSyncService;
use App\Support\SisTenant;
use Illuminate\Console\Command;

class SyncMoodle extends Command
{
    protected $signature = 'sis:sync {tenant? : LMS id, for example ecamel. All enabled LMS sites when omitted}';

    protected $description = 'Copy grade levels, courses and students from Moodle into the SIS';

    public function handle(MoodleSyncService $sync): int
    {
        $tenant = $this->argument('tenant');
        $failed = false;
        foreach ($tenant ? [$tenant] : array_column(SisTenant::enabledForApi(), 'id') as $id) {
            $status = $sync->sync($id);
            $this->line("{$id}: {$status}");
            $failed = $failed || $status === MoodleSyncService::FAILED;
        }

        return $failed ? self::FAILURE : self::SUCCESS;
    }
}
