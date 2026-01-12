/**
 * Tournament Management APIs
 * POST /api/tournaments - Create tournament with clubs
 * GET /api/tournaments - List accessible tournaments
 */

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import {
    errorResponse,
    handlePrismaError,
    unauthorizedError,
    successResponse,
} from '@/lib/errors';
import {
    parseRequestBody,
    validateRequiredFields,
    sanitizeString,
    getNumericQueryParam,
} from '@/lib/validation';
import { requireAuth } from '@/middleware/require-auth';

// ============================================
// POST /api/tournaments - Create Tournament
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

        // Only owners can create tournaments
        if (!user.isOwner) {
            return errorResponse(
                'Only owners can create tournaments.',
                403
            );
        }

        // ============================================
        // Parse and Validate Request Body
        // ============================================

        const body = await parseRequestBody<{
            tournament_name: string;
            club_count: number;
            daily_transfer_limit?: number;
            initial_club_balance?: number;
            max_squad_size?: number;
            allow_player_trading?: boolean;
        }>(request);

        validateRequiredFields(body, ['tournament_name', 'club_count']);

        const tournamentName = sanitizeString(body.tournament_name, 255);
        const clubCount = body.club_count;

        // Validate tournament name
        if (tournamentName.length < 3) {
            return errorResponse(
                'Tournament name must be at least 3 characters.',
                400
            );
        }

        // Validate club count (2-100 clubs)
        if (clubCount < 2 || clubCount > 100) {
            return errorResponse(
                'Club count must be between 2 and 100.',
                400
            );
        }

        // ============================================
        // Validate Optional Settings
        // ============================================

        if (body.daily_transfer_limit !== undefined) {
            if (
                typeof body.daily_transfer_limit !== 'number' ||
                body.daily_transfer_limit <= 0 ||
                body.daily_transfer_limit > 1000000
            ) {
                return errorResponse('Invalid request data.', 400);
            }
        }

        if (body.initial_club_balance !== undefined) {
            if (
                typeof body.initial_club_balance !== 'number' ||
                body.initial_club_balance < 0 ||
                body.initial_club_balance > 10000000
            ) {
                return errorResponse('Invalid request data.', 400);
            }
        }

        if (body.max_squad_size !== undefined) {
            if (
                typeof body.max_squad_size !== 'number' ||
                !Number.isInteger(body.max_squad_size) ||
                body.max_squad_size < 1 ||
                body.max_squad_size > 50
            ) {
                return errorResponse('Invalid request data.', 400);
            }
        }

        if (body.allow_player_trading !== undefined) {
            if (typeof body.allow_player_trading !== 'boolean') {
                return errorResponse('Invalid request data.', 400);
            }
        }

        // Resolve final settings (merge with defaults)
        const finalSettings = {
            dailyTransferLimit: body.daily_transfer_limit ?? 10000,
            initialClubBalance: body.initial_club_balance ?? 10000,
            maxSquadSize: body.max_squad_size ?? 25,
            allowPlayerTrading: body.allow_player_trading ?? true,
        };

        // ============================================
        // Check for Duplicate Tournament Name
        // ============================================

        const existingTournament = await prisma.tournament.findFirst({
            where: {
                name: tournamentName,
                deletedAt: null, // Only check active tournaments
            },
        });

        if (existingTournament) {
            return errorResponse(
                'A tournament with this name already exists.',
                409
            );
        }

        // ============================================
        // Create Tournament + Clubs (Atomic Transaction)
        // ============================================

        const result = await prisma.$transaction(
            async (tx: Prisma.TransactionClient) => {
                // Create tournament
                const tournament = await tx.tournament.create({
                    data: {
                        name: tournamentName,
                        clubCount,
                        createdBy: user.userId,
                    },
                });

                // Create tournament settings
                const settings = await tx.tournamentSettings.create({
                    data: {
                        tournamentId: tournament.id,
                        dailyTransferLimit: finalSettings.dailyTransferLimit,
                        initialClubBalance: finalSettings.initialClubBalance,
                        maxSquadSize: finalSettings.maxSquadSize,
                        allowPlayerTrading: finalSettings.allowPlayerTrading,
                    },
                });

                // Create clubs (Club0 through ClubN-1)
                const clubsToCreate = [];
                for (let i = 0; i < clubCount; i++) {
                    clubsToCreate.push({
                        tournamentId: tournament.id,
                        clubName: `Club${i}`,
                        clubNumber: i,
                        isAdminClub: i === 0, // First club is admin club
                    });
                }

                // Bulk insert clubs
                const clubs = await tx.club.createMany({
                    data: clubsToCreate,
                });

                // Get created clubs to create balances
                const createdClubs = await tx.club.findMany({
                    where: { tournamentId: tournament.id },
                    select: { id: true, tournamentId: true },
                });

                // Create balances for all clubs (use settings.initialClubBalance)
                const balancesToCreate = createdClubs.map((club: typeof createdClubs[number]) => ({
                    clubId: club.id,
                    tournamentId: club.tournamentId,
                    amount: finalSettings.initialClubBalance,
                    version: 0,
                }));

                await tx.balance.createMany({
                    data: balancesToCreate,
                });

                // Create daily pay limits for all clubs (use settings.dailyTransferLimit)
                const limitsToCreate = createdClubs.map((club: typeof createdClubs[number]) => ({
                    clubId: club.id,
                    tournamentId: club.tournamentId,
                    dailyLimit: finalSettings.dailyTransferLimit,
                    spentToday: 0,
                    lastResetDate: new Date(),
                }));

                await tx.dailyPayLimit.createMany({
                    data: limitsToCreate,
                });

                // Create command log for tournament creation
                await tx.commandLog.create({
                    data: {
                        tournamentId: tournament.id,
                        commandText: `/create-tournament "${tournamentName}" ${clubCount}`,
                        commandType: 'CREATE_TOURNAMENT',
                        executedBy: user.userId,
                        targetEntityId: tournament.id,
                        targetEntityType: 'TOURNAMENT',
                        status: 'SUCCESS',
                        metadata: {
                            tournamentName,
                            clubCount,
                            settingsUsed: finalSettings,
                            timestamp: new Date().toISOString(),
                        },
                    },
                });

                // Create global log for tournament creation
                await tx.globalLog.create({
                    data: {
                        actionType: 'TOURNAMENT_CREATED',
                        performedBy: user.userId,
                        tournamentId: tournament.id,
                        tournamentName: tournament.name,
                        metadata: {
                            clubCount,
                            settingsUsed: finalSettings,
                            createdAt: tournament.createdAt,
                        },
                    },
                });

                return {
                    tournament,
                    settings,
                    clubsCreated: clubs.count,
                };
            },
            {
                timeout: 10000, // 10 second timeout
                maxWait: 5000, // Max 5 seconds to acquire transaction
            }
        );

        // ============================================
        // Return Success
        // ============================================

        return successResponse(
            {
                tournament_id: result.tournament.id,
                tournament_name: result.tournament.name,
                club_count: result.tournament.clubCount,
                clubs_created: result.clubsCreated,
                settings: {
                    daily_transfer_limit: parseFloat(
                        result.settings.dailyTransferLimit.toString()
                    ),
                    initial_club_balance: parseFloat(
                        result.settings.initialClubBalance.toString()
                    ),
                    max_squad_size: result.settings.maxSquadSize,
                    allow_player_trading: result.settings.allowPlayerTrading,
                },
                created_at: result.tournament.createdAt,
            },
            201
        );
    } catch (error: any) {
        console.error('[Create Tournament Error]', error);

        // Handle Prisma errors
        if (error.code) {
            return handlePrismaError(error);
        }

        // Handle validation errors
        if (error.message && error.message.includes('required')) {
            return errorResponse(error.message, 400);
        }

        return errorResponse(
            'An error occurred while creating the tournament.',
            500
        );
    }
}

