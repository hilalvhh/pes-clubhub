/**
 * Refresh Token API
 * POST /api/auth/refresh
 * Issues new access token using refresh token
 */

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    verifyRefreshToken,
    generateAccessToken,
    generateRefreshToken,
} from '@/lib/auth';

export async function POST(request: NextRequest) {
    try {
        // ============================================
        // Extract Refresh Token from Cookie
        // ============================================

        const refreshToken = request.cookies.get('refreshToken')?.value;

        if (!refreshToken) {
            return NextResponse.json(
                { error: 'Refresh token not found. Please log in again.' },
                { status: 401 }
            );
        }

        // ============================================
        // Verify Refresh Token
        // ============================================

        const payload = await verifyRefreshToken(refreshToken);

        if (!payload) {
            return NextResponse.json(
                { error: 'Invalid or expired refresh token. Please log in again.' },
                { status: 401 }
            );
        }

        // ============================================
        // Verify User Still Exists
        // ============================================

        const user = await prisma.user.findUnique({
            where: { id: payload.userId },
            include: {
                ownerPermission: true,
            },
        });

        if (!user) {
            return NextResponse.json(
                { error: 'User not found. Please log in again.' },
                { status: 401 }
            );
        }

        // ============================================
        // Generate New Tokens (Token Rotation)
        // ============================================

        const isOwner = !!user.ownerPermission;

        // Generate new access token
        const newAccessToken = await generateAccessToken({
            userId: user.id,
            email: user.email,
            isOwner,
        });

        // Generate new refresh token (rotate for security)
        const { token: newRefreshToken } = await generateRefreshToken(user.id);

        // ============================================
        // Return New Access Token
        // ============================================

        const response = NextResponse.json(
            {
                success: true,
                accessToken: newAccessToken,
            },
            { status: 200 }
        );

        // Update refresh token cookie
        response.cookies.set('refreshToken', newRefreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production',
            sameSite: 'strict',
            maxAge: 7 * 24 * 60 * 60, // 7 days
            path: '/',
        });

        return response;
    } catch (error) {
        console.error('[Refresh Token Error]', error);
        return NextResponse.json(
            { error: 'An error occurred. Please log in again.' },
            { status: 500 }
        );
    }
}
