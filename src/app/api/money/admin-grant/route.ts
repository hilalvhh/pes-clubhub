/**
 * Admin Money Grant API
 * POST /api/money/admin-grant - Grant money to club(s)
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

// ============================================
// POST /api/money/admin-grant - Grant Money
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
            club_id?: string;
            tournament_id?: string;
            amount: number;
            reason: string;
        }>(request);

        validateRequiredFields(body, ['amount', 'reason']);

        const clubIdParam = body.club_id;
        const tournamentIdParam = body.tournament_id;
        const amount = body.amount;
        const reason = sanitizeString(body.reason, 255);

        // Validate exactly one of club_id or tournament_id is provided
        if ((!clubIdParam && !tournamentIdParam) || (clubIdParam && tournamentIdParam)) {
            return errorResponse(
                'Provide exactly one of club_id or tournament_id.',
                400
            );
        }

        // Validate amount
        if (typeof amount !== 'number' || amount <= 0) {
            return errorResponse('Amount must be a positive number.', 400);
        }

        // Validate reason
        if (!reason || reason.length < 3) {
            return errorResponse(
                'Reason must be at least 3 characters.',
                400
            );
        }

        // Convert to Decimal for precision
        const grantAmount = new Decimal(amount);

        // ============================================
        // Determine Grant Mode and Validate IDs
        // ============================================

        let grantMode: 'CLUB' | 'TOURNAMENT';
        let clubId: string | undefined;
        let tournamentId: string | undefined;

        if (clubIdParam) {
            grantMode = 'CLUB';
            try {
                clubId = validateUUID(clubIdParam, 'Club ID');
            } catch (error: any) {
                return errorResponse(error.message, 400);
            }
        } else {
            grantMode = 'TOURNAMENT';
            try {
                tournamentId = validateUUID(tournamentIdParam!, 'Tournament ID');
            } catch (error: any) {
                return errorResponse(error.message, 400);
            }
        }

        // ============================================
        // Execute Grant Based on Mode
        // ============================================

        if (grantMode === 'CLUB') {
            return await handleSingleClubGrant(
                user.userId,
                user.isOwner,
                clubId!,
                grantAmount,
                reason
            );
        } else {
            return await handleTournamentGrant(
                user.userId,
                user.isOwner,
                tournamentId!,
                grantAmount,
                reason
            );
        }
    } catch (error: any) {
        console.error('[Admin Grant Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        if (error.message && error.message.includes('required')) {
            return errorResponse(error.message, 400);
        }

        return errorResponse(
            'An error occurred while granting money.',
            500
        );
    }
}

// ============================================
// Single Club Grant Handler
// ============================================

async function handleSingleClubGrant(
    userId: string,
    isOwner: boolean,
    clubId: string,
    amount: Decimal,
    reason: string
): Promise<NextResponse> {
    // Fetch club with tournament info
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
        return errorResponse('Cannot grant money in deleted tournament.', 400);
    }

    if (!club.balance) {
        return errorResponse('Club balance not initialized.', 500);
    }

    // Check permissions
    if (!isOwner) {
        const permissions = await getTournamentPermissions(
            userId,
            club.tournamentId,
            false
        );

        if (!permissions || !permissions.isAdmin) {
            return errorResponse(
                'Only admins or owners can grant money.',
                403
            );
        }
    }

    // Execute grant in transaction
    const result = await prisma.$transaction(
        async (tx: Prisma.TransactionClient) => {
            // Re-fetch balance for locking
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

            // Calculate new balance
            const newBalance = new Decimal(currentBalance.amount).plus(amount);

            // Update balance with optimistic locking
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

            // Create transaction record
            const transaction = await tx.transaction.create({
                data: {
                    tournamentId: club.tournamentId,
                    fromClubId: club.id, // Self-reference for admin grants
                    toClubId: clubId,
                    amount,
                    initiatedBy: userId,
                    transactionType: 'ADMIN_GRANT',
                    status: 'COMPLETED',
                    metadata: {
                        reason,
                        grantedBy: userId,
                        scope: 'CLUB',
                        clubName: club.clubName,
                        clubNumber: club.clubNumber,
                        previousBalance: currentBalance.amount.toString(),
                        newBalance: newBalance.toString(),
                    },
                },
            });

            // Create notification for club owner (if exists)
            if (club.ownerUserId) {
                await tx.notification.create({
                    data: {
                        tournamentId: club.tournamentId,
                        userId: club.ownerUserId,
                        clubId,
                        notificationType: 'MONEY_GRANTED',
                        title: 'Money Granted',
                        message: `Admin granted you ${amount.toString()} – ${reason}`,
                        metadata: {
                            transactionId: transaction.id,
                            amount: amount.toString(),
                            reason,
                            grantedBy: userId,
                            newBalance: newBalance.toString(),
                        },
                    },
                });
            }

            // Create command log
            await tx.commandLog.create({
                data: {
                    tournamentId: club.tournamentId,
                    commandText: `/grant ${club.clubNumber} ${amount.toString()}`,
                    commandType: 'ADMIN_GRANT',
                    executedBy: userId,
                    targetEntityId: transaction.id,
                    targetEntityType: 'TRANSACTION',
                    status: 'SUCCESS',
                    metadata: {
                        clubId,
                        amount: amount.toString(),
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
        granted_amount: parseFloat(amount.toString()),
        scope: 'CLUB',
        affected_clubs: 1,
        club: {
            club_id: clubId,
            new_balance: parseFloat(result.newBalance),
        },
    });
}

// ============================================
// Tournament-Wide Grant Handler
// ============================================

async function handleTournamentGrant(
    userId: string,
    isOwner: boolean,
    tournamentId: string,
    amount: Decimal,
    reason: string
): Promise<NextResponse> {
    // Fetch tournament and clubs
    const tournament = await prisma.tournament.findUnique({
        where: { id: tournamentId },
        select: {
            id: true,
            name: true,
            deletedAt: true,
            clubs: {
                select: {
                    id: true,
                    clubName: true,
                    clubNumber: true,
                    ownerUserId: true,
                    balance: {
                        select: {
                            id: true,
                            amount: true,
                            version: true,
                        },
                    },
                },
                orderBy: { clubNumber: 'asc' },
            },
        },
    });

    if (!tournament) {
        return errorResponse('Tournament not found.', 404);
    }

    if (tournament.deletedAt) {
        return errorResponse('Cannot grant money in deleted tournament.', 400);
    }

    if (tournament.clubs.length === 0) {
        return errorResponse('No clubs in tournament.', 400);
    }

    // Check permissions
    if (!isOwner) {
        const permissions = await getTournamentPermissions(
            userId,
            tournamentId,
            false
        );

        if (!permissions || !permissions.isAdmin) {
            return errorResponse(
                'Only admins or owners can grant money.',
                403
            );
        }
    }

    // Validate all clubs have balances
    const clubsWithoutBalance = tournament.clubs.filter((c: typeof tournament.clubs[number]) => !c.balance);
    if (clubsWithoutBalance.length > 0) {
        return errorResponse(
            `${clubsWithoutBalance.length} club(s) have uninitialized balances.`,
            500
        );
    }

    // Execute tournament-wide grant in transaction
    await prisma.$transaction(
        async (tx: Prisma.TransactionClient) => {
            // Process each club
            for (const club of tournament.clubs) {
                // Re-fetch balance for locking
                const currentBalance = await tx.balance.findUnique({
                    where: { clubId: club.id },
                    select: {
                        id: true,
                        amount: true,
                        version: true,
                    },
                });

                if (!currentBalance) {
                    throw new Error(`Balance not found for club ${club.clubNumber}`);
                }

                // Calculate new balance
                const newBalance = new Decimal(currentBalance.amount).plus(amount);

                // Update balance with optimistic locking
                await tx.balance.update({
                    where: {
                        clubId: club.id,
                        version: currentBalance.version,
                    },
                    data: {
                        amount: newBalance,
                        version: { increment: 1 },
                    },
                });

                // Create transaction record
                const transaction = await tx.transaction.create({
                    data: {
                        tournamentId,
                        fromClubId: club.id, // Self-reference for admin grants
                        toClubId: club.id,
                        amount,
                        initiatedBy: userId,
                        transactionType: 'ADMIN_GRANT',
                        status: 'COMPLETED',
                        metadata: {
                            reason,
                            grantedBy: userId,
                            scope: 'TOURNAMENT',
                            clubName: club.clubName,
                            clubNumber: club.clubNumber,
                            previousBalance: currentBalance.amount.toString(),
                            newBalance: newBalance.toString(),
                        },
                    },
                });

                // Create notification for club owner (if exists)
                if (club.ownerUserId) {
                    await tx.notification.create({
                        data: {
                            tournamentId,
                            userId: club.ownerUserId,
                            clubId: club.id,
                            notificationType: 'MONEY_GRANTED',
                            title: 'Money Granted',
                            message: `Admin granted you ${amount.toString()} – ${reason}`,
                            metadata: {
                                transactionId: transaction.id,
                                amount: amount.toString(),
                                reason,
                                grantedBy: userId,
                                newBalance: newBalance.toString(),
                                scope: 'TOURNAMENT',
                            },
                        },
                    });
                }
            }

            // Create command log for tournament-wide grant
            await tx.commandLog.create({
                data: {
                    tournamentId,
                    commandText: `/grantall ${amount.toString()}`,
                    commandType: 'ADMIN_GRANT_ALL',
                    executedBy: userId,
                    targetEntityId: tournamentId,
                    targetEntityType: 'TOURNAMENT',
                    status: 'SUCCESS',
                    metadata: {
                        amount: amount.toString(),
                        reason,
                        clubsAffected: tournament.clubs.length,
                    },
                },
            });
        },
        {
            timeout: 30000, // 30 seconds for tournament-wide operations
            maxWait: 10000,
        }
    );

    return successResponse({
        granted_amount: parseFloat(amount.toString()),
        scope: 'TOURNAMENT',
        affected_clubs: tournament.clubs.length,
        tournament: {
            tournament_id: tournamentId,
            tournament_name: tournament.name,
        },
    });
}
