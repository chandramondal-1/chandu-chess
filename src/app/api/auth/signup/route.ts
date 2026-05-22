import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { hashPassword, generateToken } from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const { username, email, password } = await request.json();

    if (!username || !email || !password) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    if (username.length < 3) {
      return NextResponse.json({ error: "Username must be at least 3 characters long" }, { status: 400 });
    }

    if (password.length < 6) {
      return NextResponse.json({ error: "Password must be at least 6 characters long" }, { status: 400 });
    }

    // Check for existing user
    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: email.toLowerCase() },
          { username: username.toLowerCase() }
        ]
      }
    });

    if (existingUser) {
      return NextResponse.json({ error: "Username or email already exists" }, { status: 400 });
    }

    const passwordHash = hashPassword(password);
    
    // Select a random starter piece/avatar theme
    const starterAvatars = ["neo", "cyber", "classic", "wooden"];
    const avatar = starterAvatars[Math.floor(Math.random() * starterAvatars.length)];

    const user = await prisma.user.create({
      data: {
        username: username,
        email: email.toLowerCase(),
        passwordHash,
        avatar
      }
    });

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
    console.error("Signup error:", e);
    return NextResponse.json({ error: "An unexpected error occurred during signup" }, { status: 500 });
  }
}
