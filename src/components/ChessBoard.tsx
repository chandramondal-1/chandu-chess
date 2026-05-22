"use client";

import React, { useState, useEffect } from "react";
import { Chess, Square, Move } from "chess.js";
import { ChessPiece } from "./ChessPieces";
import { chessSounds } from "../lib/sounds";

interface ChessBoardProps {
  fen: string;
  onMove: (from: string, to: string, promotion?: string) => void;
  activeColor: "w" | "b";
  playerColor: "white" | "black";
  theme: "classic" | "neo" | "cyber" | "glass";
  interactive?: boolean;
  lastMove?: { from: string; to: string } | null;
  isKingInCheck?: boolean;
  isLocal?: boolean;
  moveEvaluations?: Record<
    string,
    "blunder" | "mistake" | "inaccuracy" | "good" | "excellent" | "best" | "brilliant" | "book" | "great"
  >;
}

export const ChessBoard: React.FC<ChessBoardProps> = ({
  fen,
  onMove,
  activeColor,
  playerColor,
  theme = "classic",
  interactive = true,
  lastMove = null,
  isKingInCheck = false,
  isLocal = false,
  moveEvaluations = {},
}) => {
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [legalMoves, setLegalMoves] = useState<string[]>([]);
  const [premove, setPremove] = useState<{ from: string; to: string } | null>(null);
  
  // Local instance for calculating legal moves and validating check states
  const [localChess, setLocalChess] = useState<Chess>(() => {
    try {
      return new Chess(fen || undefined);
    } catch {
      return new Chess();
    }
  });

  // Sync local chess with external FEN updates
  useEffect(() => {
    try {
      const newChess = new Chess(fen);
      setLocalChess(newChess);
      setSelectedSquare(null);
      setLegalMoves([]);

      // Play appropriate sound effect based on FEN change
      if (newChess.history().length > 0) {
        const hist = newChess.history({ verbose: true });
        const lastExecutedMove = hist[hist.length - 1];
        
        if (newChess.isCheckmate() || newChess.isGameOver()) {
          chessSounds.playGameOver();
        } else if (newChess.inCheck()) {
          chessSounds.playCheck();
        } else if (lastExecutedMove && lastExecutedMove.captured) {
          chessSounds.playCapture();
        } else {
          chessSounds.playMove();
        }
      }
    } catch {
      console.error("Invalid FEN passed to board:", fen);
    }
  }, [fen]);

  const isMyTurn = isLocal ? true : activeColor === playerColor.charAt(0);
  const allowedColor = isLocal ? activeColor : playerColor.charAt(0);

  // Trigger queued premove if turn transitions to the player
  useEffect(() => {
    if (isMyTurn && premove) {
      // Validate if premove is still legal in the current position
      try {
        const tempChess = new Chess(fen);
        const moveAttempt = tempChess.move({
          from: premove.from,
          to: premove.to,
          promotion: "q", // Default promotion to Queen for premoves
        });
        
        if (moveAttempt) {
          // Execute premove
          onMove(premove.from, premove.to, "q");
        }
      } catch {
        // Premove became illegal, silently discard
      }
      setPremove(null);
    }
  }, [isMyTurn, fen, premove, onMove]);

  // Determine ranks & files rendering order (flipped for Black player)
  const ranks = playerColor === "white"
    ? ["8", "7", "6", "5", "4", "3", "2", "1"]
    : ["1", "2", "3", "4", "5", "6", "7", "8"];

  const files = playerColor === "white"
    ? ["a", "b", "c", "d", "e", "f", "g", "h"]
    : ["h", "g", "f", "e", "d", "c", "b", "a"];

  // Fetch piece at a specific square from local chess engine
  const getPieceAt = (squareName: string) => {
    const squareData = localChess.get(squareName as Square);
    return squareData ? { type: squareData.type, color: squareData.color } : null;
  };

  // Check if a move requires a pawn promotion
  const checkIsPromotion = (from: string, to: string) => {
    const piece = getPieceAt(from);
    if (!piece || piece.type !== "p") return false;
    
    const targetRank = to.charAt(1);
    return (piece.color === "w" && targetRank === "8") || (piece.color === "b" && targetRank === "1");
  };

  const handleSquareClick = (square: string) => {
    if (!interactive) return;

    const piece = getPieceAt(square);

    // 1. If it's my turn, process normal chess moves
    if (isMyTurn) {
      // Clear premove states
      setPremove(null);

      // If clicking a square which is one of the highlighted legal targets
      if (legalMoves.includes(square) && selectedSquare) {
        const isPromotion = checkIsPromotion(selectedSquare, square);
        onMove(selectedSquare, square, isPromotion ? "q" : undefined);
        setSelectedSquare(null);
        setLegalMoves([]);
        return;
      }

      // If clicking my own piece, select it and show legal moves
      if (piece && piece.color === allowedColor) {
        setSelectedSquare(square);
        const moves = localChess.moves({ square: square as Square, verbose: true }) as Move[];
        setLegalMoves(moves.map((m) => m.to));
      } else {
        // Clicking empty square or enemy piece (not in legal moves) resets selection
        setSelectedSquare(null);
        setLegalMoves([]);
      }
    } 
    // 2. If it's NOT my turn, allow queueing a premove
    else {
      if (selectedSquare) {
        if (selectedSquare === square) {
          // Cancel premove queue selection
          setSelectedSquare(null);
          setPremove(null);
        } else {
          // Queue premove
          setPremove({ from: selectedSquare, to: square });
          setSelectedSquare(null);
        }
      } else {
        // Select piece to start a premove
        if (piece && piece.color === allowedColor) {
          setSelectedSquare(square);
        }
      }
    }
  };

  // Drag and Drop implementation
  const handleDragStart = (e: React.DragEvent, square: string) => {
    if (!interactive) return;
    
    const piece = getPieceAt(square);
    // Only allow dragging own pieces
    if (piece && piece.color === allowedColor) {
      e.dataTransfer.setData("text/plain", square);
      setSelectedSquare(square);
      
      if (isMyTurn) {
        const moves = localChess.moves({ square: square as Square, verbose: true }) as Move[];
        setLegalMoves(moves.map((m) => m.to));
      }
    }
  };

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
  };

  const handleDrop = (e: React.DragEvent, targetSquare: string) => {
    e.preventDefault();
    if (!interactive) return;

    const fromSquare = e.dataTransfer.getData("text/plain");
    if (!fromSquare || fromSquare === targetSquare) return;

    if (isMyTurn) {
      if (legalMoves.includes(targetSquare)) {
        const isPromotion = checkIsPromotion(fromSquare, targetSquare);
        onMove(fromSquare, targetSquare, isPromotion ? "q" : undefined);
      }
      setSelectedSquare(null);
      setLegalMoves([]);
    } else {
      // Store premove
      const piece = getPieceAt(fromSquare);
      if (piece && piece.color === allowedColor) {
        setPremove({ from: fromSquare, to: targetSquare });
      }
      setSelectedSquare(null);
    }
  };

  // Get square visual styles based on current states & selected theme
  const getSquareClass = (square: string, isDark: boolean) => {
    let base = "relative aspect-square flex items-center justify-center select-none cursor-pointer transition-all duration-150 ";

    // Base Theme Colors
    if (theme === "classic") {
      base += isDark ? "bg-[#769656] text-[#eeeed2]" : "bg-[#eeeed2] text-[#769656]";
    } else if (theme === "neo") {
      base += isDark ? "bg-[#4b7399] text-[#eae9d2]" : "bg-[#eae9d2] text-[#4b7399]";
    } else if (theme === "cyber") {
      base += isDark 
        ? "bg-[#0b0f19]/80 border-[0.5px] border-purple-950/40 text-purple-400" 
        : "bg-[#161f38]/80 border-[0.5px] border-purple-950/40 text-purple-300";
    } else if (theme === "glass") {
      base += isDark 
        ? "bg-white/[0.02] border border-white/[0.03] text-white/30" 
        : "bg-white/[0.07] border border-white/[0.03] text-white/40";
    }

    // Last Move Highlight
    if (lastMove && (lastMove.from === square || lastMove.to === square)) {
      base += theme === "cyber" 
        ? " ring-2 ring-purple-500/50 bg-purple-900/20" 
        : " ring-2 ring-yellow-400/50 bg-yellow-200/20";
    }

    // Selected Square Highlight
    if (selectedSquare === square) {
      base += " ring-4 ring-primary/80 bg-primary/10";
    }

    // Premove Highlight
    if (premove && (premove.from === square || premove.to === square)) {
      base += " ring-4 ring-red-500/80 bg-red-950/20";
    }

    // King in Check Red Glow Highlight
    if (isKingInCheck) {
      const piece = getPieceAt(square);
      if (piece && piece.type === "k" && piece.color === activeColor) {
        base += " bg-red-600/40 animate-pulse ring-4 ring-red-600 shadow-[0_0_20px_rgba(239,68,68,0.7)]";
      }
    }

    return base;
  };

  const renderEvaluationBadge = (square: string) => {
    if (!moveEvaluations || !moveEvaluations[square]) return null;
    const type = moveEvaluations[square];

    let badgeClass = "absolute top-0.5 right-0.5 sm:top-1 sm:right-1 z-30 flex items-center justify-center w-4 h-4 sm:w-5 sm:h-5 rounded-full select-none shadow-[0_2px_4px_rgba(0,0,0,0.3)] font-black text-white transition-all transform hover:scale-110 ";
    let content: React.ReactNode = "";

    switch (type) {
      case "blunder":
        badgeClass += "bg-[#fa412d] border border-white/20 text-[8px] sm:text-[10px]";
        content = "??";
        break;
      case "mistake":
        badgeClass += "bg-[#e58f2a] border border-white/20 text-[9px] sm:text-[11px]";
        content = "?";
        break;
      case "inaccuracy":
        badgeClass += "bg-[#f5c518] text-[#1c1b18] border border-black/10 text-[8px] sm:text-[10px]";
        content = "?!";
        break;
      case "good":
        badgeClass += "bg-[#5c8bb0] border border-white/10 text-[8px] sm:text-[10px]";
        content = "✓";
        break;
      case "excellent":
        badgeClass += "bg-[#81b64c] border border-white/10 text-[8px] sm:text-[10px]";
        content = "✓";
        break;
      case "best":
        badgeClass += "bg-[#00b894] border border-white/20 text-[8px] sm:text-[10px] ring-1 ring-[#00b894]/50";
        content = "✓";
        break;
      case "brilliant":
        badgeClass += "bg-[#12b6b6] border border-white/20 text-[8px] sm:text-[10px] shadow-[0_0_8px_rgba(18,182,182,0.8)] animate-pulse";
        content = "!!";
        break;
      case "great":
        badgeClass += "bg-[#2472b4] border border-white/20 text-[8px] sm:text-[10px]";
        content = "★";
        break;
      case "book":
        badgeClass += "bg-[#a05a2c] border border-white/15 text-[8px] sm:text-[10px]";
        content = (
          <svg className="w-2.5 h-2.5 sm:w-3.5 sm:h-3.5 text-white" fill="currentColor" viewBox="0 0 24 24">
            <path d="M21 4H3c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h18c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm-9 14H3V6h9v12zm9 0h-9V6h9v12z" />
          </svg>
        );
        break;
      default:
        return null;
    }

    const tooltipLabel = type.charAt(0).toUpperCase() + type.slice(1) + " move";

    return (
      <div 
        className={badgeClass} 
        title={tooltipLabel}
      >
        {content}
      </div>
    );
  };

  return (
    <div className={`relative w-full aspect-square max-w-[620px] rounded-xl overflow-hidden glass-panel border border-white/10 ${
      theme === "cyber" ? "shadow-[0_0_30px_rgba(124,58,237,0.15)] neon-border" : "shadow-2xl"
    }`}>
      {/* 8x8 Grid */}
      <div className="grid grid-cols-8 grid-rows-8 w-full h-full">
        {ranks.map((rank, rIdx) =>
          files.map((file, fIdx) => {
            const squareName = `${file}${rank}`;
            const isDark = (rIdx + fIdx) % 2 !== 0;
            const piece = getPieceAt(squareName);
            const isLegalTarget = legalMoves.includes(squareName);

            return (
              <div
                key={squareName}
                className={getSquareClass(squareName, isDark)}
                onClick={() => handleSquareClick(squareName)}
                onDragOver={handleDragOver}
                onDrop={(e) => handleDrop(e, squareName)}
              >
                {/* Board Piece Render */}
                {piece && (
                  <div
                    className="w-[85%] h-[85%] z-10 flex items-center justify-center"
                    draggable={interactive && piece.color === allowedColor}
                    onDragStart={(e) => handleDragStart(e, squareName)}
                  >
                    <ChessPiece type={piece.type} color={piece.color} theme={theme} />
                  </div>
                )}

                {/* Visual Move Evaluation Badges */}
                {renderEvaluationBadge(squareName)}

                {/* Legal Move Indicators */}
                {isLegalTarget && (
                  <div className="absolute inset-0 flex items-center justify-center z-20 pointer-events-none">
                    {piece ? (
                      // Capture Indicator: thick circular border around target piece
                      <div className="w-[80%] h-[80%] rounded-full border-4 border-accent/70 animate-ping" />
                    ) : (
                      // Move Indicator: solid dot in empty square
                      <div className="w-[28%] h-[28%] rounded-full bg-accent/80 shadow-[0_0_8px_rgba(34,197,94,0.6)]" />
                    )}
                  </div>
                )}

                {/* Rank labels on left side squares */}
                {fIdx === 0 && (
                  <span className="absolute top-1 left-1.5 text-[10px] font-bold opacity-60 z-0">
                    {rank}
                  </span>
                )}

                {/* File labels on bottom row squares */}
                {rIdx === 7 && (
                  <span className="absolute bottom-1 right-1.5 text-[10px] font-bold opacity-60 z-0">
                    {file}
                  </span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
export default ChessBoard;
