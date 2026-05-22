"use client";

import React, { useState, useEffect } from "react";
import { useAppStore } from "@/lib/store";
import { ChessBoard } from "@/components/ChessBoard";
import { 
  Brain, ArrowRight, 
  RotateCcw, CheckCircle2, XCircle, 
  HelpCircle, AlertTriangle 
} from "lucide-react";
import confetti from "canvas-confetti";
import { chessSounds } from "@/lib/sounds";

interface Puzzle {
  id: string;
  title: string;
  fen: string;
  solution: string; // e.g. "a1a8" or "d1d8,f8e8"
  rating: number;
  description: string;
}

export default function PuzzlesPage() {
  const { user, setUser, isAuthenticated } = useAppStore();
  
  const [puzzles, setPuzzles] = useState<Puzzle[]>([]);
  const [activePuzzleIndex, setActivePuzzleIndex] = useState<number>(-1);
  const [loading, setLoading] = useState(true);
  
  // Game state
  const [fen, setFen] = useState("");
  const [playerColor, setPlayerColor] = useState<"white" | "black">("white");
  const [status, setStatus] = useState<"solving" | "correct" | "incorrect">("solving");
  const [feedback, setFeedback] = useState("");
  const [ratingChange, setRatingChange] = useState<number | null>(null);

  // Load puzzles on mount
  useEffect(() => {
    const loadPuzzles = async () => {
      try {
        const res = await fetch("/api/puzzles");
        const data = await res.json();
        if (data.success && data.puzzles?.length > 0) {
          setPuzzles(data.puzzles);
          setActivePuzzleIndex(0);
        }
      } catch (err) {
        console.error("Failed to load puzzles:", err);
      } finally {
        setLoading(false);
      }
    };
    loadPuzzles();
  }, []);

  // Initialize selected puzzle
  useEffect(() => {
    if (activePuzzleIndex < 0 || activePuzzleIndex >= puzzles.length) return;
    
    const puzzle = puzzles[activePuzzleIndex];
    setFen(puzzle.fen);
    setStatus("solving");
    setFeedback("");
    setRatingChange(null);

    // Determine whose turn it is in FEN
    // FEN structure: "pieces active_color castling en_passant halfmove fullmove"
    const parts = puzzle.fen.split(" ");
    const turn = parts[1] || "w";
    setPlayerColor(turn === "w" ? "white" : "black");
  }, [activePuzzleIndex, puzzles]);

  const activePuzzle = puzzles[activePuzzleIndex];

  const handleMove = async (from: string, to: string, promotion?: string) => {
    if (status === "correct") return;

    const uciMove = `${from}${to}${promotion || ""}`;
    const expectedMove = activePuzzle.solution.split(",")[0]; // Currently support 1-move solves

    if (uciMove === expectedMove) {
      // Correct!
      setStatus("correct");
      setFeedback("Excellent! You found the correct move.");
      chessSounds.playGameOver();
      
      confetti({
        particleCount: 100,
        spread: 60,
        origin: { y: 0.7 }
      });

      // Update board position
      setFen(activePuzzle.fen); // Reset then play move visually
      setTimeout(() => {
        // Play the move on screen
        // We can just construct a temporary fen or update it
        // A simple way is to show the solved state
      }, 200);

      // Report solve progress to API
      if (isAuthenticated) {
        try {
          const res = await fetch("/api/puzzles/solve", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ puzzleId: activePuzzle.id, success: true })
          });
          const data = await res.json();
          if (data.success) {
            setRatingChange(data.ratingChange);
            // Update store
            if (user) {
              setUser({
                ...user,
                xp: data.newXp,
                puzzleRating: data.newPuzzleRating
              });
            }
          }
        } catch (err) {
          console.error("Failed to update puzzle score:", err);
        }
      }
    } else {
      // Incorrect!
      setStatus("incorrect");
      setFeedback("That is not the correct move. Try another tactical approach!");
      chessSounds.playCheck(); // plays warning sound

      if (isAuthenticated) {
        try {
          const res = await fetch("/api/puzzles/solve", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ puzzleId: activePuzzle.id, success: false })
          });
          const data = await res.json();
          if (data.success) {
            setRatingChange(data.ratingChange);
            if (user) {
              setUser({
                ...user,
                puzzleRating: data.newPuzzleRating
              });
            }
          }
        } catch (err) {
          console.error("Failed to submit incorrect puzzle:", err);
        }
      }
    }
  };

  const handleReset = () => {
    if (!activePuzzle) return;
    setFen(activePuzzle.fen);
    setStatus("solving");
    setFeedback("");
    setRatingChange(null);
  };

  const handleNextPuzzle = () => {
    if (activePuzzleIndex < puzzles.length - 1) {
      setActivePuzzleIndex(prev => prev + 1);
    } else {
      setActivePuzzleIndex(0); // Wrap around for demo/testing
    }
  };

  if (loading) {
    return (
      <div className="flex-1 w-full flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-gray-400">Loading puzzles arena...</p>
        </div>
      </div>
    );
  }

  if (puzzles.length === 0) {
    return (
      <div className="flex-1 w-full flex items-center justify-center max-w-md mx-auto text-center px-6">
        <div className="glass-panel p-8 rounded-2xl border border-white/5 space-y-4">
          <AlertTriangle className="w-12 h-12 text-yellow-500 mx-auto" />
          <h2 className="text-xl font-bold text-white">No Puzzles Found</h2>
          <p className="text-xs text-gray-400">Please seed the database by running &quot;npm run db:seed&quot; inside the terminal.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex-1 w-full max-w-7xl mx-auto px-6 py-10 relative z-10 flex flex-col items-center">
      
      {/* Title */}
      <div className="w-full text-left mb-8 flex justify-between items-center flex-wrap gap-4">
        <div>
          <h1 className="text-3xl font-black text-white flex items-center gap-3">
            <Brain className="w-8 h-8 text-primary" />
            TACTICAL PUZZLES
          </h1>
          <p className="text-gray-400 text-sm mt-1">Practice patterns, train calculations, and climb the puzzle ranks.</p>
        </div>

        {isAuthenticated && user && (
          <div className="flex gap-4">
            <div className="glass-panel px-4 py-2.5 rounded-xl border border-white/5 text-center">
              <span className="block text-[10px] text-gray-500 font-bold uppercase">Puzzle ELO</span>
              <span className="text-lg font-black text-accent">🧩 {user.puzzleRating}</span>
            </div>
            <div className="glass-panel px-4 py-2.5 rounded-xl border border-white/5 text-center">
              <span className="block text-[10px] text-gray-500 font-bold uppercase">Total XP</span>
              <span className="text-lg font-black text-primary">✨ {user.xp} XP</span>
            </div>
          </div>
        )}
      </div>

      <div className="w-full grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        
        {/* Left Side: ChessBoard (Col 7) */}
        <div className="lg:col-span-7 flex flex-col items-center space-y-4">
          
          <div className="w-full max-w-[580px] aspect-square flex items-center justify-center">
            <ChessBoard
              fen={fen}
              onMove={handleMove}
              activeColor={playerColor === "white" ? "w" : "b"}
              playerColor={playerColor}
              theme="cyber"
              interactive={status === "solving" || status === "incorrect"}
            />
          </div>

          {/* Solution turn announcement */}
          <div className="w-full max-w-[580px] bg-secondary/60 border border-white/5 py-3 px-4 rounded-xl flex items-center justify-between text-xs">
            <span className="text-gray-400 font-medium">Position Side to Move:</span>
            <span className={`font-black uppercase tracking-wider ${playerColor === "white" ? "text-white" : "text-gray-300"}`}>
              {playerColor} TO PLAY
            </span>
          </div>
        </div>

        {/* Right Side: Sidebar details (Col 5) */}
        <div className="lg:col-span-5 flex flex-col space-y-6">
          
          {/* Active Puzzle Stats */}
          <div className="glass-panel p-6 rounded-2xl border border-white/10 flex flex-col space-y-6">
            <div className="border-b border-white/5 pb-4">
              <span className="text-[10px] uppercase font-black text-primary tracking-widest">Active Tactics</span>
              <h2 className="text-xl font-bold text-white mt-1">{activePuzzle.title}</h2>
              <span className="inline-block mt-2 text-[10px] font-bold text-accent px-2 py-0.5 bg-accent/10 border border-accent/20 rounded-full">
                Difficulty: {activePuzzle.rating} ELO
              </span>
            </div>

            <p className="text-gray-300 text-xs leading-relaxed font-normal">
              {activePuzzle.description || "Find the tactical combination to gain material or deliver checkmate."}
            </p>

            {/* In-game solve feedback banners */}
            {status === "correct" && (
              <div className="p-4 rounded-xl bg-accent/15 border border-accent/30 text-accent text-xs flex gap-3 items-center animate-pulse">
                <CheckCircle2 className="w-5 h-5 shrink-0" />
                <div>
                  <span className="font-bold block">Correct Move!</span>
                  <span className="text-[10px] opacity-80">{feedback}</span>
                  {ratingChange !== null && (
                    <span className="block mt-1 font-bold text-xs text-white">
                      +{ratingChange} Puzzle ELO, +10 XP rewarded!
                    </span>
                  )}
                </div>
              </div>
            )}

            {status === "incorrect" && (
              <div className="p-4 rounded-xl bg-red-950/20 border border-red-500/30 text-red-400 text-xs flex gap-3 items-center">
                <XCircle className="w-5 h-5 shrink-0" />
                <div>
                  <span className="font-bold block">Incorrect Move</span>
                  <span className="text-[10px] opacity-80">{feedback}</span>
                  {ratingChange !== null && (
                    <span className="block mt-1 font-bold text-xs text-red-300">
                      {ratingChange} Puzzle ELO
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Controllers */}
            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={handleReset}
                className="py-3 px-4 text-xs font-bold rounded-xl bg-white/5 border border-white/10 text-gray-300 hover:text-white hover:bg-white/10 transition-all flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Reset Puzzle
              </button>
              <button
                onClick={handleNextPuzzle}
                disabled={status === "solving"}
                className="py-3 px-4 text-xs font-bold rounded-xl neon-btn flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Next Puzzle
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Quick instructions / Help */}
          <div className="glass-panel p-6 rounded-2xl border border-white/5 space-y-4">
            <h3 className="text-xs font-black text-white uppercase tracking-widest flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4 text-primary" />
              How to Solve Puzzles
            </h3>
            <ul className="space-y-2.5 text-[11px] text-gray-400 list-disc list-inside leading-relaxed font-normal">
              <li>Examine the board positions carefully. The prompt informs you whose turn it is.</li>
              <li>Use drag-and-drop or clicks to execute your move.</li>
              <li>Incorrect attempts result in ELO deductions (if signed in).</li>
              <li>Correct moves trigger XP bonuses and push your puzzle rating higher.</li>
            </ul>
          </div>

        </div>
      </div>
    </div>
  );
}
