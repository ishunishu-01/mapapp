<?php

namespace App\Http\Controllers;

use App\Models\Hotel;
use App\Models\TouristSpot;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\Rule;

class AdminController extends Controller
{
    public function me(Request $request): JsonResponse
    {
        $user = $request->user();
        if ($user && $user->is_active) {
            $user->load('hotel:id,owner_id,name,city,category,lat,lng,price_lkr,photo_url,description,amenities');
            return response()->json([
                'authenticated' => true,
                'user' => [
                    'id' => $user->id,
                    'name' => $user->name,
                    'email' => $user->email,
                    'role' => $user->role ?: ($user->is_admin ? User::ROLE_ADMIN : User::ROLE_USER),
                    'is_admin' => $user->isAdmin(),
                    'is_active' => (bool) $user->is_active,
                    'phone' => $user->phone,
                    'hotel' => $user->hotel,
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

        if (!$user->isAdmin()) {
            return response()->json([
                'ok' => false,
                'error' => 'This account does not have system admin access.',
            ], 403);
        }

        if (!$user->is_active) {
            return response()->json([
                'ok' => false,
                'error' => 'This admin account is deactivated.',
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
                'role' => User::ROLE_ADMIN,
                'is_admin' => true,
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
        $hotel = Hotel::create($data)->load(['owner:id,name,email', 'packages']);
        return response()->json(['ok' => true, 'hotel' => $hotel], 201);
    }

    public function updateHotel(Request $request, int $id): JsonResponse
    {
        $hotel = Hotel::findOrFail($id);
        $data = $this->validateHotel($request, $hotel->id);
        $hotel->update($data);
        return response()->json([
            'ok' => true,
            'hotel' => $hotel->fresh()->load(['owner:id,name,email', 'packages']),
        ]);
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

    // ---------------------------------------------------------
    // Admin User & Hotel Owner Management
    // ---------------------------------------------------------

    public function listUsers(): JsonResponse
    {
        $users = User::with('hotel:id,owner_id,name,city')
            ->orderByDesc('id')
            ->get()
            ->map(fn (User $u) => [
                'id' => $u->id,
                'name' => $u->name,
                'email' => $u->email,
                'role' => $u->role ?: ($u->is_admin ? User::ROLE_ADMIN : User::ROLE_USER),
                'phone' => $u->phone,
                'is_admin' => $u->isAdmin(),
                'is_active' => (bool) $u->is_active,
                'hotel' => $u->hotel,
                'created_at' => $u->created_at,
            ]);

        return response()->json(['ok' => true, 'users' => $users]);
    }

    public function storeUser(Request $request): JsonResponse
    {
        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:160', 'unique:users,email'],
            'password' => ['required', 'string', 'min:6', 'max:100'],
            'role' => ['required', Rule::in([User::ROLE_ADMIN, User::ROLE_HOTEL_OWNER, User::ROLE_USER])],
            'phone' => ['nullable', 'string', 'max:30'],
            'is_active' => ['nullable', 'boolean'],
            'hotel_id' => ['nullable', 'integer', 'exists:hotels,id'],
        ]);

        if ($data['role'] === User::ROLE_HOTEL_OWNER && !empty($data['hotel_id'])) {
            $existing = Hotel::find($data['hotel_id']);
            if ($existing && $existing->owner_id) {
                return response()->json([
                    'ok' => false,
                    'error' => "Hotel '{$existing->name}' already has an assigned owner. Unassign it first.",
                ], 422);
            }
        }

        $user = User::create([
            'name' => trim($data['name']),
            'email' => strtolower(trim($data['email'])),
            'password' => Hash::make($data['password']),
            'role' => $data['role'],
            'phone' => trim((string) ($data['phone'] ?? '')) ?: null,
            'is_admin' => $data['role'] === User::ROLE_ADMIN,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true,
        ]);

        if ($user->role === User::ROLE_HOTEL_OWNER && !empty($data['hotel_id'])) {
            Hotel::where('id', $data['hotel_id'])->update(['owner_id' => $user->id]);
        }

        $user->load('hotel:id,owner_id,name,city');
        return response()->json(['ok' => true, 'user' => $user], 201);
    }

    public function updateUser(Request $request, int $id): JsonResponse
    {
        $user = User::findOrFail($id);

        $data = $request->validate([
            'name' => ['required', 'string', 'max:120'],
            'email' => ['required', 'email', 'max:160', Rule::unique('users', 'email')->ignore($user->id)],
            'password' => ['nullable', 'string', 'min:6', 'max:100'],
            'role' => ['required', Rule::in([User::ROLE_ADMIN, User::ROLE_HOTEL_OWNER, User::ROLE_USER])],
            'phone' => ['nullable', 'string', 'max:30'],
            'is_active' => ['nullable', 'boolean'],
            'hotel_id' => ['nullable', 'integer', 'exists:hotels,id'],
        ]);

        if ($user->id === $request->user()->id && ($data['role'] !== User::ROLE_ADMIN || (isset($data['is_active']) && !$data['is_active']))) {
            return response()->json([
                'ok' => false,
                'error' => 'You cannot remove your own admin role or deactivate your own account.',
            ], 422);
        }

        if ($data['role'] === User::ROLE_HOTEL_OWNER && !empty($data['hotel_id'])) {
            $targetHotel = Hotel::find($data['hotel_id']);
            if ($targetHotel && $targetHotel->owner_id && (int) $targetHotel->owner_id !== (int) $user->id) {
                return response()->json([
                    'ok' => false,
                    'error' => "Hotel '{$targetHotel->name}' already belongs to another owner.",
                ], 422);
            }
        }

        $payload = [
            'name' => trim($data['name']),
            'email' => strtolower(trim($data['email'])),
            'role' => $data['role'],
            'phone' => trim((string) ($data['phone'] ?? '')) ?: null,
            'is_admin' => $data['role'] === User::ROLE_ADMIN,
            'is_active' => array_key_exists('is_active', $data) ? (bool) $data['is_active'] : $user->is_active,
        ];

        if (!empty($data['password'])) {
            $payload['password'] = Hash::make($data['password']);
        }

        $user->update($payload);

        // Sync 1-to-1 hotel ownership
        Hotel::where('owner_id', $user->id)->update(['owner_id' => null]);
        if ($user->role === User::ROLE_HOTEL_OWNER && !empty($data['hotel_id'])) {
            Hotel::where('id', $data['hotel_id'])->update(['owner_id' => $user->id]);
        }

        return response()->json([
            'ok' => true,
            'user' => $user->fresh()->load('hotel:id,owner_id,name,city'),
        ]);
    }

    public function destroyUser(Request $request, int $id): JsonResponse
    {
        $user = User::findOrFail($id);
        if ($user->id === $request->user()->id) {
            return response()->json([
                'ok' => false,
                'error' => 'You cannot delete your currently logged-in admin account.',
            ], 422);
        }

        $user->tokens()->delete();
        $user->delete();

        return response()->json(['ok' => true]);
    }

    private function validateHotel(Request $request, ?int $editingHotelId = null): array
    {
        $data = $request->validate([
            'owner_id' => ['nullable', 'integer', 'exists:users,id'],
            'name' => ['required', 'string', 'max:160'],
            'category' => ['nullable', 'string', 'max:60'],
            'city' => ['nullable', 'string', 'max:100'],
            'lat' => ['required', 'numeric', 'between:-90,90'],
            'lng' => ['required', 'numeric', 'between:-180,180'],
            'price_lkr' => ['nullable', 'integer', 'min:0'],
            'photo_url' => ['nullable', 'string', 'max:2000'],
            'description' => ['nullable', 'string', 'max:3000'],
        ]);

        if (!empty($data['owner_id'])) {
            $owner = User::find($data['owner_id']);
            if (!$owner || !$owner->isHotelOwner()) {
                abort(response()->json([
                    'ok' => false,
                    'error' => 'Selected user must have the Hotel Owner role.',
                ], 422));
            }
            $otherHotel = Hotel::where('owner_id', $owner->id)
                ->when($editingHotelId, fn ($q) => $q->where('id', '!=', $editingHotelId))
                ->first();
            if ($otherHotel) {
                abort(response()->json([
                    'ok' => false,
                    'error' => "Owner '{$owner->name}' is already assigned to '{$otherHotel->name}'. Each hotel has one owner.",
                ], 422));
            }
        } else {
            $data['owner_id'] = null;
        }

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
