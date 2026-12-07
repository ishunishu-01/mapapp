<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\PublicMapController;
use Illuminate\Support\Facades\Route;

// Public read-only Travel API
Route::get('/hotels', [PublicMapController::class, 'index']);

// Admin Authentication (Laravel Sanctum Bearer Token)
Route::post('/admin/login', [AdminController::class, 'login']);
Route::middleware('auth:sanctum')->group(function () {
    Route::get('/auth/me', [AdminController::class, 'me']);
    Route::post('/admin/logout', [AdminController::class, 'logout']);
});

// Protected Admin-Only CRUD API
Route::middleware(['auth:sanctum', 'admin'])->prefix('/admin')->group(function () {
    Route::post('/hotels', [AdminController::class, 'storeHotel']);
    Route::put('/hotels/{id}', [AdminController::class, 'updateHotel']);
    Route::delete('/hotels/{id}', [AdminController::class, 'destroyHotel']);

    Route::post('/spots', [AdminController::class, 'storeSpot']);
    Route::put('/spots/{id}', [AdminController::class, 'updateSpot']);
    Route::delete('/spots/{id}', [AdminController::class, 'destroySpot']);

    Route::post('/upload', [AdminController::class, 'uploadPhoto']);
});
