/**
 * ClubHub Pure Authentication Guard
 * Protects API routes without importing native binaries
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
 */
export async function authenticateRequest(
    request: NextRequest
): Promise<AuthenticatedUser | null> {
    const authHeader = request.headers.get('authorization');
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
        return null;
    }

    const token = authHeader.substring(7);
    const payload = await verifyAccessToken(token);
    if (!payload) {
        return null;
    }

    const user = await prisma.user.findUnique({
        where: { id: payload.userId },
        select: { id: true, email: true, status: true },
    });

    if (!user) {
        return null;
    }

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

export async function getTournamentPermissions(
    userId: string,
    tournamentId: string,
    isOwner: boolean
): Promise<TournamentPermissions | null> {
    if (isOwner) {
        return {
            userId,
            email: '',
            isOwner: true,
            status: 'ACTIVE',
            tournamentId,
            isAdmin: true,
            role: 'owner',
        };
    }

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
            status: 'ACTIVE',
            tournamentId,
            isAdmin: true,
            role: 'admin',
        };
    }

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
            status: 'ACTIVE',
            tournamentId,
            isAdmin: false,
            clubId: club.id,
            role: 'user',
        };
    }

    return null;
}

export async function requireTournamentAccess(
    request: NextRequest,
    tournamentId: string
): Promise<{ permissions: TournamentPermissions } | NextResponse> {
    const authResult = await requireAuth(request);

    if (authResult instanceof NextResponse) {
        return authResult;
    }

    const { user } = authResult;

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
