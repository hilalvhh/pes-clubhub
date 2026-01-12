/**
 * System Health Check API
 * GET /api/admin/system/health - System health status
 */

import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/prisma';
import {
    errorResponse,
    successResponse,
} from '@/lib/errors';
import { requireAuth } from '@/middleware/require-auth';

export const dynamic = 'force-dynamic';

// ============================================
// GET /api/admin/system/health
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

        // Only owners can access system health
        const isOwner = await prisma.ownerPermission.findUnique({
            where: { userId: user.userId },
        });

        if (!isOwner) {
            return errorResponse(
                'Only owners can access system health.',
                403
            );
        }

        // ============================================
        // Check Database Connectivity
        // ============================================

        let dbStatus = 'ok';
        try {
            await prisma.$queryRaw`SELECT 1`;
        } catch (error) {
            dbStatus = 'error';
        }

        // ============================================
        // Calculate Uptime (process uptime)
        // ============================================

        const uptimeSeconds = process.uptime();

        // ============================================
        // Return Health Status
        // ============================================

        return successResponse({
            db: dbStatus,
            uptime: Math.floor(uptimeSeconds),
            timestamp: new Date().toISOString(),
        });
    } catch (error: any) {
        console.error('[System Health Error]', error);

        return errorResponse(
            'An error occurred while checking system health.',
            500
        );
    }
}
