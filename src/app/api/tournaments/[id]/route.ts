import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { errorResponse, successResponse } from "@/lib/errors"
import { requireAuth, getTournamentPermissions } from "@/middleware/require-auth"
import { validateUUID } from "@/lib/validation"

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
        const tournamentId = validateUUID(params.id, "Tournament ID");

        const tournament = await prisma.tournament.findUnique({
            where: { id: tournamentId },
            include: {
                _count: {
                    select: {
                        clubs: true,
                        admins: true
                    }
                }
            }
        })

        if (!tournament) {
            return errorResponse("Tournament not found", 404);
        }

        const permissions = await getTournamentPermissions(
            user.userId,
            tournamentId,
            user.isOwner
        );

        if (!permissions) {
            return errorResponse("Access denied", 403);
        }

        return successResponse({
            tournament_id: tournament.id,
            tournament_name: tournament.name,
            club_count: tournament.clubCount,
            active_clubs: tournament._count.clubs,
            admin_count: tournament._count.admins,
            user_role: permissions.isOwner ? "owner" : permissions.isAdmin ? "admin" : "user",
            created_at: tournament.createdAt
        });
    } catch (error: any) {
        console.error("Tournament API Error:", error);
        return errorResponse(error.message || "Internal Server Error", 500);
    }
}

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
        const tournamentId = validateUUID(params.id, "Tournament ID");

        // Only owners can delete tournaments
        if (!user.isOwner) {
            return errorResponse("Only owners can delete tournaments", 403);
        }

        const tournament = await prisma.tournament.findUnique({
            where: { id: tournamentId }
        });

        if (!tournament) {
            return errorResponse("Tournament not found", 404);
        }

        // Hard delete to clean up all related data (cascade)
        await prisma.tournament.delete({
            where: { id: tournamentId }
        });

        return successResponse({ message: "Tournament deleted successfully" });
    } catch (error: any) {
        console.error("Tournament Delete Error:", error);
        return errorResponse(error.message || "Internal Server Error", 500);
    }
}
