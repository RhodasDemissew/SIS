<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('moodle_snapshot_totals', function (Blueprint $table) {
            $table->id();
            $table->string('tenant', 32);
            $table->string('day', 10); // YYYY-MM-DD at the school
            $table->unsignedInteger('students');
            $table->unsignedInteger('courses');
            $table->unique(['tenant', 'day']);
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('moodle_snapshot_totals');
    }
};
