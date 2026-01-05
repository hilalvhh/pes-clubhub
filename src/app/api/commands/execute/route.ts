/**
 * Command Execution API
 * POST /api/commands/execute - Execute admin commands
 */

export const runtime = 'nodejs';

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
import { requireAuth, getTournamentPermissions } from '@/middleware/require-auth';

// Valid positions for player creation
const POSITIONS = ['GK', 'DEF', 'MID', 'FWD'] as const;

// ============================================
// Command Parser
// ============================================

interface ParsedCommand {
    type: 'grantall' | 'reset-daily-limits' | 'createplayers';
    params: {
        amount?: number;
        reason?: string;
        count?: number;
    };
}

function parseCommand(commandString: string): ParsedCommand {
    const trimmed = commandString.trim();

    // Match: /grantall [amount] [reason]
    const grantallMatch = trimmed.match(/^\/grantall\s+(\d+(?:\.\d+)?)\s+"([^"]+)"$/);
    if (grantallMatch) {
        const amount = parseFloat(grantallMatch[1]);
        const reason = grantallMatch[2];

        if (amount <= 0) {
            throw new Error('Amount must be greater than 0.');
        }

        if (reason.length < 3) {
            throw new Error('Reason must be at least 3 characters.');
        }

        return {
            type: 'grantall',
            params: { amount, reason },
        };
    }

    // Match: /reset-daily-limits
    if (trimmed === '/reset-daily-limits') {
        return {
            type: 'reset-daily-limits',
            params: {},
        };
    }

    // Match: /createplayers [count]
    const createplayersMatch = trimmed.match(/^\/createplayers\s+(\d+)$/);
    if (createplayersMatch) {
        const count = parseInt(createplayersMatch[1], 10);

        if (count < 1 || count > 50) {
            throw new Error('Player count must be between 1 and 50.');
        }

        return {
            type: 'createplayers',
            params: { count },
        };
    }

    throw new Error(
        'Invalid command. Supported: /grantall [amount] "reason", /reset-daily-limits, /createplayers [count]'
    );
}

// ============================================
// POST /api/commands/execute - Execute Command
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
            tournament_id: string;
            command: string;
        }>(request);

        validateRequiredFields(body, ['tournament_id', 'command']);

        let tournamentId: string;
        try {
            tournamentId = validateUUID(body.tournament_id, 'Tournament ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        const commandString = body.command.trim();

        // Parse command
        let parsedCommand: ParsedCommand;
        try {
            parsedCommand = parseCommand(commandString);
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
                deletedAt: true,
            },
        });

        if (!tournament) {
            return errorResponse('Tournament not found.', 404);
        }

        if (tournament.deletedAt) {
            return errorResponse('Cannot execute commands in deleted tournament.', 400);
        }

        // ============================================
        // Check Permissions
        // ============================================

        if (!user.isOwner) {
            const permissions = await getTournamentPermissions(
                user.userId,
                tournamentId,
                false
            );

            if (!permissions || !permissions.isAdmin) {
                return errorResponse(
                    'Only admins or owners can execute commands.',
                    403
                );
            }
        }

        // ============================================
        // Execute Command
        // ============================================

        switch (parsedCommand.type) {
            case 'grantall':
                return await executeGrantAll(
                    user.userId,
                    tournamentId,
                    parsedCommand.params.amount!,
                    parsedCommand.params.reason!,
                    commandString
                );

            case 'reset-daily-limits':
                return await executeResetDailyLimits(
                    user.userId,
                    tournamentId,
                    commandString
                );

            case 'createplayers':
                return await executeCreatePlayers(
                    user.userId,
                    tournamentId,
                    parsedCommand.params.count!,
                    commandString
                );

            default:
                return errorResponse('Unknown command type.', 500);
        }
    } catch (error: any) {
        console.error('[Command Execution Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        if (error.message && error.message.includes('required')) {
            return errorResponse(error.message, 400);
        }

        return errorResponse(
            'An error occurred while executing the command.',
            500
        );
    }
}

// ============================================
// Command: /grantall
// ============================================

async function executeGrantAll(
    userId: string,
    tournamentId: string,
    amount: number,
    reason: string,
    commandString: string
): Promise<NextResponse> {
    const grantAmount = new Decimal(amount);

    // Fetch all active clubs
    const clubs = await prisma.club.findMany({
        where: { tournamentId },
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
    });

    if (clubs.length === 0) {
        return errorResponse('No clubs in tournament.', 400);
    }

    // Validate all clubs have balances
    const clubsWithoutBalance = clubs.filter((c: typeof clubs[number]) => !c.balance);
    if (clubsWithoutBalance.length > 0) {
        return errorResponse(
            `${clubsWithoutBalance.length} club(s) have uninitialized balances.`,
            500
        );
    }

    // Execute grant in transaction
    await prisma.$transaction(
        async (tx: Prisma.TransactionClient) => {
            for (const club of clubs) {
                // Re-fetch balance for locking
                const currentBalance = await tx.balance.findUnique({
                    where: { clubId: club.id },
                    select: { id: true, amount: true, version: true },
                });

                if (!currentBalance) {
                    throw new Error(`Balance not found for club ${club.clubNumber}`);
                }

                // Calculate new balance
                const newBalance = new Decimal(currentBalance.amount).plus(grantAmount);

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
                        fromClubId: club.id,
                        toClubId: club.id,
                        amount: grantAmount,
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
                            executedViaCommand: true,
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
                            message: `Admin granted you ${grantAmount.toString()} – ${reason}`,
                            metadata: {
                                transactionId: transaction.id,
                                amount: grantAmount.toString(),
                                reason,
                                grantedBy: userId,
                                newBalance: newBalance.toString(),
                                scope: 'TOURNAMENT',
                            },
                        },
                    });
                }
            }

            // Create command log
            await tx.commandLog.create({
                data: {
                    tournamentId,
                    commandText: commandString,
                    commandType: 'ADMIN_GRANT_ALL',
                    executedBy: userId,
                    targetEntityId: tournamentId,
                    targetEntityType: 'TOURNAMENT',
                    status: 'SUCCESS',
                    metadata: {
                        amount: grantAmount.toString(),
                        reason,
                        clubsAffected: clubs.length,
                        totalGranted: grantAmount.times(clubs.length).toString(),
                    },
                },
            });
        },
        {
            timeout: 30000,
            maxWait: 10000,
        }
    );

    return successResponse({
        message: 'Grant all command executed successfully.',
        command: commandString,
        clubs_affected: clubs.length,
        amount_per_club: parseFloat(grantAmount.toString()),
        total_granted: parseFloat(grantAmount.times(clubs.length).toString()),
    });
}

