/**
 * Best Squads Leaderboard API
 * GET /api/leaderboards/best-squads - Rank clubs by squad value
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
// GET /api/leaderboards/best-squads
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
        // Aggregate Squad Values per Club
        // ============================================

        const squadStats = await prisma.playerCard.groupBy({
            by: ['clubId'],
            where: {
                tournamentId,
                deletedAt: null,
            },
            _sum: {
                transferFee: true,
            },
            _avg: {
                rating: true,
            },
            _count: {
                id: true,
            },
        });

        // Create map for quick lookup
        const statsMap = new Map<string | null, { totalValue: number; avgRating: number; playerCount: number }>(
            squadStats.map((s: typeof squadStats[number]) => [
                s.clubId,
                {
                    totalValue: parseFloat((s._sum.transferFee || 0).toString()),
                    avgRating: parseFloat((s._avg.rating || 0).toString()),
                    playerCount: s._count.id,
                },
            ])
        );

        // ============================================
        // Fetch All Clubs in Tournament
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
            },
        });

        // ============================================
        // Combine and Rank
        // ============================================

        const clubsWithStats = clubs.map((club: typeof clubs[number]) => {
            const stats = statsMap.get(club.id) || {
                totalValue: 0,
                avgRating: 0,
                playerCount: 0,
            };

            return {
                club_id: club.id,
                club_name: club.clubName,
                club_number: club.clubNumber,
                owner: club.owner
                    ? {
                        user_id: club.owner.id,
                        username: club.owner.username,
                    }
                    : null,
                total_players: stats.playerCount,
                total_squad_value: stats.totalValue,
                average_player_rating: stats.avgRating,
            };
        });

        // Sort by squad value DESC, then club number ASC
        clubsWithStats.sort((a: typeof clubsWithStats[number], b: typeof clubsWithStats[number]) => {
            if (b.total_squad_value !== a.total_squad_value) {
                return b.total_squad_value - a.total_squad_value;
            }
            return a.club_number - b.club_number;
        });

        // Take top N and add rank
        const leaderboard = clubsWithStats.slice(0, limit).map((club: typeof clubsWithStats[number], index: number) => ({
            rank: index + 1,
            ...club,
        }));

        return successResponse({
            tournament_id: tournamentId,
            leaderboard,
        });
    } catch (error: any) {
        console.error('[Best Squads Leaderboard Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching leaderboard.',
            500
        );
    }
}
