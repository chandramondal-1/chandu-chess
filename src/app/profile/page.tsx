"use client";

import React, { useState, useEffect } from "react";
import { useAppStore } from "@/lib/store";
import { AuthModal } from "@/components/AuthModal";
import { 
  Trophy, Award, History, Mail, 
  TrendingUp 
} from "lucide-react";

interface PlayerInfo {
  username: string;
}

interface GameHistory {
  id: string;
  whitePlayerId: string;
  blackPlayerId: string;
  whitePlayer?: PlayerInfo | null;
  blackPlayer?: PlayerInfo | null;
  result: string;
  whiteRatingBefore: number | null;
  blackRatingBefore: number | null;
  whiteRatingAfter: number | null;
  blackRatingAfter: number | null;
  timeControl: string;
  createdAt: string;
}

export default function ProfilePage() {
  const { user, isAuthenticated, isCheckingAuth } = useAppStore();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [games, setGames] = useState<GameHistory[]>([]);
  const [loadingGames, setLoadingGames] = useState(true);

  // Fetch match history on mount/auth change
  useEffect(() => {
    if (!isAuthenticated) return;

    const fetchHistory = async () => {
      setLoadingGames(true);
      try {
        const res = await fetch("/api/games");
        const data = await res.json();
        if (data.success) {
          setGames(data.games || []);
        }
      } catch (err) {
        console.error("Failed to load match history:", err);
      } finally {
        setLoadingGames(false);
      }
    };
    
    fetchHistory();
  }, [isAuthenticated]);

  const triggerAuth = (mode: "login" | "signup") => {
    setAuthMode(mode);
    setAuthModalOpen(true);
  };

  // Loader state while checking auth session
  if (isCheckingAuth) {
    return (
      <div className="flex-1 w-full flex items-center justify-center">
        <div className="text-center space-y-4">
          <div className="w-12 h-12 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto" />
          <p className="text-xs text-gray-400">Syncing profiles...</p>
        </div>
      </div>
    );
  }

  // Auth gate
  if (!isAuthenticated || !user) {
    return (
      <div className="flex-1 w-full flex items-center justify-center p-6 z-10 max-w-md mx-auto text-center">
        <div className="glass-panel p-8 rounded-2xl border border-white/5 space-y-6 shadow-2xl relative overflow-hidden animate-float">
          <div className="absolute -top-24 -left-24 w-48 h-48 bg-primary/20 rounded-full blur-3xl pointer-events-none" />
          
          <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center mx-auto">
            <Trophy className="w-8 h-8 text-primary" />
          </div>

          <div className="space-y-2">
            <h2 className="text-2xl font-bold text-white">Profile Dashboard Locked</h2>
            <p className="text-gray-400 text-xs leading-normal">
              Sign in to view your grandmaster level, ratings progression, and matches history details.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <button
              onClick={() => triggerAuth("login")}
              className="py-3 text-xs font-bold rounded-xl bg-white/5 border border-white/10 text-gray-300 hover:text-white transition-all cursor-pointer"
            >
              Sign In
            </button>
            <button
              onClick={() => triggerAuth("signup")}
              className="py-3 text-xs font-bold rounded-xl neon-btn cursor-pointer"
            >
              Sign Up
            </button>
          </div>

          <AuthModal
            isOpen={authModalOpen}
            onClose={() => setAuthModalOpen(false)}
            initialMode={authMode}
          />
        </div>
      </div>
    );
  }

  // Calculations
  const totalGames = user.wins + user.losses + user.draws;
  const winRate = totalGames > 0 ? Math.round((user.wins / totalGames) * 100) : 0;
  const level = Math.floor(user.xp / 100) + 1;
  const levelProgress = user.xp % 100;

  return (
    <div className="flex-1 w-full max-w-7xl mx-auto px-6 py-10 relative z-10 space-y-8">
      
      {/* Profile Header Card */}
      <div className="glass-panel p-8 rounded-2xl border border-white/10 flex flex-col md:flex-row items-center gap-6 shadow-[0_0_30px_rgba(124,58,237,0.1)]">
        {/* Avatar */}
        <div className="w-20 h-20 rounded-2xl bg-gradient-to-tr from-primary to-indigo-500 border border-primary/40 flex items-center justify-center text-4xl text-white font-black uppercase shadow-lg select-none">
          {user.username.charAt(0)}
        </div>

        {/* Info */}
        <div className="flex-1 text-center md:text-left space-y-1">
          <h1 className="text-3xl font-black text-white">{user.username}</h1>
          <p className="text-gray-400 text-xs flex items-center justify-center md:justify-start gap-1">
            <Mail className="w-3.5 h-3.5 text-gray-500" />
            {user.email}
          </p>
          <div className="pt-2 flex flex-wrap justify-center md:justify-start gap-3.5">
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-primary/10 border border-primary/20 text-[10px] font-bold text-primary">
              <Award className="w-3.5 h-3.5" />
              Level {level} Grandmaster
            </span>
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-accent/10 border border-accent/20 text-[10px] font-bold text-accent">
              ⚔️ {winRate}% Win Rate
            </span>
          </div>
        </div>

        {/* Level XP Progress Bar */}
        <div className="w-full md:w-64 space-y-2">
          <div className="flex justify-between text-xs font-bold text-gray-400">
            <span>XP Level Progress</span>
            <span className="text-primary font-bold">{levelProgress}/100 XP</span>
          </div>
          <div className="w-full h-3 bg-secondary/80 rounded-full overflow-hidden border border-white/5 p-0.5">
            <div 
              className="h-full rounded-full bg-gradient-to-r from-primary to-indigo-500 shadow-[0_0_10px_rgba(124,58,237,0.4)]"
              style={{ width: `${levelProgress}%` }}
            />
          </div>
        </div>
      </div>

      {/* ELO Rating Panels Grid */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div className="glass-panel p-5 rounded-xl border border-white/5 text-center flex flex-col items-center">
          <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Bullet ELO</span>
          <span className="text-3xl font-black text-indigo-300 mt-2">⚡ {user.bulletRating}</span>
          <span className="text-[9px] text-gray-500 mt-1 font-semibold">Instant Speed</span>
        </div>

        <div className="glass-panel p-5 rounded-xl border border-white/5 text-center flex flex-col items-center">
          <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Blitz ELO</span>
          <span className="text-3xl font-black text-accent mt-2">🔥 {user.blitzRating}</span>
          <span className="text-[9px] text-gray-500 mt-1 font-semibold">Competitive Arena</span>
        </div>

        <div className="glass-panel p-5 rounded-xl border border-white/5 text-center flex flex-col items-center">
          <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Rapid ELO</span>
          <span className="text-3xl font-black text-purple-400 mt-2">🐢 {user.rapidRating}</span>
          <span className="text-[9px] text-gray-500 mt-1 font-semibold">Tactical Calculation</span>
        </div>

        <div className="glass-panel p-5 rounded-xl border border-white/5 text-center flex flex-col items-center">
          <span className="text-[10px] uppercase font-bold text-gray-500 tracking-wider">Puzzle ELO</span>
          <span className="text-3xl font-black text-yellow-400 mt-2">🧩 {user.puzzleRating}</span>
          <span className="text-[9px] text-gray-500 mt-1 font-semibold">Tactical Solving</span>
        </div>
      </div>

      {/* Platform Standings & History Panels */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
        
        {/* Left Stats Circle Breakdown (Col 4) */}
        <div className="lg:col-span-4 glass-panel p-6 rounded-2xl border border-white/5 flex flex-col space-y-6">
          <h3 className="text-xs font-black text-white uppercase tracking-widest flex items-center gap-1.5 border-b border-white/5 pb-4">
            <TrendingUp className="w-4 h-4 text-primary" />
            Performance Breakdown
          </h3>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="p-3 bg-accent/5 rounded-xl border border-accent/15">
              <span className="text-lg font-black text-accent">{user.wins}</span>
              <span className="block text-[9px] text-gray-500 font-bold uppercase mt-1">Wins</span>
            </div>
            <div className="p-3 bg-red-500/5 rounded-xl border border-red-500/15">
              <span className="text-lg font-black text-red-400">{user.losses}</span>
              <span className="block text-[9px] text-gray-500 font-bold uppercase mt-1">Losses</span>
            </div>
            <div className="p-3 bg-white/5 rounded-xl border border-white/5">
              <span className="text-lg font-black text-gray-400">{user.draws}</span>
              <span className="block text-[9px] text-gray-500 font-bold uppercase mt-1">Draws</span>
            </div>
          </div>

          <div className="space-y-4 pt-2">
            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-400">Total Games Played:</span>
              <span className="font-bold text-white">{totalGames}</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-400">Win / Loss Ratio:</span>
              <span className="font-bold text-accent">
                {user.losses > 0 ? (user.wins / user.losses).toFixed(2) : user.wins}
              </span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-gray-400">Avg ELO Standing:</span>
              <span className="font-bold text-indigo-300">
                {Math.round((user.bulletRating + user.blitzRating + user.rapidRating) / 3)}
              </span>
            </div>
          </div>
        </div>

        {/* Right Match History Log (Col 8) */}
        <div className="lg:col-span-8 glass-panel rounded-2xl overflow-hidden border border-white/10">
          <div className="p-6 bg-gradient-to-r from-primary/10 to-transparent border-b border-white/5 flex items-center justify-between">
            <h3 className="text-xs font-black text-white uppercase tracking-widest flex items-center gap-1.5">
              <History className="w-4 h-4 text-primary" />
              Recent Matches
            </h3>
            <span className="text-[10px] text-gray-500 font-bold">Showing last 20 games</span>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-white/5 text-gray-400 text-[10px] font-bold uppercase tracking-wider">
                  <th className="px-6 py-4">Opponent</th>
                  <th className="px-6 py-4">Format</th>
                  <th className="px-6 py-4 text-center">Result</th>
                  <th className="px-6 py-4 text-right">Rating Impact</th>
                  <th className="px-6 py-4 text-right">Date</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {loadingGames ? (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-gray-500 text-xs animate-pulse">
                      Loading games list...
                    </td>
                  </tr>
                ) : games.length > 0 ? (
                  games.map((game) => {
                    const isWhite = game.whitePlayerId === user.id;
                    const opponent = isWhite ? game.blackPlayer : game.whitePlayer;
                    
                    let outcome: "WIN" | "LOSS" | "DRAW" = "DRAW";
                    if (game.result === "WHITE_WIN") {
                      outcome = isWhite ? "WIN" : "LOSS";
                    } else if (game.result === "BLACK_WIN") {
                      outcome = isWhite ? "LOSS" : "WIN";
                    }

                    // ELO differences
                    const ratingBefore = isWhite ? game.whiteRatingBefore : game.blackRatingBefore;
                    const ratingAfter = isWhite ? game.whiteRatingAfter : game.blackRatingAfter;
                    const diff = ratingAfter && ratingBefore ? ratingAfter - ratingBefore : null;

                    return (
                      <tr key={game.id} className="hover:bg-white/[0.01] transition-colors text-xs">
                        <td className="px-6 py-4 font-semibold text-white">
                          <span className="text-gray-500 mr-1.5 font-bold">{isWhite ? "White vs" : "Black vs"}</span>
                          {opponent?.username || "Guest"}
                        </td>
                        <td className="px-6 py-4 text-gray-400 font-semibold uppercase font-mono">
                          {game.timeControl}
                        </td>
                        <td className="px-6 py-4 text-center">
                          <span className={`inline-block px-2.5 py-0.5 rounded-full font-bold text-[9px] uppercase border ${
                            outcome === "WIN" 
                              ? "bg-accent/10 border-accent/20 text-accent" 
                              : outcome === "LOSS" 
                              ? "bg-red-500/10 border-red-500/20 text-red-400" 
                              : "bg-white/5 border-white/10 text-gray-300"
                          }`}>
                            {outcome}
                          </span>
                        </td>
                        <td className="px-6 py-4 text-right font-mono font-bold">
                          {diff !== null ? (
                            <span className={diff >= 0 ? "text-accent" : "text-red-400"}>
                              {diff >= 0 ? `+${diff}` : diff}
                            </span>
                          ) : (
                            <span className="text-gray-500">-</span>
                          )}
                        </td>
                        <td className="px-6 py-4 text-right text-gray-500 font-medium">
                          {new Date(game.createdAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric"
                          })}
                        </td>
                      </tr>
                    );
                  })
                ) : (
                  <tr>
                    <td colSpan={5} className="px-6 py-10 text-center text-gray-500 text-xs">
                      You haven&apos;t played any rated multiplayer matches yet. Go to lobby and search!
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>

      </div>

    </div>
  );
}
