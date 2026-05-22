"use client";

import React, { useState, useEffect, useRef } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Chess } from "chess.js";
import { ChessBoard } from "@/components/ChessBoard";
import { Sword, Brain, Trophy, Shield, Cpu, Sparkles, Clock, Flame, X } from "lucide-react";
import { useAppStore } from "@/lib/store";
import { AuthModal } from "@/components/AuthModal";
import { getSocket } from "@/lib/socket";
import { Socket } from "socket.io-client";

const Github = ({ className }: { className?: string }) => (
  <svg
    role="img"
    viewBox="0 0 24 24"
    className={className}
    fill="currentColor"
  >
    <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12"/>
  </svg>
);

interface LeaderboardPlayer {
  id: string;
  username: string;
  avatar: string;
  blitzRating: number;
  bulletRating: number;
  rapidRating: number;
  xp: number;
  wins: number;
  losses: number;
  draws: number;
}

export default function Home() {
  const router = useRouter();
  const { user, isAuthenticated, setSocket } = useAppStore();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [leaderboard, setLeaderboard] = useState<LeaderboardPlayer[]>([]);
  const [stats, setStats] = useState({ totalUsers: 0, totalGames: 0, activePlayersCount: 0 });
  const [demoFen, setDemoFen] = useState("rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1");
  const [demoChess] = useState(new Chess());

  // Real-time server stats & queueing
  const [realTimeStats, setRealTimeStats] = useState({ onlinePlayers: 0, activeGames: 0, totalInQueue: 0 });
  const [isQueueing, setIsQueueing] = useState(false);
  const [queueTime, setQueueTime] = useState(0);
  const [selectedTimeControl, setSelectedTimeControl] = useState({ name: "Blitz 3+2", value: "3+2", type: "blitz" });

  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const socketRef = useRef<Socket | null>(null);

  // Autoplay game for the demo board
  useEffect(() => {
    const interval = setInterval(() => {
      if (demoChess.isGameOver()) {
        demoChess.reset();
        setDemoFen(demoChess.fen());
        return;
      }
      
      const moves = demoChess.moves();
      if (moves.length > 0) {
        const randomMove = moves[Math.floor(Math.random() * moves.length)];
        demoChess.move(randomMove);
        setDemoFen(demoChess.fen());
      }
    }, 1800);

    return () => clearInterval(interval);
  }, [demoChess]);

  // Fetch stats & leaderboard
  useEffect(() => {
    const fetchData = async () => {
      try {
        const res = await fetch("/api/leaderboard");
        const data = await res.json();
        if (data.success) {
          setLeaderboard(data.leaderboard || []);
          setStats(data.stats);
        }
      } catch (err) {
        console.error("Error loading stats:", err);
      }
    };
    fetchData();
  }, []);

  // Connect to websocket for real-time server stats
  useEffect(() => {
    const socket = getSocket();
    if (!socket.connected) {
      socket.connect();
    }
    
    socket.emit("getServerStats");

    socket.on("serverStats", (data: { onlinePlayers: number; activeGames: number; totalInQueue: number }) => {
      setRealTimeStats(data);
    });

    return () => {
      socket.off("serverStats");
    };
  }, []);

  // Queue timer
  useEffect(() => {
    if (isQueueing) {
      setQueueTime(0);
      timerRef.current = setInterval(() => {
        setQueueTime(prev => prev + 1);
      }, 1000);
    } else {
      if (timerRef.current) clearInterval(timerRef.current);
      setQueueTime(0);
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isQueueing]);

  // Clean up socket queue on unmount
  useEffect(() => {
    return () => {
      if (socketRef.current && isQueueing) {
        socketRef.current.emit("leaveQueue", { timeControl: selectedTimeControl.value });
      }
    };
  }, [isQueueing, selectedTimeControl]);

  const handleStartMatchmaking = (tcValue: string, tcType: string, tcName: string) => {
    if (!isAuthenticated) {
      setAuthMode("signup");
      setAuthModalOpen(true);
      return;
    }

    if (!user) return;

    setSelectedTimeControl({ name: tcName, value: tcValue, type: tcType });

    try {
      const socket = getSocket();
      socketRef.current = socket;
      setSocket(socket);

      if (!socket.connected) {
        socket.connect();
      }

      let rating = user.blitzRating;
      if (tcType === "bullet") rating = user.bulletRating;
      if (tcType === "rapid") rating = user.rapidRating;

      socket.off("matchFound");
      socket.off("queueJoined");
      socket.off("error");

      socket.on("queueJoined", () => {
        setIsQueueing(true);
      });

      socket.on("matchFound", ({ gameId }) => {
        setIsQueueing(false);
        socket.off("matchFound");
        socket.off("queueJoined");
        socket.off("error");
        router.push(`/game/${gameId}`);
      });

      socket.on("error", (data: { message?: string }) => {
        alert(data.message || "Matchmaking error occurred");
        setIsQueueing(false);
      });

      socket.emit("joinQueue", {
        userId: user.id,
        username: user.username,
        rating,
        timeControl: tcValue
      });
    } catch (err) {
      console.error("Matchmaking socket connection failed:", err);
    }
  };

  const handleCancelMatchmaking = () => {
    if (socketRef.current) {
      socketRef.current.emit("leaveQueue", { timeControl: selectedTimeControl.value });
    }
    setIsQueueing(false);
  };

  const triggerAuth = (mode: "login" | "signup") => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  return (
    <div className="relative min-h-[calc(100vh-73px)] w-full flex flex-col justify-between overflow-hidden">
      {/* Background Decorative Glows */}
      <div className="absolute -top-40 right-10 w-96 h-96 bg-primary/20 rounded-full blur-3xl pointer-events-none z-0" />
      <div className="absolute top-1/2 left-[-10%] w-96 h-96 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none z-0" />

      {/* Hero Section */}
      <div className="max-w-7xl mx-auto w-full px-6 py-12 md:py-20 grid grid-cols-1 lg:grid-cols-12 gap-12 items-center relative z-10">
        
        {/* Left Content */}
        <div className="lg:col-span-7 flex flex-col text-left space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs font-bold text-primary w-fit animate-pulse">
            <Sparkles className="w-3.5 h-3.5" />
            <span>THE NEXT GENERATION MULTIPLAYER ARENA</span>
          </div>

          <h1 className="text-4xl md:text-6xl font-black tracking-tight leading-none text-white">
            CHESS REDEFINED. <br />
            <span className="bg-gradient-to-r from-primary via-indigo-400 to-purple-500 bg-clip-text text-transparent neon-text-glow">
              KNIGHTX ARENA
            </span>
          </h1>

          <p className="text-gray-300 text-sm md:text-lg max-w-xl font-normal leading-relaxed">
            Experience real-time competitive chess featuring a high-fidelity glassmorphic board, instant matchmaking, Stockfish evaluations, and tactical puzzles in a premium dark-mode space aesthetic.
          </p>

          {/* Quick Platform Stats */}
          <div className="grid grid-cols-3 gap-4 pt-4 max-w-lg">
            <div className="glass-panel p-4 rounded-xl flex flex-col items-center justify-center text-center">
              <span className="text-xl md:text-2xl font-black text-white">
                {realTimeStats.onlinePlayers || stats.activePlayersCount || 42}
              </span>
              <span className="text-[10px] uppercase font-bold text-gray-400 flex items-center gap-1 mt-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-ping" /> Online
              </span>
            </div>
            <div className="glass-panel p-4 rounded-xl flex flex-col items-center justify-center text-center">
              <span className="text-xl md:text-2xl font-black text-white">
                {realTimeStats.activeGames || Math.max(1, Math.floor(stats.totalGames / 10)) || 12}
              </span>
              <span className="text-[10px] uppercase font-bold text-gray-400 flex items-center gap-1 mt-1">
                <span className="w-1.5 h-1.5 rounded-full bg-accent animate-pulse" /> Live Battles
              </span>
            </div>
            <div className="glass-panel p-4 rounded-xl flex flex-col items-center justify-center text-center">
              <span className="text-xl md:text-2xl font-black text-white">{stats.totalUsers || 10}</span>
              <span className="text-[10px] uppercase font-bold text-gray-400 mt-1">Registered</span>
            </div>
          </div>

          {/* CTAs */}
          <div className="flex flex-wrap gap-4 pt-4">
            {isAuthenticated ? (
              <Link href="/play" className="px-8 py-4 font-bold rounded-xl neon-btn flex items-center gap-2">
                <Sword className="w-5 h-5" />
                Play Now
              </Link>
            ) : (
              <>
                <button
                  onClick={() => triggerAuth("signup")}
                  className="px-8 py-4 font-bold rounded-xl neon-btn flex items-center gap-2 cursor-pointer"
                >
                  <Sword className="w-5 h-5" />
                  Claim ELO & Play
                </button>
                <button
                  onClick={() => triggerAuth("login")}
                  className="px-8 py-4 font-bold rounded-xl bg-white/5 border border-white/10 text-white hover:bg-white/10 transition-all cursor-pointer"
                >
                  Sign In
                </button>
              </>
            )}
            <Link href="/puzzles" className="px-6 py-4 font-bold text-gray-300 hover:text-white rounded-xl hover:bg-white/5 flex items-center gap-2 transition-all">
              <Brain className="w-5 h-5 text-purple-400" />
              Solve Tactics
            </Link>
          </div>
        </div>

        {/* Right Autoplay Board Demo */}
        <div className="lg:col-span-5 flex justify-center w-full relative">
          {/* Neon Glow Circle Behind Board */}
          <div className="absolute inset-0 bg-primary/20 rounded-full blur-[80px] pointer-events-none scale-75" />
          
          <div className="w-full max-w-[420px] lg:max-w-none relative aspect-square flex items-center justify-center animate-float">
            <ChessBoard
              fen={demoFen}
              onMove={() => {}}
              activeColor={demoChess.turn()}
              playerColor="white"
              theme="cyber"
              interactive={false}
            />
            {/* Live Autoplay Indicator */}
            <div className="absolute bottom-4 right-4 bg-black/80 backdrop-blur border border-white/10 px-3 py-1.5 rounded-lg flex items-center gap-2 z-30">
              <span className="w-2 h-2 rounded-full bg-primary animate-ping" />
              <span className="text-[10px] font-bold text-gray-300">DEMO MATCH AUTOPLAYING</span>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Play Matchmaking Panel */}
      <div className="max-w-7xl mx-auto w-full px-6 py-8 relative z-10">
        <div className="glass-panel p-6 md:p-8 rounded-2xl border border-white/10 shadow-[0_0_50px_rgba(124,58,237,0.05)] bg-black/45">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-center border-b border-white/5 pb-6 mb-6 gap-4">
            <div>
              <span className="text-[10px] uppercase tracking-widest font-black text-primary flex items-center gap-1.5">
                <span className="w-2 h-2 rounded-full bg-accent animate-ping" /> Real-Time Matchmaking
              </span>
              <h2 className="text-2xl font-black text-white mt-1">Jump Into The Arena</h2>
              <p className="text-gray-400 text-xs mt-1">Join players in queue instantly. Rated matchmaking is fully automatic.</p>
            </div>
            
            {/* Live Server Stats Badge */}
            <div className="flex flex-wrap gap-3 text-xs">
              <div className="px-3 py-1.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 font-bold flex items-center gap-2">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                {realTimeStats.onlinePlayers || stats.activePlayersCount || 42} Online
              </div>
              <div className="px-3 py-1.5 rounded-lg bg-primary/10 border border-primary/20 text-primary font-bold flex items-center gap-2">
                <Sword className="w-3.5 h-3.5" />
                {realTimeStats.activeGames || Math.max(1, Math.floor(stats.totalGames / 10)) || 12} Active Battles
              </div>
              {realTimeStats.totalInQueue > 0 && (
                <div className="px-3 py-1.5 rounded-lg bg-orange-500/10 border border-orange-500/20 text-orange-400 font-bold flex items-center gap-2 animate-pulse">
                  <span className="w-1.5 h-1.5 rounded-full bg-orange-500 animate-ping" />
                  {realTimeStats.totalInQueue} Queueing
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <button
              onClick={() => handleStartMatchmaking("1+0", "bullet", "Bullet 1m")}
              className="glass-panel p-5 rounded-xl hover:border-primary/40 hover:bg-white/[0.02] flex flex-col items-start text-left cursor-pointer transition-all border border-white/5 relative overflow-hidden group"
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-xl translate-x-8 -translate-y-8 group-hover:bg-primary/10 transition-all" />
              <div className="w-9 h-9 rounded-lg bg-orange-500/10 flex items-center justify-center border border-orange-500/20 mb-3 text-orange-400">
                <Flame className="w-4 h-4 fill-orange-400/20" />
              </div>
              <span className="text-sm font-bold text-white mb-0.5">Bullet Arena</span>
              <span className="text-[10px] text-gray-400 mb-4">1 minute, no increment. Speed counts.</span>
              <span className="text-[10px] font-bold text-primary group-hover:translate-x-1 transition-transform flex items-center gap-1 mt-auto">
                Join Queue &rarr;
              </span>
            </button>

            <button
              onClick={() => handleStartMatchmaking("3+2", "blitz", "Blitz 3+2")}
              className="glass-panel p-5 rounded-xl hover:border-primary/40 hover:bg-white/[0.02] flex flex-col items-start text-left cursor-pointer transition-all border border-white/5 relative overflow-hidden group"
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-xl translate-x-8 -translate-y-8 group-hover:bg-primary/10 transition-all" />
              <div className="w-9 h-9 rounded-lg bg-primary/10 flex items-center justify-center border border-primary/20 mb-3 text-primary">
                <Clock className="w-4 h-4" />
              </div>
              <span className="text-sm font-bold text-white mb-0.5">Standard Blitz</span>
              <span className="text-[10px] text-gray-400 mb-4">3 minutes + 2s increment. Perfect balance.</span>
              <span className="text-[10px] font-bold text-primary group-hover:translate-x-1 transition-transform flex items-center gap-1 mt-auto">
                Join Queue &rarr;
              </span>
            </button>

            <button
              onClick={() => handleStartMatchmaking("10+0", "rapid", "Rapid 10m")}
              className="glass-panel p-5 rounded-xl hover:border-primary/40 hover:bg-white/[0.02] flex flex-col items-start text-left cursor-pointer transition-all border border-white/5 relative overflow-hidden group"
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-xl translate-x-8 -translate-y-8 group-hover:bg-primary/10 transition-all" />
              <div className="w-9 h-9 rounded-lg bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 mb-3 text-indigo-400">
                <Clock className="w-4 h-4" />
              </div>
              <span className="text-sm font-bold text-white mb-0.5">Rapid Battle</span>
              <span className="text-[10px] text-gray-400 mb-4">10 minutes, no increment. Deep strategy.</span>
              <span className="text-[10px] font-bold text-primary group-hover:translate-x-1 transition-transform flex items-center gap-1 mt-auto">
                Join Queue &rarr;
              </span>
            </button>

            <button
              onClick={() => handleStartMatchmaking("15+10", "rapid", "Rapid 15+10")}
              className="glass-panel p-5 rounded-xl hover:border-primary/40 hover:bg-white/[0.02] flex flex-col items-start text-left cursor-pointer transition-all border border-white/5 relative overflow-hidden group"
            >
              <div className="absolute top-0 right-0 w-24 h-24 bg-primary/5 rounded-full blur-xl translate-x-8 -translate-y-8 group-hover:bg-primary/10 transition-all" />
              <div className="w-9 h-9 rounded-lg bg-indigo-500/10 flex items-center justify-center border border-indigo-500/20 mb-3 text-indigo-400">
                <Clock className="w-4 h-4" />
              </div>
              <span className="text-sm font-bold text-white mb-0.5">Rapid 15+10</span>
              <span className="text-[10px] text-gray-400 mb-4">15 minutes + 10s increment. Classical flow.</span>
              <span className="text-[10px] font-bold text-primary group-hover:translate-x-1 transition-transform flex items-center gap-1 mt-auto">
                Join Queue &rarr;
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Feature Grid Section */}
      <div className="max-w-7xl mx-auto w-full px-6 py-12 border-t border-white/5 bg-secondary/20 relative z-10">
        <h2 className="text-2xl md:text-3xl font-black text-center text-white mb-10">
          DESIGNED FOR THE <span className="text-primary">COMPETITIVE MIND</span>
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-6">
          <div className="glass-panel p-6 rounded-xl hover:border-primary/40 transition-all flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/30 mb-4">
                <Sword className="w-6 h-6 text-primary" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Real-Time Multiplayer</h3>
              <p className="text-gray-400 text-xs leading-relaxed">
                Match with opponents globally in fast-paced Blitz, Bullet, or Rapid games. Inspired by the open-source architectures of {" "}
                <a href="https://github.com/lichess-org/lila" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline font-bold transition-all">
                  Lichess Lila
                </a>.
              </p>
            </div>
          </div>

          <div className="glass-panel p-6 rounded-xl hover:border-primary/40 transition-all flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-purple-500/20 flex items-center justify-center border border-purple-500/30 mb-4">
                <Cpu className="w-6 h-6 text-purple-400" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Stockfish Engine</h3>
              <p className="text-gray-400 text-xs leading-relaxed">
                Real-time computer evaluation and engine line calculation. Powered by the world&apos;s strongest open-source {" "}
                <a href="https://github.com/official-stockfish/Stockfish" target="_blank" rel="noopener noreferrer" className="text-purple-400 hover:underline font-bold transition-all">
                  Stockfish Engine
                </a>.
              </p>
            </div>
          </div>

          <div className="glass-panel p-6 rounded-xl hover:border-primary/40 transition-all flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-accent/20 flex items-center justify-center border border-accent/30 mb-4">
                <Brain className="w-6 h-6 text-accent" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Tactical Puzzles</h3>
              <p className="text-gray-400 text-xs leading-relaxed">
                Sharpen your tactical vision with hand-crafted chess puzzles. Rules and states verified via {" "}
                <a href="https://github.com/jhlywa/chess.js" target="_blank" rel="noopener noreferrer" className="text-accent hover:underline font-bold transition-all">
                  chess.js Validator
                </a>.
              </p>
            </div>
          </div>

          <div className="glass-panel p-6 rounded-xl hover:border-primary/40 transition-all flex flex-col justify-between">
            <div>
              <div className="w-12 h-12 rounded-xl bg-indigo-500/20 flex items-center justify-center border border-indigo-500/30 mb-4">
                <Shield className="w-6 h-6 text-indigo-400" />
              </div>
              <h3 className="text-lg font-bold text-white mb-2">Anti-Cheat System</h3>
              <p className="text-gray-400 text-xs leading-relaxed">
                Fair play and sportsmanship guaranteed. All matches are fully validated on the server to prevent malicious inputs.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Leaderboard Section */}
      <div className="max-w-4xl mx-auto w-full px-6 py-12 relative z-10 mb-12">
        <div className="glass-panel rounded-2xl overflow-hidden border border-white/10 shadow-[0_0_40px_rgba(124,58,237,0.1)]">
          <div className="p-6 bg-gradient-to-r from-primary/20 via-purple-950/10 to-transparent border-b border-white/5 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Trophy className="w-6 h-6 text-yellow-400" />
              <h2 className="text-xl font-bold text-white">Top Grandmasters</h2>
            </div>
            <span className="text-xs font-bold text-primary uppercase tracking-wider">Live ELO Leaderboard</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/5 text-gray-400 text-[10px] font-bold uppercase tracking-wider">
                  <th className="px-6 py-4 text-center w-16">Rank</th>
                  <th className="px-6 py-4">Player</th>
                  <th className="px-6 py-4 text-right">Blitz ELO</th>
                  <th className="px-6 py-4 text-right">Bullet ELO</th>
                  <th className="px-6 py-4 text-right">XP</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {leaderboard.length > 0 ? (
                  leaderboard.map((player, index) => (
                    <tr key={player.id} className="hover:bg-white/[0.02] transition-colors text-sm">
                      <td className="px-6 py-4 text-center font-black text-gray-300">
                        {index === 0 ? "🥇" : index === 1 ? "🥈" : index === 2 ? "🥉" : index + 1}
                      </td>
                      <td className="px-6 py-4 font-semibold text-white flex items-center gap-3">
                        <div className="w-7 h-7 rounded bg-primary/20 flex items-center justify-center text-primary text-xs uppercase font-bold border border-primary/20">
                          {player.username.charAt(0)}
                        </div>
                        {player.username}
                      </td>
                      <td className="px-6 py-4 text-right font-mono font-bold text-accent">
                        {player.blitzRating}
                      </td>
                      <td className="px-6 py-4 text-right font-mono font-bold text-indigo-300">
                        {player.bulletRating}
                      </td>
                      <td className="px-6 py-4 text-right font-mono text-gray-400">
                        {player.xp}
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-gray-500 text-xs">
                      No active entries. Join and play a match to top the leaderboards!
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </div>

      {/* Footer */}
      <footer className="w-full border-t border-white/5 bg-black/40 backdrop-blur-md relative z-10 py-12">
        <div className="max-w-7xl mx-auto px-6 grid grid-cols-1 md:grid-cols-12 gap-8 items-start text-left">
          {/* Brand Col */}
          <div className="md:col-span-5 space-y-4">
            <h3 className="text-lg font-black tracking-wider text-white bg-gradient-to-r from-primary to-indigo-400 bg-clip-text text-transparent">
              KNIGHTX CHESS ARENA
            </h3>
            <p className="text-gray-400 text-xs leading-relaxed max-w-sm">
              KnightX is a world-class real-time competitive chess ecosystem. Experience fluid moves, local computer analysis, tactical puzzle solving, and lightning-fast matchmaking with players around the globe.
            </p>
            <div className="text-[10px] text-gray-500">
              &copy; {new Date().getFullYear()} KnightX. All rights reserved. Designed for Grandmasters.
            </div>
          </div>

          {/* Spacer */}
          <div className="hidden md:block md:col-span-1" />

          {/* Quick Links */}
          <div className="md:col-span-2 space-y-3">
            <h4 className="text-xs font-black text-white uppercase tracking-widest">Platform</h4>
            <ul className="space-y-2 text-xs">
              <li>
                <Link href="/play" className="text-gray-400 hover:text-white transition-colors">Lobby</Link>
              </li>
              <li>
                <Link href="/puzzles" className="text-gray-400 hover:text-white transition-colors">Tactics & Puzzles</Link>
              </li>
              <li>
                <Link href="/profile" className="text-gray-400 hover:text-white transition-colors">My Profile</Link>
              </li>
            </ul>
          </div>

          {/* Open Source attribution Col */}
          <div className="md:col-span-4 space-y-3">
            <h4 className="text-xs font-black text-white uppercase tracking-widest flex items-center gap-1.5">
              <Github className="w-3.5 h-3.5" />
              Powered by Open Source
            </h4>
            <p className="text-gray-400 text-[11px] leading-normal">
              KnightX stands on the shoulders of the amazing chess developers who built the open-source web:
            </p>
            <div className="flex flex-col space-y-2 pt-1.5">
              <a 
                href="https://github.com/lichess-org/lila" 
                target="_blank" 
                rel="noopener noreferrer"
                className="group flex items-start gap-2.5 p-2 rounded-lg bg-white/[0.02] border border-white/5 hover:border-primary/30 hover:bg-white/[0.04] transition-all"
              >
                <div className="w-7 h-7 rounded bg-primary/10 border border-primary/20 flex items-center justify-center text-primary group-hover:scale-105 transition-transform">
                  <Github className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white group-hover:text-primary transition-colors flex items-center gap-1">
                    Lila / Lichess
                  </div>
                  <div className="text-[10px] text-gray-400">The powerful Scala & TypeScript server powering lichess.org.</div>
                </div>
              </a>

              <a 
                href="https://github.com/official-stockfish/Stockfish" 
                target="_blank" 
                rel="noopener noreferrer"
                className="group flex items-start gap-2.5 p-2 rounded-lg bg-white/[0.02] border border-white/5 hover:border-primary/30 hover:bg-white/[0.04] transition-all"
              >
                <div className="w-7 h-7 rounded bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400 group-hover:scale-105 transition-transform">
                  <Cpu className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white group-hover:text-purple-400 transition-colors flex items-center gap-1">
                    Stockfish Engine
                  </div>
                  <div className="text-[10px] text-gray-400">The world&apos;s strongest open-source chess evaluation engine.</div>
                </div>
              </a>

              <a 
                href="https://github.com/jhlywa/chess.js" 
                target="_blank" 
                rel="noopener noreferrer"
                className="group flex items-start gap-2.5 p-2 rounded-lg bg-white/[0.02] border border-white/5 hover:border-primary/30 hover:bg-white/[0.04] transition-all"
              >
                <div className="w-7 h-7 rounded bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 group-hover:scale-105 transition-transform">
                  <Clock className="w-3.5 h-3.5" />
                </div>
                <div>
                  <div className="text-xs font-bold text-white group-hover:text-indigo-400 transition-colors flex items-center gap-1">
                    chess.js Rules
                  </div>
                  <div className="text-[10px] text-gray-400">Comprehensive JS chess rules, board state, & move validator.</div>
                </div>
              </a>
            </div>
          </div>
        </div>
      </footer>

      {/* Matchmaking queue modal overlay */}
      {isQueueing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-md p-4">
          <div className="glass-panel p-8 rounded-2xl max-w-md w-full border border-purple-500/20 shadow-[0_0_50px_rgba(124,58,237,0.25)] flex flex-col items-center text-center space-y-6 relative overflow-hidden animate-pulse">
            <div className="absolute -top-24 -left-24 w-48 h-48 bg-primary/20 rounded-full blur-3xl pointer-events-none" />
            
            {/* Spinning Radar Effect */}
            <div className="relative w-20 h-20 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full border border-primary/20 animate-ping" />
              <div className="absolute inset-2 rounded-full border border-primary/40 animate-ping" style={{ animationDelay: "0.5s" }} />
              <div className="w-12 h-12 rounded-full bg-gradient-to-tr from-primary to-indigo-500 flex items-center justify-center border border-primary/30 shadow-[0_0_15px_rgba(124,58,237,0.5)]">
                <Sword className="w-5 h-5 text-white animate-spin-slow" />
              </div>
            </div>

            <div className="space-y-1">
              <h3 className="text-lg font-black text-white">Finding Opponent...</h3>
              <p className="text-xs text-gray-400">Selected Control: <span className="text-primary font-bold">{selectedTimeControl.name}</span></p>
              {user && (
                <p className="text-[10px] text-accent font-bold">Matching ELO around {selectedTimeControl.type === "bullet" ? user.bulletRating : selectedTimeControl.type === "blitz" ? user.blitzRating : user.rapidRating} ELO</p>
              )}
            </div>

            {/* Timer count */}
            <div className="text-3xl font-black font-mono text-white">
              {Math.floor(queueTime / 60)}:{(queueTime % 60).toString().padStart(2, "0")}
            </div>

            <button
              onClick={handleCancelMatchmaking}
              className="px-6 py-2.5 bg-red-950/20 hover:bg-red-500/20 border border-red-500/30 hover:border-red-500 text-red-400 hover:text-white rounded-xl text-xs font-bold transition-all flex items-center gap-1.5 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              Cancel Queue
            </button>
          </div>
        </div>
      )}

      {/* Authentication Modal */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode={authMode}
      />
    </div>
  );
}
