/**
 * Tournament Analytics API
 * GET /api/analytics/tournaments/:id - Tournament statistics
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    errorResponse,
    handlePrismaError,
    successResponse,
} from '@/lib/errors';
import { validateUUID } from '@/lib/validation';
import { requireAuth, getTournamentPermissions } from '@/middleware/require-auth';

// ============================================
// GET /api/analytics/tournaments/:id
// ============================================

export async function GET(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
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
        // Validate Tournament ID
        // ============================================

        let tournamentId: string;
        try {
            tournamentId = validateUUID(params.id, 'Tournament ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // ============================================
        // Fetch Tournament
        // ============================================

        const tournament = await prisma.tournament.findUnique({
            where: { id: tournamentId },
            select: {
                id: true,
                name: true,
                clubCount: true,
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
        // Aggregate Statistics
        // ============================================

        const [
            clubCount,
            playerCount,
            moneySpent,
            totalCirculation,
            transactionCount,
            adminGrantCount,
            activeUserCount,
            topClubBalance,
        ] = await Promise.all([
            prisma.club.count({
                where: { tournamentId },
            }),
            prisma.playerCard.count({
                where: {
                    tournamentId,
                    deletedAt: null,
                },
            }),
            prisma.transaction.aggregate({
                where: {
                    tournamentId,
                    transactionType: 'PLAYER_TRANSFER',
                    status: 'COMPLETED',
                },
                _sum: {
                    amount: true,
                },
            }),
            prisma.balance.aggregate({
                where: { tournamentId },
                _sum: {
                    amount: true,
                },
            }),
            prisma.transaction.count({
                where: { tournamentId, status: 'COMPLETED' },
            }),
            prisma.transaction.count({
                where: {
                    tournamentId,
                    transactionType: 'ADMIN_GRANT',
                    status: 'COMPLETED',
                },
            }),
            prisma.user.count({
                where: {
                    OR: [
                        { adminRoles: { some: { tournamentId } } },
                        { ownedClubs: { some: { tournamentId } } },
                    ],
                },
            }),
            prisma.club.findFirst({
                where: { tournamentId },
                orderBy: { balance: { amount: 'desc' } },
                select: {
                    id: true,
                    clubName: true,
                    balance: { select: { amount: true } },
                },
            }),
        ]);

        // ============================================
        // Return Response
        // ============================================

        return successResponse({
            tournament_id: tournament.id,
            tournament_name: tournament.name,
            total_clubs: clubCount,
            total_players: playerCount,
            total_money_spent: parseFloat(
                (moneySpent._sum.amount || 0).toString()
            ),
            total_money_in_circulation: parseFloat(
                (totalCirculation._sum.amount || 0).toString()
            ),
            total_transactions: transactionCount,
            total_admin_grants: adminGrantCount,
            active_users: activeUserCount,
            top_club_by_balance: topClubBalance
                ? {
                      club_id: topClubBalance.id,
                      club_name: topClubBalance.clubName,
                      balance: parseFloat(
                          (topClubBalance.balance?.amount || 0).toString()
                      ),
                  }
                : null,
        });
    } catch (error: any) {
        console.error('[Tournament Analytics Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching tournament analytics.',
            500
        );
    }
}
