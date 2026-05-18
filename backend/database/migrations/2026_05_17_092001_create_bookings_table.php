<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('bookings', function (Blueprint $table) {
            $table->id();
            $table->foreignId('room_id')->constrained()->restrictOnDelete();
            $table->foreignId('user_id')->constrained()->restrictOnDelete();
            $table->date('starts_at');
            $table->date('ends_at');
            $table->unsignedInteger('participants_count');
            $table->string('status');
            $table->timestamps();

            $table->index(['room_id', 'status', 'starts_at', 'ends_at']);
        });

        if (DB::getDriverName() === 'pgsql') {
            DB::statement('ALTER TABLE bookings ADD CONSTRAINT bookings_participants_count_positive CHECK (participants_count > 0)');
            DB::statement('ALTER TABLE bookings ADD CONSTRAINT bookings_ends_after_starts CHECK (ends_at > starts_at)');
            DB::statement("ALTER TABLE bookings ADD CONSTRAINT bookings_status_allowed CHECK (status IN ('pending', 'confirmed', 'cancelled'))");
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql' && Schema::hasTable('bookings')) {
            DB::statement('ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_status_allowed');
            DB::statement('ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_ends_after_starts');
            DB::statement('ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_participants_count_positive');
        }

        Schema::dropIfExists('bookings');
    }
};
