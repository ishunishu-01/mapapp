<?php

namespace App\Http\Controllers;

use App\Models\Hotel;
use App\Models\TouristSpot;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class AdminController extends Controller
{
    public function me(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user && $user->is_admin) {
            return response()->json([
                'authenticated' => true,
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                ],
            ]);
        }

        return response()->json(['authenticated' => false, 'user' => null], 401);
    }

    public function login(Request $request): JsonResponse
    {
        $credentials = $request->validate([
            'email' => ['required', 'email'],
            'password' => ['required', 'string'],
        ]);

        $user = User::where('email', $credentials['email'])->first();

        if (!$user || !Hash::check($credentials['password'], $user->password)) {
            return response()->json([
                'ok' => false,
                'error' => 'Invalid email or password.',
            ], 422);
        }

        if (!$user->is_admin) {
            return response()->json([
                'ok' => false,
                'error' => 'This account does not have admin access.',
            ], 403);
        }

        $token = $user->createToken('admin-token')->plainTextToken;

        return response()->json([
            'ok' => true,
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
            ],
        ]);
    }

    public function logout(Request $request): JsonResponse
    {
        $request->user()?->currentAccessToken()?->delete();
        return response()->json(['ok' => true]);
    }

    public function storeHotel(Request $request): JsonResponse
    {
        $data = $this->validateHotel($request);
        $hotel = Hotel::create($data);
        return response()->json(['ok' => true, 'hotel' => $hotel], 201);
    }

    public function updateHotel(Request $request, int $id): JsonResponse
    {
        $hotel = Hotel::findOrFail($id);
        $data = $this->validateHotel($request);
        $hotel->update($data);
        return response()->json(['ok' => true, 'hotel' => $hotel->fresh()]);
    }

    public function destroyHotel(int $id): JsonResponse
    {
        $hotel = Hotel::findOrFail($id);
        $hotel->delete();
        return response()->json(['ok' => true]);
    }

    public function storeSpot(Request $request): JsonResponse
    {
        $data = $this->validateSpot($request);
        $spot = TouristSpot::create($data);
        return response()->json(['ok' => true, 'spot' => $spot], 201);
    }

    public function updateSpot(Request $request, int $id): JsonResponse
    {
        $spot = TouristSpot::findOrFail($id);
        $data = $this->validateSpot($request);
        $spot->update($data);
        return response()->json(['ok' => true, 'spot' => $spot->fresh()]);
    }

    public function destroySpot(int $id): JsonResponse
    {
        $spot = TouristSpot::findOrFail($id);
        $spot->delete();
        return response()->json(['ok' => true]);
    }

    public function uploadPhoto(Request $request): JsonResponse
    {
        $request->validate([
            'photo' => ['required', 'image', 'max:5120'],
        ]);

        $path = $request->file('photo')->store('uploads', 'public');
        $url = $request->getSchemeAndHttpHost() . '/storage/' . $path;

        return response()->json(['ok' => true, 'url' => $url], 201);
    }

    private function validateHotel(Request $request): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'category' => ['nullable', 'string', 'max:60'],
            'city' => ['nullable', 'string', 'max:100'],
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lng' => ['required', 'numeric', 'between:-180,180'],
            'price_lkr' => ['nullable', 'integer', 'min:0'],
            'photo_url' => ['nullable', 'string', 'max:2000'],
            'description' => ['nullable', 'string', 'max:3000'],
        ]);

        $data['category'] = trim((string) ($data['category'] ?? '')) ?: 'Hotel';
        $data['city'] = trim((string) ($data['city'] ?? ''));
        $data['price_lkr'] = (int) ($data['price_lkr'] ?? 0);
        return $data;
    }

    private function validateSpot(Request $request): array
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:160'],
            'category' => ['nullable', 'string', 'max:60'],
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lng' => ['required', 'numeric', 'between:-180,180'],
            'photo_url' => ['nullable', 'string', 'max:2000'],
            'description' => ['nullable', 'string', 'max:3000'],
        ]);

        $data['category'] = trim((string) ($data['category'] ?? '')) ?: 'Attraction';
        return $data;
    }
}
