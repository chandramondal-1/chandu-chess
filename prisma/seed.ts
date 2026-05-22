import { PrismaClient } from "@prisma/client";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";

const adapter = new PrismaBetterSqlite3({ url: "dev.db" });
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log("Seeding chess puzzles...");

  // Clean existing puzzles
  await prisma.puzzle.deleteMany();

  const puzzles = [
    {
      title: "Back Rank Defect",
      fen: "r5k1/5ppp/8/8/8/8/5PPP/R5K1 w - - 0 1",
      solution: "a1a8",
      rating: 800,
      description: "Exploit the opponent's weak back rank to deliver checkmate."
    },
    {
      title: "Smothered Mate",
      fen: "6rk/5qpp/7N/8/8/8/8/6K1 w - - 0 1",
      solution: "h6f7",
      rating: 1200,
      description: "The black king is trapped by its own pieces. Deliver the final blow!"
    },
    {
      title: "Tactical Knight Fork",
      fen: "8/2k2ppp/8/q7/8/1N6/5PPP/4K3 w - - 0 1",
      solution: "b3a5",
      rating: 900,
      description: "Find the double attack that wins the black queen."
    },
    {
      title: "Anastasia's Mate",
      fen: "6k1/5ppp/8/8/8/8/8/3R2K1 w - - 0 1",
      solution: "d1d8",
      rating: 700,
      description: "Deliver a clean checkmate in one move using your rook."
    }
  ];

  for (const puzzle of puzzles) {
    const created = await prisma.puzzle.create({
      data: puzzle
    });
    console.log(`Created puzzle: ${created.title} (${created.rating})`);
  }

  console.log("Seeding complete!");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
