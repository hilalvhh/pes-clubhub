/**
 * Player Market Analytics API
 * GET /api/analytics/players/market - Market statistics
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
// GET /api/analytics/players/market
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

        // ============================================
        // Parse Query Parameters
        // ============================================

        const tournamentIdParam = getQueryParam(request, 'tournament_id', true);
        const minPriceParam = getQueryParam(request, 'min_price', false);
        const maxPriceParam = getQueryParam(request, 'max_price', false);

        let tournamentId: string;
        try {
            tournamentId = validateUUID(tournamentIdParam, 'Tournament ID');
        } catch (error: any) {
            return errorResponse(error.message, 400);
        }

        // Parse price filters
        let minPrice: number | undefined;
        let maxPrice: number | undefined;

        if (minPriceParam) {
            minPrice = parseFloat(minPriceParam);
            if (isNaN(minPrice) || minPrice < 0) {
                return errorResponse('min_price must be a non-negative number.', 400);
            }
        }

        if (maxPriceParam) {
            maxPrice = parseFloat(maxPriceParam);
            if (isNaN(maxPrice) || maxPrice < 0) {
                return errorResponse('max_price must be a non-negative number.', 400);
            }
        }

        if (minPrice !== undefined && maxPrice !== undefined && minPrice > maxPrice) {
            return errorResponse('min_price cannot be greater than max_price.', 400);
        }

        // ============================================
        // Verify Tournament Exists
        // ============================================

        const tournament = await prisma.tournament.findUnique({
            where: { id: tournamentId },
            select: {
                id: true,
                deletedAt: true,
            },
        });

        if (!tournament) {
            return errorResponse('Tournament not found.', 404);
        }

        if (tournament.deletedAt) {
            return errorResponse('Cannot access deleted tournament.', 404);
        }

        // ============================================
        // Build WHERE Clause
        // ============================================

        let whereClause: any = {
            tournamentId,
            deletedAt: null,
        };

        if (minPrice !== undefined || maxPrice !== undefined) {
            whereClause.transferFee = {};
            if (minPrice !== undefined) {
                whereClause.transferFee.gte = minPrice;
            }
            if (maxPrice !== undefined) {
                whereClause.transferFee.lte = maxPrice;
            }
        }

        // ============================================
        // Aggregate Market Statistics
        // ============================================

        const [playerCount, priceStats, allPrices] = await Promise.all([
            prisma.playerCard.count({ where: whereClause }),
            prisma.playerCard.aggregate({
                where: whereClause,
                _avg: {
                    transferFee: true,
                },
                _max: {
                    transferFee: true,
                },
                _min: {
                    transferFee: true,
                },
            }),
            // Fetch all prices for median calculation
            prisma.playerCard.findMany({
                where: whereClause,
                select: {
                    transferFee: true,
                },
                orderBy: {
                    transferFee: 'asc',
                },
            }),
        ]);

        // ============================================
        // Calculate Median (Approximation)
        // ============================================

        let medianPrice = 0;
        if (allPrices.length > 0) {
            const middleIndex = Math.floor(allPrices.length / 2);
            if (allPrices.length % 2 === 0) {
                // Even count: average of two middle values
                medianPrice =
                    (parseFloat(allPrices[middleIndex - 1].transferFee.toString()) +
                        parseFloat(allPrices[middleIndex].transferFee.toString())) /
                    2;
            } else {
                // Odd count: middle value
                medianPrice = parseFloat(allPrices[middleIndex].transferFee.toString());
            }
        }

        // ============================================
        // Calculate Price Distribution Buckets
        // ============================================

        const buckets = [
            { range: '0-5k', min: 0, max: 5000, count: 0 },
            { range: '5k-10k', min: 5000, max: 10000, count: 0 },
            { range: '10k-20k', min: 10000, max: 20000, count: 0 },
            { range: '20k-50k', min: 20000, max: 50000, count: 0 },
            { range: '50k+', min: 50000, max: Infinity, count: 0 },
        ];

        for (const player of allPrices) {
            const price = parseFloat(player.transferFee.toString());
            for (const bucket of buckets) {
                if (price >= bucket.min && price < bucket.max) {
                    bucket.count++;
                    break;
                }
            }
        }

        // ============================================
        // Return Response
        // ============================================

        return successResponse({
            tournament_id: tournamentId,
            total_players: playerCount,
            average_price: parseFloat((priceStats._avg.transferFee || 0).toString()),
            median_price: medianPrice,
            highest_price: parseFloat((priceStats._max.transferFee || 0).toString()),
            lowest_price: parseFloat((priceStats._min.transferFee || 0).toString()),
            price_distribution: buckets.map((b) => ({
                range: b.range,
                count: b.count,
            })),
        });
    } catch (error: any) {
        console.error('[Player Market Analytics Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching market analytics.',
            500
        );
    }
}
