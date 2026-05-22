-- CreateTable
CREATE TABLE "User" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "username" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "avatar" TEXT NOT NULL DEFAULT 'neo',
    "banner" TEXT NOT NULL DEFAULT 'purple-glow',
    "bio" TEXT NOT NULL DEFAULT 'Chess enthusiast ready to play!',
    "bulletRating" INTEGER NOT NULL DEFAULT 1200,
    "blitzRating" INTEGER NOT NULL DEFAULT 1200,
    "rapidRating" INTEGER NOT NULL DEFAULT 1200,
    "classicalRating" INTEGER NOT NULL DEFAULT 1200,
    "puzzleRating" INTEGER NOT NULL DEFAULT 1200,
    "xp" INTEGER NOT NULL DEFAULT 0,
    "wins" INTEGER NOT NULL DEFAULT 0,
    "losses" INTEGER NOT NULL DEFAULT 0,
    "draws" INTEGER NOT NULL DEFAULT 0,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- CreateTable
CREATE TABLE "Game" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "timeControl" TEXT NOT NULL,
    "isRanked" BOOLEAN NOT NULL DEFAULT true,
    "whitePlayerId" TEXT NOT NULL,
    "blackPlayerId" TEXT NOT NULL,
    "moves" TEXT NOT NULL DEFAULT '',
    "result" TEXT NOT NULL DEFAULT 'ONGOING',
    "termination" TEXT NOT NULL DEFAULT 'ACTIVE',
    "whiteRatingBefore" INTEGER NOT NULL,
    "blackRatingBefore" INTEGER NOT NULL,
    "whiteRatingAfter" INTEGER,
    "blackRatingAfter" INTEGER,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Game_whitePlayerId_fkey" FOREIGN KEY ("whitePlayerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Game_blackPlayerId_fkey" FOREIGN KEY ("blackPlayerId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Puzzle" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "title" TEXT NOT NULL,
    "fen" TEXT NOT NULL,
    "solution" TEXT NOT NULL,
    "rating" INTEGER NOT NULL DEFAULT 1000,
    "description" TEXT NOT NULL DEFAULT ''
);

-- CreateIndex
CREATE UNIQUE INDEX "User_username_key" ON "User"("username");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "User"("email");
