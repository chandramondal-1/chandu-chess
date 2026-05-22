"use client";

import React, { useState } from "react";
import { useAppStore } from "../lib/store";
import { Mail, User as UserIcon, Lock, X, AlertTriangle } from "lucide-react";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: "login" | "signup";
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  initialMode = "login"
}) => {
  const [mode, setMode] = useState<"login" | "signup">(initialMode);
  const [username, setUsername] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const setUser = useAppStore((state) => state.setUser);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    const url = mode === "login" ? "/api/auth/login" : "/api/auth/signup";
    const body = mode === "login" 
      ? { emailOrUsername: email || username, password } 
      : { username, email, password };

    try {
      const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body)
      });

      const data = await res.json();
      
      if (!res.ok) {
        throw new Error(data.error || "Something went wrong");
      }

      if (data.success && data.user) {
        setUser(data.user);
        onClose();
        // Clear fields
        setUsername("");
        setEmail("");
        setPassword("");
      }
    } catch (err) {
      if (err instanceof Error) {
        setError(err.message);
      } else {
        setError("Something went wrong");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-md p-4">
      {/* Modal Card */}
      <div 
        className="relative w-full max-w-md glass-panel p-8 rounded-2xl shadow-[0_0_50px_rgba(124,58,237,0.25)] border border-purple-500/20 overflow-hidden animate-float"
        style={{ animationDuration: "10s" }}
      >
        {/* Glow overlay */}
        <div className="absolute -top-24 -left-24 w-48 h-48 bg-primary/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -right-24 w-48 h-48 bg-accent/10 rounded-full blur-3xl pointer-events-none" />

        {/* Close Button */}
        <button 
          onClick={onClose}
          className="absolute top-4 right-4 p-1 rounded-full bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white transition-colors"
        >
          <X className="w-5 h-5" />
        </button>

        <h2 className="text-2xl font-bold mb-2 text-center bg-gradient-to-r from-purple-400 to-indigo-300 bg-clip-text text-transparent neon-text-glow">
          {mode === "login" ? "Welcome Back to KnightX" : "Join the Arena"}
        </h2>
        <p className="text-gray-400 text-xs text-center mb-6">
          {mode === "login" 
            ? "Enter your credentials to enter the queue" 
            : "Create your account and claim your starter ELO rating"
          }
        </p>

        {error && (
          <div className="mb-4 p-3 rounded-lg bg-red-950/40 border border-red-500/30 flex items-start gap-2.5 text-red-400 text-xs animate-pulse">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === "signup" && (
            <div>
              <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
                Username
              </label>
              <div className="relative">
                <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-500">
                  <UserIcon className="w-4 h-4" />
                </span>
                <input
                  type="text"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="MagnusCarlsen"
                  className="w-full pl-10 pr-4 py-2.5 bg-secondary/50 rounded-xl border border-white/10 focus:border-primary focus:ring-1 focus:ring-primary text-sm text-white placeholder-gray-500 outline-none transition-all"
                />
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
              {mode === "login" ? "Username or Email" : "Email Address"}
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-500">
                <Mail className="w-4 h-4" />
              </span>
              <input
                type="text"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder={mode === "login" ? "magnus@carlsen.com" : "player@knightx.com"}
                className="w-full pl-10 pr-4 py-2.5 bg-secondary/50 rounded-xl border border-white/10 focus:border-primary focus:ring-1 focus:ring-primary text-sm text-white placeholder-gray-500 outline-none transition-all"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-gray-300 uppercase tracking-wider mb-1.5">
              Password
            </label>
            <div className="relative">
              <span className="absolute inset-y-0 left-0 pl-3 flex items-center text-gray-500">
                <Lock className="w-4 h-4" />
              </span>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full pl-10 pr-4 py-2.5 bg-secondary/50 rounded-xl border border-white/10 focus:border-primary focus:ring-1 focus:ring-primary text-sm text-white placeholder-gray-500 outline-none transition-all"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 mt-2 font-bold text-sm rounded-xl neon-btn cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {loading 
              ? "Connecting..." 
              : mode === "login" ? "Enter Arena" : "Claim ELO & Register"
            }
          </button>
        </form>

        <div className="mt-6 text-center text-xs text-gray-400">
          {mode === "login" ? (
            <span>
              New to KnightX?{" "}
              <button 
                onClick={() => setMode("signup")}
                className="text-primary font-bold hover:underline bg-transparent border-none outline-none cursor-pointer"
              >
                Sign Up Now
              </button>
            </span>
          ) : (
            <span>
              Already have an account?{" "}
              <button 
                onClick={() => setMode("login")}
                className="text-primary font-bold hover:underline bg-transparent border-none outline-none cursor-pointer"
              >
                Sign In
              </button>
            </span>
          )}
        </div>
      </div>
    </div>
  );
};
export default AuthModal;
