/**
 * Player Management APIs
 * POST /api/players/create - Create a new player
 * GET /api/players - List players with filters
 */

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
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
    getQueryParam,
    getNumericQueryParam,
} from '@/lib/validation';
import { requireAuth, getTournamentPermissions } from '@/middleware/require-auth';

// Valid positions enum
const VALID_POSITIONS = ['GK', 'DEF', 'MID', 'FWD'] as const;

// ============================================
// POST /api/players/create - Create Player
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
            club_id: string;
            player_name: string;
            position: string;
            rating: number;
            transfer_fee: number;
        }>(request);

        validateRequiredFields(body, [
            'tournament_id',
            'club_id',
            'player_name',
            'position',
            'rating',
            'transfer_fee',
        ]);

        let tournamentId: string;
        let clubId: string;

        try {
            tournamentId = validateUUID(body.tournament_id, 'Tournament ID');
            clubId = validateUUID(body.club_id, 'Club ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        const playerName = sanitizeString(body.player_name, 100);
        const position = body.position.toUpperCase();
        const rating = body.rating;
        const transferFee = body.transfer_fee;

        // Validate player name
        if (playerName.length < 3) {
            return errorResponse(
                'Player name must be at least 3 characters.',
                400
            );
        }

        // Validate position
        if (!VALID_POSITIONS.includes(position as any)) {
            return errorResponse(
                `Position must be one of: ${VALID_POSITIONS.join(', ')}.`,
                400
            );
        }

        // Validate rating (1-99)
        if (!Number.isInteger(rating) || rating < 1 || rating > 99) {
            return errorResponse('Rating must be an integer between 1 and 99.', 400);
        }

        // Validate transfer fee (>= 0)
        if (typeof transferFee !== 'number' || transferFee < 0) {
            return errorResponse('Transfer fee must be a non-negative number.', 400);
        }

        // ============================================
        // Fetch Tournament and Club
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
            return errorResponse('Cannot create players in deleted tournament.', 400);
        }

        const club = await prisma.club.findUnique({
            where: { id: clubId },
            select: {
                id: true,
                clubName: true,
                clubNumber: true,
                tournamentId: true,
                ownerUserId: true,
            },
        });

        if (!club) {
            return errorResponse('Club not found.', 404);
        }

        // Verify club belongs to tournament
        if (club.tournamentId !== tournamentId) {
            return errorResponse('Club does not belong to this tournament.', 400);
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
                    'Only admins or owners can create players.',
                    403
                );
            }
        }

        // ============================================
        // Create Player (Atomic Transaction)
        // ============================================

        const result = await prisma.$transaction(
            async (tx: Prisma.TransactionClient) => {
                // Fetch tournament settings for maxSquadSize
                const settings = await tx.tournamentSettings.findUnique({
                    where: { tournamentId },
                    select: { maxSquadSize: true },
                });

                const maxSquadSize = settings?.maxSquadSize ?? 25;

                // Count current squad size
                const currentSquadSize = await tx.playerCard.count({
                    where: {
                        clubId,
                        deletedAt: null,
                    },
                });

                // Check squad limit
                if (currentSquadSize >= maxSquadSize) {
                    throw new Error(
                        `Squad limit exceeded. Maximum allowed players: ${maxSquadSize}`
                    );
                }

                // Create player
                const player = await tx.playerCard.create({
                    data: {
                        tournamentId,
                        clubId,
                        playerName,
                        position,
                        rating,
                        transferFee,
                        createdBy: user.userId,
                    },
                });

                // Create command log
                await tx.commandLog.create({
                    data: {
                        tournamentId,
                        commandText: `/createplayer ${playerName} ${position} ${rating}`,
                        commandType: 'CREATE_PLAYER',
                        executedBy: user.userId,
                        targetEntityId: player.id,
                        targetEntityType: 'PLAYER',
                        status: 'SUCCESS',
                        metadata: {
                            playerId: player.id,
                            playerName,
                            clubId,
                            clubName: club.clubName,
                            position,
                            rating,
                            transferFee,
                        },
                    },
                });

                // Notify club owner (if exists)
                if (club.ownerUserId) {
                    await tx.notification.create({
                        data: {
                            tournamentId,
                            userId: club.ownerUserId,
                            clubId,
                            notificationType: 'PLAYER_ADDED',
                            title: 'Player Added',
                            message: `${playerName} (${position}, ${rating} rating) has been added to your club.`,
                            metadata: {
                                playerId: player.id,
                                playerName,
                                position,
                                rating,
                                transferFee,
                            },
                        },
                    });
                }

                return player;
            },
            {
                timeout: 10000,
                maxWait: 5000,
            }
        );

        // ============================================
        // Return Success
        // ============================================

        return successResponse(
            {
                player_id: result.id,
                player_name: result.playerName,
                position: result.position,
                rating: result.rating,
                transfer_fee: result.transferFee,
                club: {
                    club_id: club.id,
                    club_name: club.clubName,
                    club_number: club.clubNumber,
                },
                tournament_id: tournamentId,
                created_at: result.createdAt,
            },
            201
        );
    } catch (error: any) {
        console.error('[Create Player Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        if (error.message && error.message.includes('required')) {
            return errorResponse(error.message, 400);
        }

        return errorResponse(
            'An error occurred while creating the player.',
            500
        );
    }
}

