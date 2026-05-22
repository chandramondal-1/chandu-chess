import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import Navbar from "@/components/Navbar";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "KnightX | Premium Real-Time Multiplayer Chess Arena",
  description: "Play chess online against players worldwide or match up with local engines. KnightX features premium glassmorphic UI, real-time matchmaking, Stockfish evaluations, and tactical puzzles.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full dark`}>
      <body className="min-h-full flex flex-col bg-background text-foreground relative antialiased">
        <div className="particles-bg" />
        <Navbar />
        <main className="flex-1 w-full relative z-10 flex flex-col">
          {children}
        </main>
      </body>
    </html>
  );
}
