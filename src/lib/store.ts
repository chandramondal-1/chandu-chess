import { create } from "zustand";
import { Socket } from "socket.io-client";

interface UserProfile {
  id: string;
  username: string;
  email: string;
  avatar: string;
  bulletRating: number;
  blitzRating: number;
  rapidRating: number;
  puzzleRating: number;
  xp: number;
  wins: number;
  losses: number;
  draws: number;
}

interface AppState {
  user: UserProfile | null;
  isAuthenticated: boolean;
  isCheckingAuth: boolean;
  boardTheme: "classic" | "neo" | "cyber" | "glass";
  setUser: (user: UserProfile | null) => void;
  setBoardTheme: (theme: "classic" | "neo" | "cyber" | "glass") => void;
  checkSession: () => Promise<UserProfile | null>;
  logoutUser: () => Promise<void>;
  socket: Socket | null;
  setSocket: (socket: Socket | null) => void;
}

export const useAppStore = create<AppState>((set, get) => ({
  user: null,
  isAuthenticated: false,
  isCheckingAuth: true,
  boardTheme: "classic", // Default theme (Classic Green/Tan)!
  socket: null,

  setUser: (user) => set({ user, isAuthenticated: !!user }),
  
  setBoardTheme: (boardTheme) => {
    if (typeof window !== "undefined") {
      localStorage.setItem("knightx_board_theme", boardTheme);
    }
    set({ boardTheme });
  },

  setSocket: (socket) => set({ socket }),

  checkSession: async () => {
    set({ isCheckingAuth: true });
    
    // Set theme from localstorage if available
    if (typeof window !== "undefined") {
      const savedTheme = localStorage.getItem("knightx_board_theme");
      if (savedTheme === "classic" || savedTheme === "neo" || savedTheme === "cyber" || savedTheme === "glass") {
        set({ boardTheme: savedTheme });
      }
    }

    try {
      const res = await fetch("/api/auth/me");
      const data = await res.json();
      
      if (data.authenticated && data.user) {
        set({ user: data.user, isAuthenticated: true, isCheckingAuth: false });
        return data.user;
      }
    } catch (e) {
      console.error("Failed to fetch session:", e);
    }
    
    set({ user: null, isAuthenticated: false, isCheckingAuth: false });
    return null;
  },

  logoutUser: async () => {
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      const currentSocket = get().socket;
      if (currentSocket) {
        currentSocket.disconnect();
      }
      set({ user: null, isAuthenticated: false, socket: null });
    } catch (e) {
      console.error("Failed to logout:", e);
    }
  }
}));
