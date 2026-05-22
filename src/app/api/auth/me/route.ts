import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { prisma } from "@/lib/db";
import { verifyToken } from "@/lib/auth";

export async function GET() {
  try {
    const cookieStore = await cookies();
    const sessionToken = cookieStore.get("knightx_session")?.value;

    if (!sessionToken) {
      return NextResponse.json({ authenticated: false, user: null });
    }

    const payload = verifyToken(sessionToken);
    if (!payload) {
      // Clear invalid/expired cookie
      const response = NextResponse.json({ authenticated: false, user: null });
      response.cookies.delete("knightx_session");
      return response;
    }

    // Fetch fresh user data from database
    const user = await prisma.user.findUnique({
      where: { id: payload.id }
    });

    if (!user) {
      const response = NextResponse.json({ authenticated: false, user: null });
      response.cookies.delete("knightx_session");
      return response;
    }

    return NextResponse.json({
      authenticated: true,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
        bulletRating: user.bulletRating,
        blitzRating: user.blitzRating,
        rapidRating: user.rapidRating,
        puzzleRating: user.puzzleRating,
        xp: user.xp,
        wins: user.wins,
        losses: user.losses,
        draws: user.draws
      }
    });
  } catch (e) {
    console.error("Session verification error:", e);
    return NextResponse.json({ error: "Server error during authentication check" }, { status: 500 });
  }
}