// ============================================
// Command: /reset-daily-limits
// ============================================

async function executeResetDailyLimits(
    userId: string,
    tournamentId: string,
    commandString: string
): Promise<NextResponse> {
    const result = await prisma.$transaction(
        async (tx: Prisma.TransactionClient) => {
            // Reset all daily limits in tournament
            const updateResult = await tx.dailyPayLimit.updateMany({
                where: { tournamentId },
                data: {
                    spentToday: 0,
                    lastResetDate: new Date(),
                },
            });

            // Create command log
            await tx.commandLog.create({
                data: {
                    tournamentId,
                    commandText: commandString,
                    commandType: 'RESET_DAILY_LIMITS',
                    executedBy: userId,
                    targetEntityId: tournamentId,
                    targetEntityType: 'TOURNAMENT',
                    status: 'SUCCESS',
                    metadata: {
                        clubsAffected: updateResult.count,
                        resetDate: new Date(),
                    },
                },
            });

            return updateResult.count;
        },
        {
            timeout: 10000,
            maxWait: 5000,
        }
    );

    return successResponse({
        message: 'Daily limits reset successfully.',
        command: commandString,
        clubs_affected: result,
    });
}

// ============================================
// Command: /createplayers
// ============================================

async function executeCreatePlayers(
    userId: string,
    tournamentId: string,
    count: number,
    commandString: string
): Promise<NextResponse> {
    // Fetch all active clubs
    const clubs = await prisma.club.findMany({
        where: { tournamentId },
        select: {
            id: true,
            clubName: true,
            clubNumber: true,
            ownerUserId: true,
        },
        orderBy: { clubNumber: 'asc' },
    });

    if (clubs.length === 0) {
        return errorResponse('No clubs in tournament.', 400);
    }

    // Execute bulk creation
    const result = await prisma.$transaction(
        async (tx: Prisma.TransactionClient) => {
            // Fetch tournament settings for maxSquadSize
            const settings = await tx.tournamentSettings.findUnique({
                where: { tournamentId },
                select: { maxSquadSize: true },
            });

            const maxSquadSize = settings?.maxSquadSize ?? 25;

            // Generate players for each club
            const playersToCreate: any[] = [];
            let totalCreated = 0;

            for (const club of clubs) {
                // Count current squad size
                const currentSquadSize = await tx.playerCard.count({
                    where: {
                        clubId: club.id,
                        deletedAt: null,
                    },
                });

                // Calculate how many players we can add
                const canAdd = maxSquadSize - currentSquadSize;
                const toCreate = Math.min(count, canAdd);

                // Skip if squad is already full
                if (toCreate <= 0) {
                    continue;
                }

                for (let i = 1; i <= toCreate; i++) {
                    // Random position
                    const position = POSITIONS[Math.floor(Math.random() * POSITIONS.length)];

                    // Random rating 60-85
                    const rating = Math.floor(Math.random() * (85 - 60 + 1)) + 60;

                    playersToCreate.push({
                        tournamentId,
                        clubId: club.id,
                        playerName: `Player_${club.clubNumber}_${currentSquadSize + i}`,
                        position,
                        rating,
                        transferFee: 0,
                        createdBy: userId,
                    });
                }

                totalCreated += toCreate;
            }

            // Bulk create all players
            const created = await tx.playerCard.createMany({
                data: playersToCreate,
            });

            // Create command log
            await tx.commandLog.create({
                data: {
                    tournamentId,
                    commandText: commandString,
                    commandType: 'CREATE_PLAYERS',
                    executedBy: userId,
                    targetEntityId: tournamentId,
                    targetEntityType: 'TOURNAMENT',
                    status: 'SUCCESS',
                    metadata: {
                        playersPerClub: count,
                        clubsAffected: clubs.length,
                        totalPlayersCreated: created.count,
                    },
                },
            });

            // Notify each club owner
            for (const club of clubs) {
                if (club.ownerUserId) {
                    await tx.notification.create({
                        data: {
                            tournamentId,
                            userId: club.ownerUserId,
                            clubId: club.id,
                            notificationType: 'PLAYERS_ADDED',
                            title: 'Players Added',
                            message: `${count} new players have been added to your club.`,
                            metadata: {
                                playerCount: count,
                                executedViaCommand: true,
                            },
                        },
                    });
                }
            }

            return created.count;
        },
        {
            timeout: 30000,
            maxWait: 10000,
        }
    );

    return successResponse({
        message: 'Create players command executed successfully.',
        command: commandString,
        clubs_affected: clubs.length,
        players_per_club: count,
        total_players_created: result,
    });
}
