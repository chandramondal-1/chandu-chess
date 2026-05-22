"use client";

import React, { useState, useEffect, useRef, Suspense, useCallback } from "react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { Chess, Move } from "chess.js";
import { useAppStore } from "@/lib/store";
import { getSocket } from "@/lib/socket";
import { StockfishService } from "@/lib/stockfish";
import { ChessBoard } from "@/components/ChessBoard";
import { EvaluationBar } from "@/components/EvaluationBar";
import { 
  ArrowLeft, RotateCcw, AlertCircle, 
  Send, Flag, ShieldAlert, Award 
} from "lucide-react";
import confetti from "canvas-confetti";

// Unicode piece representation for capture log
const PIECE_SYMBOLS: Record<string, string> = {
  p: "♙", r: "♖", n: "♘", b: "♗", q: "♕",
  P: "♟", R: "♜", N: "♞", B: "♝", Q: "♛"
};

interface GamePlayer {
  id?: string;
  username: string;
  rating: number;
}

interface GameResult {
  winner: "white" | "black" | "draw";
  reason: string;
  whiteRatingChange?: number;
  blackRatingChange?: number;
}

interface ChatMessage {
  senderName: string;
  text: string;
  timestamp: number;
}

interface SyncPayload {
  fen: string;
  moves: string[];
  whiteTime: number;
  blackTime: number;
  activePlayer: "white" | "black";
  status: "active" | "completed";
}

interface MoveMadePayload {
  fen: string;
  moves: string[];
  whiteTime: number;
  blackTime: number;
  activePlayer: "white" | "black";
}

interface GameEndedPayload {
  winner: "white" | "black" | "draw";
  reason: string;
  whiteRatingChange?: number;
  blackRatingChange?: number;
}

interface MatchFoundPayload {
  whitePlayer: GamePlayer;
  blackPlayer: GamePlayer;
}

interface GameInfoPayload {
  whitePlayer: GamePlayer;
  blackPlayer: GamePlayer;
}

const triggerConfetti = () => {
  confetti({
    particleCount: 150,
    spread: 70,
    origin: { y: 0.6 }
  });
};

const getNumericEval = (val: { evaluation: number | null; mate: number | null }) => {
  if (val.mate !== null) {
    if (val.mate === 0) return 0;
    if (val.mate > 0) {
      return 20.0 - val.mate * 0.5;
    } else {
      return -20.0 - val.mate * 0.5;
    }
  }
  return val.evaluation ?? 0;
};

const isSacrifice = (chessBefore: Chess, chessAfter: Chess, move: Move) => {
  const pieceType = move.piece;
  const to = move.to;
  const ownColor = move.color;
  const opponentColor = ownColor === "w" ? "b" : "w";

  if (pieceType === "p" || pieceType === "k") return false;

  // 1. Undefended and attacked
  const isUndefended = !chessAfter.isAttacked(to, ownColor);
  const isAttackedByOpponent = chessAfter.isAttacked(to, opponentColor);
  if (isUndefended && isAttackedByOpponent) {
    return true;
  }

  // 2. Defended but attacked by a piece of lower value
  const pieceValues: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 1000 };
  const movedPieceValue = pieceValues[pieceType];

  const board = chessAfter.board();
  for (let r = 0; r < 8; r++) {
    for (let c = 0; c < 8; c++) {
      const cell = board[r][c];
      if (cell && cell.color === opponentColor) {
        const opponentPieceType = cell.type;
        const opponentValue = pieceValues[opponentPieceType];
        if (opponentValue < movedPieceValue) {
          // Check if this specific piece attacks 'to'
          const squareName = cell.square;
          const movesFromSquare = chessAfter.moves({ square: squareName, verbose: true }) as Move[];
          if (movesFromSquare.some(m => m.to === to)) {
            return true;
          }
        }
      }
    }
  }
  return false;
};

