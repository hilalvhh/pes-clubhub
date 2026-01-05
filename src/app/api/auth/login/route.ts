/**
 * Login API
 * POST /api/auth/login
 * Authenticates user and issues JWT + refresh token
 */

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { verifyPassword } from '@/lib/password';
import {
    generateAccessToken,
    generateRefreshToken,
} from '@/lib/auth';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { email, password } = body;

        // ============================================
        // Input Validation
        // ============================================

        if (!email || !password) {
            return NextResponse.json(
                { error: 'Email and password are required.' },
                { status: 400 }
            );
        }

        // ============================================
        // Find User
        // ============================================

        const user = await prisma.user.findUnique({
            where: { email },
            include: {
                ownerPermission: true,
            },
        });

        if (!user) {
            // Generic error to prevent email enumeration
            return NextResponse.json(
                { error: 'Invalid email or password.' },
                { status: 401 }
            );
        }

        // ============================================
        // Check Email Verification
        // ============================================

        if (!user.emailVerified) {
            return NextResponse.json(
                {
                    error: 'Email not verified. Please verify your email first.',
                    requiresVerification: true,
                },
                { status: 403 }
            );
        }

        // ============================================
        // Verify Password
        // ============================================

        const isValidPassword = await verifyPassword(user.passwordHash, password);

        if (!isValidPassword) {
            return NextResponse.json(
                { error: 'Invalid email or password.' },
                { status: 401 }
            );
        }

        // ============================================
        // Generate Tokens
        // ============================================

        const isOwner = !!user.ownerPermission;

        // Generate access token (15 min expiry)
        const accessToken = await generateAccessToken({
            userId: user.id,
            email: user.email,
            isOwner,
        });

        // Generate refresh token (7 day expiry)
        const { token: refreshToken } = await generateRefreshToken(user.id);

        // ============================================
        // Update Last Login (Non-blocking)
        // ============================================

        try {
            await prisma.user.update({
                where: { id: user.id },
                data: { lastLoginAt: new Date() },
            });
        } catch (updateError) {
            // Log but don't fail login if timestamp update fails
            console.error('[Login] Failed to update lastLoginAt:', updateError);
        }

        // ============================================
        // Return Success with Tokens
        // ============================================

        const response = NextResponse.json(
            {
                success: true,
                accessToken,
                user: {
                    userId: user.id,
                    username: user.username,
                    email: user.email,
                    isOwner,
                },
            },
            { status: 200 }
        );

        // Set refresh token in httpOnly cookie for security
        response.cookies.set('refreshToken', refreshToken, {
            httpOnly: true,
            secure: process.env.NODE_ENV === 'production', // HTTPS only in production
            sameSite: 'strict',
            maxAge: 7 * 24 * 60 * 60, // 7 days in seconds
            path: '/',
        });

        return response;
    } catch (error) {
        console.error('[Login Error]', error);
        return NextResponse.json(
            { error: 'An error occurred during login. Please try again.' },
            { status: 500 }
        );
    }
}
