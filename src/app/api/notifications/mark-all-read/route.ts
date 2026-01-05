/**
 * Bulk Mark Notifications as Read
 * PATCH /api/notifications/mark-all-read
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    errorResponse,
    handlePrismaError,
    successResponse,
} from '@/lib/errors';
import { getQueryParam, validateUUID } from '@/lib/validation';
import { requireAuth } from '@/middleware/require-auth';

// ============================================
// PATCH /api/notifications/mark-all-read
// ============================================

export async function PATCH(request: NextRequest) {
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

        const tournamentIdParam = getQueryParam(request, 'tournament_id', false);
        const typeParam = getQueryParam(request, 'notificationType', false);

        // Validate tournament_id if provided
        let tournamentId: string | undefined;
        if (tournamentIdParam) {
            try {
                tournamentId = validateUUID(tournamentIdParam, 'Tournament ID');
            } catch (error: any) {
                return errorResponse(error.message, 400);
            }
        }

        // ============================================
        // Build WHERE Clause
        // ============================================

        let whereClause: any = {
            userId: user.userId, // Only user's notifications
            isRead: false, // Only unread
        };

        // Tournament filter
        if (tournamentId) {
            whereClause.tournamentId = tournamentId;
        }

        // Notification type filter
        if (typeParam) {
            whereClause.notificationType = typeParam;
        }

        // ============================================
        // Bulk Update
        // ============================================

        const result = await prisma.notification.updateMany({
            where: whereClause,
            data: {
                isRead: true,
                readAt: new Date(),
            },
        });

        return successResponse({
            message: 'Notifications marked as read.',
            count: result.count,
        });
    } catch (error: any) {
        console.error('[Mark All Read Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while marking notifications as read.',
            500
        );
    }
}
