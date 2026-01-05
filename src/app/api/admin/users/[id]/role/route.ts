/**
 * Admin Role Management API
 * PATCH /api/admin/users/:id/role - Change user role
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
    validateRequiredFields,
    validateUUID,
} from '@/lib/validation';
import { requireAuth } from '@/middleware/require-auth';

// ============================================
// PATCH /api/admin/users/:id/role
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
                'Only owners can manage user roles.',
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

        // ============================================
        // Parse RequestBody
        // ============================================

        const body = await parseRequestBody<{
            role: string;
            tournament_id?: string;
        }>(request);

        validateRequiredFields(body, ['role']);

        const role = body.role.toLowerCase();
        const validRoles = ['admin', 'user', 'owner'];

        if (!validRoles.includes(role)) {
            return errorResponse(
                `Invalid role. Must be one of: ${validRoles.join(', ')}.`,
                400
            );
        }

        // Validate tournament_id if provided
        let tournamentId: string | undefined;
        if (body.tournament_id) {
            try {
                tournamentId = validateUUID(body.tournament_id, 'Tournament ID');
            } catch (error: any) {
                return errorResponse(error.message, 400);
            }
        }

        // ============================================
        // Fetch Target User
        // ============================================

        const targetUser = await prisma.user.findUnique({
            where: { id: targetUserId },
            select: {
                id: true,
                username: true,
                ownerPermission: {
                    select: { id: true },
                },
            },
        });

        if (!targetUser) {
            return errorResponse('User not found.', 404);
        }

        // ============================================
        // Handle Role Assignment
        // ============================================

        if (role === 'owner') {
            // Grant global owner permission
            await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
                // Check if already owner
                if (!targetUser.ownerPermission) {
                    await tx.ownerPermission.create({
                        data: {
                            userId: targetUserId,
                            grantedBy: currentUser.userId,
                        },
                    });
                }

                // Log action
                await tx.globalLog.create({
                    data: {
                        actionType: 'ROLE_CHANGE',
                        performedBy: currentUser.userId,
                        tournamentId: '00000000-0000-0000-0000-000000000000', // Global action
                        tournamentName: 'SYSTEM',
                        metadata: {
                            targetUserId,
                            targetUsername: targetUser.username,
                            role: 'owner',
                            grantedBy: currentUser.userId,
                        },
                    },
                });
            });

            return successResponse({
                message: 'User promoted to owner successfully.',
                user_id: targetUserId,
                role: 'owner',
            });
        } else if (role === 'admin') {
            // Tournament admin assignment
            if (!tournamentId) {
                return errorResponse(
                    'tournament_id is required for admin role assignment.',
                    400
                );
            }

            // Verify tournament exists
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
                return errorResponse('Cannot assign admin to deleted tournament.', 400);
            }

            await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
                // Check if already admin
                const existingAdmin = await tx.admin.findUnique({
                    where: {
                        tournamentId_userId: {
                            tournamentId,
                            userId: targetUserId,
                        },
                    },
                });

                if (!existingAdmin) {
                    await tx.admin.create({
                        data: {
                            tournamentId,
                            userId: targetUserId,
                            appointedBy: currentUser.userId,
                        },
                    });
                }

                // Log action
                await tx.commandLog.create({
                    data: {
                        tournamentId,
                        commandText: `/assign-admin ${targetUser.username}`,
                        commandType: 'ASSIGN_ADMIN',
                        executedBy: currentUser.userId,
                        targetEntityId: targetUserId,
                        targetEntityType: 'USER',
                        status: 'SUCCESS',
                        metadata: {
                            targetUserId,
                            targetUsername: targetUser.username,
                            appointedBy: currentUser.userId,
                        },
                    },
                });
            });

            return successResponse({
                message: 'User assigned as tournament admin successfully.',
                user_id: targetUserId,
                role: 'admin',
                tournament_id: tournamentId,
            });
        } else {
            // Remove admin/owner permissions
            if (targetUser.ownerPermission) {
                return errorResponse(
                    'Cannot demote a global owner. This action is not supported.',
                    400
                );
            }

            if (tournamentId) {
                // Remove tournament admin role
                await prisma.$transaction(async (tx: Prisma.TransactionClient) => {
                    await tx.admin.deleteMany({
                        where: {
                            tournamentId,
                            userId: targetUserId,
                        },
                    });

                    // Log action
                    await tx.commandLog.create({
                        data: {
                            tournamentId,
                            commandText: `/remove-admin ${targetUser.username}`,
                            commandType: 'REMOVE_ADMIN',
                            executedBy: currentUser.userId,
                            targetEntityId: targetUserId,
                            targetEntityType: 'USER',
                            status: 'SUCCESS',
                            metadata: {
                                targetUserId,
                                targetUsername: targetUser.username,
                                removedBy: currentUser.userId,
                            },
                        },
                    });
                });

                return successResponse({
                    message: 'Admin role removed successfully.',
                    user_id: targetUserId,
                    role: 'user',
                    tournament_id: tournamentId,
                });
            } else {
                return errorResponse(
                    'tournament_id is required to remove admin role.',
                    400
                );
            }
        }
    } catch (error: any) {
        console.error('[Admin Role Management Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while updating user role.',
            500
        );
    }
}
