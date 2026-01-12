import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { errorResponse, successResponse } from "@/lib/errors"
import { requireAuth } from "@/middleware/require-auth"
import { validateUUID } from "@/lib/validation"

export async function DELETE(
    request: NextRequest,
    { params }: { params: { id: string } }
) {
    try {
        const authResult = await requireAuth(request);
        if (authResult instanceof NextResponse) {
            return authResult;
        }

        const { user } = authResult;
        const targetUserId = validateUUID(params.id, "User ID");

        // Only owners can delete users
        if (!user.isOwner) {
            return errorResponse("Only owners can delete users", 403);
        }

        // Prevent deleting yourself
        if (targetUserId === user.userId) {
            return errorResponse("You cannot delete your own account", 400);
        }

        const targetUser = await prisma.user.findUnique({
            where: { id: targetUserId },
            include: { ownerPermission: true }
        });

        if (!targetUser) {
            return errorResponse("User not found", 404);
        }

        // Prevent deleting other owners
        if (targetUser.ownerPermission) {
            return errorResponse("You cannot delete another owner", 403);
        }

        // Delete the user. 
        // Note: Prisma schema has onDelete: SetNull for Club.ownerUserId,
        // and onDelete: Cascade for Admin.userId, etc.
        // This will handle unassigning clubs and removing admin roles.
        await prisma.user.delete({
            where: { id: targetUserId }
        });

        return successResponse({ message: "User deleted successfully" });
    } catch (error: any) {
        console.error("User Delete Error:", error);
        return errorResponse(error.message || "Internal Server Error", 500);
    }
}
