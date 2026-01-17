/**
 * Player API
 * DELETE /api/players/:id - Delete a player
 * PATCH /api/players/:id - Update player details (value/transfer_fee)
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import {
    errorResponse,
    handlePrismaError,
    successResponse,
} from '@/lib/errors';
import { validateUUID } from '@/lib/validation';
import { requireAuth, getTournamentPermissions } from '@/middleware/require-auth';
import { parseRequestBody, validateRequiredFields } from '@/lib/validation';

// ============================================
// DELETE /api/players/:id - Delete Player
// ============================================

export async function DELETE(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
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
        // Validate Player ID
        // ============================================

        let playerId: string;
        try {
            playerId = validateUUID(params.id, 'Player ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // ============================================
        // Fetch Player
        // ============================================

        const player = await prisma.playerCard.findUnique({
            where: { id: playerId },
            select: {
                id: true,
                playerName: true,
                position: true,
                rating: true,
                transferFee: true,
                clubId: true,
                tournamentId: true,
                deletedAt: true,
                club: {
                    select: {
                        id: true,
                        clubName: true,
                        clubNumber: true,
                        ownerUserId: true,
                    },
                },
                tournament: {
                    select: {
                        id: true,
                        name: true,
                        deletedAt: true,
                    },
                },
            },
        });

        if (!player) {
            return errorResponse('Player not found.', 404);
        }

        if (player.deletedAt) {
            return errorResponse('Player is already deleted.', 400);
        }

        // ============================================
        // Check Permissions
        // ============================================

        if (!user.isOwner) {
            const permissions = await getTournamentPermissions(
                user.userId,
                player.tournamentId,
                false
            );

            if (!permissions || !permissions.isAdmin) {
                return errorResponse(
                    'Only admins or owners can delete players.',
                    403
                );
            }
        }

        // ============================================
        // Check for Transfer History
        // ============================================

        const transferCount = await prisma.transaction.count({
            where: {
                transactionType: 'PLAYER_TRANSFER',
                metadata: {
                    path: ['playerId'],
                    equals: playerId,
                },
            },
        });

        if (transferCount > 0) {
            return errorResponse(
                'Cannot delete player with transfer history. Player has been transferred ' +
                transferCount +
                ' time(s).',
                409
            );
        }

        // ============================================
        // Soft Delete Player (Atomic Transaction)
        // ============================================

        await prisma.$transaction(
            async (tx: Prisma.TransactionClient) => {
                // Soft delete player
                await tx.playerCard.update({
                    where: { id: playerId },
                    data: {
                        deletedAt: new Date(),
                    },
                });

                // Create command log
                await tx.commandLog.create({
                    data: {
                        tournamentId: player.tournamentId,
                        commandText: `/deleteplayer ${player.playerName}`,
                        commandType: 'DELETE_PLAYER',
                        executedBy: user.userId,
                        targetEntityId: playerId,
                        targetEntityType: 'PLAYER',
                        status: 'SUCCESS',
                        metadata: {
                            playerId: player.id,
                            playerName: player.playerName,
                            position: player.position,
                            rating: player.rating,
                            clubId: player.clubId,
                            clubName: player.club.clubName,
                        },
                    },
                });

                // Notify club owner (if exists)
                if (player.club.ownerUserId) {
                    await tx.notification.create({
                        data: {
                            tournamentId: player.tournamentId,
                            userId: player.club.ownerUserId,
                            clubId: player.clubId,
                            notificationType: 'PLAYER_REMOVED',
                            title: 'Player Removed',
                            message: `${player.playerName} (${player.position}, ${player.rating} rating) has been removed from your club.`,
                            metadata: {
                                playerId: player.id,
                                playerName: player.playerName,
                                position: player.position,
                                rating: player.rating,
                                deletedBy: user.userId,
                            },
                        },
                    });
                }
            },
            {
                timeout: 10000,
                maxWait: 5000,
            }
        );

        // ============================================
        // Return Success
        // ============================================

        return successResponse({
            message: 'Player deleted successfully.',
            player: {
                player_id: playerId,
                player_name: player.playerName,
                position: player.position,
                rating: player.rating,
            },
            club: {
                club_id: player.clubId,
                club_name: player.club.clubName,
            },
        });
    } catch (error: any) {
        console.error('[Delete Player Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while deleting the player.',
            500
        );
    }
}

// ============================================
// PATCH /api/players/:id - Update Player Value
// ============================================

export async function PATCH(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const authResult = await requireAuth(request);
        if (authResult instanceof NextResponse) {
            return authResult;
        }

        const { user } = authResult;

        let playerId: string;
        try {
            playerId = validateUUID(params.id, 'Player ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        const body = await parseRequestBody<{
            transfer_fee?: number;
        }>(request);

        if (body.transfer_fee === undefined) {
            return errorResponse('No update fields provided.', 400);
        }

        if (typeof body.transfer_fee !== 'number' || body.transfer_fee < 0) {
            return errorResponse('Transfer fee must be a non-negative number.', 400);
        }

        const player = await prisma.playerCard.findUnique({
            where: { id: playerId },
            select: {
                id: true,
                playerName: true,
                position: true,
                rating: true,
                transferFee: true,
                clubId: true,
                tournamentId: true,
                deletedAt: true,
                club: {
                    select: {
                        id: true,
                        clubName: true,
                    },
                },
            },
        });

        if (!player) {
            return errorResponse('Player not found.', 404);
        }

        if (player.deletedAt) {
            return errorResponse('Cannot update deleted player.', 400);
        }

        if (!user.isOwner) {
            const permissions = await getTournamentPermissions(
                user.userId,
                player.tournamentId,
                false
            );

            if (!permissions || !permissions.isAdmin) {
                return errorResponse(
                    'Only admins or owners can update player value.',
                    403
                );
            }
        }

        const oldValue = parseFloat(player.transferFee.toString());

        const updatedPlayer = await prisma.playerCard.update({
            where: { id: playerId },
            data: {
                transferFee: body.transfer_fee,
            },
            select: {
                id: true,
                playerName: true,
                position: true,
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
        });

        return successResponse({
            message: 'Player value updated successfully.',
            player: {
                player_id: updatedPlayer.id,
                player_name: updatedPlayer.playerName,
                position: updatedPlayer.position,
                rating: updatedPlayer.rating,
                transfer_fee: parseFloat(updatedPlayer.transferFee.toString()),
                old_value: oldValue,
            },
            club: {
                club_id: updatedPlayer.club.id,
                club_name: updatedPlayer.club.clubName,
                club_number: updatedPlayer.club.clubNumber,
            },
        });
    } catch (error: any) {
        console.error('[Update Player Value Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while updating the player.',
            500
        );
    }
}
