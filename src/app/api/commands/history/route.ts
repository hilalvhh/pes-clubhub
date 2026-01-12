/**
 * Command History API
 * GET /api/commands/history - View command execution history
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    errorResponse,
    handlePrismaError,
    successResponse,
} from '@/lib/errors';
import {
    getQueryParam,
    getNumericQueryParam,
    validateUUID,
} from '@/lib/validation';
import { requireAuth } from '@/middleware/require-auth';

// ============================================
// GET /api/commands/history - Command History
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

        // Only admin or owner can view command history
        if (!user.isOwner) {
            // Check if user is admin in at least one tournament
            const adminCheck = await prisma.admin.findFirst({
                where: { userId: user.userId },
            });

            if (!adminCheck) {
                return errorResponse(
                    'Only admins or owners can view command history.',
                    403
                );
            }
        }

        // ============================================
        // Parse Query Parameters
        // ============================================

        const tournamentIdParam = getQueryParam(request, 'tournament_id', false);
        const executorUserIdParam = getQueryParam(request, 'executor_user_id', false);
        const commandTypeParam = getQueryParam(request, 'command_type', false);

        const page = getNumericQueryParam(request, 'page', 1, 1);
        const limit = getNumericQueryParam(request, 'limit', 20, 1, 50);
        const skip = (page - 1) * limit;

        // Validate UUIDs
        let tournamentId: string | undefined;
        let executorUserId: string | undefined;

        if (tournamentIdParam) {
            try {
                tournamentId = validateUUID(tournamentIdParam, 'Tournament ID');
            } catch (error: any) {
                return errorResponse(error.message, 400);
            }
        }

        if (executorUserIdParam) {
            try {
                executorUserId = validateUUID(executorUserIdParam, 'Executor User ID');
            } catch (error: any) {
                return errorResponse(error.message, 400);
            }
        }

        // ============================================
        // Determine Accessible Tournaments
        // ============================================

        let accessibleTournamentIds: string[] = [];

        if (!user.isOwner) {
            // Get tournaments where user is admin
            const adminTournaments = await prisma.admin.findMany({
                where: { userId: user.userId },
                select: { tournamentId: true },
            });

            accessibleTournamentIds = adminTournaments.map((a: typeof adminTournaments[number]) => a.tournamentId);

            if (accessibleTournamentIds.length === 0) {
                return successResponse({
                    commands: [],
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

        let whereClause: any = {};

        // Tournament filter
        if (tournamentId) {
            // Verify user has access to this tournament
            if (!user.isOwner && !accessibleTournamentIds.includes(tournamentId)) {
                return errorResponse(
                    'You do not have access to this tournament.',
                    403
                );
            }
            whereClause.tournamentId = tournamentId;
        } else if (!user.isOwner) {
            // Non-owners can only see commands in accessible tournaments
            whereClause.tournamentId = { in: accessibleTournamentIds };
        }

        // Executor filter
        if (executorUserId) {
            whereClause.executedBy = executorUserId;
        }

        // Command type filter
        if (commandTypeParam) {
            whereClause.commandType = commandTypeParam.toUpperCase();
        }

        // Exclude deleted tournaments
        whereClause.tournament = {
            deletedAt: null,
        };

        // ============================================
        // Fetch Commands with Pagination
        // ============================================

        const [commands, total] = await Promise.all([
            prisma.commandLog.findMany({
                where: whereClause,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' }, // Newest first
                select: {
                    id: true,
                    commandText: true,
                    commandType: true,
                    executedBy: true,
                    tournamentId: true,
                    status: true,
                    metadata: true,
                    createdAt: true,
                    executor: {
                        select: {
                            id: true,
                            username: true,
                            ownerPermission: {
                                select: { id: true },
                            },
                        },
                    },
                    tournament: {
                        select: {
                            id: true,
                            name: true,
                        },
                    },
                },
            }),
            prisma.commandLog.count({ where: whereClause }),
        ]);

        // ============================================
        // Format Response
        // ============================================

        const formattedCommands = await Promise.all(
            commands.map(async (cmd: typeof commands[number]) => {
                // Determine executor role
                let executorRole: 'owner' | 'admin' = 'admin';

                if (cmd.executor?.ownerPermission) {
                    executorRole = 'owner';
                } else if (cmd.executedBy) {
                    // Check if executor is admin in this tournament
                    const isAdmin = await prisma.admin.findFirst({
                        where: {
                            userId: cmd.executedBy,
                            tournamentId: cmd.tournamentId,
                        },
                    });

                    executorRole = isAdmin ? 'admin' : 'admin'; // Fallback to admin
                }

                return {
                    id: cmd.id,
                    command_text: cmd.commandText,
                    command_type: cmd.commandType,
                    executed_by: {
                        user_id: cmd.executedBy,
                        username: cmd.executor?.username ?? 'Deleted User',
                        role: executorRole,
                    },
                    tournament: {
                        tournament_id: cmd.tournamentId,
                        tournament_name: cmd.tournament.name,
                    },
                    status: cmd.status,
                    executed_at: cmd.createdAt,
                    metadata: cmd.metadata,
                };
            })
        );

        const totalPages = Math.ceil(total / limit);

        return successResponse({
            commands: formattedCommands,
            pagination: {
                page,
                limit,
                total,
                total_pages: totalPages,
            },
        });
    } catch (error: any) {
        console.error('[Command History Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching command history.',
            500
        );
    }
}
