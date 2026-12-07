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
        if (!$user || !$user->is_admin) {
            return response()->json([
                'ok' => false,
                'error' => 'Unauthorized. Admin Bearer token required.',
            ], 401);
        }

        return $next($request);
    }
}
