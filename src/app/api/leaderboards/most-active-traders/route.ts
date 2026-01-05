/**
 * Most Active Traders Leaderboard API
 * GET /api/leaderboards/most-active-traders - Rank users by trading activity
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
// GET /api/leaderboards/most-active-traders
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
        const periodParam = getQueryParam(request, 'period', false) || 'all-time';
        const limit = getNumericQueryParam(request, 'limit', 10, 1, 50);

        let tournamentId: string;
        try {
            tournamentId = validateUUID(tournamentIdParam, 'Tournament ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // Validate period
        const validPeriods = ['week', 'month', 'all-time'];
        if (!validPeriods.includes(periodParam)) {
            return errorResponse(
                `Invalid period. Must be one of: ${validPeriods.join(', ')}.`,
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
        // Calculate Time Filter
        // ============================================

        let timeFilter: Date | undefined;
        const now = new Date();

        if (periodParam === 'week') {
            timeFilter = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
        } else if (periodParam === 'month') {
            timeFilter = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
        }

        // ============================================
        // Get Clubs in Tournament
        // ============================================

        const clubs = await prisma.club.findMany({
            where: { tournamentId },
            select: {
                id: true,
                ownerUserId: true,
            },
        });

        const clubIdsByUser = new Map<string, string[]>();
        for (const club of clubs) {
            if (club.ownerUserId) {
                if (!clubIdsByUser.has(club.ownerUserId)) {
                    clubIdsByUser.set(club.ownerUserId, []);
                }
                clubIdsByUser.get(club.ownerUserId)!.push(club.id);
            }
        }

        // ============================================
        // Aggregate Transaction Activity per User
        // ============================================

        const userActivities: Map<
            string,
            { totalMoney: number; txCount: number; playerTxCount: number }
        > = new Map();

        for (const [userId, clubIds] of Array.from(clubIdsByUser.entries())) {
            const whereClause: any = {
                tournamentId,
                status: 'COMPLETED',
                OR: [{ fromClubId: { in: clubIds } }, { toClubId: { in: clubIds } }],
            };

            if (timeFilter) {
                whereClause.createdAt = { gte: timeFilter };
            }

            const [totalStats, playerTransfers] = await Promise.all([
                prisma.transaction.aggregate({
                    where: whereClause,
                    _sum: {
                        amount: true,
                    },
                    _count: {
                        id: true,
                    },
                }),
                prisma.transaction.count({
                    where: {
                        ...whereClause,
                        transactionType: 'PLAYER_TRANSFER',
                    },
                }),
            ]);

            userActivities.set(userId, {
                totalMoney: parseFloat((totalStats._sum.amount || 0).toString()),
                txCount: totalStats._count.id,
                playerTxCount: playerTransfers,
            });
        }

        // ============================================
        // Fetch User Details
        // ============================================

        const userIds = Array.from(userActivities.keys());
        const users = await prisma.user.findMany({
            where: {
                id: { in: userIds },
            },
            select: {
                id: true,
                username: true,
            },
        });

        const userMap = new Map<string, string>(users.map((u: typeof users[number]) => [u.id, u.username]));

        // ============================================
        // Combine and Rank
        // ============================================

        const leaderboardData = Array.from(userActivities.entries()).map(
            ([userId, stats]) => ({
                user_id: userId,
                username: userMap.get(userId) || 'Unknown',
                transaction_count: stats.txCount,
                total_money_moved: stats.totalMoney,
                player_transfers_count: stats.playerTxCount,
            })
        );

        // Sort by transaction count DESC, then money moved DESC
        leaderboardData.sort((a: typeof leaderboardData[number], b: typeof leaderboardData[number]) => {
            if (b.transaction_count !== a.transaction_count) {
                return b.transaction_count - a.transaction_count;
            }
            return b.total_money_moved - a.total_money_moved;
        });

        // Take top N and add rank
        const leaderboard = leaderboardData.slice(0, limit).map((entry: typeof leaderboardData[number], index: number) => ({
            rank: index + 1,
            ...entry,
        }));

        return successResponse({
            tournament_id: tournamentId,
            period: periodParam,
            leaderboard,
        });
    } catch (error: any) {
        console.error('[Most Active Traders Leaderboard Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching leaderboard.',
            500
        );
    }
}