// ============================================
// GET /api/tournaments - List Tournaments
// ============================================

export async function GET(request: NextRequest) {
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
        // Parse Query Parameters
        // ============================================

        const page = getNumericQueryParam(request, 'page', 1, 1);
        const limit = getNumericQueryParam(request, 'limit', 20, 1, 100);
        const skip = (page - 1) * limit;

        // ============================================
        // Build Query Based on User Role
        // ============================================

        let whereClause: any = {
            deletedAt: null, // Never show deleted tournaments
        };

        if (!user.isOwner) {
            // Non-owners can only see tournaments where they have access
            // Either as admin or club owner

            const userAdminTournaments = await prisma.admin.findMany({
                where: { userId: user.userId },
                select: { tournamentId: true },
            });

            const userClubTournaments = await prisma.club.findMany({
                where: { ownerUserId: user.userId },
                select: { tournamentId: true },
            });

            // Combine tournament IDs
            const accessibleTournamentIds = [
                ...userAdminTournaments.map((a: typeof userAdminTournaments[number]) => a.tournamentId),
                ...userClubTournaments.map((c: typeof userClubTournaments[number]) => c.tournamentId),
            ];

            // Remove duplicates
            const uniqueTournamentIds = Array.from(new Set(accessibleTournamentIds));

            if (uniqueTournamentIds.length === 0) {
                // User has no tournament access
                return successResponse({
                    tournaments: [],
                    total: 0,
                    page,
                    limit,
                });
            }

            whereClause.id = { in: uniqueTournamentIds };
        }

        // ============================================
        // Fetch Tournaments with Counts
        // ============================================

        const [tournaments, total] = await Promise.all([
            prisma.tournament.findMany({
                where: whereClause,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
                select: {
                    id: true,
                    name: true,
                    clubCount: true,
                    createdAt: true,
                    createdBy: true,
                    _count: {
                        select: {
                            clubs: true,
                            admins: true,
                        },
                    },
                },
            }),
            prisma.tournament.count({ where: whereClause }),
        ]);

        // ============================================
        // Determine User Role in Each Tournament
        // ============================================

        const tournamentsWithRole = await Promise.all(
            tournaments.map(async (tournament: typeof tournaments[number]) => {
                let userRole: 'owner' | 'admin' | 'member' = 'member';

                if (user.isOwner) {
                    userRole = 'owner';
                } else {
                    // Check if admin
                    const isAdmin = await prisma.admin.findFirst({
                        where: {
                            tournamentId: tournament.id,
                            userId: user.userId,
                        },
                    });

                    if (isAdmin) {
                        userRole = 'admin';
                    }
                }

                return {
                    id: tournament.id,
                    name: tournament.name,
                    clubCount: tournament.clubCount,
                    activeClubs: tournament._count.clubs,
                    adminCount: tournament._count.admins,
                    userRole: userRole === 'member' ? 'user' : userRole,
                    createdAt: tournament.createdAt,
                    // Legacy snake_case support
                    tournamentId: tournament.id,
                    tournament_name: tournament.name,
                    club_count: tournament.clubCount,
                    user_role: userRole,
                    created_at: tournament.createdAt,
                };
            })
        );

        // ============================================
        // Return Success
        // ============================================

        return successResponse({
            tournaments: tournamentsWithRole,
            total,
            page,
            limit,
        });
    } catch (error: any) {
        console.error('[List Tournaments Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching tournaments.',
            500
        );
    }
}
