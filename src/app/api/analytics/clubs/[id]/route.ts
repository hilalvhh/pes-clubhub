/**
 * Club Performance Analytics API
 * GET /api/analytics/clubs/:id - Club statistics
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    errorResponse,
    handlePrismaError,
    successResponse,
} from '@/lib/errors';
import { validateUUID } from '@/lib/validation';
import { requireAuth } from '@/middleware/require-auth';

// ============================================
// GET /api/analytics/clubs/:id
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
        // Validate Club ID
        // ============================================

        let clubId: string;
        try {
            clubId = validateUUID(params.id, 'Club ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // ============================================
        // Fetch Club with Owner Info
        // ============================================

        const club = await prisma.club.findUnique({
            where: { id: clubId },
            select: {
                id: true,
                clubName: true,
                clubNumber: true,
                tournamentId: true,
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
        });

        if (!club) {
            return errorResponse('Club not found.', 404);
        }

        // ============================================
        // Authorization Check
        // ============================================

        let hasAccess = user.isOwner;

        if (!hasAccess) {
            // Check if user is admin in tournament
            const isAdmin = await prisma.admin.findFirst({
                where: {
                    userId: user.userId,
                    tournamentId: club.tournamentId,
                },
            });

            hasAccess = !!isAdmin;
        }

        if (!hasAccess) {
            // Check if user owns this club
            hasAccess = club.ownerUserId === user.userId;
        }

        if (!hasAccess) {
            return errorResponse(
                'You do not have access to this club.',
                403
            );
        }

        // ============================================
        // Aggregate Player Statistics
        // ============================================

        const [playerCount, playerValues, highestPlayer, lowestPlayer, totalSpent] =
            await Promise.all([
                prisma.playerCard.count({
                    where: {
                        clubId,
                        deletedAt: null,
                    },
                }),
                prisma.playerCard.aggregate({
                    where: {
                        clubId,
                        deletedAt: null,
                    },
                    _avg: {
                        transferFee: true,
                    },
                    _sum: {
                        transferFee: true,
                    },
                }),
                prisma.playerCard.findFirst({
                    where: {
                        clubId,
                        deletedAt: null,
                    },
                    orderBy: {
                        transferFee: 'desc',
                    },
                    select: {
                        id: true,
                        playerName: true,
                        transferFee: true,
                        rating: true,
                    },
                }),
                prisma.playerCard.findFirst({
                    where: {
                        clubId,
                        deletedAt: null,
                    },
                    orderBy: {
                        transferFee: 'asc',
                    },
                    select: {
                        id: true,
                        playerName: true,
                        transferFee: true,
                        rating: true,
                    },
                }),
                prisma.transaction.aggregate({
                    where: {
                        toClubId: clubId,
                        transactionType: 'PLAYER_TRANSFER',
                        status: 'COMPLETED',
                    },
                    _sum: {
                        amount: true,
                    },
                }),
            ]);

        // ============================================
        // Return Response
        // ============================================

        return successResponse({
            club: {
                club_id: club.id,
                club_name: club.clubName,
                club_number: club.clubNumber,
                tournament_id: club.tournamentId,
            },
            owner: club.owner
                ? {
                    user_id: club.owner.id,
                    username: club.owner.username,
                }
                : null,
            current_balance: club.balance
                ? parseFloat(club.balance.amount.toString())
                : 0,
            total_players: playerCount,
            total_spent: parseFloat((totalSpent._sum.amount || 0).toString()),
            average_player_value: parseFloat(
                (playerValues._avg.transferFee || 0).toString()
            ),
            total_squad_value: parseFloat(
                (playerValues._sum.transferFee || 0).toString()
            ),
            highest_value_player: highestPlayer
                ? {
                    player_id: highestPlayer.id,
                    player_name: highestPlayer.playerName,
                    value: parseFloat(highestPlayer.transferFee.toString()),
                    rating: highestPlayer.rating,
                }
                : null,
            lowest_value_player: lowestPlayer
                ? {
                    player_id: lowestPlayer.id,
                    player_name: lowestPlayer.playerName,
                    value: parseFloat(lowestPlayer.transferFee.toString()),
                    rating: lowestPlayer.rating,
                }
                : null,
        });
    } catch (error: any) {
        console.error('[Club Analytics Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching club analytics.',
            500
        );
    }
}
