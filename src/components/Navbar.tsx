"use client";

import React, { useState, useEffect } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAppStore } from "../lib/store";
import { AuthModal } from "./AuthModal";
import { Sword, Brain, Trophy, LogOut, Menu, X } from "lucide-react";

export const Navbar: React.FC = () => {
  const pathname = usePathname();
  const { user, isAuthenticated, isCheckingAuth, checkSession, logoutUser } = useAppStore();
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Run session check on load
  useEffect(() => {
    checkSession();
  }, [checkSession]);

  const triggerAuth = (mode: "login" | "signup") => {
    setAuthMode(mode);
    setAuthModalOpen(true);
    setMobileMenuOpen(false);
  };

  const activeLinkClass = (path: string) => {
    const isActive = pathname === path;
    return `flex items-center gap-2 text-sm font-semibold transition-all py-1.5 px-3 rounded-lg ${
      isActive 
        ? "text-primary bg-primary/10 border-b border-primary/30 shadow-[0_0_15px_rgba(124,58,237,0.15)]" 
        : "text-gray-300 hover:text-white hover:bg-white/5"
    }`;
  };

  return (
    <>
      <nav className="sticky top-0 w-full z-40 glass-panel border-b border-white/5 shadow-lg px-6 py-4">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-primary to-indigo-500 flex items-center justify-center border border-primary/40 shadow-[0_0_20px_rgba(124,58,237,0.4)] group-hover:scale-105 transition-transform duration-300">
              <Sword className="w-5 h-5 text-white group-hover:rotate-12 transition-transform" />
            </div>
            <span className="text-xl font-black tracking-wider bg-gradient-to-r from-white to-gray-300 bg-clip-text text-transparent group-hover:text-white transition-colors">
              KNIGHT<span className="text-primary font-black">X</span>
            </span>
          </Link>

          {/* Desktop Navigation Links */}
          <div className="hidden md:flex items-center gap-6">
            <Link href="/play" className={activeLinkClass("/play")}>
              <Sword className="w-4 h-4" />
              Play
            </Link>
            <Link href="/puzzles" className={activeLinkClass("/puzzles")}>
              <Brain className="w-4 h-4" />
              Puzzles
            </Link>
            <Link href="/profile" className={activeLinkClass("/profile")}>
              <Trophy className="w-4 h-4" />
              Profile
            </Link>
          </div>

          {/* User controls / Auth */}
          <div className="hidden md:flex items-center gap-4">
            {isCheckingAuth ? (
              <div className="w-24 h-8 bg-white/5 animate-pulse rounded-lg" />
            ) : isAuthenticated && user ? (
              <div className="flex items-center gap-4">
                {/* User Card */}
                <Link 
                  href="/profile" 
                  className="flex items-center gap-3 py-1 px-2.5 rounded-xl bg-white/5 border border-white/10 hover:bg-white/10 transition-all hover:border-primary/50"
                >
                  <div className="w-8 h-8 rounded-lg bg-primary/20 flex items-center justify-center border border-primary/30 uppercase text-primary font-bold text-sm">
                    {user.username.charAt(0)}
                  </div>
                  <div className="flex flex-col text-left">
                    <span className="text-xs font-bold text-gray-200 line-clamp-1 max-w-[100px]">
                      {user.username}
                    </span>
                    <span className="text-[10px] text-accent font-bold">
                      ⚔️ {user.blitzRating} ELO
                    </span>
                  </div>
                </Link>

                {/* Logout Button */}
                <button
                  onClick={() => logoutUser()}
                  className="p-2 rounded-xl bg-red-950/20 border border-red-500/20 text-red-400 hover:text-white hover:bg-red-500/20 transition-all cursor-pointer"
                  title="Logout"
                >
                  <LogOut className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <button
                  onClick={() => triggerAuth("login")}
                  className="px-4 py-2 text-sm font-semibold text-gray-300 hover:text-white hover:bg-white/5 rounded-xl cursor-pointer transition-all"
                >
                  Sign In
                </button>
                <button
                  onClick={() => triggerAuth("signup")}
                  className="px-4 py-2 text-sm font-bold rounded-xl neon-btn cursor-pointer"
                >
                  Sign Up
                </button>
              </div>
            )}
          </div>

          {/* Mobile menu toggle */}
          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="md:hidden p-2 rounded-lg bg-white/5 border border-white/10 text-gray-300 hover:text-white transition-colors"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>

        {/* Mobile Navigation Drawer */}
        {mobileMenuOpen && (
          <div className="md:hidden mt-4 pt-4 border-t border-white/5 flex flex-col gap-4 animate-fade-in">
            <Link
              href="/play"
              onClick={() => setMobileMenuOpen(false)}
              className={activeLinkClass("/play")}
            >
              <Sword className="w-4 h-4" />
              Play
            </Link>
            <Link
              href="/puzzles"
              onClick={() => setMobileMenuOpen(false)}
              className={activeLinkClass("/puzzles")}
            >
              <Brain className="w-4 h-4" />
              Puzzles
            </Link>
            <Link
              href="/profile"
              onClick={() => setMobileMenuOpen(false)}
              className={activeLinkClass("/profile")}
            >
              <Trophy className="w-4 h-4" />
              Profile
            </Link>

            <div className="border-t border-white/5 pt-4 flex flex-col gap-3">
              {isAuthenticated && user ? (
                <>
                  <div className="flex items-center gap-3 px-3">
                    <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center border border-primary/30 uppercase text-primary font-bold">
                      {user.username.charAt(0)}
                    </div>
                    <div className="flex flex-col text-left">
                      <span className="text-sm font-bold text-gray-200">{user.username}</span>
                      <span className="text-xs text-accent font-bold">⚔️ {user.blitzRating} ELO</span>
                    </div>
                  </div>
                  <button
                    onClick={() => {
                      logoutUser();
                      setMobileMenuOpen(false);
                    }}
                    className="w-full py-2.5 px-3 flex items-center justify-center gap-2 rounded-xl bg-red-950/20 border border-red-500/20 text-red-400 hover:text-white transition-all cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-3">
                  <button
                    onClick={() => triggerAuth("login")}
                    className="w-full py-2.5 text-center text-sm font-semibold text-gray-300 hover:text-white bg-white/5 rounded-xl cursor-pointer"
                  >
                    Sign In
                  </button>
                  <button
                    onClick={() => triggerAuth("signup")}
                    className="w-full py-2.5 text-center text-sm font-bold rounded-xl neon-btn cursor-pointer"
                  >
                    Sign Up
                  </button>
                </div>
              )}
            </div>
          </div>
        )}
      </nav>

      {/* Auth Modal Overlay */}
      <AuthModal
        isOpen={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        initialMode={authMode}
      />
    </>
  );
};
export default Navbar;
