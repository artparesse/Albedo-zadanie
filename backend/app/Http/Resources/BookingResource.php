<?php

namespace App\Http\Resources;

use App\Enums\BookingStatus;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Carbon;

class BookingResource extends JsonResource
{
    /**
     * @return array{
     *     id: int,
     *     room: RoomResource,
     *     starts_at: string,
     *     ends_at: string,
     *     participants_count: int,
     *     status: string,
     *     created_at: string,
     *     updated_at: string
     * }
     */
    public function toArray(Request $request): array
    {
        return [
            'id' => $this->id,
            'room' => (new RoomResource($this->room))->resolve($request),
            'starts_at' => $this->formatStayDate($this->starts_at),
            'ends_at' => $this->formatStayDate($this->ends_at),
            'participants_count' => $this->participants_count,
            'status' => $this->status instanceof BookingStatus ? $this->status->value : $this->status,
            'created_at' => $this->formatDate($this->created_at),
            'updated_at' => $this->formatDate($this->updated_at),
        ];
    }

    private function formatDate(Carbon $date): string
    {
        return $date->clone()->utc()->format('Y-m-d\TH:i:s\Z');
    }

    private function formatStayDate(Carbon $date): string
    {
        return $date->format('Y-m-d');
    }
}
