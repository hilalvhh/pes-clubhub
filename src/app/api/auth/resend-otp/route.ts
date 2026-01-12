/**
 * Resend OTP API
 * POST /api/auth/resend-otp
 * Generates and sends a new OTP code to the user's email
 */

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    generateOTP,
    getOTPExpiry,
    isValidEmail,
} from '@/lib/auth';
import { sendOTPEmail } from '@/lib/email';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { email } = body;

        if (!email || !isValidEmail(email)) {
            return NextResponse.json(
                { error: 'A valid email is required.' },
                { status: 400 }
            );
        }

        // ============================================
        // Check if User Exists and is not verified
        // ============================================

        const user = await prisma.user.findUnique({
            where: { email },
        });

        if (!user) {
            // Return success anyway to prevent email enumeration
            return NextResponse.json(
                {
                    success: true,
                    message: 'If an account exists, a new code has been sent.',
                },
                { status: 200 }
            );
        }

        if (user.emailVerified) {
            return NextResponse.json(
                { error: 'Email is already verified.' },
                { status: 400 }
            );
        }

        // ============================================
        // Create New OTP
        // ============================================

        const otpCode = generateOTP();
        const expiresAt = getOTPExpiry();

        await prisma.emailVerification.create({
            data: {
                email: user.email,
                otpCode,
                expiresAt,
                attempts: 0,
            },
        });

        // ============================================
        // Send OTP Email
        // ============================================

        const emailResult = await sendOTPEmail(user.email, otpCode);

        if (!emailResult.success && process.env.NODE_ENV === 'production') {
            console.error('Failed to resend verification email in production:', emailResult.error);
        }

        if (process.env.NODE_ENV === 'development') {
            console.log(`[OTP RESEND DEBUG] Email: ${user.email} | Code: ${otpCode}`);
        }

        return NextResponse.json(
            {
                success: true,
                message: 'A new code has been sent to your email.',
            },
            { status: 200 }
        );
    } catch (error: any) {
        console.error('[Resend OTP Error]', error);
        return NextResponse.json(
            { error: 'An error occurred. Please try again later.' },
            { status: 500 }
        );
    }
}
