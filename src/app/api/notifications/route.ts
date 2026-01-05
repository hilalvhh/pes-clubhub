/**
 * Notification Management API
 * GET /api/notifications - List user's notifications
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
    getQueryParam,
    getNumericQueryParam,
    validateUUID,
} from '@/lib/validation';
import { requireAuth } from '@/middleware/require-auth';

// ============================================
// GET /api/notifications - List Notifications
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

        const isReadParam = getQueryParam(request, 'isRead', false);
        const typeParam = getQueryParam(request, 'notificationType', false);
        const tournamentIdParam = getQueryParam(request, 'tournament_id', false);
        const dateFromParam = getQueryParam(request, 'date_from', false);
        const dateToParam = getQueryParam(request, 'date_to', false);
        const markReadParam = getQueryParam(request, 'mark_read', false);

        const page = getNumericQueryParam(request, 'page', 1, 1);
        const limit = getNumericQueryParam(request, 'limit', 20, 1, 50);
        const skip = (page - 1) * limit;

        // Validate tournament_id if provided
        let tournamentId: string | undefined;
        if (tournamentIdParam) {
            try {
                tournamentId = validateUUID(tournamentIdParam, 'Tournament ID');
            } catch (error: any) {
                return errorResponse(error.message, 400);
            }
        }

        // Parse isRead filter
        let isRead: boolean | undefined;
        if (isReadParam) {
            if (isReadParam === 'true') {
                isRead = true;
            } else if (isReadParam === 'false') {
                isRead = false;
            } else {
                return errorResponse('isRead must be "true" or "false".', 400);
            }
        }

        // Parse date filters
        let dateFrom: Date | undefined;
        let dateTo: Date | undefined;

        if (dateFromParam) {
            dateFrom = new Date(dateFromParam);
            if (isNaN(dateFrom.getTime())) {
                return errorResponse('Invalid date_from format. Use ISO date.', 400);
            }
        }

        if (dateToParam) {
            dateTo = new Date(dateToParam);
            if (isNaN(dateTo.getTime())) {
                return errorResponse('Invalid date_to format. Use ISO date.', 400);
            }
        }

        // Check if mark_read is requested
        const shouldMarkRead = markReadParam === 'true';

        // ============================================
        // Build WHERE Clause
        // ============================================

        let whereClause: any = {
            userId: user.userId, // Only user's notifications
            tournament: {
                deletedAt: null, // Exclude deleted tournaments
            },
        };

        // isRead filter
        if (isRead !== undefined) {
            whereClause.isRead = isRead;
        }

        // Notification type filter
        if (typeParam) {
            whereClause.notificationType = typeParam;
        }

        // Tournament filter
        if (tournamentId) {
            whereClause.tournamentId = tournamentId;
        }

        // Date range filter
        if (dateFrom || dateTo) {
            whereClause.createdAt = {};
            if (dateFrom) {
                whereClause.createdAt.gte = dateFrom;
            }
            if (dateTo) {
                whereClause.createdAt.lte = dateTo;
            }
        }

        // ============================================
        // Fetch and Optionally Mark as Read (Atomic)
        // ============================================

        let notifications;
        let total;

        if (shouldMarkRead) {
            // Use transaction to fetch and mark as read atomically
            const result = await prisma.$transaction(
                async (tx: Prisma.TransactionClient) => {
                    // Fetch notifications
                    const notifs = await tx.notification.findMany({
                        where: whereClause,
                        skip,
                        take: limit,
                        orderBy: { createdAt: 'desc' },
                        select: {
                            id: true,
                            notificationType: true,
                            title: true,
                            message: true,
                            isRead: true,
                            readAt: true,
                            metadata: true,
                            createdAt: true,
                            tournamentId: true,
                            clubId: true,
                            tournament: {
                                select: {
                                    id: true,
                                    name: true,
                                },
                            },
                            club: {
                                select: {
                                    id: true,
                                    clubName: true,
                                    clubNumber: true,
                                },
                            },
                        },
                    });

                    // Get total count
                    const count = await tx.notification.count({ where: whereClause });

                    // Mark fetched notifications as read (if they weren't already)
                    const notifIds = notifs.filter((n: typeof notifs[number]) => !n.isRead).map((n: typeof notifs[number]) => n.id);

                    if (notifIds.length > 0) {
                        await tx.notification.updateMany({
                            where: {
                                id: { in: notifIds },
                            },
                            data: {
                                isRead: true,
                                readAt: new Date(),
                            },
                        });
                    }

                    return { notifications: notifs, total: count };
                },
                {
                    timeout: 10000,
                    maxWait: 5000,
                }
            );

            notifications = result.notifications;
            total = result.total;
        } else {
            // Normal fetch without marking as read
            [notifications, total] = await Promise.all([
                prisma.notification.findMany({
                    where: whereClause,
                    skip,
                    take: limit,
                    orderBy: { createdAt: 'desc' },
                    select: {
                        id: true,
                        notificationType: true,
                        title: true,
                        message: true,
                        isRead: true,
                        readAt: true,
                        metadata: true,
                        createdAt: true,
                        tournamentId: true,
                        clubId: true,
                        tournament: {
                            select: {
                                id: true,
                                name: true,
                            },
                        },
                        club: {
                            select: {
                                id: true,
                                clubName: true,
                                clubNumber: true,
                            },
                        },
                    },
                }),
                prisma.notification.count({ where: whereClause }),
            ]);
        }

        // ============================================
        // Format Response
        // ============================================

        const formattedNotifications = notifications.map((n: typeof notifications[number]) => ({
            notification_id: n.id,
            type: n.notificationType,
            title: n.title,
            message: n.message,
            is_read: n.isRead,
            read_at: n.readAt,
            tournament: {
                tournament_id: n.tournamentId,
                tournament_name: n.tournament.name,
            },
            club: n.club
                ? {
                    club_id: n.club.id,
                    club_name: n.club.clubName,
                    club_number: n.club.clubNumber,
                }
                : null,
            metadata: n.metadata,
            created_at: n.createdAt,
        }));

        const totalPages = Math.ceil(total / limit);

        return successResponse({
            notifications: formattedNotifications,
            pagination: {
                page,
                limit,
                total,
                total_pages: totalPages,
            },
            ...(shouldMarkRead && { marked_read: true }),
        });
    } catch (error: any) {
        console.error('[Notifications List Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching notifications.',
            500
        );
    }
}
