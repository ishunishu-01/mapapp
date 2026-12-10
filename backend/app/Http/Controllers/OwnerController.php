<?php

namespace App\Http\Controllers;

use App\Models\Hotel;
use App\Models\HotelPackage;
use App\Models\HotelPost;
use App\Models\User;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;

class OwnerController extends Controller
{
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

        if (!$user->isHotelOwner()) {
            return response()->json([
                'ok' => false,
                'error' => 'This account is not a Hotel Owner account.',
            ], 403);
        }

        if (!$user->is_active) {
            return response()->json([
                'ok' => false,
                'error' => 'Your Hotel Owner account has been deactivated by the administrator.',
            ], 403);
        }

        $token = $user->createToken('hotel-owner-token')->plainTextToken;
        $hotel = $user->hotel()->with(['packages', 'posts'])->first();

        return response()->json([
            'ok' => true,
            'token' => $token,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'phone' => $user->phone,
            ],
            'hotel' => $hotel,
        ]);
    }

    public function dashboard(Request $request): JsonResponse
    {
        $user = $request->user();
        $hotel = $user->hotel()->with(['packages', 'posts'])->first();

        return response()->json([
            'ok' => true,
            'user' => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'role' => $user->role,
                'phone' => $user->phone,
            ],
            'hotel' => $hotel,
        ]);
    }

    public function updateHotelThings(Request $request): JsonResponse
    {
        $hotel = $this->ownedHotelOrAbort($request->user());

        $data = $request->validate([
            'amenities' => ['required', 'array'],
            'amenities.*' => ['string', 'max:80'],
        ]);

        $clean = array_values(array_unique(array_filter(array_map(
            fn ($item) => trim((string) $item),
            $data['amenities']
        ))));

        $hotel->update(['amenities' => $clean]);

        return response()->json([
            'ok' => true,
            'hotel' => $hotel->fresh()->load(['packages', 'posts']),
        ]);
    }

    public function storePost(Request $request): JsonResponse
    {
        $hotel = $this->ownedHotelOrAbort($request->user());
        $data = $this->validatePost($request);
        $data['hotel_id'] = $hotel->id;

        $post = HotelPost::create($data);

        return response()->json(['ok' => true, 'post' => $post], 201);
    }

    public function updatePost(Request $request, int $id): JsonResponse
    {
        $hotel = $this->ownedHotelOrAbort($request->user());
        $post = HotelPost::where('hotel_id', $hotel->id)->findOrFail($id);

        $data = $this->validatePost($request);
        $post->update($data);

        return response()->json(['ok' => true, 'post' => $post->fresh()]);
    }

    public function destroyPost(Request $request, int $id): JsonResponse
    {
        $hotel = $this->ownedHotelOrAbort($request->user());
        $post = HotelPost::where('hotel_id', $hotel->id)->findOrFail($id);
        $post->delete();

        return response()->json(['ok' => true]);
    }

    public function storePackage(Request $request): JsonResponse
    {
        $hotel = $this->ownedHotelOrAbort($request->user());
        $data = $this->validatePackage($request);
        $data['hotel_id'] = $hotel->id;

        $package = HotelPackage::create($data);

        return response()->json(['ok' => true, 'package' => $package], 201);
    }

    public function updatePackage(Request $request, int $id): JsonResponse
    {
        $hotel = $this->ownedHotelOrAbort($request->user());
        $package = HotelPackage::where('hotel_id', $hotel->id)->findOrFail($id);

        $data = $this->validatePackage($request);
        $package->update($data);

        return response()->json(['ok' => true, 'package' => $package->fresh()]);
    }

    public function destroyPackage(Request $request, int $id): JsonResponse
    {
        $hotel = $this->ownedHotelOrAbort($request->user());
        $package = HotelPackage::where('hotel_id', $hotel->id)->findOrFail($id);
        $package->delete();

        return response()->json(['ok' => true]);
    }

    public function uploadPhoto(Request $request): JsonResponse
    {
        $this->ownedHotelOrAbort($request->user());

        $request->validate([
            'photo' => ['required', 'image', 'max:5120'],
        ]);

        $path = $request->file('photo')->store('uploads', 'public');
        $url = $request->getSchemeAndHttpHost() . '/storage/' . $path;

        return response()->json(['ok' => true, 'url' => $url], 201);
    }

    private function ownedHotelOrAbort(User $user): Hotel
    {
        $hotel = $user->hotel()->first();
        if (!$hotel) {
            abort(response()->json([
                'ok' => false,
                'error' => 'No hotel is assigned to your owner account yet. Ask System Admin to assign a hotel.',
            ], 422));
        }
        return $hotel;
    }

    private function validatePackage(Request $request): array
    {
        $data = $request->validate([
            'title' => ['required', 'string', 'max:160'],
            'price_lkr' => ['required', 'integer', 'min:0'],
            'duration' => ['nullable', 'string', 'max:80'],
            'included_things' => ['nullable', 'string', 'max:1000'],
            'photo_url' => ['nullable', 'string', 'max:2000'],
            'description' => ['nullable', 'string', 'max:3000'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $data['duration'] = trim((string) ($data['duration'] ?? ''));
        $data['is_active'] = array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true;
        return $data;
    }

    private function validatePost(Request $request): array
    {
        $data = $request->validate([
            'title' => ['nullable', 'string', 'max:160'],
            'image_url' => ['required', 'string', 'max:2000'],
            'caption' => ['nullable', 'string', 'max:2000'],
            'is_active' => ['nullable', 'boolean'],
        ]);

        $data['title'] = trim((string) ($data['title'] ?? ''));
        $data['image_url'] = trim((string) $data['image_url']);
        $data['is_active'] = array_key_exists('is_active', $data) ? (bool) $data['is_active'] : true;
        return $data;
    }
}
