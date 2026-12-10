<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\OwnerController;
use App\Http\Controllers\PublicMapController;
use App\Http\Controllers\VisitorAuthController;
use Illuminate\Support\Facades\Route;

// Public read-only Travel API
Route::get('/hotels', [PublicMapController::class, 'index']);

// Role Logins & Visitor Registration (Laravel Sanctum Bearer Token)
Route::post('/admin/login', [AdminController::class, 'login']);
Route::post('/owner/login', [OwnerController::class, 'login']);
Route::post('/user/register', [VisitorAuthController::class, 'register']);
Route::post('/user/login', [VisitorAuthController::class, 'login']);

Route::middleware('auth:sanctum')->group(function () {
    Route::get('/auth/me', [AdminController::class, 'me']);
    Route::post('/admin/logout', [AdminController::class, 'logout']);
    Route::post('/logout', [AdminController::class, 'logout']);
});

// Protected System Admin API (Hotels, Tourist Spots, Owners & Site Users)
// Note: Admins CANNOT create/edit hotel packages — only each Hotel's Owner can.
Route::middleware(['auth:sanctum', 'admin'])->prefix('/admin')->group(function () {
    Route::post('/hotels', [AdminController::class, 'storeHotel']);
    Route::put('/hotels/{id}', [AdminController::class, 'updateHotel']);
    Route::delete('/hotels/{id}', [AdminController::class, 'destroyHotel']);

    Route::post('/spots', [AdminController::class, 'storeSpot']);
    Route::put('/spots/{id}', [AdminController::class, 'updateSpot']);
    Route::delete('/spots/{id}', [AdminController::class, 'destroySpot']);

    Route::get('/users', [AdminController::class, 'listUsers']);
    Route::post('/users', [AdminController::class, 'storeUser']);
    Route::put('/users/{id}', [AdminController::class, 'updateUser']);
    Route::delete('/users/{id}', [AdminController::class, 'destroyUser']);

    Route::post('/upload', [AdminController::class, 'uploadPhoto']);
});

// Protected Hotel Owner API (Packages & Things strictly for their own assigned Hotel)
Route::middleware(['auth:sanctum', 'hotel_owner'])->prefix('/owner')->group(function () {
    Route::get('/dashboard', [OwnerController::class, 'dashboard']);
    Route::put('/hotel/things', [OwnerController::class, 'updateHotelThings']);
    Route::post('/packages', [OwnerController::class, 'storePackage']);
    Route::put('/packages/{id}', [OwnerController::class, 'updatePackage']);
    Route::delete('/packages/{id}', [OwnerController::class, 'destroyPackage']);
    Route::post('/posts', [OwnerController::class, 'storePost']);
    Route::put('/posts/{id}', [OwnerController::class, 'updatePost']);
    Route::delete('/posts/{id}', [OwnerController::class, 'destroyPost']);
    Route::post('/upload', [OwnerController::class, 'uploadPhoto']);
});
