/**
 * Richest Clubs Leaderboard API
 * GET /api/leaderboards/richest-clubs - Rank clubs by balance
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    errorResponse,
    handlePrismaError,
    successResponse,
} from '@/lib/errors';
import { getQueryParam, getNumericQueryParam, validateUUID } from '@/lib/validation';
import { requireAuth, getTournamentPermissions } from '@/middleware/require-auth';

// ============================================
// GET /api/leaderboards/richest-clubs
// ============================================

export async function GET(request: NextRequest) {
    try {
        // ============================================
        // Authentication
        // ============================================

        const authResult = await requireAuth(request);
        if (authResult instanceof NextResponse) {
            return authResult; // 401 Unauthorized
        }

        const { user } = authResult;

        // ============================================
        // Parse Query Parameters
        // ============================================

        const tournamentIdParam = getQueryParam(request, 'tournament_id', true);
        const limit = getNumericQueryParam(request, 'limit', 10, 1, 50);

        let tournamentId: string;
        try {
            tournamentId = validateUUID(tournamentIdParam, 'Tournament ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // ============================================
        // Verify Tournament Exists
        // ============================================

        const tournament = await prisma.tournament.findUnique({
            where: { id: tournamentId },
            select: {
                id: true,
                deletedAt: true,
            },
        });

        if (!tournament) {
            return errorResponse('Tournament not found.', 404);
        }

        if (tournament.deletedAt) {
            return errorResponse('Cannot access deleted tournament.', 404);
        }

        // ============================================
        // Authorization Check
        // ============================================

        if (!user.isOwner) {
            const permissions = await getTournamentPermissions(
                user.userId,
                tournamentId,
                false
            );

            if (!permissions) {
                return errorResponse(
                    'You do not have access to this tournament.',
                    403
                );
            }
        }

        // ============================================
        // Fetch Richest Clubs
        // ============================================

        const clubs = await prisma.club.findMany({
            where: { tournamentId },
            select: {
                id: true,
                clubName: true,
                clubNumber: true,
                ownerUserId: true,
                owner: {
                    select: {
                        id: true,
                        username: true,
                    },
                },
                balance: {
                    select: {
                        amount: true,
                    },
                },
            },
            orderBy: [
                { balance: { amount: 'desc' } },
                { clubNumber: 'asc' }, // Deterministic tie-breaker
            ],
            take: limit,
        });

        // ============================================
        // Format Response with Ranks
        // ============================================

        const leaderboard = clubs.map((club: typeof clubs[number], index: number) => ({
            rank: index + 1,
            club_id: club.id,
            club_name: club.clubName,
            club_number: club.clubNumber,
            owner: club.owner
                ? {
                    user_id: club.owner.id,
                    username: club.owner.username,
                }
                : null,
            current_balance: club.balance
                ? parseFloat(club.balance.amount.toString())
                : 0,
        }));

        return successResponse({
            tournament_id: tournamentId,
            leaderboard,
        });
    } catch (error: any) {
        console.error('[Richest Clubs Leaderboard Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching leaderboard.',
            500
        );
    }
}
