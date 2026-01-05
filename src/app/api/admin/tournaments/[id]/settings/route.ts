/**
 * Tournament Settings Management API
 * GET /api/admin/tournaments/:id/settings - Get tournament configuration
 * POST /api/admin/tournaments/:id/settings - Update tournament configuration
 */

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
    validateUUID,
} from '@/lib/validation';
import { requireAuth, getTournamentPermissions } from '@/middleware/require-auth';

// ============================================
// GET /api/admin/tournaments/:id/settings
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

        // Check if user is banned
        if (user.status === 'BANNED') {
            return errorResponse('Your account has been banned.', 403);
        }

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
        // Verify Tournament Exists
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
        // Fetch Tournament Settings
        // ============================================

        const settings = await prisma.tournamentSettings.findUnique({
            where: { tournamentId },
            select: {
                dailyTransferLimit: true,
                initialClubBalance: true,
                maxSquadSize: true,
                allowPlayerTrading: true,
                createdAt: true,
                updatedAt: true,
            },
        });

        // If no settings exist, return schema defaults
        if (!settings) {
            return successResponse({
                daily_transfer_limit: 10000.00,
                initial_club_balance: 10000.00,
                max_squad_size: 25,
                allow_player_trading: true,
                created_at: null,
                updated_at: null,
            });
        }

        // ============================================
        // Return Settings
        // ============================================

        return successResponse({
            daily_transfer_limit: parseFloat(settings.dailyTransferLimit.toString()),
            initial_club_balance: parseFloat(settings.initialClubBalance.toString()),
            max_squad_size: settings.maxSquadSize,
            allow_player_trading: settings.allowPlayerTrading,
            created_at: settings.createdAt,
            updated_at: settings.updatedAt,
        });
    } catch (error: any) {
        console.error('[Get Tournament Settings Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching tournament settings.',
            500
        );
    }
}

// ============================================
// POST /api/admin/tournaments/:id/settings
// ============================================

export async function POST(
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

        // Check if user is banned
        if (user.status === 'BANNED') {
            return errorResponse('Your account has been banned.', 403);
        }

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
        // Verify Tournament Exists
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
        // Parse and Validate Request Body
        // ============================================

        const body = await parseRequestBody<{
            daily_transfer_limit?: number;
            initial_club_balance?: number;
            max_squad_size?: number;
            allow_player_trading?: boolean;
        }>(request);

        // At least one field must be provided
        const providedFields = Object.keys(body).filter(
            (key) => body[key as keyof typeof body] !== undefined
        );

        if (providedFields.length === 0) {
            return errorResponse(
                'At least one setting field must be provided.',
                400
            );
        }

        // Validate numeric ranges
        if (body.daily_transfer_limit !== undefined) {
            if (
                typeof body.daily_transfer_limit !== 'number' ||
                body.daily_transfer_limit <= 0 ||
                body.daily_transfer_limit > 1000000
            ) {
                return errorResponse(
                    'daily_transfer_limit must be a number between 0 and 1,000,000.',
                    400
                );
            }
        }

        if (body.initial_club_balance !== undefined) {
            if (
                typeof body.initial_club_balance !== 'number' ||
                body.initial_club_balance < 0 ||
                body.initial_club_balance > 10000000
            ) {
                return errorResponse(
                    'initial_club_balance must be a number between 0 and 10,000,000.',
                    400
                );
            }
        }

        if (body.max_squad_size !== undefined) {
            if (
                typeof body.max_squad_size !== 'number' ||
                !Number.isInteger(body.max_squad_size) ||
                body.max_squad_size < 1 ||
                body.max_squad_size > 50
            ) {
                return errorResponse(
                    'max_squad_size must be an integer between 1 and 50.',
                    400
                );
            }
        }

        if (body.allow_player_trading !== undefined) {
            if (typeof body.allow_player_trading !== 'boolean') {
                return errorResponse('allow_player_trading must be a boolean.', 400);
            }
        }

        // ============================================
        // Fetch Existing Settings (for change tracking)
        // ============================================

        const existingSettings = await prisma.tournamentSettings.findUnique({
            where: { tournamentId },
        });

        // Build update data
        const updateData: any = {};
        const changedFields: any = {};

        if (body.daily_transfer_limit !== undefined) {
            updateData.dailyTransferLimit = body.daily_transfer_limit;
            if (
                !existingSettings ||
                parseFloat(existingSettings.dailyTransferLimit.toString()) !==
                body.daily_transfer_limit
            ) {
                changedFields.dailyTransferLimit = {
                    old: existingSettings
                        ? parseFloat(existingSettings.dailyTransferLimit.toString())
                        : 10000,
                    new: body.daily_transfer_limit,
                };
            }
        }

        if (body.initial_club_balance !== undefined) {
            updateData.initialClubBalance = body.initial_club_balance;
            if (
                !existingSettings ||
                parseFloat(existingSettings.initialClubBalance.toString()) !==
                body.initial_club_balance
            ) {
                changedFields.initialClubBalance = {
                    old: existingSettings
                        ? parseFloat(existingSettings.initialClubBalance.toString())
                        : 10000,
                    new: body.initial_club_balance,
                };
            }
        }

        if (body.max_squad_size !== undefined) {
            updateData.maxSquadSize = body.max_squad_size;
            if (
                !existingSettings ||
                existingSettings.maxSquadSize !== body.max_squad_size
            ) {
                changedFields.maxSquadSize = {
                    old: existingSettings ? existingSettings.maxSquadSize : 25,
                    new: body.max_squad_size,
                };
            }
        }

        if (body.allow_player_trading !== undefined) {
            updateData.allowPlayerTrading = body.allow_player_trading;
            if (
                !existingSettings ||
                existingSettings.allowPlayerTrading !== body.allow_player_trading
            ) {
                changedFields.allowPlayerTrading = {
                    old: existingSettings ? existingSettings.allowPlayerTrading : true,
                    new: body.allow_player_trading,
                };
            }
        }

        // ============================================
        // Upsert Settings + Log (Atomic Transaction)
        // ============================================

        await prisma.$transaction(
            async (tx: Prisma.TransactionClient) => {
                // Upsert tournament settings
                await tx.tournamentSettings.upsert({
                    where: { tournamentId },
                    create: {
                        tournamentId,
                        ...updateData,
                    },
                    update: updateData,
                });

                // Log to CommandLog
                await tx.commandLog.create({
                    data: {
                        tournamentId,
                        commandText: '/update-settings',
                        commandType: 'UPDATE_TOURNAMENT_SETTINGS',
                        executedBy: user.userId,
                        targetEntityId: tournamentId,
                        targetEntityType: 'TOURNAMENT',
                        status: 'SUCCESS',
                        metadata: {
                            tournamentId,
                            tournamentName: tournament.name,
                            changedFields,
                            updatedBy: user.userId,
                            timestamp: new Date().toISOString(),
                        },
                    },
                });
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
            message: 'Tournament settings updated successfully.',
            tournament_id: tournamentId,
            updated_fields: Object.keys(changedFields),
        });
    } catch (error: any) {
        console.error('[Update Tournament Settings Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while updating tournament settings.',
            500
        );
    }
}
