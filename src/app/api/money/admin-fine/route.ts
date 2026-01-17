/**
 * Admin Money Fine API
 * POST /api/money/admin-fine - Deduct money from club(s) as a fine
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
    sanitizeString,
} from '@/lib/validation';
import { requireAuth, getTournamentPermissions } from '@/middleware/require-auth';

export async function POST(request: NextRequest) {
    try {
        const authResult = await requireAuth(request);
        if (authResult instanceof NextResponse) {
            return authResult;
        }

        const { user } = authResult;

        const body = await parseRequestBody<{
            club_id: string;
            amount: number;
            reason: string;
        }>(request);

        validateRequiredFields(body, ['club_id', 'amount', 'reason']);

        let clubId: string;
        try {
            clubId = validateUUID(body.club_id, 'Club ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        const amount = body.amount;
        const reason = sanitizeString(body.reason, 255);

        if (typeof amount !== 'number' || amount <= 0) {
            return errorResponse('Amount must be a positive number.', 400);
        }

        if (!reason || reason.length < 3) {
            return errorResponse('Reason must be at least 3 characters.', 400);
        }

        const fineAmount = new Decimal(amount);

        const club = await prisma.club.findUnique({
            where: { id: clubId },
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
                        name: true,
                        deletedAt: true,
                    },
                },
            },
        });

        if (!club) {
            return errorResponse('Club not found.', 404);
        }

        if (club.tournament.deletedAt) {
            return errorResponse('Cannot fine club in deleted tournament.', 400);
        }

        if (!club.balance) {
            return errorResponse('Club balance not initialized.', 500);
        }

        if (!user.isOwner) {
            const permissions = await getTournamentPermissions(
                user.userId,
                club.tournamentId,
                false
            );

            if (!permissions || !permissions.isAdmin) {
                return errorResponse('Only admins or owners can fine clubs.', 403);
            }
        }

        const currentBalanceAmount = new Decimal(club.balance.amount);
        if (currentBalanceAmount.lessThan(fineAmount)) {
            return errorResponse(
                `Insufficient balance. Club has ${currentBalanceAmount.toString()}, fine is ${fineAmount.toString()}.`,
                400
            );
        }

        const result = await prisma.$transaction(
            async (tx: Prisma.TransactionClient) => {
                const currentBalance = await tx.balance.findUnique({
                    where: { clubId },
                    select: {
                        id: true,
                        amount: true,
                        version: true,
                    },
                });

                if (!currentBalance) {
                    throw new Error('Balance not found during transaction.');
                }

                const newBalance = new Decimal(currentBalance.amount).minus(fineAmount);

                if (newBalance.lessThan(0)) {
                    throw new Error('Insufficient balance for fine.');
                }

                await tx.balance.update({
                    where: {
                        clubId,
                        version: currentBalance.version,
                    },
                    data: {
                        amount: newBalance,
                        version: { increment: 1 },
                    },
                });

                const transaction = await tx.transaction.create({
                    data: {
                        tournamentId: club.tournamentId,
                        fromClubId: clubId,
                        toClubId: clubId,
                        amount: fineAmount,
                        initiatedBy: user.userId,
                        transactionType: 'ADMIN_FINE',
                        status: 'COMPLETED',
                        metadata: {
                            reason,
                            finedBy: user.userId,
                            clubName: club.clubName,
                            clubNumber: club.clubNumber,
                            previousBalance: currentBalance.amount.toString(),
                            newBalance: newBalance.toString(),
                        },
                    },
                });

                if (club.ownerUserId) {
                    await tx.notification.create({
                        data: {
                            tournamentId: club.tournamentId,
                            userId: club.ownerUserId,
                            clubId,
                            notificationType: 'MONEY_FINED',
                            title: 'Fine Issued',
                            message: `You have been fined ${fineAmount.toString()} – ${reason}`,
                            metadata: {
                                transactionId: transaction.id,
                                amount: fineAmount.toString(),
                                reason,
                                finedBy: user.userId,
                                newBalance: newBalance.toString(),
                            },
                        },
                    });
                }

                await tx.commandLog.create({
                    data: {
                        tournamentId: club.tournamentId,
                        commandText: `/fine ${club.clubNumber} ${fineAmount.toString()}`,
                        commandType: 'ADMIN_FINE',
                        executedBy: user.userId,
                        targetEntityId: transaction.id,
                        targetEntityType: 'TRANSACTION',
                        status: 'SUCCESS',
                        metadata: {
                            clubId,
                            amount: fineAmount.toString(),
                            reason,
                            transactionId: transaction.id,
                        },
                    },
                });

                return {
                    newBalance: newBalance.toString(),
                };
            },
            {
                timeout: 15000,
                maxWait: 5000,
            }
        );

        return successResponse({
            fined_amount: parseFloat(fineAmount.toString()),
            club: {
                club_id: clubId,
                club_name: club.clubName,
                club_number: club.clubNumber,
                new_balance: parseFloat(result.newBalance),
            },
        });
    } catch (error: any) {
        console.error('[Admin Fine Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        if (error.message && error.message.includes('required')) {
            return errorResponse(error.message, 400);
        }

        return errorResponse('An error occurred while issuing fine.', 500);
    }
}
