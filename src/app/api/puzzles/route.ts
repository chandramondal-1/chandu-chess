import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";

export async function GET() {
  try {
    const puzzles = await prisma.puzzle.findMany();
    return NextResponse.json({ success: true, puzzles });
  } catch (e) {
    console.error("Failed to fetch puzzles:", e);
    return NextResponse.json({ error: "Failed to fetch puzzles" }, { status: 500 });
  }
}
