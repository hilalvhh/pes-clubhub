/**
 * Logout API
 * POST /api/auth/logout
 * Clears refresh token cookie
 */

export const runtime = 'nodejs';

import { NextResponse } from 'next/server';

export async function POST() {
    // Create response
    const response = NextResponse.json(
        {
            success: true,
            message: 'Logged out successfully.',
        },
        { status: 200 }
    );

    // Clear refresh token cookie
    response.cookies.delete('refreshToken');

    return response;
}
