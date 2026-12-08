<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureAdmin
{
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();
        if (!$user || !$user->isAdmin() || !$user->is_active) {
            return response()->json([
                'ok' => false,
                'error' => 'Unauthorized. Active Admin Bearer token required.',
            ], 401);
        }

        return $next($request);
    }
}
