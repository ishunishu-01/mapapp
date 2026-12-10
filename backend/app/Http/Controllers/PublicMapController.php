<?php

namespace App\Http\Controllers;

use App\Models\Hotel;
use App\Models\TouristSpot;
use Illuminate\Http\JsonResponse;

class PublicMapController extends Controller
{
    /**
     * Public read-only endpoint returning Hotels (Mid Points) and Admin-curated Tourist Spots.
     */
    public function index(): JsonResponse
    {
        $hotels = Hotel::with([
            'owner:id,name',
            'packages' => fn ($q) => $q->where('is_active', true)->orderByDesc('id'),
            'posts' => fn ($q) => $q->where('is_active', true)->orderByDesc('id'),
        ])->orderByDesc('id')->get();

        return response()->json([
            'ok' => true,
            'hotels' => $hotels,
            'spots' => TouristSpot::orderByDesc('id')->get(),
        ]);
    }
}
