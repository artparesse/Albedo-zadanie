<?php

namespace App\Http\Controllers;

use App\Actions\Bookings\CreateBooking;
use App\Enums\BookingStatus;
use App\Exceptions\BookingConflictException;
use App\Http\Requests\IndexBookingsRequest;
use App\Http\Requests\StoreBookingRequest;
use App\Http\Resources\BookingResource;
use Illuminate\Database\QueryException;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class BookingController extends Controller
{
    public function index(IndexBookingsRequest $request): JsonResponse
    {
        $validated = $request->validated();
        $sort = $validated['sort'] ?? 'starts_at';
        $direction = $validated['direction'] ?? 'asc';
        $perPage = (int) ($validated['per_page'] ?? 15);

        $query = $request->user()
            ->bookings()
            ->with('room')
            ->orderBy($sort, $direction);

        if (isset($validated['status'])) {
            $query->where('status', $validated['status']);
        }

        $bookings = $query->paginate($perPage)->withQueryString();

        return response()->json([
            'data' => BookingResource::collection($bookings->getCollection())->resolve($request),
            'links' => [
                'first' => $bookings->url(1),
                'last' => $bookings->url($bookings->lastPage()),
                'prev' => $bookings->previousPageUrl(),
                'next' => $bookings->nextPageUrl(),
            ],
            'meta' => [
                'current_page' => $bookings->currentPage(),
                'from' => $bookings->firstItem(),
                'last_page' => $bookings->lastPage(),
                'per_page' => $bookings->perPage(),
                'to' => $bookings->lastItem(),
                'total' => $bookings->total(),
            ],
        ]);
    }

    public function store(StoreBookingRequest $request, CreateBooking $createBooking): BookingResource|JsonResponse
    {
        $validated = $request->validated();

        try {
            $booking = $createBooking->handle($request->user(), $validated);
        } catch (BookingConflictException) {
            return $this->bookingConflictResponse();
        } catch (QueryException $exception) {
            if ($exception->getCode() === '23P01') {
                return $this->bookingConflictResponse();
            }

            throw $exception;
        }

        return (new BookingResource($booking))->response()->setStatusCode(201);
    }

    public function cancel(Request $request, int $id): BookingResource|JsonResponse
    {
        $booking = $request->user()
            ->bookings()
            ->with('room')
            ->find($id);

        if ($booking === null) {
            return response()->json([
                'message' => 'Not found.',
            ], 404);
        }

        if ($booking->status !== BookingStatus::Cancelled) {
            $booking->status = BookingStatus::Cancelled;
            $booking->save();
        }

        return new BookingResource($booking);
    }

    private function bookingConflictResponse(): JsonResponse
    {
        return response()->json([
            'message' => 'Room is already booked for the selected time range.',
            'code' => 'BOOKING_TIME_CONFLICT',
            'errors' => [
                'starts_at' => ['Room is already booked for the selected time range.'],
                'ends_at' => ['Room is already booked for the selected time range.'],
            ],
        ], 409);
    }
}
