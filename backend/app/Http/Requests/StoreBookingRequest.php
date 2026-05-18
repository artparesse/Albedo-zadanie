<?php

namespace App\Http\Requests;

use App\Models\Room;
use Carbon\CarbonImmutable;
use Carbon\Exceptions\InvalidFormatException;
use Illuminate\Foundation\Http\FormRequest;
use Illuminate\Validation\Rule;

class StoreBookingRequest extends FormRequest
{
    /**
     * @return array<string, list<mixed>>
     */
    public function rules(): array
    {
        return [
            'room_id' => ['required', 'integer', Rule::exists('rooms', 'id')],
            'starts_at' => [
                'required',
                'string',
                'regex:/^\d{4}-\d{2}-\d{2}$/',
                $this->startsAtIsNotInPast(),
            ],
            'ends_at' => [
                'required',
                'string',
                'regex:/^\d{4}-\d{2}-\d{2}$/',
                $this->endsAtIsAfterStartsAt(),
            ],
            'participants_count' => [
                'required',
                'integer',
                'min:1',
                $this->participantsCountDoesNotExceedRoomCapacity(),
            ],
            'user_id' => ['prohibited'],
            'status' => ['prohibited'],
            'created_at' => ['prohibited'],
            'updated_at' => ['prohibited'],
        ];
    }

    private function startsAtIsNotInPast(): callable
    {
        return function (string $attribute, mixed $value, callable $fail): void {
            $startsAt = $this->parseStayDate($value);

            if ($startsAt === null) {
                $fail("The {$attribute} field must be a valid date in YYYY-MM-DD format.");

                return;
            }

            if ($startsAt->lt(CarbonImmutable::today('UTC'))) {
                $fail("The {$attribute} field must not be in the past.");
            }
        };
    }

    private function endsAtIsAfterStartsAt(): callable
    {
        return function (string $attribute, mixed $value, callable $fail): void {
            $endsAt = $this->parseStayDate($value);
            $startsAt = $this->parseStayDate($this->input('starts_at'));

            if ($endsAt === null) {
                $fail("The {$attribute} field must be a valid date in YYYY-MM-DD format.");

                return;
            }

            if ($startsAt !== null && $endsAt->lte($startsAt)) {
                $fail("The {$attribute} field must be after starts_at.");
            }
        };
    }

    private function participantsCountDoesNotExceedRoomCapacity(): callable
    {
        return function (string $attribute, mixed $value, callable $fail): void {
            $roomId = $this->input('room_id');

            if (! is_numeric($roomId)) {
                return;
            }

            $capacity = Room::query()
                ->whereKey((int) $roomId)
                ->value('capacity');

            if ($capacity !== null && is_numeric($value) && (int) $value > (int) $capacity) {
                $fail("The {$attribute} field must not be greater than room capacity.");
            }
        };
    }

    private function parseStayDate(mixed $value): ?CarbonImmutable
    {
        if (! is_string($value)) {
            return null;
        }

        try {
            $date = CarbonImmutable::createFromFormat('Y-m-d', $value, 'UTC');
        } catch (InvalidFormatException) {
            return null;
        }

        if ($date instanceof CarbonImmutable && $date->format('Y-m-d') === $value) {
            return $date->startOfDay();
        }

        return null;
    }
}