// ============================================
// GET /api/players - List Players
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

        const tournamentIdParam = getQueryParam(request, 'tournament_id', !user.isOwner);
        const clubIdParam = getQueryParam(request, 'club_id', false);
        const positionParam = getQueryParam(request, 'position', false);
        const minRatingParam = getQueryParam(request, 'min_rating', false);
        const maxRatingParam = getQueryParam(request, 'max_rating', false);

        const page = getNumericQueryParam(request, 'page', 1, 1);
        const limit = getNumericQueryParam(request, 'limit', 20, 1, 50);
        const skip = (page - 1) * limit;

        // Validate UUIDs
        let tournamentId: string | undefined;
        let clubId: string | undefined;

        if (tournamentIdParam) {
            try {
                tournamentId = validateUUID(tournamentIdParam, 'Tournament ID');
            } catch (error: any) {
                return errorResponse(error.message, 400);
            }
        }

        if (clubIdParam) {
            try {
                clubId = validateUUID(clubIdParam, 'Club ID');
            } catch (error: any) {
                return errorResponse(error.message, 400);
            }
        }

        // Validate position
        if (positionParam && !VALID_POSITIONS.includes(positionParam.toUpperCase() as any)) {
            return errorResponse(
                `Position must be one of: ${VALID_POSITIONS.join(', ')}.`,
                400
            );
        }

        // Parse rating filters
        let minRating: number | undefined;
        let maxRating: number | undefined;

        if (minRatingParam) {
            minRating = parseInt(minRatingParam, 10);
            if (isNaN(minRating) || minRating < 1 || minRating > 99) {
                return errorResponse('min_rating must be between 1 and 99.', 400);
            }
        }

        if (maxRatingParam) {
            maxRating = parseInt(maxRatingParam, 10);
            if (isNaN(maxRating) || maxRating < 1 || maxRating > 99) {
                return errorResponse('max_rating must be between 1 and 99.', 400);
            }
        }

        // ============================================
        // Determine Accessible Clubs
        // ============================================

        let accessibleClubIds: string[] = [];

        if (!user.isOwner) {
            // Get clubs owned by user
            const ownedClubs = await prisma.club.findMany({
                where: {
                    ownerUserId: user.userId,
                    ...(tournamentId && { tournamentId }),
                },
                select: { id: true },
            });

            // Get tournaments where user is admin
            const adminTournaments = await prisma.admin.findMany({
                where: { userId: user.userId },
                select: { tournamentId: true },
            });

            const adminTournamentIds = adminTournaments.map((a: typeof adminTournaments[number]) => a.tournamentId);

            if (adminTournamentIds.length > 0) {
                const adminClubs = await prisma.club.findMany({
                    where: {
                        tournamentId: { in: adminTournamentIds },
                        ...(tournamentId && { tournamentId }),
                    },
                    select: { id: true },
                });

                accessibleClubIds = [
                    ...ownedClubs.map((c: typeof ownedClubs[number]) => c.id),
                    ...adminClubs.map((c: typeof adminClubs[number]) => c.id),
                ];

                // Remove duplicates
                accessibleClubIds = Array.from(new Set(accessibleClubIds));
            } else {
                accessibleClubIds = ownedClubs.map((c: typeof ownedClubs[number]) => c.id);
            }

            if (accessibleClubIds.length === 0) {
                return successResponse({
                    players: [],
                    pagination: {
                        page,
                        limit,
                        total: 0,
                        total_pages: 0,
                    },
                });
            }
        }

        // ============================================
        // Build WHERE Clause
        // ============================================

        let whereClause: any = {
            deletedAt: null, // Only active players
        };

        // Tournament filter
        if (tournamentId) {
            whereClause.tournamentId = tournamentId;
        }

        // Club filter
        if (clubId) {
            // Verify user has access to this club
            if (!user.isOwner && !accessibleClubIds.includes(clubId)) {
                return errorResponse('You do not have access to this club.', 403);
            }
            whereClause.clubId = clubId;
        } else if (!user.isOwner) {
            // Non-owners can only see players in accessible clubs
            whereClause.clubId = { in: accessibleClubIds };
        }

        // Position filter
        if (positionParam) {
            whereClause.position = positionParam.toUpperCase();
        }

        // Rating range filter
        if (minRating !== undefined || maxRating !== undefined) {
            whereClause.rating = {};
            if (minRating !== undefined) {
                whereClause.rating.gte = minRating;
            }
            if (maxRating !== undefined) {
                whereClause.rating.lte = maxRating;
            }
        }

        // ============================================
        // Fetch Players with Pagination
        // ============================================

        const [players, total] = await Promise.all([
            prisma.playerCard.findMany({
                where: whereClause,
                skip,
                take: limit,
                orderBy: [{ rating: 'desc' }, { playerName: 'asc' }],
                select: {
                    id: true,
                    playerName: true,
                    position: true,
                    rating: true,
                    transferFee: true,
                    createdAt: true,
                    club: {
                        select: {
                            id: true,
                            clubName: true,
                            clubNumber: true,
                            tournamentId: true,
                        },
                    },
                },
            }),
            prisma.playerCard.count({ where: whereClause }),
        ]);

        // ============================================
        // Format Response
        // ============================================

        const formattedPlayers = players.map((p: typeof players[number]) => ({
            player_id: p.id,
            player_name: p.playerName,
            position: p.position,
            rating: p.rating,
            transfer_fee: p.transferFee,
            club: {
                club_id: p.club.id,
                club_name: p.club.clubName,
                club_number: p.club.clubNumber,
            },
            tournament_id: p.club.tournamentId,
            created_at: p.createdAt,
        }));

        const totalPages = Math.ceil(total / limit);

        return successResponse({
            players: formattedPlayers,
            pagination: {
                page,
                limit,
                total,
                total_pages: totalPages,
            },
        });
    } catch (error: any) {
        console.error('[List Players Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching players.',
            500
        );
    }
}
