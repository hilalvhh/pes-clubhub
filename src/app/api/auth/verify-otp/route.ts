/**
 * OTP Verification API
 * POST /api/auth/verify-otp
 * Verifies email with OTP code
 */

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { email, otp_code } = body;

        // ============================================
        // Input Validation
        // ============================================

        if (!email || !otp_code) {
            return NextResponse.json(
                { error: 'Email and OTP code are required.' },
                { status: 400 }
            );
        }

        // Validate OTP format (6 digits)
        if (!/^\d{6}$/.test(otp_code)) {
            return NextResponse.json(
                { error: 'Invalid OTP format. Must be 6 digits.' },
                { status: 400 }
            );
        }

        // ============================================
        // Find Active OTP
        // ============================================

        const verification = await prisma.emailVerification.findFirst({
            where: {
                email,
                expiresAt: { gt: new Date() }, // Not expired
                verifiedAt: null, // Not already verified
            },
            orderBy: {
                createdAt: 'desc', // Get most recent
            },
        });

        if (!verification) {
            return NextResponse.json(
                { error: 'OTP expired or invalid. Please request a new one.' },
                { status: 404 }
            );
        }

        // ============================================
        // Check Attempts Limit
        // ============================================

        if (verification.attempts >= 5) {
            return NextResponse.json(
                {
                    error:
                        'Too many failed attempts. Please request a new OTP.',
                },
                { status: 429 }
            );
        }

        // ============================================
        // Verify OTP Code
        // ============================================

        if (verification.otpCode !== otp_code) {
            // Increment attempts
            await prisma.emailVerification.update({
                where: { id: verification.id },
                data: {
                    attempts: verification.attempts + 1,
                },
            });

            const remainingAttempts = 5 - (verification.attempts + 1);
            return NextResponse.json(
                {
                    error: `Invalid OTP code. ${remainingAttempts} attempts remaining.`,
                },
                { status: 400 }
            );
        }

        // ============================================
        // Mark as Verified (Atomic Transaction)
        // ============================================

        await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
            // Update verification record
            await tx.emailVerification.update({
                where: { id: verification.id },
                data: {
                    verifiedAt: new Date(),
                },
            });

            // Update user's email_verified flag
            await tx.user.update({
                where: { email },
                data: {
                    emailVerified: true,
                },
            });
        });

        // ============================================
        // Return Success
        // ============================================

        return NextResponse.json(
            {
                success: true,
                message: 'Email verified successfully. You can now log in.',
            },
            { status: 200 }
        );
    } catch (error: any) {
        console.error('[Verify OTP Error]', error);

        // Handle record not found
        if (error.code === 'P2025') {
            return NextResponse.json(
                { error: 'Verification record not found.' },
                { status: 404 }
            );
        }

        // Handle transaction conflicts
        if (error.code === '40001' || error.code === 'P2034') {
            return NextResponse.json(
                { error: 'Operation conflict. Please try again.' },
                { status: 409 }
            );
        }

        return NextResponse.json(
            { error: 'An error occurred during verification. Please try again.' },
            { status: 500 }
        );
    }
}
