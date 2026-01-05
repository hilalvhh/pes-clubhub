/**
 * Mark Single Notification as Read
 * PATCH /api/notifications/:id/mark-read
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    errorResponse,
    handlePrismaError,
    successResponse,
} from '@/lib/errors';
import { validateUUID } from '@/lib/validation';
import { requireAuth } from '@/middleware/require-auth';

// ============================================
// PATCH /api/notifications/:id/mark-read
// ============================================

export async function PATCH(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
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
        // Validate Notification ID
        // ============================================

        let notificationId: string;
        try {
            notificationId = validateUUID(params.id, 'Notification ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // ============================================
        // Fetch Notification
        // ============================================

        const notification = await prisma.notification.findUnique({
            where: { id: notificationId },
            select: {
                id: true,
                userId: true,
                isRead: true,
                readAt: true,
            },
        });

        if (!notification) {
            return errorResponse('Notification not found.', 404);
        }

        // ============================================
        // Authorization Check
        // ============================================

        if (notification.userId !== user.userId) {
            return errorResponse(
                'You can only mark your own notifications as read.',
                403
            );
        }

        // ============================================
        // Mark as Read (Idempotent)
        // ============================================

        if (notification.isRead) {
            // Already read, return success
            return successResponse({
                message: 'Notification is already marked as read.',
                notification_id: notificationId,
                is_read: true,
                read_at: notification.readAt,
            });
        }

        // Update notification
        const updated = await prisma.notification.update({
            where: { id: notificationId },
            data: {
                isRead: true,
                readAt: new Date(),
            },
            select: {
                id: true,
                isRead: true,
                readAt: true,
            },
        });

        return successResponse({
            message: 'Notification marked as read.',
            notification_id: updated.id,
            is_read: updated.isRead,
            read_at: updated.readAt,
        });
    } catch (error: any) {
        console.error('[Mark Notification Read Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while marking notification as read.',
            500
        );
    }
}
