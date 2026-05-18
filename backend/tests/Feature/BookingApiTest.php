<?php

namespace Tests\Feature;

use App\Enums\BookingStatus;
use App\Models\Booking;
use App\Models\Room;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\RateLimiter;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

class BookingApiTest extends TestCase
{
    use RefreshDatabase;

    protected function setUp(): void
    {
        parent::setUp();

        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-06-01T09:00:00Z'));
        RateLimiter::clear('127.0.0.1');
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

    public function test_store_booking_rejects_bearer_tokens(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('api-token')->plainTextToken;

        $this->withToken($token)
            ->postJson('/api/bookings', $this->validPayload())
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Unauthenticated.',
            ]);
    }

    public function test_store_booking_without_csrf_token_returns_contract_419(): void
    {
        $this->app->instance('env', 'local');

        $user = User::factory()->create();

        $this->actingAs($user)
            ->fromFrontend()
            ->postJson('/api/bookings', $this->validPayload())
            ->assertStatus(419)
            ->assertExactJson([
                'message' => 'CSRF token mismatch.',
            ]);
    }

    public function test_store_booking_is_throttled_with_contract_message(): void
    {
        $user = User::factory()->create();
        $room = $this->createRoom();
        $payload = $this->validPayload($room);

        for ($i = 0; $i < 20; $i++) {
            $this->actingAs($user)
                ->postJson('/api/bookings', $payload)
                ->assertStatus($i === 0 ? 201 : 409);
        }

        $this->actingAs($user)
            ->postJson('/api/bookings', $payload)
            ->assertTooManyRequests()
            ->assertExactJson([
                'message' => 'Too many attempts. Please try again later.',
            ]);
    }

    public function test_authenticated_user_can_create_confirmed_booking(): void
    {
        $user = User::factory()->create();
        $room = $this->createRoom();

        $response = $this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id,
                'starts_at' => '2026-06-02',
                'ends_at' => '2026-06-05',
                'participants_count' => 3,
            ])
            ->assertCreated();

        $booking = Booking::query()->sole();

        $response
            ->assertExactJson([
                'data' => [
                    'id' => $booking->id,
                    'room' => [
                        'id' => $room->id,
                        'name' => 'Small Meeting Room',
                        'capacity' => 4,
                    ],
                    'starts_at' => '2026-06-02',
                    'ends_at' => '2026-06-05',
                    'participants_count' => 3,
                    'status' => 'confirmed',
                    'created_at' => '2026-06-01T09:00:00Z',
                    'updated_at' => '2026-06-01T09:00:00Z',
                ],
            ])
            ->assertJsonMissingPath('data.user')
            ->assertJsonMissingPath('data.user_id')
            ->assertJsonMissingPath('data.room_id');

        $this->assertDatabaseHas('bookings', [
            'room_id' => $room->id,
            'user_id' => $user->id,
            'participants_count' => 3,
            'status' => BookingStatus::Confirmed->value,
        ]);
    }

    #[DataProvider('overlappingTimeRanges')]
    public function test_store_booking_rejects_overlapping_confirmed_booking_with_contract_conflict_response(string $startsAt, string $endsAt): void
    {
        $user = User::factory()->create();
        $room = $this->createRoom();
        $this->createBooking($room, BookingStatus::Confirmed, '2026-06-02', '2026-06-05');

        $this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id,
                'starts_at' => $startsAt,
                'ends_at' => $endsAt,
                'participants_count' => 2,
            ])
            ->assertConflict()
            ->assertExactJson([
                'message' => 'Room is already booked for the selected time range.',
                'code' => 'BOOKING_TIME_CONFLICT',
                'errors' => [
                    'starts_at' => ['Room is already booked for the selected time range.'],
                    'ends_at' => ['Room is already booked for the selected time range.'],
                ],
            ]);

        $this->assertDatabaseCount('bookings', 1);
    }

    public function test_store_booking_rejects_overlapping_pending_booking(): void
    {
        $user = User::factory()->create();
        $room = $this->createRoom();
        $this->createBooking($room, BookingStatus::Pending, '2026-06-01', '2026-06-03');

        $this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id,
                'starts_at' => '2026-06-02',
                'ends_at' => '2026-06-04',
                'participants_count' => 2,
            ])
            ->assertConflict()
            ->assertJsonPath('code', 'BOOKING_TIME_CONFLICT')
            ->assertJsonMissingPath('data');

        $this->assertDatabaseCount('bookings', 1);
    }

    public function test_store_booking_allows_checkout_and_checkin_on_same_day(): void
    {
        $user = User::factory()->create();
        $room = $this->createRoom();
        $this->createBooking($room, BookingStatus::Confirmed, '2026-06-01', '2026-06-03');

        $this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id,
                'starts_at' => '2026-06-03',
                'ends_at' => '2026-06-05',
                'participants_count' => 2,
            ])
            ->assertCreated()
            ->assertJsonPath('data.starts_at', '2026-06-03')
            ->assertJsonPath('data.ends_at', '2026-06-05')
            ->assertJsonPath('data.status', 'confirmed');

        $this->assertDatabaseCount('bookings', 2);
    }

    public function test_store_booking_allows_checkout_and_checkin_on_same_day_before_existing_booking(): void
    {
        $user = User::factory()->create();
        $room = $this->createRoom();
        $this->createBooking($room, BookingStatus::Confirmed, '2026-06-03', '2026-06-05');

        $this->actingAs($user)
            ->postJson('/api/bookings', [
                'room_id' => $room->id,
                'starts_at' => '2026-06-01',
                'ends_at' => '2026-06-03',
                'participants_count' => 2,
            ])
            ->assertCreated()
            ->assertJsonPath('data.status', 'confirmed');

        $this->assertDatabaseCount('bookings', 2);
    }

    public function test_store_booking_ignores_cancelled_booking_when_checking_conflicts(): void
    {
        $user = User::factory()->create();
        $room = $this->createRoom();
        $this->createBooking($room, BookingStatus::Cancelled, '2026-06-01T10:00:00Z', '2026-06-01T11:00:00Z');

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->validPayload($room))
            ->assertCreated()
            ->assertJsonPath('data.status', 'confirmed');

        $this->assertDatabaseCount('bookings', 2);
    }

    public function test_index_bookings_requires_authenticated_session(): void
    {
        $this->getJson('/api/bookings')
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Unauthenticated.',
            ]);
    }

    public function test_index_bookings_rejects_bearer_tokens(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('api-token')->plainTextToken;

        $this->withToken($token)
            ->getJson('/api/bookings')
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Unauthenticated.',
            ]);
    }

    public function test_cancel_booking_requires_authenticated_session(): void
    {
        $booking = $this->createBooking($this->createRoom(), BookingStatus::Confirmed, '2026-06-01T10:00:00Z', '2026-06-01T11:00:00Z');

        $this->patchJson("/api/bookings/{$booking->id}/cancel")
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Unauthenticated.',
            ]);
    }

    public function test_cancel_booking_rejects_bearer_tokens(): void
    {
        $user = User::factory()->create();
        $token = $user->createToken('api-token')->plainTextToken;
        $booking = $this->createBookingForUser($user, $this->createRoom(), BookingStatus::Confirmed, '2026-06-01T10:00:00Z', '2026-06-01T11:00:00Z');

        $this->withToken($token)
            ->patchJson("/api/bookings/{$booking->id}/cancel")
            ->assertUnauthorized()
            ->assertExactJson([
                'message' => 'Unauthenticated.',
            ]);
    }

    public function test_cancel_booking_without_csrf_token_returns_contract_419(): void
    {
        $this->app->instance('env', 'local');

        $user = User::factory()->create();
        $booking = $this->createBookingForUser($user, $this->createRoom(), BookingStatus::Confirmed, '2026-06-01T10:00:00Z', '2026-06-01T11:00:00Z');

        $this->actingAs($user)
            ->fromFrontend()
            ->patchJson("/api/bookings/{$booking->id}/cancel")
            ->assertStatus(419)
            ->assertExactJson([
                'message' => 'CSRF token mismatch.',
            ]);
    }

    public function test_cancel_booking_is_throttled_with_contract_message(): void
    {
        $user = User::factory()->create();
        $booking = $this->createBookingForUser($user, $this->createRoom(), BookingStatus::Confirmed, '2026-06-01T10:00:00Z', '2026-06-01T11:00:00Z');

        for ($i = 0; $i < 20; $i++) {
            $this->actingAs($user)
                ->patchJson("/api/bookings/{$booking->id}/cancel")
                ->assertOk();
        }

        $this->actingAs($user)
            ->patchJson("/api/bookings/{$booking->id}/cancel")
            ->assertTooManyRequests()
            ->assertExactJson([
                'message' => 'Too many attempts. Please try again later.',
            ]);
    }

    public function test_authenticated_user_can_cancel_their_own_booking(): void
    {
        $user = User::factory()->create();
        $room = $this->createRoom();
        $booking = $this->createBookingForUser($user, $room, BookingStatus::Confirmed, '2026-06-01T10:00:00Z', '2026-06-01T11:00:00Z');

        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-06-01T09:05:00Z'));

        $this->actingAs($user)
            ->patchJson("/api/bookings/{$booking->id}/cancel")
            ->assertOk()
            ->assertExactJson([
                'data' => [
                    'id' => $booking->id,
                    'room' => [
                        'id' => $room->id,
                        'name' => 'Small Meeting Room',
                        'capacity' => 4,
                    ],
                    'starts_at' => '2026-06-01',
                    'ends_at' => '2026-06-02',
                    'participants_count' => 2,
                    'status' => 'cancelled',
                    'created_at' => '2026-06-01T09:00:00Z',
                    'updated_at' => '2026-06-01T09:05:00Z',
                ],
            ])
            ->assertJsonMissingPath('data.user')
            ->assertJsonMissingPath('data.user_id')
            ->assertJsonMissingPath('data.room_id');

        $this->assertDatabaseHas('bookings', [
            'id' => $booking->id,
            'user_id' => $user->id,
            'status' => BookingStatus::Cancelled->value,
        ]);
    }

    public function test_authenticated_user_can_cancel_their_own_pending_booking(): void
    {
        $user = User::factory()->create();
        $booking = $this->createBookingForUser($user, $this->createRoom(), BookingStatus::Pending, '2026-06-01T10:00:00Z', '2026-06-01T11:00:00Z');

        $this->actingAs($user)
            ->patchJson("/api/bookings/{$booking->id}/cancel")
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled');

        $this->assertDatabaseHas('bookings', [
            'id' => $booking->id,
            'status' => BookingStatus::Cancelled->value,
        ]);
    }

    public function test_cancel_booking_ignores_request_body_fields(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $booking = $this->createBookingForUser($user, $this->createRoom(), BookingStatus::Confirmed, '2026-06-01T10:00:00Z', '2026-06-01T11:00:00Z');

        $this->actingAs($user)
            ->patchJson("/api/bookings/{$booking->id}/cancel", [
                'user_id' => $otherUser->id,
                'status' => BookingStatus::Confirmed->value,
                'room_id' => 999,
                'starts_at' => '2026-06-02',
                'ends_at' => '2026-06-03',
                'participants_count' => 99,
            ])
            ->assertOk()
            ->assertJsonPath('data.status', 'cancelled')
            ->assertJsonPath('data.starts_at', '2026-06-01')
            ->assertJsonPath('data.ends_at', '2026-06-02')
            ->assertJsonPath('data.participants_count', 2);

        $this->assertDatabaseHas('bookings', [
            'id' => $booking->id,
            'user_id' => $user->id,
            'room_id' => $booking->room_id,
            'participants_count' => 2,
            'status' => BookingStatus::Cancelled->value,
        ]);
    }

    public function test_cancel_booking_returns_not_found_for_other_users_booking(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $booking = $this->createBookingForUser($otherUser, $this->createRoom(), BookingStatus::Confirmed, '2026-06-01T10:00:00Z', '2026-06-01T11:00:00Z');

        $this->actingAs($user)
            ->patchJson("/api/bookings/{$booking->id}/cancel")
            ->assertNotFound()
            ->assertExactJson([
                'message' => 'Not found.',
            ]);

        $this->assertDatabaseHas('bookings', [
            'id' => $booking->id,
            'user_id' => $otherUser->id,
            'room_id' => $booking->room_id,
            'status' => BookingStatus::Confirmed->value,
        ]);
    }

    public function test_cancel_booking_returns_not_found_for_missing_booking(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->patchJson('/api/bookings/999/cancel')
            ->assertNotFound()
            ->assertExactJson([
                'message' => 'Not found.',
            ]);
    }

    public function test_cancel_booking_returns_not_found_for_non_numeric_booking_id(): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->patchJson('/api/bookings/not-a-number/cancel')
            ->assertNotFound()
            ->assertExactJson([
                'message' => 'Not found.',
            ]);
    }

    public function test_cancel_booking_is_idempotent_for_already_cancelled_booking(): void
    {
        $user = User::factory()->create();
        $booking = $this->createBookingForUser($user, $this->createRoom(), BookingStatus::Cancelled, '2026-06-01T10:00:00Z', '2026-06-01T11:00:00Z');
        $originalUpdatedAt = $booking->updated_at->clone();

        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-06-01T09:05:00Z'));

        $this->actingAs($user)
            ->patchJson("/api/bookings/{$booking->id}/cancel")
            ->assertOk()
            ->assertJsonPath('data.id', $booking->id)
            ->assertJsonPath('data.status', 'cancelled')
            ->assertJsonPath('data.updated_at', '2026-06-01T09:00:00Z');

        $this->assertDatabaseHas('bookings', [
            'id' => $booking->id,
            'status' => BookingStatus::Cancelled->value,
        ]);
        $this->assertTrue($booking->refresh()->updated_at->equalTo($originalUpdatedAt));
    }

    public function test_cancelled_booking_no_longer_blocks_the_time_range(): void
    {
        $user = User::factory()->create();
        $room = $this->createRoom();
        $booking = $this->createBookingForUser($user, $room, BookingStatus::Confirmed, '2026-06-01T10:00:00Z', '2026-06-01T11:00:00Z');

        $this->actingAs($user)
            ->patchJson("/api/bookings/{$booking->id}/cancel")
            ->assertOk();

        $this->actingAs(User::factory()->create())
            ->postJson('/api/bookings', $this->validPayload($room))
            ->assertCreated()
            ->assertJsonPath('data.status', 'confirmed');

        $this->assertDatabaseCount('bookings', 2);
    }

    public function test_authenticated_user_can_list_only_their_paginated_bookings_with_rooms(): void
    {
        $user = User::factory()->create();
        $otherUser = User::factory()->create();
        $room = $this->createRoom();
        $otherRoom = Room::create([
            'name' => 'Conference Room',
            'capacity' => 8,
        ]);

        $laterBooking = $this->createBookingForUser($user, $room, BookingStatus::Confirmed, '2026-06-03', '2026-06-04');
        $earlierBooking = $this->createBookingForUser($user, $otherRoom, BookingStatus::Pending, '2026-06-01', '2026-06-02');
        $otherUserBooking = $this->createBookingForUser($otherUser, $room, BookingStatus::Confirmed, '2026-06-01', '2026-06-02');

        $response = $this->actingAs($user)
            ->getJson('/api/bookings')
            ->assertOk()
            ->assertJsonPath('data.0.id', $earlierBooking->id)
            ->assertJsonPath('data.0.room', [
                'id' => $otherRoom->id,
                'name' => 'Conference Room',
                'capacity' => 8,
            ])
            ->assertJsonPath('data.1.id', $laterBooking->id)
            ->assertJsonPath('meta.current_page', 1)
            ->assertJsonPath('meta.per_page', 15)
            ->assertJsonPath('meta.total', 2)
            ->assertJsonStructure([
                'data',
                'links' => ['first', 'last', 'prev', 'next'],
                'meta' => ['current_page', 'from', 'last_page', 'per_page', 'to', 'total'],
            ])
            ->assertJsonPath('links', fn (array $links): bool => array_keys($links) === ['first', 'last', 'prev', 'next'])
            ->assertJsonPath('meta', fn (array $meta): bool => array_keys($meta) === ['current_page', 'from', 'last_page', 'per_page', 'to', 'total'])
            ->assertJsonMissingPath('data.0.user')
            ->assertJsonMissingPath('data.0.user_id')
            ->assertJsonMissingPath('data.0.room_id');

        $returnedBookingIds = array_column($response->json('data'), 'id');

        $this->assertSame([$earlierBooking->id, $laterBooking->id], $returnedBookingIds);
        $this->assertNotContains($otherUserBooking->id, $returnedBookingIds);
    }

    public function test_index_bookings_filters_by_status_and_sorts_with_pagination_links_preserving_query(): void
    {
        $user = User::factory()->create();
        $room = $this->createRoom();

        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-06-01T09:01:00Z'));
        $this->createBookingForUser($user, $room, BookingStatus::Confirmed, '2026-06-01', '2026-06-02');
        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-06-01T09:02:00Z'));
        $oldestPending = $this->createBookingForUser($user, $room, BookingStatus::Pending, '2026-06-02', '2026-06-03');
        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-06-01T09:03:00Z'));
        $newestPending = $this->createBookingForUser($user, $room, BookingStatus::Pending, '2026-06-03', '2026-06-04');
        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-06-01T09:04:00Z'));
        $this->createBookingForUser($user, $room, BookingStatus::Cancelled, '2026-06-04', '2026-06-05');
        CarbonImmutable::setTestNow(CarbonImmutable::parse('2026-06-01T09:00:00Z'));

        $this->actingAs($user)
            ->getJson('/api/bookings?status=pending&sort=created_at&direction=desc&per_page=1&page=1')
            ->assertOk()
            ->assertJsonPath('data.0.id', $newestPending->id)
            ->assertJsonPath('meta.current_page', 1)
            ->assertJsonPath('meta.per_page', 1)
            ->assertJsonPath('meta.total', 2)
            ->assertJsonPath('links.next', fn (?string $next): bool => $next !== null
                && str_contains($next, 'status=pending')
                && str_contains($next, 'sort=created_at')
                && str_contains($next, 'direction=desc')
                && str_contains($next, 'per_page=1'));

        $this->actingAs($user)
            ->getJson('/api/bookings?status=pending&sort=created_at&direction=desc&per_page=1&page=2')
            ->assertOk()
            ->assertJsonPath('data.0.id', $oldestPending->id)
            ->assertJsonPath('meta.current_page', 2);
    }

    #[DataProvider('invalidIndexBookingQueryParams')]
    public function test_index_bookings_rejects_invalid_query_params(array $query, string $field): void
    {
        $user = User::factory()->create();

        $this->actingAs($user)
            ->getJson('/api/bookings?'.http_build_query($query))
            ->assertUnprocessable()
            ->assertJsonValidationErrors($field);
    }

    /**
     * @return array<string, array{array<string, mixed>, string}>
     */
    public static function invalidIndexBookingQueryParams(): array
    {
        return [
            'invalid status' => [['status' => 'active'], 'status'],
            'invalid sort' => [['sort' => 'ends_at'], 'sort'],
            'invalid direction' => [['direction' => 'sideways'], 'direction'],
            'page below minimum' => [['page' => 0], 'page'],
            'per page below minimum' => [['per_page' => 0], 'per_page'],
            'per page above maximum' => [['per_page' => 101], 'per_page'],
            'user id filter is prohibited' => [['user_id' => 1], 'user_id'],
            'unknown query param is prohibited' => [['room_id' => 1], 'room_id'],
        ];
    }

    public function test_store_booking_allows_same_time_range_in_different_room(): void
    {
        $user = User::factory()->create();
        $blockedRoom = $this->createRoom();
        $availableRoom = Room::create([
            'name' => 'Conference Room',
            'capacity' => 8,
        ]);
        $this->createBooking($blockedRoom, BookingStatus::Confirmed, '2026-06-01T10:00:00Z', '2026-06-01T11:00:00Z');

        $this->actingAs($user)
            ->postJson('/api/bookings', $this->validPayload($availableRoom))
            ->assertCreated()
            ->assertJsonPath('data.room.id', $availableRoom->id);

        $this->assertDatabaseCount('bookings', 2);
    }

    /**
     * @return array<string, array{string, string}>
     */
    public static function overlappingTimeRanges(): array
    {
        return [
            'exact same date range' => ['2026-06-02', '2026-06-05'],
            'new starts inside existing' => ['2026-06-03', '2026-06-06'],
            'new ends inside existing' => ['2026-06-01', '2026-06-03'],
            'new contains existing' => ['2026-06-01', '2026-06-06'],
            'existing contains new' => ['2026-06-03', '2026-06-04'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    private function validPayload(?Room $room = null): array
    {
        $room ??= $this->createRoom();

        return [
            'room_id' => $room->id,
            'starts_at' => '2026-06-01',
            'ends_at' => '2026-06-02',
            'participants_count' => 3,
        ];
    }

    private function createRoom(): Room
    {
        return Room::create([
            'name' => 'Small Meeting Room',
            'capacity' => 4,
        ]);
    }

    private function createBooking(Room $room, BookingStatus $status, string $startsAt, string $endsAt): Booking
    {
        return $this->createBookingForUser(User::factory()->create(), $room, $status, $startsAt, $endsAt);
    }

    private function createBookingForUser(User $user, Room $room, BookingStatus $status, string $startsAt, string $endsAt): Booking
    {
        $startDate = CarbonImmutable::parse($startsAt, 'UTC')->toDateString();
        $endDate = CarbonImmutable::parse($endsAt, 'UTC')->toDateString();

        if ($endDate <= $startDate) {
            $endDate = CarbonImmutable::parse($startDate, 'UTC')->addDay()->toDateString();
        }

        $booking = new Booking([
            'room_id' => $room->id,
            'starts_at' => $startDate,
            'ends_at' => $endDate,
            'participants_count' => 2,
        ]);
        $booking->user()->associate($user);
        $booking->status = $status;
        $booking->save();

        return $booking;
    }

    private function fromFrontend(): self
    {
        return $this->withHeaders([
            'Origin' => 'http://localhost:5173',
            'Referer' => 'http://localhost:5173/bookings',
        ]);
    }
}
