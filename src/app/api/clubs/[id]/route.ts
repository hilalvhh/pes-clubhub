/**
 * Club Management - Specific Club
 * GET /api/clubs/:id - Get club details
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    errorResponse,
    handlePrismaError,
    successResponse,
} from '@/lib/errors';
import { validateUUID } from '@/lib/validation';
import { requireAuth, getTournamentPermissions } from '@/middleware/require-auth';

// ============================================
// GET /api/clubs/:id - Get Club Details
// ============================================

export async function GET(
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
        // Validate Club ID
        // ============================================

        let clubId: string;
        try {
            clubId = validateUUID(params.id, 'Club ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // ============================================
        // Fetch Club with Related Data
        // ============================================

        const club = await prisma.club.findUnique({
            where: { id: clubId },
            select: {
                id: true,
                tournamentId: true,
                clubName: true,
                clubNumber: true,
                isAdminClub: true,
                ownerUserId: true,
                createdAt: true,
                updatedAt: true,
                owner: {
                    select: {
                        id: true,
                        username: true,
                        email: true,
                    },
                },
                balance: {
                    select: {
                        amount: true,
                        updatedAt: true,
                    },
                },
                dailyPayLimit: {
                    select: {
                        dailyLimit: true,
                        spentToday: true,
                        lastResetDate: true,
                    },
                },
                _count: {
                    select: {
                        players: true,
                    },
                },
            },
        });

        if (!club) {
            return errorResponse('Club not found.', 404);
        }

        // ============================================
        // Check Access Permissions
        // ============================================

        const permissions = await getTournamentPermissions(
            user.userId,
            club.tournamentId,
            user.isOwner
        );

        if (!permissions) {
            return errorResponse(
                'You do not have access to this tournament.',
                403
            );
        }

        // Non-admin users can only view their own club
        if (!permissions.isAdmin && !permissions.isOwner) {
            if (permissions.clubId !== club.id) {
                return errorResponse(
                    'You can only view your own club.',
                    403
                );
            }
        }

        // ============================================
        // Format Response
        // ============================================

        const response = {
            club_id: club.id,
            tournament_id: club.tournamentId,
            club_name: club.clubName,
            club_number: club.clubNumber,
            display_name: `${club.clubName}(${club.clubNumber})`,
            is_admin_club: club.isAdminClub,
            owner: club.owner
                ? {
                    user_id: club.owner.id,
                    username: club.owner.username,
                    email: club.owner.email,
                }
                : null,
            balance: parseFloat((club.balance?.amount ?? 0).toString()),
            balance_updated_at: club.balance?.updatedAt,
            daily_pay_limit: {
                limit: parseFloat((club.dailyPayLimit?.dailyLimit ?? 10000).toString()),
                spent_today: parseFloat((club.dailyPayLimit?.spentToday ?? 0).toString()),
                remaining: parseFloat((club.dailyPayLimit?.dailyLimit ?? 10000).toString()) - parseFloat((club.dailyPayLimit?.spentToday ?? 0).toString()),
                last_reset: club.dailyPayLimit?.lastResetDate,
            },
            player_count: club._count.players,
            is_active: club.ownerUserId !== null,
            created_at: club.createdAt,
            updated_at: club.updatedAt,
        };

        // ============================================
        // Return Success
        // ============================================

        return successResponse(response);
    } catch (error: any) {
        console.error('[Get Club Details Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching club details.',
            500
        );
    }
}

// ============================================
// PATCH /api/clubs/:id - Update Club Details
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
        // Validate Club ID
        // ============================================

        let clubId: string;
        try {
            clubId = validateUUID(params.id, 'Club ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // ============================================
        // Fetch Club to check permissions
        // ============================================

        const club = await prisma.club.findUnique({
            where: { id: clubId },
            select: { tournamentId: true }
        });

        if (!club) {
            return errorResponse('Club not found.', 404);
        }

        const permissions = await getTournamentPermissions(
            user.userId,
            club.tournamentId,
            user.isOwner
        );

        if (!permissions?.isAdmin && !permissions?.isOwner) {
            return errorResponse(
                'Only admins can update club details.',
                403
            );
        }

        // ============================================
        // Parse and Validate Body
        // ============================================

        const body = await request.json();
        const { club_name } = body;

        if (!club_name || typeof club_name !== 'string' || club_name.trim().length === 0) {
            return errorResponse('Club name is required.', 400);
        }

        // ============================================
        // Update Club
        // ============================================

        const updatedClub = await prisma.club.update({
            where: { id: clubId },
            data: {
                clubName: club_name.trim()
            }
        });

        return successResponse({
            club_id: updatedClub.id,
            club_name: updatedClub.clubName
        });

    } catch (error: any) {
        console.error('[Update Club Error]', error);
        return errorResponse('Failed to update club.', 500);
    }
}
