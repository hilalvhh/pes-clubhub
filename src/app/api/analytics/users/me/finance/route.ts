/**
 * User Financial Statistics API
 * GET /api/analytics/users/me/finance - Personal financial stats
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
// GET /api/analytics/users/me/finance
// ============================================

export async function GET(request: NextRequest) {
    try {
        // ============================================
        // Authentication
        // ============================================

        const authResult = await requireAuth(request);
        if (authResult instanceof NextResponse) {
            return authResult; // 401 Unauthorized
        }

        const { user } = authResult;

        // ============================================
        // Get User's Clubs
        // ============================================

        const userClubs = await prisma.club.findMany({
            where: { ownerUserId: user.userId },
            select: { id: true },
        });

        const clubIds = userClubs.map((c: typeof userClubs[number]) => c.id);

        if (clubIds.length === 0) {
            // User has no clubs
            return successResponse({
                total_received: 0,
                total_sent: 0,
                current_balance: 0,
                largest_transaction: 0,
                transaction_count: 0,
            });
        }

        // ============================================
        // Aggregate Financial Statistics
        // ============================================

        const [received, sent, largestTx, currentBalance] = await Promise.all([
            // Money received (to user's clubs)
            prisma.transaction.aggregate({
                where: {
                    toClubId: { in: clubIds },
                    status: 'COMPLETED',
                    OR: [
                        { transactionType: 'USER_TRANSFER' },
                        { transactionType: 'PLAYER_TRANSFER' },
                        { transactionType: 'ADMIN_GRANT' },
                    ],
                },
                _sum: {
                    amount: true,
                },
                _count: {
                    id: true,
                },
            }),
            // Money sent (from user's clubs)
            prisma.transaction.aggregate({
                where: {
                    fromClubId: { in: clubIds },
                    status: 'COMPLETED',
                    OR: [
                        { transactionType: 'USER_TRANSFER' },
                        { transactionType: 'PLAYER_TRANSFER' },
                    ],
                },
                _sum: {
                    amount: true,
                },
            }),
            // Largest single transaction
            prisma.transaction.findFirst({
                where: {
                    OR: [
                        { fromClubId: { in: clubIds } },
                        { toClubId: { in: clubIds } },
                    ],
                    status: 'COMPLETED',
                },
                orderBy: {
                    amount: 'desc',
                },
                select: {
                    amount: true,
                },
            }),
            // Current total balance across all clubs
            prisma.balance.aggregate({
                where: {
                    clubId: { in: clubIds },
                },
                _sum: {
                    amount: true,
                },
            }),
        ]);

        // ============================================
        // Return Response
        // ============================================

        return successResponse({
            total_received: parseFloat((received._sum.amount || 0).toString()),
            total_sent: parseFloat((sent._sum.amount || 0).toString()),
            current_balance: parseFloat(
                (currentBalance._sum.amount || 0).toString()
            ),
            largest_transaction: largestTx
                ? parseFloat(largestTx.amount.toString())
                : 0,
            transaction_count: received._count.id,
        });
    } catch (error: any) {
        console.error('[User Finance Analytics Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching financial statistics.',
            500
        );
    }
}