function GameRoomContent() {
  const params = useParams();
  const searchParams = useSearchParams();
  const router = useRouter();
  const gameId = params.id as string;
  const isVsComputer = gameId === "computer";
  const isLocal = gameId === "local";
  
  const { user, boardTheme, setBoardTheme } = useAppStore();
  
  // Game states
  const [fen, setFen] = useState("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
  const [localChess, setLocalChess] = useState<Chess>(new Chess());
  const [moves, setMoves] = useState<string[]>([]);
  const [activePlayer, setActivePlayer] = useState<"white" | "black">("white");
  const [playerColor, setPlayerColor] = useState<"white" | "black">("white");
  const [whiteTime, setWhiteTime] = useState(600000); // 10 minutes
  const [blackTime, setBlackTime] = useState(600000);
  const [status, setStatus] = useState<"active" | "completed">("active");
  const [gameResult, setGameResult] = useState<GameResult | null>(null);
  
  // Players information
  const [whitePlayer, setWhitePlayer] = useState<GamePlayer>({ username: "White", rating: 1200 });
  const [blackPlayer, setBlackPlayer] = useState<GamePlayer>({ username: "Black", rating: 1200 });

  // Engine evaluation
  const [evaluation, setEvaluation] = useState(0);
  const [mateIn, setMateIn] = useState<number | null>(null);
  const [evalHistory, setEvalHistory] = useState<Record<string, { evaluation: number | null; mate: number | null; bestMove?: string | null }>>({});
  const [moveEvaluations, setMoveEvaluations] = useState<Record<number, "blunder" | "mistake" | "inaccuracy" | "good" | "excellent" | "best" | "brilliant" | "book" | "great">>({});
  const evalHistoryRef = useRef(evalHistory);
  useEffect(() => {
    evalHistoryRef.current = evalHistory;
  }, [evalHistory]);

  // Chat
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([]);
  const [chatInput, setChatInput] = useState("");
  const chatScrollRef = useRef<HTMLDivElement>(null);

  // Draw offer / Rematch overlay
  const [drawOffered, setDrawOffered] = useState(false);
  const [rematchRequested, setRematchRequested] = useState(false);

  const socketRef = useRef<ReturnType<typeof getSocket> | null>(null);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Parse computer difficulty
  const botDifficulty = searchParams.get("difficulty") || "medium";
  const botDepth = botDifficulty === "easy" ? 2 : botDifficulty === "medium" ? 6 : 12;

  // Hoisted helper functions to resolve TDZ errors in useEffect hooks
  const handleTimeout = useCallback((timedOutColor: "white" | "black") => {
    if (isVsComputer || isLocal) {
      setStatus("completed");
      const winner = timedOutColor === "white" ? "black" : "white";
      setGameResult({
        winner,
        reason: "timeout"
      });
      if (winner === "white") triggerConfetti();
    }
    // Multiplayer is handled by the server ticker loop automatically
  }, [isVsComputer, isLocal]);

  const handleGameOverLocal = useCallback((chessObj: Chess) => {
    setStatus("completed");
    let winner: "white" | "black" | "draw" = "draw";
    let reason = "agreement";

    if (chessObj.isCheckmate()) {
      winner = chessObj.turn() === "w" ? "black" : "white";
      reason = "checkmate";
    } else if (chessObj.isStalemate()) {
      reason = "stalemate";
    } else if (chessObj.isInsufficientMaterial()) {
      reason = "insufficient";
    } else {
      reason = "draw";
    }

    setGameResult({ winner, reason });
    if (winner === "white") triggerConfetti();
  }, []);


  // Initialize socket or local setups
  useEffect(() => {
    const chessInstance = new Chess();
    setLocalChess(chessInstance);
    setFen(chessInstance.fen());
    setMoves([]);
    setStatus("active");
    setGameResult(null);

    if (isVsComputer) {
      setPlayerColor("white"); // User is always white vs computer for ease
      setWhitePlayer({ username: user?.username || "Player", rating: user?.blitzRating || 1200 });
      setBlackPlayer({ username: `Stockfish (Bot ${botDifficulty})`, rating: botDifficulty === "easy" ? 800 : botDifficulty === "medium" ? 1400 : 2200 });
      setWhiteTime(600000);
      setBlackTime(600000);
    } else if (isLocal) {
      setPlayerColor("white");
      setWhitePlayer({ username: "Player 1", rating: 1200 });
      setBlackPlayer({ username: "Player 2", rating: 1200 });
      setWhiteTime(600000);
      setBlackTime(600000);
    } else {
      // Multiplayer matchmaking room
      try {
        const socket = getSocket();
        socketRef.current = socket;

        if (!socket.connected) {
          socket.connect();
        }

        socket.emit("joinGameRoom", { gameId });

        socket.on("gameSync", (data: SyncPayload) => {
          const syncChess = new Chess(data.fen);
          setLocalChess(syncChess);
          setFen(data.fen);
          setMoves(data.moves);
          setWhiteTime(data.whiteTime);
          setBlackTime(data.blackTime);
          setActivePlayer(data.activePlayer);
          setStatus(data.status);
        });

        socket.on("moveMade", (data: MoveMadePayload) => {
          const syncChess = new Chess(data.fen);
          setLocalChess(syncChess);
          setFen(data.fen);
          setMoves(data.moves);
          setWhiteTime(data.whiteTime);
          setBlackTime(data.blackTime);
          setActivePlayer(data.activePlayer);
        });

        socket.on("drawOffered", () => {
          setDrawOffered(true);
        });

        socket.on("drawRejected", () => {
          setDrawOffered(false);
          alert("Draw offer declined by opponent");
        });

        socket.on("rematchRequested", () => {
          setRematchRequested(true);
        });

        socket.on("rematchAccepted", ({ newGameId }: { newGameId: string }) => {
          router.push(`/game/${newGameId}`);
        });

        socket.on("chatMessage", (msg: ChatMessage) => {
          setChatMessages(prev => [...prev, msg]);
        });

        socket.on("gameEnded", (data: GameEndedPayload) => {
          setStatus("completed");
          setGameResult(data);
          
          if (data.winner === playerColor) {
            triggerConfetti();
          }
        });

        // Set player info on room setup details if they exist in active games on backend
        socket.on("matchFound", (data: MatchFoundPayload) => {
          // If rematching, details are sent here
          const color = data.whitePlayer.id === user?.id ? "white" : "black";
          setPlayerColor(color);
          setWhitePlayer(data.whitePlayer);
          setBlackPlayer(data.blackPlayer);
        });

        // Query active multiplayer metadata if socket contains it
        // We can listen to a special setup event
        socket.emit("getGameInfo", { gameId });
        socket.on("gameInfo", (data: GameInfoPayload) => {
          if (data) {
            setWhitePlayer(data.whitePlayer);
            setBlackPlayer(data.blackPlayer);
            setPlayerColor(data.whitePlayer.id === user?.id ? "white" : "black");
          }
        });

      } catch (err) {
        console.error("Multiplayer room socket setup failed:", err);
      }
    }

    return () => {
      if (socketRef.current) {
        socketRef.current.off("gameSync");
        socketRef.current.off("moveMade");
        socketRef.current.off("drawOffered");
        socketRef.current.off("drawRejected");
        socketRef.current.off("rematchRequested");
        socketRef.current.off("rematchAccepted");
        socketRef.current.off("chatMessage");
        socketRef.current.off("gameEnded");
        socketRef.current.off("gameInfo");
      }
    };
  }, [gameId, isVsComputer, isLocal, botDifficulty, playerColor, router, user]);

  // Clocks Ticking thread
  useEffect(() => {
    if (status !== "active") return;
    if (moves.length === 0) return;

    timerRef.current = setInterval(() => {
      if (activePlayer === "white") {
        setWhiteTime(prev => {
          if (prev <= 100) {
            clearInterval(timerRef.current!);
            handleTimeout("white");
            return 0;
          }
          return prev - 100;
        });
      } else {
        setBlackTime(prev => {
          if (prev <= 100) {
            clearInterval(timerRef.current!);
            handleTimeout("black");
            return 0;
          }
          return prev - 100;
        });
      }
    }, 100);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [activePlayer, status, moves.length, handleTimeout]);

  // Trigger Stockfish analysis for the current FEN
  useEffect(() => {
    const triggerAnalysis = async () => {
      if (evalHistoryRef.current[fen]) {
        const cached = evalHistoryRef.current[fen];
        setEvaluation(cached.evaluation || 0);
        setMateIn(cached.mate);
        return;
      }

      // Use botDepth if vs computer, otherwise 8 for responsive analysis
      const depth = isVsComputer ? botDepth : 8;
      const analysis = await StockfishService.analyzePosition(fen, depth);
      if (analysis.success) {
        const result = {
          evaluation: analysis.evaluation,
          mate: analysis.mate,
          bestMove: analysis.bestMove
        };
        setEvalHistory(prev => ({
          ...prev,
          [fen]: result
        }));
        setEvaluation(analysis.evaluation || 0);
        setMateIn(analysis.mate);
      }
    };

    triggerAnalysis();
  }, [fen, isVsComputer, botDepth]);

  // Reconstruct all FENs in the game history
  const getGameFens = useCallback(() => {
    const tempChess = new Chess();
    const fens = [tempChess.fen()];
    for (const m of moves) {
      try {
        tempChess.move(m);
        fens.push(tempChess.fen());
      } catch (e) {
        console.error("Failed to play move in FEN reconstruction:", m, e);
        break;
      }
    }
    return fens;
  }, [moves]);

  // Compute move classifications reactively
  useEffect(() => {
    if (moves.length === 0) {
      setMoveEvaluations(prev => Object.keys(prev).length === 0 ? prev : {});
      return;
    }

    const fens = getGameFens();

    setMoveEvaluations(prev => {
      const nextEvals = { ...prev };
      let updated = false;

      for (let i = 0; i < moves.length; i++) {
        const fenBefore = fens[i];
        const fenAfter = fens[i + 1];
        const evalBefore = evalHistory[fenBefore];
        const evalAfter = evalHistory[fenAfter];

        if (evalBefore !== undefined && evalAfter !== undefined) {
          if (!nextEvals[i]) {
            const moveString = moves[i];
            const temp = new Chess(fenBefore);
            const moveObj = temp.move(moveString);

            if (moveObj) {
              const turnBeforeMove = moveObj.color;
              const numEvalBefore = getNumericEval(evalBefore);
              const numEvalAfter = getNumericEval(evalAfter);

              let scoreDiff = 0;
              if (turnBeforeMove === "w") {
                scoreDiff = numEvalAfter - numEvalBefore;
              } else {
                scoreDiff = numEvalBefore - numEvalAfter;
              }

              const evalAfterNormalized = turnBeforeMove === "w" ? numEvalAfter : -numEvalAfter;
              const playedMoveUci = `${moveObj.from}${moveObj.to}${moveObj.promotion || ""}`;
              const bestMoveUci = evalBefore.bestMove;
              const isBest = bestMoveUci && playedMoveUci === bestMoveUci;
              const isBook = i < 6 && scoreDiff >= -0.15;

              const chessBefore = new Chess(fenBefore);
              const chessAfter = new Chess(fenAfter);
              const isSac = isSacrifice(chessBefore, chessAfter, moveObj);

              let classification: "blunder" | "mistake" | "inaccuracy" | "good" | "excellent" | "best" | "brilliant" | "book" | "great" = "good";

              if (scoreDiff >= -0.15 && isSac && evalAfterNormalized >= -2.0) {
                classification = "brilliant";
              } else if (isBest) {
                classification = "best";
              } else if (isBook) {
                classification = "book";
              } else if (scoreDiff >= 0.35) {
                classification = "great";
              } else if (scoreDiff >= -0.1) {
                classification = "excellent";
              } else if (scoreDiff >= -0.3) {
                classification = "good";
              } else if (scoreDiff >= -0.7) {
                classification = "inaccuracy";
              } else if (scoreDiff >= -1.6) {
                classification = "mistake";
              } else {
                classification = "blunder";
              }

              nextEvals[i] = classification;
              updated = true;
            }
          }
        }
      }

      return updated ? nextEvals : prev;
    });
  }, [moves, evalHistory, getGameFens]);

  // Auto scroll chat
  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [chatMessages]);

  // Bot move trigger
  useEffect(() => {
    if (!isVsComputer || status !== "active" || activePlayer === "white") return;

    const executeBotMove = async () => {
      // Small artificial delay to feel more natural
      await new Promise(resolve => setTimeout(resolve, 800));

      const analysis = await StockfishService.analyzePosition(fen, botDepth);
      
      if (analysis.success && analysis.bestMove) {
        const parsed = StockfishService.parseUciMove(analysis.bestMove);
        if (parsed) {
          try {
            const nextChess = new Chess(fen);
            const moveResult = nextChess.move({
              from: parsed.from,
              to: parsed.to,
              promotion: parsed.promotion
            });

            if (moveResult) {
              setLocalChess(nextChess);
              setFen(nextChess.fen());
              setMoves(prev => [...prev, moveResult.san]);
              setActivePlayer("white");

              // Check if game over
              if (nextChess.isGameOver()) {
                handleGameOverLocal(nextChess);
              }
            }
          } catch (e) {
            console.error("Bot tried illegal move:", e);
          }
        }
      }
    };

    executeBotMove();
  }, [activePlayer, isVsComputer, status, fen, botDepth, handleGameOverLocal]);

  // Client executes a move
  const handleMove = (from: string, to: string, promotion?: string) => {
    if (status !== "active") return;

    if (isVsComputer || isLocal) {
      // 1. Validate locally
      try {
        const nextChess = new Chess(fen);
        const result = nextChess.move({ from, to, promotion: promotion || undefined });
        if (!result) return; // Illegal

        setLocalChess(nextChess);
        setFen(nextChess.fen());
        setMoves(prev => [...prev, result.san]);

        // Toggle active turn
        setActivePlayer(nextChess.turn() === "w" ? "white" : "black");

        if (nextChess.isGameOver()) {
          handleGameOverLocal(nextChess);
        }
      } catch (err) {
        console.error("Local move failed validation:", err);
      }
    } else {
      // 2. Send to socket backend
      if (socketRef.current) {
        socketRef.current.emit("makeMove", {
          gameId,
          from,
          to,
          promotion
        });
      }
    }
  };

  // Multiplayer Actions
  const handleResign = () => {
    if (isVsComputer || isLocal) {
      setStatus("completed");
      setGameResult({
        winner: playerColor === "white" ? "black" : "white",
        reason: "resignation"
      });
    } else if (socketRef.current) {
      socketRef.current.emit("resign", { gameId });
    }
  };

  const handleOfferDraw = () => {
    if (isVsComputer || isLocal) {
      if (confirm("Draw by mutual agreement?")) {
        setStatus("completed");
        setGameResult({ winner: "draw", reason: "agreement" });
      }
    } else if (socketRef.current) {
      socketRef.current.emit("offerDraw", { gameId });
      alert("Draw offered to opponent");
    }
  };

  const handleAcceptDraw = () => {
    if (socketRef.current) {
      socketRef.current.emit("acceptDraw", { gameId });
      setDrawOffered(false);
    }
  };

  const handleRejectDraw = () => {
    if (socketRef.current) {
      socketRef.current.emit("rejectDraw", { gameId });
      setDrawOffered(false);
    }
  };

  const handleRequestRematch = () => {
    if (isVsComputer || isLocal) {
      // Simply restart game
      const freshChess = new Chess();
      setLocalChess(freshChess);
      setFen(freshChess.fen());
      setMoves([]);
      setStatus("active");
      setGameResult(null);
      setWhiteTime(600000);
      setBlackTime(600000);
    } else if (socketRef.current) {
      socketRef.current.emit("requestRematch", { gameId });
      alert("Rematch requested!");
    }
  };

  const handleAcceptRematch = () => {
    if (socketRef.current) {
      socketRef.current.emit("acceptRematch", { gameId });
      setRematchRequested(false);
    }
  };

  const handleSendChat = (e: React.FormEvent) => {
    e.preventDefault();
    if (!chatInput.trim()) return;

    if (isVsComputer) {
      // Mock Bot Responses
      const userText = chatInput.trim();
      const userMsg = { senderName: user?.username || "You", text: userText, timestamp: Date.now() };
      setChatMessages(prev => [...prev, userMsg]);
      setChatInput("");

      setTimeout(() => {
        const botMessages = [
          "My evaluation indicates a checkmate sequence eventually.",
          "Fascinating tactical selection.",
          "I process 1 million nodes per second and still find this game beautiful.",
          "Are you using any engine helpers? Just curious.",
          "A solid structural configuration.",
          "Chess is a matter of pure calculation."
        ];
        const randomResp = botMessages[Math.floor(Math.random() * botMessages.length)];
        const botMsg = { senderName: "Stockfish Engine", text: randomResp, timestamp: Date.now() };
        setChatMessages(prev => [...prev, botMsg]);
      }, 900);
    } else if (socketRef.current) {
      socketRef.current.emit("chatMessage", {
        gameId,
        text: chatInput,
        senderName: user?.username || "Guest"
      });
      setChatInput("");
    }
  };

  const formatTimer = (timeMs: number) => {
    const totalSecs = Math.ceil(timeMs / 1000);
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    const milliseconds = Math.floor((timeMs % 1000) / 100);
    
    let base = `${mins}:${secs.toString().padStart(2, "0")}`;
    if (totalSecs < 20 && totalSecs > 0) {
      base += `.${milliseconds}`;
    }
    return base;
  };

  const getPiecesDiff = () => {
    const defaults = { p: 8, r: 2, n: 2, b: 2, q: 1, P: 8, R: 2, N: 2, B: 2, Q: 1 };
    const current = { p: 0, r: 0, n: 0, b: 0, q: 0, P: 0, R: 0, N: 0, B: 0, Q: 0 };
    
    const boardPart = fen.split(" ")[0];
    for (const char of boardPart) {
      if (char in current) {
        current[char as keyof typeof current]++;
      }
    }

    const capturedByBlack = {
      p: defaults.P - current.P,
      r: defaults.R - current.R,
      n: defaults.N - current.N,
      b: defaults.B - current.B,
      q: defaults.Q - current.Q
    };

    const capturedByWhite = {
      p: defaults.p - current.p,
      r: defaults.r - current.r,
      n: defaults.n - current.n,
      b: defaults.b - current.b,
      q: defaults.q - current.q
    };

    return { capturedByBlack, capturedByWhite };
  };

  const { capturedByBlack, capturedByWhite } = getPiecesDiff();

  // Convert moves log to tabular two-player rows
  const renderMovesLog = () => {
    const rows = [];
    for (let i = 0; i < moves.length; i += 2) {
      rows.push(
        <tr key={i} className="hover:bg-white/[0.02] border-b border-white/[0.02]">
          <td className="py-2 px-3 text-gray-500 font-bold text-xs w-12">{Math.floor(i / 2) + 1}.</td>
          <td className="py-2 px-3 text-white font-semibold font-mono text-xs">{moves[i]}</td>
          <td className="py-2 px-3 text-gray-300 font-semibold font-mono text-xs">{moves[i + 1] || ""}</td>
        </tr>
      );
    }
    return rows;
  };

  // Calculate the last move made
  const history = localChess.history({ verbose: true });
  const lastMoveObj = history.length > 0 ? history[history.length - 1] : null;
  const lastMove = lastMoveObj ? { from: lastMoveObj.from, to: lastMoveObj.to } : null;

  // Pass only the last move's evaluation badge to the board
  const boardMoveEvaluations = lastMove && moveEvaluations[moves.length - 1]
    ? { [lastMove.to]: moveEvaluations[moves.length - 1] }
    : {};

  return (
    <div className="flex-1 w-full max-w-7xl mx-auto px-6 py-6 relative z-10 flex flex-col justify-between">
      
      {/* Back to lobby navigation */}
      <div className="flex justify-between items-center mb-4">
        <Link href="/play" className="text-gray-400 hover:text-white flex items-center gap-1.5 text-xs transition-colors">
          <ArrowLeft className="w-4 h-4" />
          Leave Room / Back to Lobby
        </Link>

        {/* Theme select dropdown */}
        <div className="flex items-center gap-2 text-xs">
          <span className="text-gray-500">Board Theme:</span>
          <select 
            value={boardTheme} 
            onChange={(e: React.ChangeEvent<HTMLSelectElement>) => setBoardTheme(e.target.value as "cyber" | "classic" | "neo" | "glass")}
            className="bg-secondary border border-white/10 px-2 py-1 rounded text-white outline-none cursor-pointer"
          >
            <option value="cyber">Cyber Purple</option>
            <option value="classic">Classic Green/Tan</option>
            <option value="neo">Neo Blue</option>
            <option value="glass">Glassmorphic</option>
          </select>
        </div>
      </div>

      {/* Main play sandbox grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        
        {/* Left Side: Evaluation Bar (Col 1) */}
        <div className="hidden md:flex lg:col-span-1 justify-center py-4">
          <EvaluationBar 
            evaluation={evaluation} 
            mate={mateIn} 
            turn={localChess.turn()} 
          />
        </div>

        {/* Center: ChessBoard + Player Info panels (Col 7) */}
        <div className="lg:col-span-7 flex flex-col space-y-4">
          
          {/* Top Panel: Opponent Profile */}
          <div className="glass-panel px-4 py-2.5 rounded-xl border border-white/5 flex justify-between items-center">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-red-950/40 border border-red-500/20 text-red-400 flex items-center justify-center font-bold text-xs uppercase">
                {blackPlayer.username.charAt(0)}
              </div>
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  {blackPlayer.username}
                  <span className="text-[10px] text-gray-500 font-bold">({blackPlayer.rating})</span>
                </div>
                {/* Captured Log (captured by White) */}
                <div className="flex gap-0.5 mt-0.5 text-xs text-indigo-400">
                  {Object.entries(capturedByWhite).map(([piece, count]) => 
                    count > 0 ? (
                      <span key={piece} className="font-bold">
                        {PIECE_SYMBOLS[piece].repeat(count)}
                      </span>
                    ) : null
                  )}
                </div>
              </div>
            </div>

            {/* Timer Black */}
            <div className={`px-4 py-2 font-mono font-bold rounded-lg text-lg min-w-[90px] text-center transition-all ${
              activePlayer === "black" 
                ? "bg-red-500/20 text-red-400 border border-red-500/30 animate-pulse shadow-[0_0_10px_rgba(239,68,68,0.2)]" 
                : "bg-secondary/60 text-gray-400 border border-white/5"
            }`}>
              {formatTimer(blackTime)}
            </div>
          </div>

          {/* Interactive Chess Board wrapper */}
          <div className="w-full flex justify-center items-center aspect-square">
            <ChessBoard
              fen={fen}
              onMove={handleMove}
              activeColor={localChess.turn()}
              playerColor={playerColor}
              theme={boardTheme}
              interactive={status === "active" && (isLocal || isVsComputer || (playerColor === "white" && activePlayer === "white") || (playerColor === "black" && activePlayer === "black"))}
              lastMove={lastMove}
              isKingInCheck={localChess.inCheck()}
              moveEvaluations={boardMoveEvaluations}
              isLocal={isLocal}
            />
          </div>

          {/* Bottom Panel: User Profile */}
          <div className="glass-panel px-4 py-2.5 rounded-xl border border-white/5 flex justify-between items-center">
            <div className="flex items-center gap-3">
              <div className="w-8 h-8 rounded-lg bg-primary/20 border border-primary/30 text-primary flex items-center justify-center font-bold text-xs uppercase">
                {whitePlayer.username.charAt(0)}
              </div>
              <div>
                <div className="text-xs font-bold text-white flex items-center gap-2">
                  {whitePlayer.username}
                  <span className="text-[10px] text-gray-500 font-bold">({whitePlayer.rating})</span>
                </div>
                {/* Captured Log (captured by Black) */}
                <div className="flex gap-0.5 mt-0.5 text-xs text-primary">
                  {Object.entries(capturedByBlack).map(([piece, count]) => 
                    count > 0 ? (
                      <span key={piece} className="font-bold">
                        {PIECE_SYMBOLS[piece].repeat(count)}
                      </span>
                    ) : null
                  )}
                </div>
              </div>
            </div>

            {/* Timer White */}
            <div className={`px-4 py-2 font-mono font-bold rounded-lg text-lg min-w-[90px] text-center transition-all ${
              activePlayer === "white" 
                ? "bg-accent/20 text-accent border border-accent/30 animate-pulse shadow-[0_0_10px_rgba(34,197,148,0.2)]" 
                : "bg-secondary/60 text-gray-400 border border-white/5"
            }`}>
              {formatTimer(whiteTime)}
            </div>
          </div>
        </div>

        {/* Right Side: Tab Logs & Chats (Col 4) */}
        <div className="lg:col-span-4 flex flex-col space-y-4">
          
          {/* Game Controller and Moves notation log */}
          <div className="glass-panel rounded-xl overflow-hidden border border-white/5 flex flex-col flex-1 min-h-[260px]">
            <div className="p-4 bg-gradient-to-r from-primary/10 to-transparent border-b border-white/5 flex items-center justify-between">
              <span className="text-xs font-bold text-white uppercase tracking-wider">PGN notation</span>
              <span className="text-[10px] font-bold text-gray-500">{moves.length} moves played</span>
            </div>

            {/* Scrollable moves container */}
            <div className="flex-1 overflow-y-auto max-h-[220px]">
              <table className="w-full">
                <tbody>
                  {moves.length > 0 ? (
                    renderMovesLog()
                  ) : (
                    <tr>
                      <td className="text-center py-12 text-gray-500 text-xs">
                        Move a piece to start the record
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Quick Actions Panel */}
            {status === "active" && (
              <div className="p-3 bg-secondary/40 border-t border-white/5 grid grid-cols-2 gap-2">
                <button
                  onClick={handleResign}
                  className="py-2.5 bg-red-950/20 hover:bg-red-500/20 border border-red-500/20 hover:border-red-500 text-red-400 hover:text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                >
                  <Flag className="w-3.5 h-3.5" />
                  Resign Game
                </button>
                <button
                  onClick={handleOfferDraw}
                  className="py-2.5 bg-white/5 hover:bg-white/10 border border-white/10 text-gray-300 hover:text-white rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1 cursor-pointer"
                >
                  <AlertCircle className="w-3.5 h-3.5" />
                  Offer Draw
                </button>
              </div>
            )}
          </div>

          {/* Live Room Chat Panel */}
          <div className="glass-panel rounded-xl overflow-hidden border border-white/5 flex flex-col h-[280px]">
            <div className="p-4 bg-secondary/80 border-b border-white/5 flex items-center justify-between">
              <span className="text-xs font-bold text-white uppercase tracking-wider">Lobby Chat</span>
              <div className="flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-accent animate-ping" />
                <span className="text-[10px] text-gray-500 font-bold">ROOM LIVE</span>
              </div>
            </div>

            {/* Scrolling chat texts */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2 max-h-[170px]" ref={chatScrollRef}>
              {chatMessages.length > 0 ? (
                chatMessages.map((msg, i) => (
                  <div key={i} className="text-xs leading-normal">
                    <span className="font-bold text-primary mr-1.5">{msg.senderName}:</span>
                    <span className="text-gray-200">{msg.text}</span>
                  </div>
                ))
              ) : (
                <div className="text-center text-gray-500 text-xs py-10">
                  Send a message to chat with your opponent.
                </div>
              )}
            </div>

            {/* Chat Send Form */}
            <form onSubmit={handleSendChat} className="p-3 border-t border-white/5 flex gap-2">
              <input
                type="text"
                value={chatInput}
                onChange={e => setChatInput(e.target.value)}
                placeholder="Good luck, have fun!..."
                className="flex-1 bg-secondary/60 border border-white/10 rounded-lg px-3 py-2 text-xs text-white placeholder-gray-500 outline-none focus:border-primary transition-all"
              />
              <button 
                type="submit" 
                className="p-2 rounded-lg bg-primary hover:bg-primary/80 text-white transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
              </button>
            </form>
          </div>

        </div>
      </div>

      {/* Overlay: Game Ended Card */}
      {status === "completed" && gameResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-md p-4">
          <div className="glass-panel p-8 rounded-2xl max-w-sm w-full border border-purple-500/20 shadow-[0_0_50px_rgba(124,58,237,0.25)] flex flex-col items-center text-center space-y-6 relative overflow-hidden animate-float">
            <div className="absolute -top-24 -left-24 w-48 h-48 bg-primary/20 rounded-full blur-3xl pointer-events-none" />
            
            <div className="w-16 h-16 rounded-full bg-gradient-to-tr from-primary to-indigo-500 flex items-center justify-center border border-primary/30 shadow-[0_0_20px_rgba(124,58,237,0.4)]">
              <Award className="w-8 h-8 text-white" />
            </div>

            <div className="space-y-1.5">
              <span className="text-[10px] uppercase font-black text-primary tracking-widest">Match Result</span>
              <h3 className="text-2xl font-black text-white">
                {gameResult.winner === "draw" 
                  ? "MATCH DRAWN" 
                  : gameResult.winner === "white" 
                  ? `${whitePlayer.username} Wins!` 
                  : `${blackPlayer.username} Wins!`
                }
              </h3>
              <p className="text-xs text-gray-400 capitalize">
                Ended by {gameResult.reason === "draw" ? "mutual agreement" : gameResult.reason}
              </p>
            </div>

            {/* ELO Rating adjustments (Multiplayer only) */}
            {!isVsComputer && !isLocal && gameResult.whiteRatingChange !== undefined && gameResult.blackRatingChange !== undefined && (
              <div className="w-full bg-white/[0.02] border border-white/5 rounded-xl p-4 flex justify-around text-center text-xs font-bold">
                <div>
                  <div className="text-gray-400">{whitePlayer.username}</div>
                  <div className={`mt-1 font-mono ${gameResult.whiteRatingChange >= 0 ? "text-accent" : "text-red-400"}`}>
                    {gameResult.whiteRatingChange >= 0 ? `+${gameResult.whiteRatingChange}` : gameResult.whiteRatingChange} ELO
                  </div>
                </div>
                <div className="border-r border-white/5" />
                <div>
                  <div className="text-gray-400">{blackPlayer.username}</div>
                  <div className={`mt-1 font-mono ${gameResult.blackRatingChange >= 0 ? "text-accent" : "text-red-400"}`}>
                    {gameResult.blackRatingChange >= 0 ? `+${gameResult.blackRatingChange}` : gameResult.blackRatingChange} ELO
                  </div>
                </div>
              </div>
            )}

            {/* Action CTAs */}
            <div className="w-full flex flex-col gap-2">
              <button
                onClick={handleRequestRematch}
                className="w-full py-3 text-xs font-bold rounded-xl neon-btn cursor-pointer"
              >
                Request Rematch
              </button>
              <button
                onClick={() => router.push("/play")}
                className="w-full py-3 text-xs font-bold rounded-xl bg-white/5 border border-white/10 text-gray-300 hover:text-white hover:bg-white/10 transition-all cursor-pointer"
              >
                Back to Lobby
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Overlay: Incoming Draw Offer */}
      {drawOffered && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
          <div className="glass-panel p-6 rounded-2xl max-w-sm w-full border border-purple-500/20 shadow-2xl flex flex-col items-center text-center space-y-4">
            <ShieldAlert className="w-12 h-12 text-primary" />
            <div>
              <h3 className="text-lg font-bold text-white">Draw Offered</h3>
              <p className="text-xs text-gray-400 mt-1">Opponent has proposed a draw. Accept?</p>
            </div>
            <div className="flex gap-3 w-full">
              <button
                onClick={handleAcceptDraw}
                className="flex-1 py-2.5 text-xs font-bold rounded-lg bg-accent text-white hover:bg-accent/80 transition-colors cursor-pointer"
              >
                Accept Draw
              </button>
              <button
                onClick={handleRejectDraw}
                className="flex-1 py-2.5 text-xs font-bold rounded-lg bg-white/5 border border-white/10 text-gray-300 hover:text-white transition-all cursor-pointer"
              >
                Decline
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Overlay: Rematch Requested */}
      {rematchRequested && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-md p-4">
          <div className="glass-panel p-6 rounded-2xl max-w-sm w-full border border-purple-500/20 shadow-2xl flex flex-col items-center text-center space-y-4">
            <RotateCcw className="w-12 h-12 text-primary animate-spin-slow" />
            <div>
              <h3 className="text-lg font-bold text-white">Rematch Requested!</h3>
              <p className="text-xs text-gray-400 mt-1">Your opponent wants a rematch. Accept?</p>
            </div>
            <div className="flex gap-3 w-full">
              <button
                onClick={handleAcceptRematch}
                className="flex-1 py-2.5 text-xs font-bold rounded-lg bg-primary text-white hover:bg-primary/80 transition-colors cursor-pointer"
              >
                Accept Rematch
              </button>
              <button
                onClick={() => setRematchRequested(false)}
                className="flex-1 py-2.5 text-xs font-bold rounded-lg bg-white/5 border border-white/10 text-gray-300 hover:text-white transition-all cursor-pointer"
              >
                Decline
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function GameRoom() {
  return (
    <Suspense fallback={
      <div className="flex-1 w-full flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-gray-400">Loading Chess Arena...</p>
        </div>
      </div>
    }>
      <GameRoomContent />
    </Suspense>
  );
}
