<?php

namespace Tests\Feature;

use App\Models\Room;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Testing\TestResponse;
use Tests\TestCase;

class StoreBookingValidationTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-06-01T09:00:00Z'));
    }

    protected function tearDown(): void
    {
        CarbonImmutable::setTestNow();

        parent::tearDown();
    }

    public function test_store_booking_requires_authenticated_session(): void
    {
        $this->postJson('/api/bookings', $this->validPayload())
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Unauthenticated.',
            ]);
    }

    public function test_store_booking_validates_required_and_prohibited_fields(): void
    {
        $user = User::factory()->create();

        $this->assertValidationErrors($this->actingAs($user)
            ->postJson('/api/bookings', [
                'user_id' => $user->id,
                'status' => 'cancelled',
                'created_at' => now()->toISOString(),
                'updated_at' => now()->toISOString(),
            ]), [
                'room_id',
                'starts_at',
                'ends_at',
                'participants_count',
                'user_id',
                'status',
                'created_at',
                'updated_at',
            ]);

        $this->assertDatabaseCount('bookings', 0);
    }

    public function test_store_booking_rejects_prohibited_fields_on_otherwise_valid_payload(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();

        foreach ([
            'user_id' => $otherUser->id,
            'status' => 'cancelled',
            'created_at' => now()->subDay()->toISOString(),
            'updated_at' => now()->subDay()->toISOString(),
        ] as $field => $value) {
            $this->assertValidationErrors($this->actingAs($user)
                ->postJson('/api/bookings', array_merge($this->validPayload(), [
                    $field => $value,
                ])), [$field]);
        }

        $this->assertDatabaseCount('bookings', 0);
    }

    public function test_store_booking_validates_room_time_range_and_participants_count(): void
    {
        $user = User::factory()->create();
        $room = Room::create([
            'name' => 'Small Meeting Room',
            'capacity' => 4,
        ]);

        $this->assertValidationErrors($this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id + 100,
                'starts_at' => now()->subMinute()->toISOString(),
                'ends_at' => now()->subMinutes(2)->toISOString(),
                'participants_count' => 1,
            ]), [
                'room_id',
                'starts_at',
                'ends_at',
            ]);

        $this->assertValidationErrors($this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => 'room-'.$room->id,
                'starts_at' => '2026-06-02',
                'ends_at' => '2026-06-03',
                'participants_count' => 1,
            ]), ['room_id']);

        $this->assertValidationErrors($this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id,
                'starts_at' => '2026-06-02',
                'ends_at' => '2026-06-03',
                'participants_count' => $room->capacity + 1,
            ]), ['participants_count']);

        foreach ([0, -1, '0', '-1', '2.5', 'two', []] as $participantsCount) {
            $this->assertValidationErrors($this->actingAs($user)
                ->postJson('/api/bookings', [
                    'room_id' => $room->id,
                    'starts_at' => '2026-06-02',
                    'ends_at' => '2026-06-03',
                    'participants_count' => $participantsCount,
                ]), ['participants_count']);
        }

        $this->assertDatabaseCount('bookings', 0);
    }

    public function test_store_booking_rejects_non_date_values_and_equal_end_date(): void
    {
        $user = User::factory()->create();
        $room = Room::create([
            'name' => 'Small Meeting Room',
            'capacity' => 4,
        ]);

        $this->assertValidationErrors($this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id,
                'starts_at' => '2026-06-01 10:00:00',
                'ends_at' => '2026-06-02',
                'participants_count' => 2,
            ]), ['starts_at']);

        $this->assertValidationErrors($this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id,
                'starts_at' => '2026-06-01T10:00:00Z',
                'ends_at' => '2026-06-02',
                'participants_count' => 2,
            ]), ['starts_at']);

        $this->assertValidationErrors($this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id,
                'starts_at' => '2026-06-01',
                'ends_at' => '2026-06-02T11:00:00Z',
                'participants_count' => 2,
            ]), ['ends_at']);

        $this->assertValidationErrors($this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id,
                'starts_at' => '2026-06-01',
                'ends_at' => '2026-06-01',
                'participants_count' => 2,
            ]), ['ends_at']);

        $this->assertDatabaseCount('bookings', 0);
    }

    public function test_store_booking_accepts_exact_room_capacity_and_contract_date_formats(): void
    {
        $user = User::factory()->create();
        $room = Room::create([
            'name' => 'Small Meeting Room',
            'capacity' => 4,
        ]);

        $this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id,
                'starts_at' => '2026-06-02',
                'ends_at' => '2026-06-03',
                'participants_count' => $room->capacity,
            ])
            ->assertCreated()
            ->assertJsonPath('data.room.id', $room->id)
            ->assertJsonPath('data.participants_count', $room->capacity)
            ->assertJsonPath('data.status', 'confirmed')
            ->assertJsonMissingPath('data.user_id');

        $this->assertDatabaseHas('bookings', [
            'room_id' => $room->id,
            'user_id' => $user->id,
            'participants_count' => $room->capacity,
            'status' => 'confirmed',
        ]);
    }

    public function test_store_booking_returns_contract_dates_and_rejects_timestamps(): void
    {
        $user = User::factory()->create();
        $room = Room::create([
            'name' => 'Small Meeting Room',
            'capacity' => 4,
        ]);

        $this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id,
                'starts_at' => '2026-06-02',
                'ends_at' => '2026-06-03',
                'participants_count' => 2,
            ])
            ->assertCreated()
            ->assertJsonPath('data.starts_at', '2026-06-02')
            ->assertJsonPath('data.ends_at', '2026-06-03');

        $this->assertValidationErrors($this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id,
                'starts_at' => '2026-06-01T12:00:00+02:00',
                'ends_at' => '2026-06-01T13:00:00+02:00',
                'participants_count' => 2,
            ]), ['starts_at', 'ends_at']);
    }

    /**
     * @return array<string, mixed>
     */
    private function validPayload(?Room $room = null): array
    {
        $room ??= Room::create([
            'name' => 'Small Meeting Room',
            'capacity' => 4,
        ]);

        return [
            'room_id' => $room->id,
            'starts_at' => CarbonImmutable::now('UTC')->addDay()->toDateString(),
            'ends_at' => CarbonImmutable::now('UTC')->addDays(2)->toDateString(),
            'participants_count' => 3,
        ];
    }

    /**
     * @param  list<string>  $fields
     */
    private function assertValidationErrors(TestResponse $response, array $fields): void
    {
        $response
            ->assertUnprocessable()
            ->assertJsonPath('message', 'The given data was invalid.')
            ->assertJsonMissingPath('data')
            ->assertJsonStructure([
                'message',
                'errors' => array_fill_keys($fields, []),
            ]);

        $this->assertSame(['message', 'errors'], array_keys($response->json()));
        $this->assertSame($fields, array_keys($response->json('errors')));
    }
}
