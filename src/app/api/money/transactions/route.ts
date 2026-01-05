/**
 * Money Transaction History API
 * GET /api/money/transactions - View transaction history with filters
 */

export const runtime = 'nodejs';

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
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
// GET /api/money/transactions - Transaction History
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

        const clubIdParam = getQueryParam(request, 'club_id', false);
        const typeParam = getQueryParam(request, 'type', false) || 'all';
        const fromDateParam = getQueryParam(request, 'from_date', false);
        const toDateParam = getQueryParam(request, 'to_date', false);

        const page = getNumericQueryParam(request, 'page', 1, 1);
        const limit = getNumericQueryParam(request, 'limit', 20, 1, 50); // Cap at 50
        const skip = (page - 1) * limit;

        // Validate type parameter
        if (!['sent', 'received', 'all'].includes(typeParam)) {
            return errorResponse(
                "Invalid type. Must be 'sent', 'received', or 'all'.",
                400
            );
        }

        // Validate and parse club_id if provided
        let clubId: string | null = null;
        if (clubIdParam) {
            try {
                clubId = validateUUID(clubIdParam, 'Club ID');
            } catch (error: any) {
                return errorResponse(error.message, 400);
            }
        }

        // Validate and parse dates if provided
        let fromDate: Date | undefined;
        let toDate: Date | undefined;

        if (fromDateParam) {
            fromDate = new Date(fromDateParam);
            if (isNaN(fromDate.getTime())) {
                return errorResponse('Invalid from_date format. Use ISO date.', 400);
            }
        }

        if (toDateParam) {
            toDate = new Date(toDateParam);
            if (isNaN(toDate.getTime())) {
                return errorResponse('Invalid to_date format. Use ISO date.', 400);
            }
        }

        // ============================================
        // Determine User's Accessible Clubs
        // ============================================

        let accessibleClubIds: string[] = [];
        let isUnrestricted = false; // Owner or admin can see all

        if (user.isOwner) {
            // Owner can see all transactions
            isUnrestricted = true;
        } else {
            // Get clubs owned by user
            const ownedClubs = await prisma.club.findMany({
                where: { ownerUserId: user.userId },
                select: { id: true, tournamentId: true },
            });

            // Get tournaments where user is admin
            const adminTournaments = await prisma.admin.findMany({
                where: { userId: user.userId },
                select: { tournamentId: true },
            });

            const adminTournamentIds = adminTournaments.map((a: typeof adminTournaments[number]) => a.tournamentId);

            if (adminTournamentIds.length > 0) {
                // User is admin in some tournaments - can see all clubs in those tournaments
                const adminClubs = await prisma.club.findMany({
                    where: {
                        tournamentId: { in: adminTournamentIds },
                    },
                    select: { id: true },
                });

                accessibleClubIds = [
                    ...ownedClubs.map((c: typeof ownedClubs[number]) => c.id),
                    ...adminClubs.map((c: typeof adminClubs[number]) => c.id),
                ];

                // Remove duplicates
                accessibleClubIds = Array.from(new Set(accessibleClubIds));
            } else {
                // Regular user - only their owned clubs
                accessibleClubIds = ownedClubs.map((c: typeof ownedClubs[number]) => c.id);
            }

            // If user has no accessible clubs, return empty
            if (accessibleClubIds.length === 0) {
                return successResponse({
                    transactions: [],
                    pagination: {
                        page,
                        limit,
                        total: 0,
                        total_pages: 0,
                    },
                });
            }
        }

        // ============================================
        // Validate club_id Parameter Against Access
        // ============================================

        if (clubId && !isUnrestricted) {
            // User specified a club_id - verify they have access
            if (!accessibleClubIds.includes(clubId)) {
                return errorResponse(
                    'You do not have access to this club.',
                    403
                );
            }
        }

        // ============================================
        // Build WHERE Clause for Transactions
        // ============================================

        let whereClause: any = {};

        // Club filtering based on type
        if (clubId) {
            // Specific club requested
            if (typeParam === 'sent') {
                whereClause.fromClubId = clubId;
            } else if (typeParam === 'received') {
                whereClause.toClubId = clubId;
            } else {
                // type=all: show both sent and received
                whereClause.OR = [
                    { fromClubId: clubId },
                    { toClubId: clubId },
                ];
            }
        } else {
            // No specific club - show all accessible
            if (!isUnrestricted) {
                // User has limited access
                whereClause.OR = [
                    { fromClubId: { in: accessibleClubIds } },
                    { toClubId: { in: accessibleClubIds } },
                ];
            }
            // If unrestricted (owner), no club filter needed
        }

        // Date range filtering
        if (fromDate || toDate) {
            whereClause.createdAt = {};
            if (fromDate) {
                whereClause.createdAt.gte = fromDate;
            }
            if (toDate) {
                whereClause.createdAt.lte = toDate;
            }
        }

        // ============================================
        // Fetch Transactions with Pagination
        // ============================================

        const [transactions, total] = await Promise.all([
            prisma.transaction.findMany({
                where: whereClause,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' }, // Newest first
                select: {
                    id: true,
                    amount: true,
                    fromClubId: true,
                    toClubId: true,
                    transactionType: true,
                    createdAt: true,
                    fromClub: {
                        select: {
                            id: true,
                            clubName: true,
                            clubNumber: true,
                        },
                    },
                    toClub: {
                        select: {
                            id: true,
                            clubName: true,
                            clubNumber: true,
                        },
                    },
                },
            }),
            prisma.transaction.count({ where: whereClause }),
        ]);

        // ============================================
        // Format Response
        // ============================================

        const formattedTransactions = transactions.map((tx: typeof transactions[number]) => {
            // Determine type relative to queried club (if specified)
            let type: 'sent' | 'received';
            if (clubId) {
                type = tx.fromClubId === clubId ? 'sent' : 'received';
            } else {
                // For multi-club queries, determine based on user's clubs
                if (!isUnrestricted && accessibleClubIds.includes(tx.fromClubId)) {
                    type = 'sent';
                } else {
                    type = 'received';
                }
            }

            return {
                transaction_id: tx.id,
                type,
                amount: parseFloat(tx.amount.toString()),
                from_club: {
                    club_id: tx.fromClub.id,
                    name: tx.fromClub.clubName,
                    number: tx.fromClub.clubNumber,
                },
                to_club: {
                    club_id: tx.toClub.id,
                    name: tx.toClub.clubName,
                    number: tx.toClub.clubNumber,
                },
                created_at: tx.createdAt,
            };
        });

        const totalPages = Math.ceil(total / limit);

        // ============================================
        // Return Success
        // ============================================

        return successResponse({
            transactions: formattedTransactions,
            pagination: {
                page,
                limit,
                total,
                total_pages: totalPages,
            },
        });
    } catch (error: any) {
        console.error('[Transaction History Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching transaction history.',
            500
        );
    }
}
