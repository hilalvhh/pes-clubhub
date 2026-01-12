/**
 * Club Management APIs
 * GET /api/clubs - List clubs in tournament
 */

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    errorResponse,
    handlePrismaError,
    successResponse,
} from '@/lib/errors';
import {
    getQueryParam,
    validateUUID,
} from '@/lib/validation';
import { requireAuth, getTournamentPermissions } from '@/middleware/require-auth';

// ============================================
// GET /api/clubs - List Clubs in Tournament
// ============================================

export async function GET(request: NextRequest) {
    try {
        // ============================================
        // Authentication Check
        // ============================================

        const authResult = await requireAuth(request);
        if (authResult instanceof NextResponse) {
            return authResult; // 401 Unauthorized
        }

        const { user } = authResult;

        // ============================================
        // Validate Tournament ID
        // ============================================

        const tournamentIdParam = getQueryParam(request, 'tournament_id', true);

        let tournamentId: string;
        try {
            tournamentId = validateUUID(tournamentIdParam!, 'Tournament ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // ============================================
        // Check Tournament Access
        // ============================================

        const permissions = await getTournamentPermissions(
            user.userId,
            tournamentId,
            user.isOwner
        );

        if (!permissions) {
            return errorResponse(
                'You do not have access to this tournament.',
                403
            );
        }

        // ============================================
        // Fetch Clubs Based on Role
        // ============================================

        let whereClause: any = {
            tournamentId,
        };

        // Non-admin users can only see their own club
        if (!permissions.isAdmin && !permissions.isOwner) {
            if (!permissions.clubId) {
                // User has no club in this tournament
                return successResponse({
                    clubs: [],
                    tournament_id: tournamentId,
                });
            }

            whereClause.id = permissions.clubId;
        }

        // ============================================
        // Query Clubs with Related Data
        // ============================================

        const clubs = await prisma.club.findMany({
            where: whereClause,
            orderBy: { clubNumber: 'asc' },
            select: {
                id: true,
                clubName: true,
                clubNumber: true,
                isAdminClub: true,
                ownerUserId: true,
                createdAt: true,
                owner: {
                    select: {
                        id: true,
                        username: true,
                        email: true,
                    },
                },
                balance: {
                    select: {
                        amount: true,
                    },
                },
            },
        });

        // ============================================
        // Format Response
        // ============================================

        const formattedClubs = clubs.map((club: typeof clubs[number]) => ({
            club_id: club.id,
            club_name: club.clubName,
            club_number: club.clubNumber,
            display_name: `${club.clubName}(${club.clubNumber})`,
            is_admin_club: club.isAdminClub,
            owner: club.owner
                ? {
                    user_id: club.owner.id,
                    username: club.owner.username,
                    email: club.owner.email,
                }
                : null,
            balance: club.balance?.amount ?? 0,
            is_active: club.ownerUserId !== null,
            created_at: club.createdAt,
        }));

        // ============================================
        // Return Success
        // ============================================

        return successResponse({
            clubs: formattedClubs,
            tournament_id: tournamentId,
            total: formattedClubs.length,
        });
    } catch (error: any) {
        console.error('[List Clubs Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching clubs.',
            500
        );
    }
}
