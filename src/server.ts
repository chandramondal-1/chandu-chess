import express from "express";
import { createServer } from "http";
import { Server, Socket } from "socket.io";
import cors from "cors";
import dotenv from "dotenv";
import { Chess } from "chess.js";
import { prisma } from "./lib/db";
import next from "next";

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json());

const httpServer = createServer(app);
const io = new Server(httpServer, {
  cors: {
    origin: "*", // Allow all origins for dev simplicity
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3000;

// Models for Game States
interface Player {
  id: string;
  socketId: string;
  username: string;
  rating: number;
}

interface GameState {
  id: string;
  timeControl: string; // e.g. "3+2", "1+0", "10+0"
  initialTime: number; // in ms
  increment: number;   // in ms
  whitePlayer: Player;
  blackPlayer: Player;
  chess: Chess; // Server-side validation
  moves: string[]; // Move history
  whiteTime: number; // Remaining white time in ms
  blackTime: number; // Remaining black time in ms
  lastMoveTimestamp: number;
  activePlayer: "white" | "black";
  drawOfferedBy: string | null; // Player ID
  status: "active" | "completed";
  rematchRequestedBy: string | null; // Player ID
}

// Global active games & matchmaking queues
const games = new Map<string, GameState>();
const queues = new Map<string, Player[]>(); // key: timeControl name (e.g. "1+0", "3+2", "10+0")

// Broadcast server stats to all clients
const broadcastServerStats = () => {
  const activeGamesCount = Array.from(games.values()).filter(g => g.status === "active").length;
  let totalInQueue = 0;
  for (const list of queues.values()) {
    totalInQueue += list.length;
  }
  
  io.emit("serverStats", {
    onlinePlayers: io.sockets.sockets.size,
    activeGames: activeGamesCount,
    totalInQueue
  });
};

// Parse time controls like "3+2" -> initial 180000ms, increment 2000ms
function parseTimeControl(tc: string) {
  const parts = tc.split("+");
  const mins = parseInt(parts[0], 10);
  const inc = parts[1] ? parseInt(parts[1], 10) : 0;
  return {
    initial: mins * 60 * 1000,
    increment: inc * 1000
  };
}

// Calculate new ELO ratings
function calculateEloChange(ratingA: number, ratingB: number, score: 1 | 0.5 | 0) {
  const expectedA = 1 / (1 + Math.pow(10, (ratingB - ratingA) / 400));
  return Math.round(32 * (score - expectedA));
}

// End a game, compute ratings, write to DB, and notify clients
async function endGame(game: GameState, winnerColor: "white" | "black" | "draw", reason: string) {
  if (game.status === "completed") return;
  game.status = "completed";
  
  broadcastServerStats();

  const whitePlayerId = game.whitePlayer.id;
  const blackPlayerId = game.blackPlayer.id;
  const tc = game.timeControl;

  let outcome: 1 | 0.5 | 0 = 0.5;
  let result = "DRAW";
  let termination = "DRAW_AGREEMENT";

  if (winnerColor === "white") {
    outcome = 1;
    result = "WHITE_WIN";
  } else if (winnerColor === "black") {
    outcome = 0;
    result = "BLACK_WIN";
  }

  if (reason === "checkmate") {
    termination = "CHECKMATE";
  } else if (reason === "resignation") {
    termination = "RESIGNATION";
  } else if (reason === "timeout") {
    termination = "TIMEOUT";
  } else if (reason === "stalemate") {
    termination = "STALEMATE";
  } else if (reason === "insufficient") {
    termination = "INSUFFICIENT_MATERIAL";
  }

  let ratingDiffWhite = 0;
  let ratingDiffBlack = 0;
  let newWhiteRating = game.whitePlayer.rating;
  let newBlackRating = game.blackPlayer.rating;

  try {
    // Only calculate ELO updates if both players are different and valid
    if (whitePlayerId !== blackPlayerId) {
      ratingDiffWhite = calculateEloChange(game.whitePlayer.rating, game.blackPlayer.rating, outcome);
      ratingDiffBlack = -ratingDiffWhite;

      newWhiteRating = Math.max(100, game.whitePlayer.rating + ratingDiffWhite);
      newBlackRating = Math.max(100, game.blackPlayer.rating + ratingDiffBlack);

      // Determine which rating field to update
      const ratingField = tc.startsWith("1+") || tc.startsWith("2+")
        ? "bulletRating"
        : tc.startsWith("3+") || tc.startsWith("5+")
        ? "blitzRating"
        : "rapidRating";

      await prisma.user.update({
        where: { id: whitePlayerId },
        data: {
          [ratingField]: newWhiteRating,
          wins: winnerColor === "white" ? { increment: 1 } : undefined,
          losses: winnerColor === "black" ? { increment: 1 } : undefined,
          draws: winnerColor === "draw" ? { increment: 1 } : undefined,
          xp: { increment: 15 }
        }
      });

      await prisma.user.update({
        where: { id: blackPlayerId },
        data: {
          [ratingField]: newBlackRating,
          wins: winnerColor === "black" ? { increment: 1 } : undefined,
          losses: winnerColor === "white" ? { increment: 1 } : undefined,
          draws: winnerColor === "draw" ? { increment: 1 } : undefined,
          xp: { increment: 15 }
        }
      });
    }

    // Write to DB
    await prisma.game.create({
      data: {
        id: game.id,
        timeControl: game.timeControl,
        whitePlayerId,
        blackPlayerId,
        moves: game.moves.join(" "),
        result,
        termination,
        whiteRatingBefore: game.whitePlayer.rating,
        blackRatingBefore: game.blackPlayer.rating,
        whiteRatingAfter: newWhiteRating,
        blackRatingAfter: newBlackRating
      }
    });
  } catch (error) {
    console.error("Error storing game result:", error);
  }

  io.to(`game_${game.id}`).emit("gameEnded", {
    winner: winnerColor,
    reason,
    whiteRatingChange: ratingDiffWhite,
    blackRatingChange: ratingDiffBlack,
    newWhiteRating,
    newBlackRating
  });
}

// Tick checking thread for game timeouts
setInterval(async () => {
  const now = Date.now();
  for (const [gameId, game] of games.entries()) {
    if (game.status === "completed") {
      // Clean up game from memory after 1 minute of completion
      if (now - game.lastMoveTimestamp > 60000) {
        games.delete(gameId);
      }
      continue;
    }

    // Only start counting down after the first move has been made to prevent instant timeouts
    if (game.moves.length === 0) continue;

    const elapsed = now - game.lastMoveTimestamp;
    if (game.activePlayer === "white") {
      const whiteTimeLeft = game.whiteTime - elapsed;
      if (whiteTimeLeft <= 0) {
        game.whiteTime = 0;
        await endGame(game, "black", "timeout");
      }
    } else {
      const blackTimeLeft = game.blackTime - elapsed;
      if (blackTimeLeft <= 0) {
        game.blackTime = 0;
        await endGame(game, "white", "timeout");
      }
    }
  }
}, 300);

// WebSocket logic
io.on("connection", (socket: Socket) => {
  console.log(`User connected: ${socket.id}`);
  broadcastServerStats();

  // Handle manual stats request
  socket.on("getServerStats", () => {
    const activeGamesCount = Array.from(games.values()).filter(g => g.status === "active").length;
    let totalInQueue = 0;
    for (const list of queues.values()) {
      totalInQueue += list.length;
    }
    socket.emit("serverStats", {
      onlinePlayers: io.sockets.sockets.size,
      activeGames: activeGamesCount,
      totalInQueue
    });
  });

  // Join Matchmaking Queue
  socket.on("joinQueue", ({ userId, username, rating, timeControl }) => {
    if (!userId || !timeControl) return;

    // Leave any existing queues first
    for (const [tc, list] of queues.entries()) {
      queues.set(tc, list.filter(p => p.socketId !== socket.id));
    }

    const player: Player = {
      id: userId,
      socketId: socket.id,
      username,
      rating: rating || 1200
    };

    if (!queues.has(timeControl)) {
      queues.set(timeControl, []);
    }

    const queue = queues.get(timeControl)!;

    // Prevent double joining
    if (queue.some(p => p.id === userId)) {
      socket.emit("error", { message: "Already in queue for this mode" });
      return;
    }

    // Look for matching player
    if (queue.length > 0) {
      const opponent = queue.shift()!;
      
      // Match found! Create game
      const gameId = Math.random().toString(36).substring(2, 15);
      const { initial, increment } = parseTimeControl(timeControl);

      // Randomly assign white/black
      const isWhite = Math.random() > 0.5;
      const whitePlayer = isWhite ? player : opponent;
      const blackPlayer = isWhite ? opponent : player;

      const chess = new Chess();

      const game: GameState = {
        id: gameId,
        timeControl,
        initialTime: initial,
        increment,
        whitePlayer,
        blackPlayer,
        chess,
        moves: [],
        whiteTime: initial,
        blackTime: initial,
        lastMoveTimestamp: Date.now(),
        activePlayer: "white",
        drawOfferedBy: null,
        status: "active",
        rematchRequestedBy: null
      };

      games.set(gameId, game);

      // Tell both clients that match was found
      io.to(whitePlayer.socketId).emit("matchFound", {
        gameId,
        color: "white",
        timeControl,
        opponent: blackPlayer,
        whitePlayer,
        blackPlayer
      });

      io.to(blackPlayer.socketId).emit("matchFound", {
        gameId,
        color: "black",
        timeControl,
        opponent: whitePlayer,
        whitePlayer,
        blackPlayer
      });

      console.log(`Match created: ${gameId} (${whitePlayer.username} vs ${blackPlayer.username})`);
    } else {
      // Add to queue
      queue.push(player);
      socket.emit("queueJoined", { timeControl });
      console.log(`${username} joined queue for ${timeControl}`);
    }
    broadcastServerStats();
  });

  // Leave Matchmaking Queue
  socket.on("leaveQueue", ({ timeControl }) => {
    if (timeControl && queues.has(timeControl)) {
      const queue = queues.get(timeControl)!;
      queues.set(timeControl, queue.filter(p => p.socketId !== socket.id));
      socket.emit("queueLeft", { timeControl });
      console.log(`Socket ${socket.id} left queue for ${timeControl}`);
      broadcastServerStats();
    }
  });

  // Re-join a game session (in case of disconnect)
  socket.on("joinGameRoom", ({ gameId }) => {
    const game = games.get(gameId);
    if (!game) {
      socket.emit("error", { message: "Game not found" });
      return;
    }

    socket.join(`game_${gameId}`);

    // Update player socketId if reconnected
    if (socket.id !== game.whitePlayer.socketId || socket.id !== game.blackPlayer.socketId) {
      // Handled simply by sending current state
      socket.emit("gameSync", {
        fen: game.chess.fen(),
        moves: game.moves,
        whiteTime: game.whiteTime,
        blackTime: game.blackTime,
        activePlayer: game.activePlayer,
        status: game.status
      });
    }
  });

  // Player makes a chess move
  socket.on("makeMove", async ({ gameId, from, to, promotion }) => {
    const game = games.get(gameId);
    if (!game || game.status !== "active") return;

    const currentSocketId = socket.id;
    const activeColor = game.activePlayer;
    const activePlayerSocketId = activeColor === "white" ? game.whitePlayer.socketId : game.blackPlayer.socketId;

    if (currentSocketId !== activePlayerSocketId) {
      socket.emit("error", { message: "Not your turn" });
      return;
    }

    try {
      // Validate move via chess.js
      const result = game.chess.move({ from, to, promotion: promotion || undefined });
      if (!result) {
        socket.emit("error", { message: "Illegal move" });
        return;
      }

      // Record move history (SAN format)
      game.moves.push(result.san);

      // Decrement ticking player's clock
      const now = Date.now();
      if (game.moves.length > 1) { // Clocks start ticking after first move
        const elapsed = now - game.lastMoveTimestamp;
        if (activeColor === "white") {
          game.whiteTime = Math.max(0, game.whiteTime - elapsed + game.increment);
        } else {
          game.blackTime = Math.max(0, game.blackTime - elapsed + game.increment);
        }
      }
      game.lastMoveTimestamp = now;

      // Switch turn
      game.activePlayer = activeColor === "white" ? "black" : "white";
      game.drawOfferedBy = null; // Clear draw offers on new move

      // Emit update to both players
      io.to(`game_${gameId}`).emit("moveMade", {
        from,
        to,
        promotion,
        fen: game.chess.fen(),
        moves: game.moves,
        whiteTime: game.whiteTime,
        blackTime: game.blackTime,
        activePlayer: game.activePlayer
      });

      // Check game completion conditions
      if (game.chess.isGameOver()) {
        if (game.chess.isCheckmate()) {
          await endGame(game, activeColor, "checkmate");
        } else if (game.chess.isStalemate()) {
          await endGame(game, "draw", "stalemate");
        } else if (game.chess.isInsufficientMaterial()) {
          await endGame(game, "draw", "insufficient");
        } else {
          await endGame(game, "draw", "draw");
        }
      }
    } catch {
      socket.emit("error", { message: "Failed to parse move" });
    }
  });

  // Resignation
  socket.on("resign", async ({ gameId }) => {
    const game = games.get(gameId);
    if (!game || game.status !== "active") return;

    const resigningColor = socket.id === game.whitePlayer.socketId ? "white" : "black";
    const winnerColor = resigningColor === "white" ? "black" : "white";

    await endGame(game, winnerColor, "resignation");
  });

  // Draw Offer
  socket.on("offerDraw", ({ gameId }) => {
    const game = games.get(gameId);
    if (!game || game.status !== "active") return;

    const offererId = socket.id === game.whitePlayer.socketId ? game.whitePlayer.id : game.blackPlayer.id;
    game.drawOfferedBy = offererId;

    socket.to(`game_${gameId}`).emit("drawOffered", { byPlayerId: offererId });
  });

  // Accept Draw
  socket.on("acceptDraw", async ({ gameId }) => {
    const game = games.get(gameId);
    if (!game || game.status !== "active" || !game.drawOfferedBy) return;

    const opponentId = socket.id === game.whitePlayer.socketId ? game.whitePlayer.id : game.blackPlayer.id;
    if (opponentId !== game.drawOfferedBy) {
      await endGame(game, "draw", "agreement");
    }
  });

  // Reject Draw
  socket.on("rejectDraw", ({ gameId }) => {
    const game = games.get(gameId);
    if (!game || game.status !== "active") return;

    game.drawOfferedBy = null;
    io.to(`game_${gameId}`).emit("drawRejected");
  });

  // Chat messaging
  socket.on("chatMessage", ({ gameId, text, senderName }) => {
    if (!gameId || !text) return;
    io.to(`game_${gameId}`).emit("chatMessage", {
      senderName,
      text,
      timestamp: Date.now()
    });
  });

  // Rematch Requests
  socket.on("requestRematch", ({ gameId }) => {
    const game = games.get(gameId);
    if (!game) return;

    const requesterId = socket.id === game.whitePlayer.socketId ? game.whitePlayer.id : game.blackPlayer.id;
    game.rematchRequestedBy = requesterId;

    socket.to(`game_${gameId}`).emit("rematchRequested", { byPlayerId: requesterId });
  });

  // Accept Rematch
  socket.on("acceptRematch", ({ gameId }) => {
    const game = games.get(gameId);
    if (!game || !game.rematchRequestedBy) return;

    const accepterId = socket.id === game.whitePlayer.socketId ? game.whitePlayer.id : game.blackPlayer.id;
    if (accepterId !== game.rematchRequestedBy) {
      // Create new match with swapped colors
      const newGameId = Math.random().toString(36).substring(2, 15);
      const newGame: GameState = {
        id: newGameId,
        timeControl: game.timeControl,
        initialTime: game.initialTime,
        increment: game.increment,
        // Swap colors
        whitePlayer: { ...game.blackPlayer },
        blackPlayer: { ...game.whitePlayer },
        chess: new Chess(),
        moves: [],
        whiteTime: game.initialTime,
        blackTime: game.initialTime,
        lastMoveTimestamp: Date.now(),
        activePlayer: "white",
        drawOfferedBy: null,
        status: "active",
        rematchRequestedBy: null
      };

      games.set(newGameId, newGame);

      io.to(`game_${gameId}`).emit("rematchAccepted", { newGameId });
    }
  });

  // Disconnection handler
  socket.on("disconnect", () => {
    console.log(`User disconnected: ${socket.id}`);

    // Remove from queues
    for (const [tc, list] of queues.entries()) {
      queues.set(tc, list.filter(p => p.socketId !== socket.id));
    }
    broadcastServerStats();
  });
});

app.get("/health", (req, res) => {
  res.send({ status: "healthy", activeGames: games.size });
});

// Start Next.js custom server
const dev = process.env.NODE_ENV !== "production";
const nextApp = next({ dev });
const nextHandler = nextApp.getRequestHandler();

nextApp.prepare().then(() => {
  // Delegate all remaining routes to Next.js handler
  app.all("*", (req, res) => {
    return nextHandler(req, res);
  });

  httpServer.listen(PORT, () => {
    console.log(`Server listening on port ${PORT}`);
  });
}).catch(err => {
  console.error("Failed to start custom Next.js server", err);
  process.exit(1);
});
