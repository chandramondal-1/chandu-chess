import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { verifyToken } from "@/lib/auth";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const sessionToken = cookieStore.get("knightx_session")?.value;

    if (!sessionToken) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const payload = verifyToken(sessionToken);
    if (!payload) {
      return NextResponse.json({ error: "Invalid session" }, { status: 401 });
    }

    // Query matches where the user was either White or Black player
    const games = await prisma.game.findMany({
      where: {
        OR: [
          { whitePlayerId: payload.id },
          { blackPlayerId: payload.id }
        ]
      },
      orderBy: {
        createdAt: "desc"
      },
      include: {
        whitePlayer: {
          select: { username: true, id: true }
        },
        blackPlayer: {
          select: { username: true, id: true }
        }
      },
      take: 20 // Limit to last 20 games
    });

    return NextResponse.json({
      success: true,
      games
    });
  } catch (e) {
    console.error("Failed to fetch game history:", e);
    return NextResponse.json({ error: "Failed to fetch games" }, { status: 500 });
  }
}
