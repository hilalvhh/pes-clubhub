/**
 * Top Players Leaderboard API
 * GET /api/leaderboards/top-players - Rank players by value or rating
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
// GET /api/leaderboards/top-players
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
        const sortByParam = getQueryParam(request, 'sort_by', false) || 'value';
        const limit = getNumericQueryParam(request, 'limit', 10, 1, 50);

        let tournamentId: string;
        try {
            tournamentId = validateUUID(tournamentIdParam, 'Tournament ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // Validate sort_by
        const validSortBy = ['value', 'rating'];
        if (!validSortBy.includes(sortByParam)) {
            return errorResponse(
                `Invalid sort_by. Must be one of: ${validSortBy.join(', ')}.`,
                400
            );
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
        // Fetch Top Players
        // ============================================

        const orderBy =
            sortByParam === 'value'
                ? [{ transferFee: 'desc' as const }, { rating: 'desc' as const }]
                : [{ rating: 'desc' as const }, { transferFee: 'desc' as const }];

        const players = await prisma.playerCard.findMany({
            where: {
                tournamentId,
                deletedAt: null,
            },
            select: {
                id: true,
                playerName: true,
                rating: true,
                transferFee: true,
                clubId: true,
                club: {
                    select: {
                        id: true,
                        clubName: true,
                        clubNumber: true,
                    },
                },
            },
            orderBy,
            take: limit,
        });

        // ============================================
        // Format Response with Ranks
        // ============================================

        const leaderboard = players.map((player: typeof players[number], index: number) => ({
            rank: index + 1,
            player_id: player.id,
            player_name: player.playerName,
            rating: player.rating,
            value: parseFloat(player.transferFee.toString()),
            club: player.club
                ? {
                    club_id: player.club.id,
                    club_name: player.club.clubName,
                    club_number: player.club.clubNumber,
                }
                : null,
        }));

        return successResponse({
            tournament_id: tournamentId,
            sort_by: sortByParam,
            leaderboard,
        });
    } catch (error: any) {
        console.error('[Top Players Leaderboard Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching leaderboard.',
            500
        );
    }
}
