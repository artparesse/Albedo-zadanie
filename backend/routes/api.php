<?php

use App\Http\Controllers\AuthController;
use App\Http\Controllers\BookingController;
use App\Http\Controllers\RoomController;
use Illuminate\Support\Facades\Route;

Route::get('/health', fn () => response()->json([
    'data' => [
        'status' => 'ok',
    ],
]));

Route::middleware(['reject.bearer', 'throttle:public-auth'])->group(function (): void {
    Route::post('/register', [AuthController::class, 'register']);
    Route::post('/login', [AuthController::class, 'login']);
});

Route::get('/rooms', [RoomController::class, 'index']);

Route::middleware(['reject.bearer', 'auth:sanctum'])->group(function (): void {
    Route::post('/logout', [AuthController::class, 'logout']);
    Route::get('/me', [AuthController::class, 'me']);
    Route::get('/bookings', [BookingController::class, 'index']);
    Route::post('/bookings', [BookingController::class, 'store'])->middleware('throttle:20,1');
    Route::patch('/bookings/{id}/cancel', [BookingController::class, 'cancel'])
        ->middleware('throttle:20,1')
        ->whereNumber('id');
});
