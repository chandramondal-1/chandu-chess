import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const topPlayers = await prisma.user.findMany({
      take: 10,
      orderBy: {
        blitzRating: "desc"
      },
      select: {
        id: true,
        username: true,
        avatar: true,
        blitzRating: true,
        bulletRating: true,
        rapidRating: true,
        xp: true,
        wins: true,
        losses: true,
        draws: true
      }
    });

    // Also get some stats for the landing page
    const totalUsers = await prisma.user.count();
    const totalGames = await prisma.game.count();

    return NextResponse.json({
      success: true,
      leaderboard: topPlayers,
      stats: {
        totalUsers,
        totalGames,
        activePlayersCount: 42 + Math.floor(Math.random() * 20) // Simulated active websocket users
      }
    });
  } catch (e) {
    console.error("Failed to fetch leaderboard:", e);
    return NextResponse.json({ error: "Failed to fetch leaderboard stats" }, { status: 500 });
  }
}
