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
        return response()->json([
            'ok' => true,
            'hotels' => Hotel::orderByDesc('id')->get(),
            'spots' => TouristSpot::orderByDesc('id')->get(),
        ]);
    }
}
