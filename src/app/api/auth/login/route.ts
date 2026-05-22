import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword, generateToken } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const { emailOrUsername, password } = await request.json();

    if (!emailOrUsername || !password) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    // Find user by email or username
    const user = await prisma.user.findFirst({
      where: {
        OR: [
          { email: emailOrUsername.toLowerCase() },
          { username: emailOrUsername }
        ]
      }
    });

    if (!user) {
      return NextResponse.json({ error: "Invalid username, email, or password" }, { status: 401 });
    }

    // Verify password hash
    const inputHash = hashPassword(password);
    if (user.passwordHash !== inputHash) {
      return NextResponse.json({ error: "Invalid username, email, or password" }, { status: 401 });
    }

    const token = generateToken({
      id: user.id,
      username: user.username,
      email: user.email
    });

    const response = NextResponse.json({
      success: true,
      user: {
        id: user.id,
        username: user.username,
        email: user.email,
        avatar: user.avatar,
        bulletRating: user.bulletRating,
        blitzRating: user.blitzRating,
        rapidRating: user.rapidRating,
        xp: user.xp,
        wins: user.wins,
        losses: user.losses,
        draws: user.draws
      }
    });

    response.cookies.set("knightx_session", token, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      maxAge: 7 * 24 * 60 * 60, // 7 days
      path: "/",
      sameSite: "lax"
    });

    return response;
  } catch (e) {
    console.error("Login error:", e);
    return NextResponse.json({ error: "An unexpected error occurred during login" }, { status: 500 });
  }
}
