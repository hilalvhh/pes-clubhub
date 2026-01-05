/**
 * Club Ownership Management
 * POST /api/clubs/assign - Assign club to user
 * POST /api/clubs/unassign - Remove club ownership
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
import { requireAuth, getTournamentPermissions } from '@/middleware/require-auth';

// ============================================
// POST /api/clubs/assign - Assign Club Ownership
// ============================================

export async function POST(request: NextRequest) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    // Route to appropriate handler
    if (pathname.endsWith('/assign')) {
        return handleAssign(request);
    } else if (pathname.endsWith('/unassign')) {
        return handleUnassign(request);
    }

    return errorResponse('Invalid endpoint.', 404);
}

// ============================================
// Assign Club Ownership Handler
// ============================================

async function handleAssign(request: NextRequest) {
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
            user_id: string;
        }>(request);

        validateRequiredFields(body, ['tournament_id', 'club_id', 'user_id']);

        let tournamentId: string;
        let clubId: string;
        let targetUserId: string;

        try {
            tournamentId = validateUUID(body.tournament_id, 'Tournament ID');
            clubId = validateUUID(body.club_id, 'Club ID');
            targetUserId = validateUUID(body.user_id, 'User ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // ============================================
        // Check Admin/Owner Permissions
        // ============================================

        const permissions = await getTournamentPermissions(
            user.userId,
            tournamentId,
            user.isOwner
        );

        if (!permissions || (!permissions.isAdmin && !permissions.isOwner)) {
            return errorResponse(
                'Only admins or owners can assign club ownership.',
                403
            );
        }

        // ============================================
        // Validate Club and User
        // ============================================

        const [club, targetUser] = await Promise.all([
            prisma.club.findUnique({
                where: { id: clubId },
                select: {
                    id: true,
                    tournamentId: true,
                    clubName: true,
                    clubNumber: true,
                    ownerUserId: true,
                },
            }),
            prisma.user.findUnique({
                where: { id: targetUserId },
                select: {
                    id: true,
                    username: true,
                    email: true,
                },
            }),
        ]);

        if (!club) {
            return errorResponse('Club not found.', 404);
        }

        if (!targetUser) {
            return errorResponse('User not found.', 404);
        }

        // Verify club belongs to the tournament
        if (club.tournamentId !== tournamentId) {
            return errorResponse(
                'Club does not belong to this tournament.',
                400
            );
        }

        // Check if club already has an owner
        if (club.ownerUserId) {
            return errorResponse(
                'This club already has an owner. Please unassign first.',
                409
            );
        }

        // ============================================
        // Check if User Already Owns a Club in Tournament
        // ============================================

        const existingClub = await prisma.club.findFirst({
            where: {
                tournamentId,
                ownerUserId: targetUserId,
            },
            select: {
                clubName: true,
                clubNumber: true,
            },
        });

        if (existingClub) {
            return errorResponse(
                `User already owns ${existingClub.clubName}(${existingClub.clubNumber}) in this tournament.`,
                409
            );
        }

        // ============================================
        // Assign Club (Atomic Transaction)
        // ============================================

        await prisma.$transaction(
            async (tx: Prisma.TransactionClient) => {
                // Assign user to club
                await tx.club.update({
                    where: { id: clubId },
                    data: {
                        ownerUserId: targetUserId,
                        updatedAt: new Date(),
                    },
                });

                // Create notification for user
                await tx.notification.create({
                    data: {
                        tournamentId,
                        userId: targetUserId,
                        clubId,
                        notificationType: 'CLUB_ASSIGNED',
                        title: 'Club Assigned',
                        message: `You have been assigned to ${club.clubName}(${club.clubNumber}).`,
                        metadata: {
                            clubId,
                            clubName: club.clubName,
                            clubNumber: club.clubNumber,
                            assignedBy: user.userId,
                        },
                    },
                });

                // Create command log
                await tx.commandLog.create({
                    data: {
                        tournamentId,
                        commandText: `/assignclub ${clubId} ${targetUserId}`,
                        commandType: 'ASSIGN_CLUB',
                        executedBy: user.userId,
                        targetEntityId: clubId,
                        targetEntityType: 'CLUB',
                        status: 'SUCCESS',
                        metadata: {
                            clubId,
                            clubName: club.clubName,
                            userId: targetUserId,
                            username: targetUser.username,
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
            message: 'Club assigned successfully.',
            club: {
                clubId: club.id,
                club_name: club.clubName,
                club_number: club.clubNumber,
                display_name: `${club.clubName}(${club.clubNumber})`,
            },
            owner: {
                userId: targetUser.id,
                username: targetUser.username,
            },
        });
    } catch (error: any) {
        console.error('[Assign Club Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        if (error.message && error.message.includes('required')) {
            return errorResponse(error.message, 400);
        }

        return errorResponse(
            'An error occurred while assigning the club.',
            500
        );
    }
}

// ============================================
// Unassign Club Ownership Handler
// ============================================

async function handleUnassign(request: NextRequest) {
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
        }>(request);

        validateRequiredFields(body, ['tournament_id', 'club_id']);

        let tournamentId: string;
        let clubId: string;

        try {
            tournamentId = validateUUID(body.tournament_id, 'Tournament ID');
            clubId = validateUUID(body.club_id, 'Club ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // ============================================
        // Check Admin/Owner Permissions
        // ============================================

        const permissions = await getTournamentPermissions(
            user.userId,
            tournamentId,
            user.isOwner
        );

        if (!permissions || (!permissions.isAdmin && !permissions.isOwner)) {
            return errorResponse(
                'Only admins or owners can unassign club ownership.',
                403
            );
        }

        // ============================================
        // Validate Club
        // ============================================

        const club = await prisma.club.findUnique({
            where: { id: clubId },
            select: {
                id: true,
                tournamentId: true,
                clubName: true,
                clubNumber: true,
                ownerUserId: true,
                owner: {
                    select: {
                        id: true,
                        username: true,
                    },
                },
            },
        });

        if (!club) {
            return errorResponse('Club not found.', 404);
        }

        // Verify club belongs to the tournament
        if (club.tournamentId !== tournamentId) {
            return errorResponse(
                'Club does not belong to this tournament.',
                400
            );
        }

        // Check if club has an owner
        if (!club.ownerUserId) {
            return errorResponse(
                'This club has no owner assigned.',
                400
            );
        }

        // ============================================
        // Unassign Club (Atomic Transaction)
        // ============================================

        const previousOwnerId = club.ownerUserId;
        const previousOwnerName = club.owner?.username;

        await prisma.$transaction(
            async (tx: Prisma.TransactionClient) => {
                // Remove user from club
                await tx.club.update({
                    where: { id: clubId },
                    data: {
                        ownerUserId: null,
                        updatedAt: new Date(),
                    },
                });

                // Create notification for previous owner
                await tx.notification.create({
                    data: {
                        tournamentId,
                        userId: previousOwnerId,
                        clubId,
                        notificationType: 'CLUB_UNASSIGNED',
                        title: 'Club Unassigned',
                        message: `You have been removed from ${club.clubName}(${club.clubNumber}).`,
                        metadata: {
                            clubId,
                            clubName: club.clubName,
                            clubNumber: club.clubNumber,
                            unassignedBy: user.userId,
                        },
                    },
                });

                // Create command log
                await tx.commandLog.create({
                    data: {
                        tournamentId,
                        commandText: `/unassignclub ${clubId}`,
                        commandType: 'UNASSIGN_CLUB',
                        executedBy: user.userId,
                        targetEntityId: clubId,
                        targetEntityType: 'CLUB',
                        status: 'SUCCESS',
                        metadata: {
                            clubId,
                            clubName: club.clubName,
                            previousOwnerId,
                            previousOwnerName,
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
            message: 'Club unassigned successfully.',
            club: {
                clubId: club.id,
                club_name: club.clubName,
                club_number: club.clubNumber,
                display_name: `${club.clubName}(${club.clubNumber})`,
            },
            previous_owner: {
                userId: previousOwnerId,
                username: previousOwnerName,
            },
        });
    } catch (error: any) {
        console.error('[Unassign Club Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        if (error.message && error.message.includes('required')) {
            return errorResponse(error.message, 400);
        }

        return errorResponse(
            'An error occurred while unassigning the club.',
            500
        );
    }
}
