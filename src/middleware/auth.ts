/**
 * ClubHub Authentication Middleware
 * Protects API routes and enforces tournament-scoped permissions
 */

import { NextRequest, NextResponse } from 'next/server';
import { verifyAccessToken } from '@/lib/auth';
import { prisma } from '@/lib/prisma';

// ============================================
// Types
// ============================================

export interface AuthenticatedUser {
    userId: string;
    email: string;
    isOwner: boolean;
    status: string;
}

export interface TournamentPermissions extends AuthenticatedUser {
    tournamentId: string;
    isAdmin: boolean;
    clubId?: string | null;
    role: 'owner' | 'admin' | 'user';
}

// ============================================
// Core Authentication Middleware
// ============================================

/**
 * Verify JWT and attach user to request
 * Returns authenticated user or null if invalid
 */
export async function authenticateRequest(
    request: NextRequest
): Promise<AuthenticatedUser | null> {
    // Extract token from Authorization header
    const authHeader = request.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return null;
    }

    const token = authHeader.substring(7);

    // Verify JWT
    const payload = await verifyAccessToken(token);
    if (!payload) {
        return null;
    }

    // Verify user still exists in database
    const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, email: true, status: true },
    });

    if (!user) {
        return null;
    }

    // Check if user is owner
    const ownerPermission = await prisma.ownerPermission.findUnique({
        where: { userId: user.id },
    });

    return {
        userId: user.id,
        email: user.email,
        isOwner: !!ownerPermission,
        status: user.status,
    };
}

/**
 * Require authentication for route
 * Returns 401 if user not authenticated
 */
export async function requireAuth(
    request: NextRequest
): Promise<{ user: AuthenticatedUser } | NextResponse> {
    const user = await authenticateRequest(request);

    if (!user) {
        return NextResponse.json(
            { error: 'Unauthorized. Please log in.' },
            { status: 401 }
        );
    }

    if (user.status === 'BANNED') {
        return new NextResponse(null, { status: 403 });
    }

    return { user };
}

// ============================================
// Tournament-Scoped Permission Middleware
// ============================================

/**
 * Check user's permissions within a specific tournament
 * Returns role and club information
 */
export async function getTournamentPermissions(
    userId: string,
    tournamentId: string,
    isOwner: boolean
): Promise<TournamentPermissions | null> {
    // Owner has all permissions in all tournaments
    if (isOwner) {
        return {
            userId,
            email: '', // Not needed for permission checks
            isOwner: true,
            status: 'ACTIVE', // Owners are always active
            tournamentId,
            isAdmin: true, // Owner can do everything admin can do
            role: 'owner',
        };
    }

    // Check if user is admin in this tournament
    const adminRole = await prisma.admin.findUnique({
        where: {
            tournamentId_userId: {
                tournamentId,
                userId,
            },
        },
    });

    if (adminRole) {
        return {
            userId,
            email: '',
            isOwner: false,
            status: 'ACTIVE', // Already validated in requireAuth
            tournamentId,
            isAdmin: true,
            role: 'admin',
        };
    }

    // Check if user owns a club in this tournament
    const club = await prisma.club.findFirst({
        where: {
            tournamentId,
            ownerUserId: userId,
        },
        select: { id: true },
    });

    if (club) {
        return {
            userId,
            email: '',
            isOwner: false,
            status: 'ACTIVE', // Already validated in requireAuth
            tournamentId,
            isAdmin: false,
            clubId: club.id,
            role: 'user',
        };
    }

    // User has no role in this tournament
    return null;
}

/**
 * Require tournament membership
 * User must be owner, admin, or have a club in tournament
 */
export async function requireTournamentAccess(
    request: NextRequest,
    tournamentId: string
): Promise<{ permissions: TournamentPermissions } | NextResponse> {
    const authResult = await requireAuth(request);

    if (authResult instanceof NextResponse) {
        return authResult; // 401 Unauthorized
    }

    const { user } = authResult;

    // Get tournament permissions
    const permissions = await getTournamentPermissions(
        user.userId,
        tournamentId,
        user.isOwner
    );

    if (!permissions) {
        return NextResponse.json(
            { error: 'You do not have access to this tournament.' },
            { status: 403 }
        );
    }

    return { permissions };
}

/**
 * Require admin or owner role in tournament
 */
export async function requireAdminRole(
    request: NextRequest,
    tournamentId: string
): Promise<{ permissions: TournamentPermissions } | NextResponse> {
    const result = await requireTournamentAccess(request, tournamentId);

    if (result instanceof NextResponse) {
        return result;
    }

    const { permissions } = result;

    if (!permissions.isAdmin && !permissions.isOwner) {
        return NextResponse.json(
            { error: 'Admin privileges required for this action.' },
            { status: 403 }
        );
    }

    return { permissions };
}

/**
 * Require owner role (global)
 */
export async function requireOwnerRole(
    request: NextRequest
): Promise<{ user: AuthenticatedUser } | NextResponse> {
    const authResult = await requireAuth(request);

    if (authResult instanceof NextResponse) {
        return authResult;
    }

    const { user } = authResult;

    if (!user.isOwner) {
        return NextResponse.json(
            { error: 'Owner privileges required for this action.' },
            { status: 403 }
        );
    }

    return { user };
}

// ============================================
// Rate Limiting Middleware
// ============================================

/**
 * Check rate limit for user in tournament
 * 1 action per 5 seconds
 * @returns True if allowed, false if rate limited
 */
export async function checkRateLimit(
    userId: string,
    tournamentId: string
): Promise<{ allowed: boolean; waitTime?: number }> {
    const RATE_LIMIT_SECONDS = 5;

    const rateLimit = await prisma.rateLimit.findUnique({
        where: {
            userId_tournamentId: {
                userId,
                tournamentId,
            },
        },
    });

    if (!rateLimit) {
        // No previous action - allow
        return { allowed: true };
    }

    const now = new Date();
    const timeSinceLastAction =
        (now.getTime() - rateLimit.lastActionAt.getTime()) / 1000;

    if (timeSinceLastAction < RATE_LIMIT_SECONDS) {
        const waitTime = Math.ceil(RATE_LIMIT_SECONDS - timeSinceLastAction);
        return { allowed: false, waitTime };
    }

    return { allowed: true };
}

/**
 * Update rate limit timestamp
 * Call this after successful command execution
 */
export async function updateRateLimit(
    userId: string,
    tournamentId: string
): Promise<void> {
    await prisma.rateLimit.upsert({
        where: {
            userId_tournamentId: {
                userId,
                tournamentId,
            },
        },
        update: {
            lastActionAt: new Date(),
        },
        create: {
            userId,
            tournamentId,
            lastActionAt: new Date(),
        },
    });
}

// ============================================
// Helper: Check if user owns club
// ============================================

/**
 * Verify user owns a specific club
 */
export async function verifyClubOwnership(
    userId: string,
    clubId: string
): Promise<boolean> {
    const club = await prisma.club.findFirst({
        where: {
            id: clubId,
            ownerUserId: userId,
        },
    });

    return !!club;
}
