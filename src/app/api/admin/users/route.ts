import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { errorResponse, successResponse } from "@/lib/errors"
import { requireAuth } from "@/middleware/require-auth"

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    try {
        const authResult = await requireAuth(request);
        if (authResult instanceof NextResponse) {
            return authResult;
        }

        const { user } = authResult;

        // Only owners can manage users
        if (!user.isOwner) {
            return errorResponse("Only owners can manage users", 403);
        }

        const users = await prisma.user.findMany({
            include: {
                _count: {
                    select: {
                        ownedClubs: true,
                        adminRoles: true
                    }
                },
                ownerPermission: true
            },
            orderBy: { createdAt: 'desc' }
        });

        const formattedUsers = users.map(u => ({
            id: u.id,       // Restored for home page and user management page
            user_id: u.id,  // Kept for club assignment compatibility
            username: u.username,
            email: u.email,
            displayName: u.displayName,
            isOwner: !!u.ownerPermission,
            clubCount: u._count.ownedClubs,
            adminCount: u._count.adminRoles,
            totalLeagues: u._count.ownedClubs + u._count.adminRoles, // Approximating leagues joined
            createdAt: u.createdAt
        }));

        return successResponse({ users: formattedUsers });
    } catch (error: any) {
        console.error("Admin Users GET Error:", error);
        return errorResponse(error.message || "Internal Server Error", 500);
    }
}
