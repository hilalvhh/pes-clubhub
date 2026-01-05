/**
 * Global Analytics Overview API
 * GET /api/analytics/overview - System-wide statistics
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    errorResponse,
    handlePrismaError,
    successResponse,
} from '@/lib/errors';
import { requireAuth } from '@/middleware/require-auth';

// ============================================
// GET /api/analytics/overview - Global Stats
// ============================================

export async function GET(request: NextRequest) {
    try {
        // ============================================
        // Authentication & Authorization
        // ============================================

        const authResult = await requireAuth(request);
        if (authResult instanceof NextResponse) {
            return authResult; // 401 Unauthorized
        }

        const { user } = authResult;

        // Only owners/admins can access global stats
        if (!user.isOwner) {
            const isAdmin = await prisma.admin.findFirst({
                where: { userId: user.userId },
            });

            if (!isAdmin) {
                return errorResponse(
                    'Only admins or owners can access global statistics.',
                    403
                );
            }
        }

        // ============================================
        // Aggregate Statistics
        // ============================================

        const [
            totalUsers,
            totalTournaments,
            totalClubs,
            totalPlayers,
            totalTransactions,
            activeTournaments,
            moneyAggregate,
        ] = await Promise.all([
            prisma.user.count(),
            prisma.tournament.count({
                where: { deletedAt: null },
            }),
            prisma.club.count(),
            prisma.playerCard.count({
                where: { deletedAt: null },
            }),
            prisma.transaction.count({
                where: { status: 'COMPLETED' },
            }),
            prisma.tournament.count({
                where: { deletedAt: null },
            }),
            prisma.balance.aggregate({
                _sum: {
                    amount: true,
                },
            }),
        ]);

        // ============================================
        // Return Response
        // ============================================

        return successResponse({
            total_users: totalUsers,
            total_tournaments: totalTournaments,
            total_clubs: totalClubs,
            total_players: totalPlayers,
            total_transactions: totalTransactions,
            total_money_in_system: parseFloat(
                (moneyAggregate._sum.amount || 0).toString()
            ),
            active_tournaments_count: activeTournaments,
        });
    } catch (error: any) {
        console.error('[Analytics Overview Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching analytics.',
            500
        );
    }
}
