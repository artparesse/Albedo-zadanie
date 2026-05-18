<?php

namespace App\Http\Controllers;

use App\Http\Requests\IndexRoomsRequest;
use App\Http\Resources\RoomResource;
use App\Models\Room;
use Illuminate\Http\Resources\Json\AnonymousResourceCollection;

class RoomController extends Controller
{
    public function index(IndexRoomsRequest $request): AnonymousResourceCollection
    {
        $validated = $request->validated();
        $sort = $validated['sort'] ?? 'id';
        $direction = $validated['direction'] ?? 'asc';

        return RoomResource::collection(
            Room::query()
                ->orderBy($sort, $direction)
                ->get()
        );
    }
}
