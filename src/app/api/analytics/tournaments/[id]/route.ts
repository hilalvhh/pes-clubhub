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

        const [clubCount, playerCount, moneySpent, playerPrices] =
            await Promise.all([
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
                prisma.playerCard.aggregate({
                    where: {
                        tournamentId,
                        deletedAt: null,
                    },
                    _avg: {
                        transferFee: true,
                    },
                    _max: {
                        transferFee: true,
                    },
                    _min: {
                        transferFee: true,
                    },
                }),
            ]);

        // ============================================
        // Return Response
        // ============================================

        return successResponse({
            tournament: {
                tournament_id: tournament.id,
                tournament_name: tournament.name,
                status: 'active',
            },
            total_clubs: clubCount,
            total_players: playerCount,
            total_money_spent: parseFloat(
                (moneySpent._sum.amount || 0).toString()
            ),
            average_player_price: parseFloat(
                (playerPrices._avg.transferFee || 0).toString()
            ),
            highest_player_price: parseFloat(
                (playerPrices._max.transferFee || 0).toString()
            ),
            lowest_player_price: parseFloat(
                (playerPrices._min.transferFee || 0).toString()
            ),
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
