/**
 * User Ban/Unban Management API
 * PATCH /api/admin/users/:id/status - Ban or unban a user
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import { type Prisma, UserStatus } from '@prisma/client';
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
import { requireAuth } from '@/middleware/require-auth';

// ============================================
// PATCH /api/admin/users/:id/status
// ============================================

export async function PATCH(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        // ============================================
        // Authentication & Authorization
        // ============================================

        const authResult = await requireAuth(request);
        if (authResult instanceof NextResponse) {
            return authResult; // 401 Unauthorized
        }

        const { user: currentUser } = authResult;

        // Check if current user is owner
        const isOwner = await prisma.ownerPermission.findUnique({
            where: { userId: currentUser.userId },
        });

        if (!isOwner) {
            return errorResponse(
                'Only owners can manage user status.',
                403
            );
        }

        // ============================================
        // Validate User ID
        // ============================================

        let targetUserId: string;
        try {
            targetUserId = validateUUID(params.id, 'User ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // Prevent owner from banning themselves
        if (targetUserId === currentUser.userId) {
            return errorResponse('You cannot ban yourself.', 400);
        }

        // ============================================
        // Parse Request Body
        // ============================================

        const body = await parseRequestBody<{
            status: string;
        }>(request);

        validateRequiredFields(body, ['status']);

        const status = body.status.toUpperCase();
        const validStatuses = ['ACTIVE', 'BANNED'];

        if (!validStatuses.includes(status)) {
            return errorResponse(
                `Invalid status. Must be one of: ${validStatuses.join(', ')}.`,
                400
            );
        }

        // ============================================
        // Fetch Target User
        // ============================================

        const targetUser = await prisma.user.findUnique({
            where: { id: targetUserId },
            select: {
                id: true,
                username: true,
                status: true,
            },
        });

        if (!targetUser) {
            return errorResponse('User not found.', 404);
        }

        // ============================================
        // Update User Status (Atomic Transaction)
        // ============================================

        const previousStatus = targetUser.status;
        const isBanning = status === 'BANNED';
        const actionType = isBanning ? 'BAN_USER' : 'UNBAN_USER';

        await prisma.$transaction(
            async (tx: Prisma.TransactionClient) => {
                // Update user status
                await tx.user.update({
                    where: { id: targetUserId },
                    data: {
                        status: status as UserStatus,
                        bannedAt: isBanning ? new Date() : null,
                        bannedBy: isBanning ? currentUser.userId : null,
                    },
                });

                // Create audit log in GlobalLog (system-wide action)
                await tx.globalLog.create({
                    data: {
                        actionType,
                        performedBy: currentUser.userId,
                        tournamentId: '00000000-0000-0000-0000-000000000000', // Global action
                        tournamentName: 'SYSTEM',
                        metadata: {
                            targetUserId,
                            targetUsername: targetUser.username,
                            previousStatus,
                            newStatus: status,
                            executedBy: currentUser.userId,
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
        // Return Success Response
        // ============================================

        const message = isBanning
            ? 'User banned successfully.'
            : 'User unbanned successfully.';

        return successResponse({
            message,
            user_id: targetUserId,
            status,
        });
    } catch (error: any) {
        console.error('[User Status Management Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while updating user status.',
            500
        );
    }
}
