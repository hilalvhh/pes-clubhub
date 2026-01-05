/**
 * Money Transfer API
 * POST /api/money/send - Send money from user's club to another club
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
// POST /api/money/send - Transfer Money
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
            from_club_id: string;
            to_club_id: string;
            amount: number;
        }>(request);

        validateRequiredFields(body, ['from_club_id', 'to_club_id', 'amount']);

        let fromClubId: string;
        let toClubId: string;
        let amount: number;

        try {
            fromClubId = validateUUID(body.from_club_id, 'From Club ID');
            toClubId = validateUUID(body.to_club_id, 'To Club ID');
            amount = body.amount;
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // Validate amount
        if (typeof amount !== 'number' || amount <= 0) {
            return errorResponse('Amount must be a positive number.', 400);
        }

        // Prevent self-transfer
        if (fromClubId === toClubId) {
            return errorResponse('Cannot send money to the same club.', 400);
        }

        // Convert to Decimal for precision
        const transferAmount = new Decimal(amount);

        // ============================================
        // Fetch Both Clubs with Related Data
        // ============================================

        const [fromClub, toClub] = await Promise.all([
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
                            id: true,
                            name: true,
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
                    tournament: {
                        select: {
                            id: true,
                            deletedAt: true,
                        },
                    },
                },
            }),
        ]);

        // ============================================
        // Validation Checks
        // ============================================

        if (!fromClub) {
            return errorResponse('Sender club not found.', 404);
        }

        if (!toClub) {
            return errorResponse('Receiver club not found.', 404);
        }

        // Check tournaments are not deleted
        if (fromClub.tournament.deletedAt || toClub.tournament.deletedAt) {
            return errorResponse('Cannot transfer money in deleted tournament.', 400);
        }

        // Verify user owns sender club
        if (fromClub.ownerUserId !== user.userId) {
            return errorResponse(
                'You can only send money from clubs you own.',
                403
            );
        }

        // Verify both clubs in same tournament
        if (fromClub.tournamentId !== toClub.tournamentId) {
            return errorResponse(
                'Cannot transfer money between different tournaments.',
                409
            );
        }

        // Check sender has balance record
        if (!fromClub.balance) {
            return errorResponse('Sender club balance not initialized.', 500);
        }

        // Check receiver has balance record
        if (!toClub.balance) {
            return errorResponse('Receiver club balance not initialized.', 500);
        }

        // Check sender has daily limit record
        if (!fromClub.dailyPayLimit) {
            return errorResponse('Sender club daily limit not initialized.', 500);
        }

        // ============================================
        // Fetch Tournament Settings
        // ============================================

        const settings = await prisma.tournamentSettings.findUnique({
            where: { tournamentId: fromClub.tournamentId },
            select: {
                dailyTransferLimit: true,
                allowPlayerTrading: true,
            },
        });

        const dailyTransferLimit = settings?.dailyTransferLimit ?? 10000;

        // ============================================
        // Pre-Transaction Validation
        // ============================================

        // Check if daily limit needs reset (UTC date check)
        const now = new Date();
        const todayDateString = now.toISOString().split('T')[0]; // YYYY-MM-DD
        const lastResetDateString = fromClub.dailyPayLimit.lastResetDate
            .toISOString()
            .split('T')[0];

        let currentSpentToday = new Decimal(fromClub.dailyPayLimit.spentToday);
        const dailyLimit = new Decimal(dailyTransferLimit);

        // Reset if it's a new day
        if (todayDateString !== lastResetDateString) {
            currentSpentToday = new Decimal(0);
        }

        // Check daily limit
        const remainingDaily = dailyLimit.minus(currentSpentToday);
        if (transferAmount.greaterThan(remainingDaily)) {
            return errorResponse(
                `Daily limit exceeded. Remaining: ${remainingDaily.toString()}`,
                409
            );
        }

        // Check sufficient balance
        const senderBalance = new Decimal(fromClub.balance.amount);
        if (transferAmount.greaterThan(senderBalance)) {
            return errorResponse(
                `Insufficient balance. Available: ${senderBalance.toString()}`,
                409
            );
        }

        // ============================================
        // Execute Atomic Transaction
        // ============================================

        const result = await prisma.$transaction(
            async (tx: Prisma.TransactionClient) => {
                // Fetch tournament settings
                const settings = await tx.tournamentSettings.findUnique({
                    where: { tournamentId: fromClub.tournamentId },
                    select: {
                        dailyTransferLimit: true,
                        allowPlayerTrading: true,
                    },
                });

                const dailyTransferLimit = settings?.dailyTransferLimit ?? 10000;

                // Re-fetch clubs for update (row locking)
                const [senderBalance, receiverBalance, senderLimit] = await Promise.all([
                    tx.balance.findUnique({
                        where: { clubId: fromClubId },
                        select: {
                            id: true,
                            amount: true,
                            version: true,
                        },
                    }),
                    tx.balance.findUnique({
                        where: { clubId: toClubId },
                        select: {
                            id: true,
                            amount: true,
                            version: true,
                        },
                    }),
                    tx.dailyPayLimit.findUnique({
                        where: { clubId: fromClubId },
                        select: {
                            id: true,
                            spentToday: true,
                            lastResetDate: true,
                        },
                    }),
                ]);

                if (!senderBalance || !receiverBalance || !senderLimit) {
                    throw new Error('Balance records not found during transaction.');
                }

                // Re-validate balance (optimistic locking check)
                const currentSenderBalance = new Decimal(senderBalance.amount);
                if (transferAmount.greaterThan(currentSenderBalance)) {
                    throw new Error('Insufficient balance (concurrent transaction detected).');
                }

                // Re-check daily limit with date reset logic
                const txNow = new Date();
                const txTodayDateString = txNow.toISOString().split('T')[0];
                const txLastResetDateString = senderLimit.lastResetDate
                    .toISOString()
                    .split('T')[0];

                let txCurrentSpent = new Decimal(senderLimit.spentToday);
                let needsReset = false;

                if (txTodayDateString !== txLastResetDateString) {
                    txCurrentSpent = new Decimal(0);
                    needsReset = true;
                }

                const txDailyLimit = new Decimal(dailyTransferLimit);
                const txRemainingDaily = txDailyLimit.minus(txCurrentSpent);

                if (transferAmount.greaterThan(txRemainingDaily)) {
                    throw new Error(`Daily limit exceeded. Remaining: ${txRemainingDaily.toString()}`);
                }

                // Calculate new balances
                const newSenderBalance = currentSenderBalance.minus(transferAmount);
                const newReceiverBalance = new Decimal(receiverBalance.amount).plus(transferAmount);
                const newSpentToday = txCurrentSpent.plus(transferAmount);

                // Update sender balance (with optimistic locking)
                await tx.balance.update({
                    where: {
                        clubId: fromClubId,
                        version: senderBalance.version, // Optimistic locking
                    },
                    data: {
                        amount: newSenderBalance,
                        version: { increment: 1 },
                    },
                });

                // Update receiver balance (with optimistic locking)
                await tx.balance.update({
                    where: {
                        clubId: toClubId,
                        version: receiverBalance.version, // Optimistic locking
                    },
                    data: {
                        amount: newReceiverBalance,
                        version: { increment: 1 },
                    },
                });

                // Update sender daily limit
                await tx.dailyPayLimit.update({
                    where: { clubId: fromClubId },
                    data: {
                        spentToday: newSpentToday,
                        lastResetDate: needsReset ? txNow : senderLimit.lastResetDate,
                    },
                });

                // Create transaction record
                const transaction = await tx.transaction.create({
                    data: {
                        tournamentId: fromClub.tournamentId,
                        fromClubId,
                        toClubId,
                        amount: transferAmount,
                        initiatedBy: user.userId,
                        transactionType: 'USER_TRANSFER',
                        status: 'COMPLETED',
                        metadata: {
                            fromClubName: fromClub.clubName,
                            fromClubNumber: fromClub.clubNumber,
                            toClubName: toClub.clubName,
                            toClubNumber: toClub.clubNumber,
                            previousSenderBalance: currentSenderBalance.toString(),
                            previousReceiverBalance: receiverBalance.amount.toString(),
                            newSenderBalance: newSenderBalance.toString(),
                            newReceiverBalance: newReceiverBalance.toString(),
                        },
                    },
                });

                // Create notification for sender
                await tx.notification.create({
                    data: {
                        tournamentId: fromClub.tournamentId,
                        userId: user.userId,
                        clubId: fromClubId,
                        notificationType: 'MONEY_SENT',
                        title: 'Money Sent',
                        message: `You sent ${transferAmount.toString()} to ${toClub.clubName}(${toClub.clubNumber}).`,
                        metadata: {
                            transactionId: transaction.id,
                            amount: transferAmount.toString(),
                            toClubId: toClub.id,
                            toClubName: toClub.clubName,
                            newBalance: newSenderBalance.toString(),
                        },
                    },
                });

                // Create notification for receiver (if they have an owner)
                if (toClub.ownerUserId) {
                    await tx.notification.create({
                        data: {
                            tournamentId: fromClub.tournamentId,
                            userId: toClub.ownerUserId,
                            clubId: toClubId,
                            notificationType: 'MONEY_RECEIVED',
                            title: 'Money Received',
                            message: `You received ${transferAmount.toString()} from ${fromClub.clubName}(${fromClub.clubNumber}).`,
                            metadata: {
                                transactionId: transaction.id,
                                amount: transferAmount.toString(),
                                fromClubId: fromClub.id,
                                fromClubName: fromClub.clubName,
                                newBalance: newReceiverBalance.toString(),
                            },
                        },
                    });
                }

                // Create command log
                await tx.commandLog.create({
                    data: {
                        tournamentId: fromClub.tournamentId,
                        commandText: `/send ${toClub.clubNumber} ${transferAmount.toString()}`,
                        commandType: 'TRANSFER_MONEY',
                        executedBy: user.userId,
                        targetEntityId: transaction.id,
                        targetEntityType: 'TRANSACTION',
                        status: 'SUCCESS',
                        metadata: {
                            fromClubId,
                            toClubId,
                            amount: transferAmount.toString(),
                            transactionId: transaction.id,
                        },
                    },
                });

                return {
                    transactionId: transaction.id,
                    newSenderBalance: newSenderBalance.toString(),
                    newReceiverBalance: newReceiverBalance.toString(),
                };
            },
            {
                timeout: 15000, // 15 second timeout for money transfers
                maxWait: 5000,
            }
        );

        // ============================================
        // Return Success
        // ============================================

        return successResponse({
            transaction_id: result.transactionId,
            from_club: {
                club_id: fromClubId,
                balance: parseFloat(result.newSenderBalance),
            },
            to_club: {
                club_id: toClubId,
                balance: parseFloat(result.newReceiverBalance),
            },
        });
    } catch (error: any) {
        console.error('[Money Transfer Error]', error);

        // Handle optimistic locking failures
        if (error.code === 'P2025') {
            return errorResponse(
                'Balance was modified by another transaction. Please try again.',
                409
            );
        }

        // Handle Prisma errors
        if (error.code) {
            return handlePrismaError(error);
        }

        // Handle validation errors
        if (error.message) {
            if (
                error.message.includes('required') ||
                error.message.includes('balance') ||
                error.message.includes('limit')
            ) {
                return errorResponse(error.message, 409);
            }
        }

        return errorResponse(
            'An error occurred while processing the transfer.',
            500
        );
    }
}
