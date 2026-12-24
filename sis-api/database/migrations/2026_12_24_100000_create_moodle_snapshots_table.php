<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('moodle_snapshots', function (Blueprint $table) {
            $table->id();
            $table->string('tenant', 32)->unique();
            $table->longText('payload')->nullable();
            $table->timestamp('synced_at')->nullable();
            $table->timestamp('sync_started_at')->nullable();
            $table->timestamp('last_failed_at')->nullable();
            $table->string('last_error')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('moodle_snapshots');
    }
};
