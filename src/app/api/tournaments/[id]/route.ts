/**
 * Tournament Management - Specific Tournament
 * DELETE /api/tournaments/:id - Soft delete tournament
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import type { Prisma } from '@prisma/client';
import {
    errorResponse,
    handlePrismaError,
    successResponse,
} from '@/lib/errors';
import { validateUUID } from '@/lib/validation';
import { requireAuth, requireOwnerRole } from '@/middleware/require-auth';

// ============================================
// GET /api/tournaments/:id - Get Details
// ============================================

export async function GET(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const authResult = await requireAuth(request);
        if (authResult instanceof NextResponse) {
            return authResult;
        }

        const { user } = authResult;
        const tournamentId = validateUUID(params.id, 'Tournament ID');

        const tournament = await prisma.tournament.findUnique({
            where: { id: tournamentId, deletedAt: null },
            select: {
                id: true,
                name: true,
                clubCount: true,
                createdAt: true,
                _count: {
                    select: {
                        clubs: true,
                        admins: true,
                    },
                },
            },
        });

        if (!tournament) {
            return errorResponse('Tournament not found.', 404);
        }

        return successResponse({
            id: tournament.id,
            name: tournament.name,
            clubCount: tournament.clubCount,
            activeClubs: tournament._count.clubs,
            adminCount: tournament._count.admins,
            createdAt: tournament.createdAt,
            // Legacy support
            tournament_id: tournament.id,
            tournament_name: tournament.name,
            club_count: tournament.clubCount,
            created_at: tournament.createdAt,
        });
    } catch (error: any) {
        return errorResponse(error.message || 'Failed to fetch tournament', 500);
    }
}

// ============================================
// DELETE /api/tournaments/:id - Soft Delete
// ============================================

export async function DELETE(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        // ============================================
        // Authentication Check (Owner Only)
        // ============================================

        const authResult = await requireOwnerRole(request);
        if (authResult instanceof NextResponse) {
            return authResult; // 401 or 403
        }

        const { user } = authResult;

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
        // Check if Tournament Exists and Not Deleted
        // ============================================

        const tournament = await prisma.tournament.findUnique({
            where: { id: tournamentId },
            select: {
                id: true,
                name: true,
                deletedAt: true,
                clubCount: true,
                createdAt: true,
                _count: {
                    select: {
                        clubs: true,
                        admins: true,
                        transactions: true,
                    },
                },
            },
        });

        if (!tournament) {
            return errorResponse('Tournament not found.', 404);
        }

        if (tournament.deletedAt) {
            return errorResponse('Tournament is already deleted.', 400);
        }

        // ============================================
        // Soft Delete Tournament + Create Global Log
        // (Atomic Transaction)
        // ============================================

        await prisma.$transaction(
            async (tx: Prisma.TransactionClient) => {
                // Soft delete tournament
                await tx.tournament.update({
                    where: { id: tournamentId },
                    data: {
                        deletedAt: new Date(),
                    },
                });

                // Create permanent global log entry
                await tx.globalLog.create({
                    data: {
                        actionType: 'TOURNAMENT_DELETED',
                        performedBy: user.userId,
                        tournamentId: tournament.id,
                        tournamentName: tournament.name,
                        metadata: {
                            clubCount: tournament.clubCount,
                            activeClubs: tournament._count.clubs,
                            adminCount: tournament._count.admins,
                            transactionCount: tournament._count.transactions,
                            deletedAt: new Date(),
                            createdAt: tournament.createdAt,
                        },
                    },
                });

                // Get all users in this tournament (admins + club owners)
                const admins = await tx.admin.findMany({
                    where: { tournamentId },
                    select: { userId: true },
                });

                const clubOwners = await tx.club.findMany({
                    where: {
                        tournamentId,
                        ownerUserId: { not: null },
                    },
                    select: { ownerUserId: true },
                });

                // Combine and deduplicate user IDs
                const userIdSet = new Set([
                    ...admins.map((a: typeof admins[number]) => a.userId),
                    ...clubOwners.map((c: typeof clubOwners[number]) => c.ownerUserId!).filter(Boolean),
                ]);
                const affectedUserIds = Array.from(userIdSet);

                // Create notifications for all affected users
                const notifications = affectedUserIds.map((userId: string) => ({
                    tournamentId,
                    userId,
                    notificationType: 'TOURNAMENT_DELETED',
                    title: 'Tournament Deleted',
                    message: `The tournament "${tournament.name}" has been permanently deleted by the owner.`,
                    metadata: {
                        tournamentName: tournament.name,
                        deletedBy: user.userId,
                    },
                }));

                if (notifications.length > 0) {
                    await tx.notification.createMany({
                        data: notifications,
                    });
                }
            },
            {
                timeout: 10000, // 10 second timeout
                maxWait: 5000,
            }
        );

        // ============================================
        // Return Success
        // ============================================

        return successResponse({
            message: 'Tournament deleted successfully.',
            tournamentId: tournament.id,
            tournament_name: tournament.name,
            affected_users: tournament._count.admins + tournament._count.clubs,
        });
    } catch (error: any) {
        console.error('[Delete Tournament Error]', error);

        // Handle Prisma errors
        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while deleting the tournament.',
            500
        );
    }
}
