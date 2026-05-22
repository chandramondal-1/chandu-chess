import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { verifyToken } from "@/lib/auth";

export async function POST(req: Request) {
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

    const body = await req.json();
    const { puzzleId, success } = body;

    if (!puzzleId) {
      return NextResponse.json({ error: "Missing puzzleId" }, { status: 400 });
    }

    const user = await prisma.user.findUnique({
      where: { id: payload.id }
    });

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 });
    }

    // Award +10 XP on success, and +15 puzzle rating.
    // If they failed, maybe decrease puzzle rating by 8.
    const ratingChange = success ? 15 : -8;
    const xpReward = success ? 10 : 0;

    const updatedUser = await prisma.user.update({
      where: { id: user.id },
      data: {
        xp: { increment: xpReward },
        puzzleRating: Math.max(100, user.puzzleRating + ratingChange)
      }
    });

    return NextResponse.json({
      success: true,
      newXp: updatedUser.xp,
      newPuzzleRating: updatedUser.puzzleRating,
      ratingChange
    });
  } catch (e) {
    console.error("Puzzle completion error:", e);
    return NextResponse.json({ error: "Failed to record puzzle completion" }, { status: 500 });
  }
}
