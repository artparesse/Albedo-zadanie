<?php

namespace App\Enums;

enum BookingStatus: string
{
    case Pending = 'pending';
    case Confirmed = 'confirmed';
    case Cancelled = 'cancelled';

    /**
     * @return list<string>
     */
    public static function blockingValues(): array
    {
        return [
            self::Pending->value,
            self::Confirmed->value,
        ];
    }
}
