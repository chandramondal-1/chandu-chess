"use client";

import React, { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { useAppStore } from "@/lib/store";
import { getSocket } from "@/lib/socket";
import { AuthModal } from "@/components/AuthModal";
import { Socket } from "socket.io-client";
import { 
  Sword, Flame, Clock, X
} from "lucide-react";

interface TimeControlConfig {
  name: string;
  label: string;
  desc: string;
  type: "bullet" | "blitz" | "rapid";
  value: string; // e.g. "1+0", "3+2", "10+0"
}

const TIME_CONTROLS: TimeControlConfig[] = [
  // Bullet
  { name: "Bullet 1m", label: "1 min", desc: "No increment", type: "bullet", value: "1+0" },
  { name: "Bullet 2+1", label: "2 + 1", desc: "2 min + 1s increment", type: "bullet", value: "2+1" },
  // Blitz
  { name: "Blitz 3m", label: "3 min", desc: "No increment", type: "blitz", value: "3+0" },
  { name: "Blitz 3+2", label: "3 + 2", desc: "3 min + 2s increment", type: "blitz", value: "3+2" },
  { name: "Blitz 5m", label: "5 min", desc: "No increment", type: "blitz", value: "5+0" },
  // Rapid
  { name: "Rapid 10m", label: "10 min", desc: "No increment", type: "rapid", value: "10+0" },
  { name: "Rapid 15+10", label: "15 + 10", desc: "15 min + 10s increment", type: "rapid", value: "15+10" },
  { name: "Rapid 30m", label: "30 min", desc: "No increment", type: "rapid", value: "30+0" },
];

export default function PlayLobby() {
  const router = useRouter();
  const { user, isAuthenticated, setSocket } = useAppStore();
  
  const [selectedTimeControl, setSelectedTimeControl] = useState<TimeControlConfig>(TIME_CONTROLS[3]); // Default Blitz 3+2
  const [isQueueing, setIsQueueing] = useState(false);
  const [queueTime, setQueueTime] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  
  const timerRef = useRef<NodeJS.Timeout | null>(null);
  const socketRef = useRef<Socket | null>(null);

  // Setup queue timer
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

  // Clean up sockets on unmount
  useEffect(() => {
    return () => {
      if (socketRef.current && isQueueing) {
        socketRef.current.emit("leaveQueue", { timeControl: selectedTimeControl.value });
      }
    };
  }, [isQueueing, selectedTimeControl]);

  const handleStartMatchmaking = () => {
    if (!isAuthenticated) {
      setAuthModalOpen(true);
      return;
    }

    if (!user) return;

    try {
      const socket = getSocket();
      socketRef.current = socket;
      setSocket(socket);

      // Connect if not already connected
      if (!socket.connected) {
        socket.connect();
      }

      // Determine rating to send
      let rating = user.blitzRating;
      if (selectedTimeControl.type === "bullet") rating = user.bulletRating;
      if (selectedTimeControl.type === "rapid") rating = user.rapidRating;

      // Set socket event listeners
      socket.off("matchFound");
      socket.off("queueJoined");
      socket.off("error");

      socket.on("queueJoined", () => {
        setIsQueueing(true);
      });

      socket.on("matchFound", ({ gameId }) => {
        setIsQueueing(false);
        // Clear listeners
        socket.off("matchFound");
        socket.off("queueJoined");
        socket.off("error");
        
        router.push(`/game/${gameId}`);
      });

      socket.on("error", (data: { message?: string }) => {
        alert(data.message || "Matchmaking error occurred");
        setIsQueueing(false);
      });

      // Join the server queue
      socket.emit("joinQueue", {
        userId: user.id,
        username: user.username,
        rating,
        timeControl: selectedTimeControl.value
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

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const remainingSecs = secs % 60;
    return `${mins}:${remainingSecs.toString().padStart(2, "0")}`;
  };

  const getRatingForType = (type: "bullet" | "blitz" | "rapid") => {
    if (!user) return 1200;
    if (type === "bullet") return user.bulletRating;
    if (type === "blitz") return user.blitzRating;
    return user.rapidRating;
  };

  return (
    <div className="flex-1 w-full max-w-7xl mx-auto px-6 py-10 relative z-10 flex flex-col items-center">
      
      {/* Page Title */}
      <div className="w-full text-left mb-8">
        <h1 className="text-3xl font-black text-white flex items-center gap-3">
          <Sword className="w-8 h-8 text-primary shadow-sm" />
          PLAY CHESS LOBBY
        </h1>
        <p className="text-gray-400 text-sm mt-1">Select your format and match with players worldwide.</p>
      </div>

      {/* Tab Contents */}
      <div className="w-full max-w-4xl">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          
          {/* Time Control Cards Grid (Col: 8) */}
          <div className="md:col-span-8 flex flex-col space-y-4">
            <h2 className="text-xs font-bold text-gray-400 uppercase tracking-widest">Select Time Control</h2>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {TIME_CONTROLS.map((tc) => {
                const isSelected = selectedTimeControl.value === tc.value;
                return (
                  <button
                    key={tc.value}
                    onClick={() => setSelectedTimeControl(tc)}
                    className={`glass-panel p-5 rounded-2xl flex flex-col items-center justify-center text-center cursor-pointer transition-all border ${
                      isSelected 
                        ? "border-primary bg-primary/10 shadow-[0_0_20px_rgba(124,58,237,0.2)]" 
                        : "border-white/5 hover:border-white/10 hover:bg-white/[0.02]"
                    }`}
                  >
                    <div className="w-10 h-10 rounded-xl bg-white/5 flex items-center justify-center mb-3">
                      <Clock className={`w-5 h-5 ${isSelected ? "text-primary animate-pulse" : "text-gray-400"}`} />
                    </div>
                    <span className="text-sm font-bold text-white mb-0.5">{tc.name}</span>
                    <span className="text-[10px] text-gray-500 font-medium">{tc.desc}</span>
                    <div className="mt-3.5 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-secondary/50 border border-white/5 text-[10px] font-bold text-accent">
                      ⚔️ {getRatingForType(tc.type)} ELO
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Launch Action Card (Col: 4) */}
          <div className="md:col-span-4 glass-panel p-6 rounded-2xl border border-white/10 flex flex-col space-y-6">
            <div className="border-b border-white/5 pb-4">
              <span className="text-[10px] uppercase tracking-widest font-black text-primary">Live Matchmaking</span>
              <h3 className="text-xl font-bold text-white mt-1">Ready to Play?</h3>
            </div>

            <div className="flex flex-col space-y-3.5">
              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-400">Selected Mode:</span>
                <span className="font-bold text-white">{selectedTimeControl.name}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-400">Your ELO:</span>
                <span className="font-bold text-accent">{getRatingForType(selectedTimeControl.type)}</span>
              </div>
              <div className="flex justify-between items-center text-xs">
                <span className="text-gray-400">Estimated Match Time:</span>
                <span className="font-bold text-indigo-300">&lt; 15s</span>
              </div>
            </div>

            <button
              onClick={handleStartMatchmaking}
              className="w-full py-4 text-sm font-bold rounded-xl neon-btn cursor-pointer flex items-center justify-center gap-2"
            >
              <Flame className="w-4 h-4 text-orange-400 fill-orange-400 animate-bounce" />
              Find Match
            </button>

            {!isAuthenticated && (
              <p className="text-[10px] text-gray-500 text-center leading-normal">
                ⚠️ An account is required to register matchmaking ELO changes.
              </p>
            )}
          </div>

        </div>
      </div>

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
                <p className="text-[10px] text-accent font-bold">Matching ELO around {getRatingForType(selectedTimeControl.type)}</p>
              )}
            </div>

            {/* Timer count */}
            <div className="text-3xl font-black font-mono text-white">
              {formatTime(queueTime)}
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
        initialMode="login"
      />
    </div>
  );
}
