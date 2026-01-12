/**
 * Audit Logs API
 * GET /api/admin/audit-logs - View system audit logs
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

export const dynamic = 'force-dynamic';

// ============================================
// GET /api/admin/audit-logs
// ============================================

export async function GET(request: NextRequest) {
    try {
        // ============================================
        // Authentication & Authorization
        // ============================================

        const authResult = await requireAuth(request);
        if (authResult instanceof NextResponse) {
            return authResult; // 401 Unauthorized
        }

        const { user } = authResult;

        // Check if user is owner or admin
        const isOwner = await prisma.ownerPermission.findUnique({
            where: { userId: user.userId },
        });

        if (!isOwner) {
            const isAdmin = await prisma.admin.findFirst({
                where: { userId: user.userId },
            });

            if (!isAdmin) {
                return errorResponse(
                    'Only owners or admins can access audit logs.',
                    403
                );
            }
        }

        // ============================================
        // Parse Query Parameters
        // ============================================

        const tournamentIdParam = getQueryParam(request, 'tournament_id', false);
        const actionParam = getQueryParam(request, 'action', false);
        const userIdParam = getQueryParam(request, 'user_id', false);
        const fromDateParam = getQueryParam(request, 'from_date', false);
        const toDateParam = getQueryParam(request, 'to_date', false);

        const page = getNumericQueryParam(request, 'page', 1, 1);
        const limit = getNumericQueryParam(request, 'limit', 20, 1, 50);
        const skip = (page - 1) * limit;

        // Validate UUIDs
        let tournamentId: string | undefined;
        let userId: string | undefined;

        if (tournamentIdParam) {
            try {
                tournamentId = validateUUID(tournamentIdParam, 'Tournament ID');
            } catch (error: any) {
                return errorResponse(error.message, 400);
            }
        }

        if (userIdParam) {
            try {
                userId = validateUUID(userIdParam, 'User ID');
            } catch (error: any) {
                return errorResponse(error.message, 400);
            }
        }

        // Parse dates
        let fromDate: Date | undefined;
        let toDate: Date | undefined;

        if (fromDateParam) {
            fromDate = new Date(fromDateParam);
            if (isNaN(fromDate.getTime())) {
                return errorResponse('Invalid from_date format. Use ISO date.', 400);
            }
        }

        if (toDateParam) {
            toDate = new Date(toDateParam);
            if (isNaN(toDate.getTime())) {
                return errorResponse('Invalid to_date format. Use ISO date.', 400);
            }
        }

        // ============================================
        // Determine Accessible Tournaments
        // ============================================

        let accessibleTournamentIds: string[] = [];

        if (!isOwner) {
            const adminRole = await prisma.admin.findMany({
                where: { userId: user.userId },
                select: { tournamentId: true },
            });

            accessibleTournamentIds = adminRole.map((a: typeof adminRole[number]) => a.tournamentId);

            if (accessibleTournamentIds.length === 0) {
                return successResponse({
                    page,
                    limit,
                    total: 0,
                    total_pages: 0,
                    logs: [],
                });
            }
        }

        // ============================================
        // Build WHERE Clause
        // ============================================

        let whereClause: any = {};

        // Tournament filter
        if (tournamentId) {
            // Verify user has access
            if (!isOwner && !accessibleTournamentIds.includes(tournamentId)) {
                return errorResponse(
                    'You do not have access to this tournament.',
                    403
                );
            }
            whereClause.tournamentId = tournamentId;
        } else if (!isOwner) {
            // Non-owners can only see logs in their tournaments
            whereClause.tournamentId = { in: accessibleTournamentIds };
        }

        // Action filter
        if (actionParam) {
            whereClause.commandType = actionParam.toUpperCase();
        }

        // User filter
        if (userId) {
            whereClause.executedBy = userId;
        }

        // Date range filter
        if (fromDate || toDate) {
            whereClause.createdAt = {};
            if (fromDate) {
                whereClause.createdAt.gte = fromDate;
            }
            if (toDate) {
                whereClause.createdAt.lte = toDate;
            }
        }

        // ============================================
        // Fetch Command Logs
        // ============================================

        const [logs, total] = await Promise.all([
            prisma.commandLog.findMany({
                where: whereClause,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
                select: {
                    id: true,
                    commandText: true,
                    commandType: true,
                    executedBy: true,
                    targetEntityId: true,
                    targetEntityType: true,
                    status: true,
                    tournamentId: true,
                    metadata: true,
                    createdAt: true,
                    executor: {
                        select: {
                            id: true,
                            username: true,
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

        const formattedLogs = logs.map((log: typeof logs[number]) => ({
            id: log.id,
            action: log.commandType,
            command: log.commandText,
            performed_by: {
                user_id: log.executedBy,
                username: log.executor?.username ?? 'Deleted User',
            },
            target_id: log.targetEntityId,
            target_type: log.targetEntityType,
            tournament: {
                tournament_id: log.tournamentId,
                tournament_name: log.tournament.name,
            },
            status: log.status,
            metadata: log.metadata,
            created_at: log.createdAt,
        }));

        const totalPages = Math.ceil(total / limit);

        return successResponse({
            page,
            limit,
            total,
            total_pages: totalPages,
            logs: formattedLogs,
        });
    } catch (error: any) {
        console.error('[Audit Logs Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching audit logs.',
            500
        );
    }
}
