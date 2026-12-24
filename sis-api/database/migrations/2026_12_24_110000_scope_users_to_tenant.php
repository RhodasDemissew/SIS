<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

/**
 * Moodle user ids are only unique within one LMS, so an account is identified by tenant + Moodle id.
 * Existing rows keep a null tenant and are no longer used; people get a new row when they next sign in.
 */
return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->string('tenant', 32)->nullable()->after('email');
            $table->dropUnique(['email']);
            $table->index('email');
            $table->unique(['tenant', 'moodle_user_id']);
        });

        // Open sessions may point at an account that was shared by two people, so everyone signs in again.
        DB::table('api_tokens')->delete();
    }

    /** Fails if two LMS accounts now share an email, because the old schema cannot hold both. */
    public function down(): void
    {
        Schema::table('users', function (Blueprint $table) {
            $table->dropUnique(['tenant', 'moodle_user_id']);
            $table->dropIndex(['email']);
            $table->unique('email');
            $table->dropColumn('tenant');
        });
    }
};
