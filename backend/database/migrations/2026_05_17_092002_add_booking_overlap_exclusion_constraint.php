<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        if (DB::getDriverName() !== 'pgsql') {
            return;
        }

        DB::statement('CREATE EXTENSION IF NOT EXISTS btree_gist');

        $exists = DB::scalar(<<<'SQL'
            SELECT EXISTS (
                SELECT 1
                FROM pg_constraint
                WHERE conname = 'bookings_no_active_room_time_overlap'
            )
        SQL);

        if ($exists) {
            return;
        }

        DB::statement(<<<'SQL'
            ALTER TABLE bookings
            ADD CONSTRAINT bookings_no_active_room_time_overlap
            EXCLUDE USING gist (
                room_id WITH =,
                daterange(starts_at, ends_at, '[)') WITH &&
            )
            WHERE (status IN ('pending', 'confirmed'))
        SQL);
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        if (DB::getDriverName() === 'pgsql' && Schema::hasTable('bookings')) {
            DB::statement('ALTER TABLE bookings DROP CONSTRAINT IF EXISTS bookings_no_active_room_time_overlap');
        }
    }
};
