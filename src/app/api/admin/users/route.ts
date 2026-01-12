/**
 * Admin User Management API
 * GET /api/admin/users - List users with filtering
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
} from '@/lib/validation';
import { requireAuth } from '@/middleware/require-auth';

// ============================================
// GET /api/admin/users - List Users
// ============================================

export async function GET(request: NextRequest) {
    try {
        // ============================================
        // Authentication & Authorization
        // ============================================

        const authResult = await requireAuth(request);
        if (authResult instanceof NextResponse) {
            return authResult; // 401 Unauthorized
        }

        const { user } = authResult;

        // Check if user is owner or admin
        const isOwner = await prisma.ownerPermission.findUnique({
            where: { userId: user.userId },
        });

        const isAdmin = !isOwner
            ? await prisma.admin.findFirst({
                where: { userId: user.userId },
            })
            : null;

        if (!isOwner && !isAdmin) {
            return errorResponse(
                'Only owners or admins can access user management.',
                403
            );
        }

        // ============================================
        // Parse Query Parameters
        // ============================================

        const searchParam = getQueryParam(request, 'search', false);
        const page = getNumericQueryParam(request, 'page', 1, 1);
        const limit = getNumericQueryParam(request, 'limit', 20, 1, 50);
        const skip = (page - 1) * limit;

        // ============================================
        // Build WHERE Clause
        // ============================================

        let whereClause: any = {};

        // Search filter (username or email)
        if (searchParam) {
            whereClause.OR = [
                { username: { contains: searchParam, mode: 'insensitive' } },
                { email: { contains: searchParam, mode: 'insensitive' } },
            ];
        }

        // If admin (not owner), filter to users in their tournaments
        if (!isOwner && isAdmin) {
            const adminTournaments = await prisma.admin.findMany({
                where: { userId: user.userId },
                select: { tournamentId: true },
            });

            const tournamentIds = adminTournaments.map((a: typeof adminTournaments[number]) => a.tournamentId);

            // Get users who are admins or own clubs in these tournaments
            const [adminUsers, clubOwners] = await Promise.all([
                prisma.admin.findMany({
                    where: { tournamentId: { in: tournamentIds } },
                    select: { userId: true },
                }),
                prisma.club.findMany({
                    where: {
                        tournamentId: { in: tournamentIds },
                        ownerUserId: { not: null },
                    },
                    select: { ownerUserId: true },
                }),
            ]);

            const userIds = new Set([
                ...adminUsers.map((a: typeof adminUsers[number]) => a.userId),
                ...clubOwners.map((c: typeof clubOwners[number]) => c.ownerUserId!),
            ]);

            whereClause.id = { in: Array.from(userIds) };
        }

        // ============================================
        // Fetch Users
        // ============================================

        const [users, total] = await Promise.all([
            prisma.user.findMany({
                where: whereClause,
                skip,
                take: limit,
                orderBy: { createdAt: 'desc' },
                select: {
                    id: true,
                    username: true,
                    email: true,
                    emailVerified: true,
                    createdAt: true,
                    lastLoginAt: true,
                    ownerPermission: {
                        select: {
                            id: true,
                        },
                    },
                },
            }),
            prisma.user.count({ where: whereClause }),
        ]);

        // ============================================
        // Format Response
        // ============================================

        const tournamentId = getQueryParam(request, 'tournament_id', false);

        // Fetch admins for the current tournament to mark them in the list
        const tournamentAdmins = tournamentId ? await prisma.admin.findMany({
            where: { tournamentId },
            select: { userId: true }
        }) : [];

        const adminUserIdSet = new Set(tournamentAdmins.map(a => a.userId));

        const formattedUsers = users.map((u: typeof users[number]) => {
            const roles = [];
            if (u.ownerPermission) roles.push('owner');
            if (adminUserIdSet.has(u.id)) roles.push('admin');
            
            return {
                user_id: u.id,
                username: u.username,
                email: u.email,
                roles: roles.length > 0 ? roles : ['user'],
                status: 'ACTIVE', // Match frontend expected case 'ACTIVE'
                email_verified: u.emailVerified,
                created_at: u.createdAt,
                last_login_at: u.lastLoginAt,
            };
        });

        const totalPages = Math.ceil(total / limit);

        return successResponse({
            page,
            limit,
            total,
            total_pages: totalPages,
            users: formattedUsers,
        });
    } catch (error: any) {
        console.error('[Admin Users List Error]', error);

        if (error.code) {
            return handlePrismaError(error);
        }

        return errorResponse(
            'An error occurred while fetching users.',
            500
        );
    }
}
