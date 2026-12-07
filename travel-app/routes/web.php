<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\PublicMapController;
use Illuminate\Support\Facades\Route;

// Public read-only map data API
Route::get('/api/hotels', [PublicMapController::class, 'index']);

// Auth & session status
Route::get('/api/auth/me', [AdminController::class, 'me']);
Route::post('/api/admin/login', [AdminController::class, 'login']);
Route::post('/api/admin/logout', [AdminController::class, 'logout']);

// Protected Admin-only API endpoints
Route::middleware('admin')->prefix('/api/admin')->group(function () {
    Route::post('/hotels', [AdminController::class, 'storeHotel']);
    Route::put('/hotels/{id}', [AdminController::class, 'updateHotel']);
    Route::delete('/hotels/{id}', [AdminController::class, 'destroyHotel']);

    Route::post('/spots', [AdminController::class, 'storeSpot']);
    Route::put('/spots/{id}', [AdminController::class, 'updateSpot']);
    Route::delete('/spots/{id}', [AdminController::class, 'destroySpot']);
});

// React Single Page Application (Public '/' and Admin '/admin/*')
Route::view('/{any?}', 'app')->where('any', '^(?!api).*$');
