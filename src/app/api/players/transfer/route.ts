/**
 * Player Transfer API
 * POST /api/players/transfer - Transfer player between clubs
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import { Decimal } from '@prisma/client/runtime/library';
import {
    errorResponse,
    handlePrismaError,
    successResponse,
} from '@/lib/errors';
import {
    parseRequestBody,
    validateRequiredFields,
    validateUUID,
} from '@/lib/validation';
import { requireAuth } from '@/middleware/require-auth';

// ============================================
// POST /api/players/transfer - Transfer Player
// ============================================

export async function POST(request: NextRequest) {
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
        // Parse and Validate Request Body
        // ============================================

        const body = await parseRequestBody<{
            player_id: string;
            from_club_id: string;
            to_club_id: string;
            transfer_fee?: number;
        }>(request);

        validateRequiredFields(body, ['player_id', 'from_club_id', 'to_club_id']);

        let playerId: string;
        let fromClubId: string;
        let toClubId: string;
        const customTransferFee = body.transfer_fee;

        try {
            playerId = validateUUID(body.player_id, 'Player ID');
            fromClubId = validateUUID(body.from_club_id, 'From Club ID');
            toClubId = validateUUID(body.to_club_id, 'To Club ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // Prevent self-transfer
        if (fromClubId === toClubId) {
            return errorResponse('Cannot transfer player to the same club.', 400);
        }

        // ============================================
        // Fetch Player and Clubs
        // ============================================

        const [player, fromClub, toClub] = await Promise.all([
            prisma.playerCard.findUnique({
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
                },
            }),
            prisma.club.findUnique({
                where: { id: fromClubId },
                select: {
                    id: true,
                    clubName: true,
                    clubNumber: true,
                    tournamentId: true,
                    ownerUserId: true,
                    balance: {
                        select: {
                            id: true,
                            amount: true,
                            version: true,
                        },
                    },
                    tournament: {
                        select: {
                            deletedAt: true,
                        },
                    },
                },
            }),
            prisma.club.findUnique({
                where: { id: toClubId },
                select: {
                    id: true,
                    clubName: true,
                    clubNumber: true,
                    tournamentId: true,
                    ownerUserId: true,
                    balance: {
                        select: {
                            id: true,
                            amount: true,
                            version: true,
                        },
                    },
                    dailyPayLimit: {
                        select: {
                            id: true,
                            dailyLimit: true,
                            spentToday: true,
                            lastResetDate: true,
                        },
                    },
                    tournament: {
                        select: {
                            deletedAt: true,
                        },
                    },
                },
            }),
        ]);

        // ============================================
        // Validation Checks
        // ============================================

        if (!player) {
            return errorResponse('Player not found.', 404);
        }

        if (player.deletedAt) {
            return errorResponse('Cannot transfer deleted player.', 400);
        }

        if (!fromClub) {
            return errorResponse('From club not found.', 404);
        }

        if (!toClub) {
            return errorResponse('To club not found.', 404);
        }

        // Verify player belongs to from_club
        if (player.clubId !== fromClubId) {
            return errorResponse(
                'Player does not belong to the specified from club.',
                400
            );
        }

        // Verify both clubs in same tournament
        if (fromClub.tournamentId !== toClub.tournamentId) {
            return errorResponse(
                'Cannot transfer players between different tournaments.',
                409
            );
        }

        // Check tournaments not deleted
        if (fromClub.tournament.deletedAt || toClub.tournament.deletedAt) {
            return errorResponse('Cannot transfer in deleted tournament.', 400);
        }

        // Check balances exist
        if (!fromClub.balance || !toClub.balance) {
            return errorResponse('Club balances not initialized.', 500);
        }

        if (!toClub.dailyPayLimit) {
            return errorResponse('To club daily limit not initialized.', 500);
        }

        // Use custom transfer fee if provided by admin/owner, otherwise use player's default
        let transferFee = new Decimal(player.transferFee);
        
        // ============================================
        // Authorization Check
        // ============================================

        let isAdminOrOwner = user.isOwner;

        if (!isAdminOrOwner) {
            // Check if user is admin in tournament
            const adminCheck = await prisma.admin.findFirst({
                where: {
                    userId: user.userId,
                    tournamentId: fromClub.tournamentId,
                },
            });

            isAdminOrOwner = !!adminCheck;
        }

        // Only admins/owners can set custom transfer fee
        if (customTransferFee !== undefined && customTransferFee !== null && isAdminOrOwner) {
            if (customTransferFee < 0) {
                return errorResponse('Transfer fee cannot be negative.', 400);
            }
            transferFee = new Decimal(customTransferFee);
        }

        // If not admin/owner, must own to_club (buyer)
        if (!isAdminOrOwner) {
            if (toClub.ownerUserId !== user.userId) {
                return errorResponse(
                    'You can only buy players for clubs you own.',
                    403
                );
            }
        }

        // ============================================
        // Pre-Transaction Validation
        // ============================================

        // Check sufficient balance
        const buyerBalance = new Decimal(toClub.balance.amount);
        if (transferFee.greaterThan(buyerBalance)) {
            return errorResponse(
                `Insufficient balance. Available: ${buyerBalance.toString()}, Required: ${transferFee.toString()}`,
                409
            );
        }

        // Check daily limit for non-admin/owner users
        if (!isAdminOrOwner) {
            const now = new Date();
            const todayDateString = now.toISOString().split('T')[0];
            const lastResetDateString = toClub.dailyPayLimit.lastResetDate
                .toISOString()
                .split('T')[0];

            let currentSpentToday = new Decimal(toClub.dailyPayLimit.spentToday);
            const dailyLimit = new Decimal(toClub.dailyPayLimit.dailyLimit);

            // Reset if new day
            if (todayDateString !== lastResetDateString) {
                currentSpentToday = new Decimal(0);
            }

            const remainingDaily = dailyLimit.minus(currentSpentToday);
            if (transferFee.greaterThan(remainingDaily)) {
                return errorResponse(
                    `Daily limit exceeded. Remaining: ${remainingDaily.toString()}`,
                    409
                );
            }
        }

        // ============================================
        // Execute Transfer (Atomic Transaction)
        // ============================================

        const result = await prisma.$transaction(
            async (tx: Prisma.TransactionClient) => {
                // Fetch tournament settings for maxSquadSize
                const settings = await tx.tournamentSettings.findUnique({
                    where: { tournamentId: fromClub.tournamentId },
                    select: { maxSquadSize: true },
                });

                const maxSquadSize = settings?.maxSquadSize ?? 25;

                // Count current squad size in destination club
                const toClubSquadSize = await tx.playerCard.count({
                    where: {
                        clubId: toClubId,
                        deletedAt: null,
                    },
                });

                // Check squad limit for destination club
                if (toClubSquadSize >= maxSquadSize) {
                    throw new Error(
                        `Squad limit exceeded. Maximum allowed players: ${maxSquadSize}`
                    );
                }

                // Re-fetch balances for locking
                const [sellerBalance, buyerBalance, buyerLimit] = await Promise.all([
                    tx.balance.findUnique({
                        where: { clubId: fromClubId },
                        select: { id: true, amount: true, version: true },
                    }),
                    tx.balance.findUnique({
                        where: { clubId: toClubId },
                        select: { id: true, amount: true, version: true },
                    }),
                    tx.dailyPayLimit.findUnique({
                        where: { clubId: toClubId },
                        select: {
                            id: true,
                            spentToday: true,
                            lastResetDate: true,
                            dailyLimit: true,
                        },
                    }),
                ]);

                if (!sellerBalance || !buyerBalance || !buyerLimit) {
                    throw new Error('Balance records not found during transaction.');
                }

                // Re-validate balance
                const currentBuyerBalance = new Decimal(buyerBalance.amount);
                if (transferFee.greaterThan(currentBuyerBalance)) {
                    throw new Error('Insufficient balance (concurrent transaction detected).');
                }

                // Re-check daily limit for users (not admin/owner)
                let needsReset = false;
                if (!isAdminOrOwner) {
                    const txNow = new Date();
                    const txTodayDateString = txNow.toISOString().split('T')[0];
                    const txLastResetDateString = buyerLimit.lastResetDate
                        .toISOString()
                        .split('T')[0];

                    let txCurrentSpent = new Decimal(buyerLimit.spentToday);

                    if (txTodayDateString !== txLastResetDateString) {
                        txCurrentSpent = new Decimal(0);
                        needsReset = true;
                    }

                    const txDailyLimit = new Decimal(buyerLimit.dailyLimit);
                    const txRemainingDaily = txDailyLimit.minus(txCurrentSpent);

                    if (transferFee.greaterThan(txRemainingDaily)) {
                        throw new Error(`Daily limit exceeded. Remaining: ${txRemainingDaily.toString()}`);
                    }
                }

                // Calculate new balances
                const newBuyerBalance = currentBuyerBalance.minus(transferFee);
                const newSellerBalance = new Decimal(sellerBalance.amount).plus(transferFee);

                // Update buyer balance (with optimistic locking)
                await tx.balance.update({
                    where: {
                        clubId: toClubId,
                        version: buyerBalance.version,
                    },
                    data: {
                        amount: newBuyerBalance,
                        version: { increment: 1 },
                    },
                });

                // Update seller balance (with optimistic locking)
                await tx.balance.update({
                    where: {
                        clubId: fromClubId,
                        version: sellerBalance.version,
                    },
                    data: {
                        amount: newSellerBalance,
                        version: { increment: 1 },
                    },
                });

                // Update daily limit for user transfers (not admin/owner)
                if (!isAdminOrOwner) {
                    const txNow = new Date();
                    const newSpent = needsReset
                        ? transferFee
                        : new Decimal(buyerLimit.spentToday).plus(transferFee);

                    await tx.dailyPayLimit.update({
                        where: { clubId: toClubId },
                        data: {
                            spentToday: newSpent,
                            lastResetDate: needsReset ? txNow : buyerLimit.lastResetDate,
                        },
                    });
                }

                // Transfer player
                await tx.playerCard.update({
                    where: { id: playerId },
                    data: {
                        clubId: toClubId,
                    },
                });

                // Create transaction record
                const transaction = await tx.transaction.create({
                    data: {
                        tournamentId: fromClub.tournamentId,
                        fromClubId,
                        toClubId,
                        amount: transferFee,
                        initiatedBy: user.userId,
                        transactionType: 'PLAYER_TRANSFER',
                        status: 'COMPLETED',
                        metadata: {
                            playerId: player.id,
                            playerName: player.playerName,
                            position: player.position,
                            rating: player.rating,
                            transferFee: transferFee.toString(),
                            fromClubName: fromClub.clubName,
                            toClubName: toClub.clubName,
                            previousBuyerBalance: currentBuyerBalance.toString(),
                            previousSellerBalance: sellerBalance.amount.toString(),
                            newBuyerBalance: newBuyerBalance.toString(),
                            newSellerBalance: newSellerBalance.toString(),
                        },
                    },
                });

                // Notify seller (from_club owner)
                if (fromClub.ownerUserId) {
                    await tx.notification.create({
                        data: {
                            tournamentId: fromClub.tournamentId,
                            userId: fromClub.ownerUserId,
                            clubId: fromClubId,
                            notificationType: 'PLAYER_SOLD',
                            title: 'Player Sold',
                            message: `${player.playerName} sold to ${toClub.clubName}(${toClub.clubNumber}) for ${transferFee.toString()}.`,
                            metadata: {
                                transactionId: transaction.id,
                                playerId: player.id,
                                playerName: player.playerName,
                                amount: transferFee.toString(),
                                toClubId,
                                toClubName: toClub.clubName,
                                newBalance: newSellerBalance.toString(),
                            },
                        },
                    });
                }

                // Notify buyer (to_club owner)
                if (toClub.ownerUserId) {
                    await tx.notification.create({
                        data: {
                            tournamentId: fromClub.tournamentId,
                            userId: toClub.ownerUserId,
                            clubId: toClubId,
                            notificationType: 'PLAYER_BOUGHT',
                            title: 'Player Bought',
                            message: `${player.playerName} bought from ${fromClub.clubName}(${fromClub.clubNumber}) for ${transferFee.toString()}.`,
                            metadata: {
                                transactionId: transaction.id,
                                playerId: player.id,
                                playerName: player.playerName,
                                amount: transferFee.toString(),
                                fromClubId,
                                fromClubName: fromClub.clubName,
                                newBalance: newBuyerBalance.toString(),
                            },
                        },
                    });
                }

                // Create command log
                await tx.commandLog.create({
                    data: {
                        tournamentId: fromClub.tournamentId,
                        commandText: `/transferplayer ${player.playerName} ${toClub.clubNumber}`,
                        commandType: 'TRANSFER_PLAYER',
                        executedBy: user.userId,
                        targetEntityId: transaction.id,
                        targetEntityType: 'TRANSACTION',
                        status: 'SUCCESS',
                        metadata: {
                            playerId: player.id,
                            playerName: player.playerName,
                            fromClubId,
                            toClubId,
                            transferFee: transferFee.toString(),
                            transactionId: transaction.id,
                        },
                    },
                });

                return {
                    transactionId: transaction.id,
                    newBuyerBalance: newBuyerBalance.toString(),
                    newSellerBalance: newSellerBalance.toString(),
                };
            },
            {
                timeout: 15000,
                maxWait: 5000,
            }
        );

        // ============================================
        // Return Success
        // ============================================

        return successResponse({
            transaction_id: result.transactionId,
            player: {
                player_id: playerId,
                player_name: player.playerName,
                position: player.position,
                rating: player.rating,
            },
            from_club: {
                club_id: fromClubId,
                balance: parseFloat(result.newSellerBalance),
            },
            to_club: {
                club_id: toClubId,
                balance: parseFloat(result.newBuyerBalance),
            },
            transfer_fee: parseFloat(transferFee.toString()),
        });
    } catch (error: any) {
        console.error('[Player Transfer Error]', error);

        // Handle optimistic locking failures
        if (error.code === 'P2025') {
            return errorResponse(
                'Balance was modified by another transaction. Please try again.',
                409
            );
        }

        if (error.code) {
            return handlePrismaError(error);
        }

        if (error.message) {
            if (
                error.message.includes('balance') ||
                error.message.includes('limit')
            ) {
                return errorResponse(error.message, 409);
            }
        }

        return errorResponse(
            'An error occurred while transferring the player.',
            500
        );
    }
}
