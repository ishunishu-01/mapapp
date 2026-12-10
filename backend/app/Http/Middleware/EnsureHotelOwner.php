<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureHotelOwner
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (!$user || !$user->isHotelOwner() || !$user->is_active) {
            return response()->json([
                'ok' => false,
                'error' => 'Unauthorized. Active Hotel Owner Bearer token required.',
            ], 403);
        }

        return $next($request);
    }
}
