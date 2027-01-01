<?php

namespace App\Services;

use App\Models\MoodleSnapshot;
use App\Models\MoodleSnapshotTotal;
use Carbon\CarbonInterface;
use Illuminate\Support\Facades\Log;
use RuntimeException;
use Throwable;

/**
 * Copies grade levels, courses and student enrolments from Moodle into moodle_snapshots.
 * The saved copy is replaced only when every request that can succeed has succeeded.
 */
class MoodleSyncService
{
    /** Refusals about one course only. Anything else could affect the whole site, so it fails the sync. */
    private const ONE_COURSE_ERRORS = ['nopermissions', 'requireloginerror', 'errorcoursecontextnotvalid', 'invalidrecord'];

    public const SYNCED = 'synced';

    public const RUNNING = 'running';

    public const FAILED = 'failed';

    public function sync(string $tenant): string
    {
        $snapshot = MoodleSnapshot::forTenant($tenant);
        $claimedAt = $this->claim($snapshot);
        if ($claimedAt === null) {
            return self::RUNNING;
        }

        try {
            $payload = $this->build(MoodleServiceFactory::forTenant($tenant));

            $saved = $this->finish($snapshot, $claimedAt, [
                'payload' => json_encode($payload, JSON_THROW_ON_ERROR | JSON_INVALID_UTF8_SUBSTITUTE),
                'synced_at' => now(),
                'last_failed_at' => null,
                'last_error' => null,
            ]);
            // A count with courses missing would stay in the graph as a dip that never happened.
            if ($saved && $payload['unreadable_courses'] === 0) {
                // The new numbers are already saved, so a problem with the graph must not fail the sync.
                rescue(fn () => MoodleSnapshotTotal::record($tenant, count($payload['students']), count($payload['courses'])));
            }

            return $saved ? self::SYNCED : self::RUNNING;
        } catch (Throwable $e) {
            // Only our own messages are safe to keep: HTTP client errors can contain the service token.
            $reason = $e instanceof RuntimeException && $e::class === RuntimeException::class ? $e->getMessage() : $e::class;
            Log::warning('Moodle sync failed', ['tenant' => $tenant, 'reason' => $reason]);

            return $this->finish($snapshot, $claimedAt, [
                'last_failed_at' => now(),
                'last_error' => mb_substr($reason, 0, 250),
            ]) ? self::FAILED : self::RUNNING;
        }
    }

    /**
     * Save the outcome, unless this sync took so long that a newer one has taken over.
     *
     * @param  array<string, mixed>  $values
     */
    private function finish(MoodleSnapshot $snapshot, CarbonInterface $claimedAt, array $values): bool
    {
        return MoodleSnapshot::whereKey($snapshot->id)
            ->where('sync_started_at', $claimedAt)
            ->update($values + ['sync_started_at' => null]) === 1;
    }

    /** One atomic update, so two people opening the dashboard together start only one sync. */
    private function claim(MoodleSnapshot $snapshot): ?CarbonInterface
    {
        $now = now()->startOfSecond();
        $deadline = now()->subMinutes((int) config('moodle.sync.timeout_minutes'));

        $claimed = MoodleSnapshot::whereKey($snapshot->id)
            ->where(fn ($q) => $q->whereNull('sync_started_at')->orWhere('sync_started_at', '<=', $deadline))
            ->update(['sync_started_at' => $now]) === 1;

        return $claimed ? $now : null;
    }

    /** @return array<string, mixed> */
    private function build(MoodleService $moodle): array
    {
        $rawCategories = $moodle->getCourseCategories()
            ?? throw new RuntimeException('Moodle did not return its grade levels.');
        $rawCourses = $moodle->getAllCourses()
            ?? throw new RuntimeException('Moodle did not return its courses.');

        $courses = [];
        foreach ($rawCourses as $course) {
            // Category 0 is Moodle's own "site home" course.
            if (isset($course['id']) && (int) ($course['categoryid'] ?? 0) > 0) {
                $courses[(int) $course['id']] = $course;
            }
        }

        $result = $moodle->getEnrolmentsForCourses(array_keys($courses));
        $busy = array_filter($result['failed'], fn (array $failure) => $failure['transient']);
        if ($busy !== []) {
            throw new RuntimeException(sprintf('Moodle was too busy to answer for %d of %d courses.', count($busy), count($courses)));
        }
        $codes = array_unique(array_column($result['failed'], 'code'));
        if (array_diff($codes, self::ONE_COURSE_ERRORS) !== [] || ($courses !== [] && count($result['failed']) === count($courses))) {
            throw new RuntimeException('Moodle refused to share its students: '.implode(', ', $codes));
        }

        $students = [];
        $byCategory = [];
        $courseRows = [];
        foreach ($courses as $id => $course) {
            $categoryId = (int) $course['categoryid'];
            $enrolled = isset($result['data'][$id]) ? MoodleService::onlyStudents($result['data'][$id]) : null;
            foreach ($enrolled ?? [] as $user) {
                $userId = (int) $user['id'];
                $byCategory[$categoryId][$userId] = true;
                $students[$userId] ??= [
                    'id' => $userId,
                    'fullname' => self::plain(MoodleService::displayName($user)),
                    'email' => (string) ($user['email'] ?? ''),
                    'username' => (string) ($user['username'] ?? ''),
                ];
            }
            $courseRows[] = [
                'id' => $id,
                'fullname' => self::plain($course['fullname'] ?? ''),
                'shortname' => self::plain($course['shortname'] ?? ''),
                'categoryid' => $categoryId,
                'student_count' => $enrolled === null ? null : count($enrolled),
            ];
        }
        $students = array_values($students);
        usort($students, fn (array $a, array $b) => strcasecmp($a['fullname'], $b['fullname']));

        $categories = [];
        foreach ($rawCategories as $category) {
            if (! is_array($category) || ! isset($category['id'])) {
                continue;
            }
            $id = (int) $category['id'];
            $categories[] = [
                'id' => $id,
                'name' => self::plain($category['name'] ?? ''),
                'parent' => isset($category['parent']) ? (int) $category['parent'] : null,
                'depth' => isset($category['depth']) ? (int) $category['depth'] : null,
                'student_count' => count($byCategory[$id] ?? []),
            ];
        }

        return [
            'categories' => $categories,
            'courses' => $courseRows,
            'students' => $students,
            'unreadable_courses' => count($result['failed']),
        ];
    }

    /** Moodle sends names ready for HTML ("Health &amp; Safety"); the SIS shows them as plain text. */
    private static function plain(string $text): string
    {
        return trim(html_entity_decode($text, ENT_QUOTES | ENT_HTML5, 'UTF-8'));
    }
}
