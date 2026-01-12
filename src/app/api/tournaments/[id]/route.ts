import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export async function GET(
    request: Request,
    { params }: { params: { id: string } }
) {
    try {
        const tournament = await prisma.tournament.findUnique({
            where: { id: params.id }
        })

        if (!tournament) {
            return NextResponse.json({ error: "Tournament not found" }, { status: 404 })
        }

        return NextResponse.json({
            tournament_id: tournament.id,
            tournament_name: tournament.tournament_name,
            club_count: tournament.club_count,
            created_at: tournament.created_at
        })
    } catch (error) {
        console.error("Tournament API Error:", error)
        return NextResponse.json({ error: "Internal Server Error" }, { status: 500 })
    }
}
