<?php

namespace App\Actions\Bookings;

use App\Enums\BookingStatus;
use App\Exceptions\BookingConflictException;
use App\Models\Booking;
use App\Models\Room;
use App\Models\User;
use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Validation\ValidationException;

class CreateBooking
{
    /**
     * @param  array{room_id: int, starts_at: string, ends_at: string, participants_count: int}  $data
     */
    public function handle(User $user, array $data): Booking
    {
        $startsAt = CarbonImmutable::createFromFormat('Y-m-d', $data['starts_at'], 'UTC')->startOfDay();
        $endsAt = CarbonImmutable::createFromFormat('Y-m-d', $data['ends_at'], 'UTC')->startOfDay();

        return DB::transaction(function () use ($user, $data, $startsAt, $endsAt): Booking {
            $room = Room::query()
                ->whereKey($data['room_id'])
                ->lockForUpdate()
                ->first();

            if ($room === null) {
                throw ValidationException::withMessages([
                    'room_id' => ['The selected room id is invalid.'],
                ]);
            }

            if ((int) $data['participants_count'] > $room->capacity) {
                throw ValidationException::withMessages([
                    'participants_count' => ['The participants count field must not be greater than room capacity.'],
                ]);
            }

            $hasConflict = Booking::query()
                ->where('room_id', $room->id)
                ->whereIn('status', BookingStatus::blockingValues())
                ->where('starts_at', '<', $endsAt->toDateString())
                ->where('ends_at', '>', $startsAt->toDateString())
                ->exists();

            if ($hasConflict) {
                throw new BookingConflictException();
            }

            $booking = new Booking([
                'starts_at' => $startsAt->toDateString(),
                'ends_at' => $endsAt->toDateString(),
                'participants_count' => $data['participants_count'],
            ]);
            $booking->room()->associate($room);
            $booking->user()->associate($user);
            $booking->status = BookingStatus::Confirmed;
            $booking->save();

            return $booking->load('room');
        });
    }
}
