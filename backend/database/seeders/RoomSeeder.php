<?php

namespace Database\Seeders;

use App\Models\Room;
use Illuminate\Database\Seeder;

class RoomSeeder extends Seeder
{
    /**
     * @var list<array{name: string, capacity: int}>
     */
    private const ROOMS = [
        ['name' => 'Board Room', 'capacity' => 8],
        ['name' => 'Conference Room', 'capacity' => 12],
        ['name' => 'Focus Room', 'capacity' => 2],
        ['name' => 'Training Room', 'capacity' => 24],
    ];

    /**
     * Seed predictable rooms for local development and tests.
     */
    public function run(): void
    {
        foreach (self::ROOMS as $room) {
            Room::query()->updateOrCreate(
                ['name' => $room['name']],
                ['capacity' => $room['capacity']],
            );
        }
    }
}
