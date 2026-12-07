<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class EnsureAdmin
{
    /**
     * Allow only authenticated admin users to access protected admin endpoints.
     */
    public function handle(Request $request, Closure $next): Response
    {
        if (!auth()->check() || !auth()->user()->is_admin) {
            return response()->json([
                'ok' => false,
                'error' => 'Unauthorized. Admin login required.',
            ], 401);
        }

        return $next($request);
    }
}
