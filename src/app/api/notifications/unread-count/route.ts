/**
 * Get Unread Notification Count
 * GET /api/notifications/unread-count
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    errorResponse,
    handlePrismaError,
    successResponse,
} from '@/lib/errors';
import { requireAuth } from '@/middleware/require-auth';

// ============================================
// GET /api/notifications/unread-count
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
        // Get Total Unread Count
        // ============================================

        const totalUnread = await prisma.notification.count({
            where: {
                userId: user.userId,
                isRead: false,
                tournament: {
                    deletedAt: null, // Exclude deleted tournaments
                },
            },
        });

        // ============================================
        // Get Breakdown by Tournament
        // ============================================

        const byTournament = await prisma.notification.groupBy({
            by: ['tournamentId'],
            where: {
                userId: user.userId,
                isRead: false,
                tournament: {
                    deletedAt: null,
                },
            },
            _count: {
                id: true,
            },
        });

        // Fetch tournament names
        const tournamentIds = byTournament.map((t: typeof byTournament[number]) => t.tournamentId);
        const tournaments = await prisma.tournament.findMany({
            where: {
                id: { in: tournamentIds },
            },
            select: {
                id: true,
                name: true,
            },
        });

        // Create tournament map
        const tournamentMap = new Map<string, string>(tournaments.map((t: typeof tournaments[number]) => [t.id, t.name]));

        // Format breakdown
        const breakdown = byTournament.map((item: typeof byTournament[number]) => ({
            tournament_id: item.tournamentId,
            tournament_name: tournamentMap.get(item.tournamentId) || 'Unknown',
            unread_count: item._count.id,
        }));

        // ============================================
        // Return Response
        // ============================================

        return successResponse({
            total_unread: totalUnread,
            by_tournament: breakdown,
        });
    } catch (error: any) {
        console.error('[Unread Count Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching unread count.',
            500
        );
    }
}
