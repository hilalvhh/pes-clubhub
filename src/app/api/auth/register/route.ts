/**
 * User Registration API
 * POST /api/auth/register
 * Creates new user account and sends OTP verification email
 */

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import { hashPassword } from '@/lib/password';
import { sendOTPEmail } from '@/lib/email';
import {
    generateOTP,
    getOTPExpiry,
    isValidUsername,
    isValidEmail,
    isValidPassword,
} from '@/lib/auth';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { username, email, password } = body;

        // ============================================
        // Input Validation
        // ============================================

        if (!username || !email || !password) {
            return NextResponse.json(
                { error: 'Username, email, and password are required.' },
                { status: 400 }
            );
        }

        // Validate username format (no spaces, no special chars)
        if (!isValidUsername(username)) {
            return NextResponse.json(
                {
                    error:
                        'Username must be 3-50 characters, alphanumeric and underscores only.',
                },
                { status: 400 }
            );
        }

        // Validate email format
        if (!isValidEmail(email)) {
            return NextResponse.json(
                { error: 'Invalid email format.' },
                { status: 400 }
            );
        }

        // Validate password strength
        if (!isValidPassword(password)) {
            return NextResponse.json(
                { error: 'Password must be at least 8 characters long.' },
                { status: 400 }
            );
        }

        // ============================================
        // Check for Existing User
        // ============================================

        const existingUser = await prisma.user.findFirst({
            where: {
                OR: [{ username }, { email }],
            },
        });

        if (existingUser) {
            if (existingUser.username === username) {
                return NextResponse.json(
                    { error: 'Username already taken.' },
                    { status: 409 }
                );
            }
            if (existingUser.email === email) {
                return NextResponse.json(
                    { error: 'Email already registered.' },
                    { status: 409 }
                );
            }
        }

        // ============================================
        // Hash Password
        // ============================================

        const passwordHash = await hashPassword(password);

        // ============================================
        // Create User and OTP in Transaction
        // ============================================

        const otpCode = generateOTP();
        const expiresAt = getOTPExpiry();

        const user = await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
            // Create user
            const newUser = await tx.user.create({
                data: {
                    username,
                    email,
                    passwordHash,
                    emailVerified: false,
                },
                select: {
                    id: true,
                    username: true,
                    email: true,
                },
            });

            // Create OTP verification
            await tx.emailVerification.create({
                data: {
                    email: newUser.email,
                    otpCode,
                    expiresAt,
                    attempts: 0,
                },
            });

            return newUser;
        });

        // ============================================
        // Send OTP Email
        // ============================================

        // Send actual email via Resend
        const emailResult = await sendOTPEmail(user.email, otpCode);
        
        if (!emailResult.success && process.env.NODE_ENV === 'production') {
            console.error('Failed to send verification email in production:', emailResult.error);
            // In production, we might want to fail the registration if email fails
            // But for now, we'll continue so the user isn't stuck if it's a transient error
        }

        if (process.env.NODE_ENV === 'development') {
            console.log(`[OTP DEBUG] Email: ${user.email} | Code: ${otpCode}`);
        }

        // ============================================
        // Return Success
        // ============================================

        return NextResponse.json(
            {
                success: true,
                userId: user.id,
                email: user.email,
                message: 'Registration successful. OTP sent to your email.',
            },
            { status: 201 }
        );
    } catch (error: any) {
        console.error('[Register Error]', error);

        // Handle Prisma unique constraint violations
        if (error.code === 'P2002') {
            return NextResponse.json(
                { error: 'Username or email already exists.' },
                { status: 409 }
            );
        }

        // Handle CockroachDB transaction retries
        if (error.code === '40001' || error.code === 'P2034') {
            return NextResponse.json(
                { error: 'Operation conflict. Please try again.' },
                { status: 409 }
            );
        }

        return NextResponse.json(
            { error: 'An error occurred during registration. Please try again.' },
            { status: 500 }
        );
    }
}
