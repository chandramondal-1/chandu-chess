"use client";

import React from "react";

interface EvaluationBarProps {
  evaluation: number; // positive for white, negative for black
  mate: number | null; // number of moves to mate if any
  turn: "w" | "b";
}

export const EvaluationBar: React.FC<EvaluationBarProps> = ({ evaluation, mate }) => {
  // Determine text to show on the bar
  let label = "0.0";
  let whitePercent = 50;

  if (mate !== null) {
    label = `M${Math.abs(mate)}`;
    whitePercent = mate > 0 ? 100 : 0;
  } else {
    // Round to 1 decimal place
    const rounded = Math.round(evaluation * 10) / 10;
    label = rounded > 0 ? `+${rounded}` : `${rounded}`;

    // Clamp evaluation to [-8, +8] to compute fill percentage
    const clamped = Math.max(-8, Math.min(8, evaluation));
    // -8 -> 0%, 0 -> 50%, +8 -> 100%
    whitePercent = ((clamped + 8) / 16) * 100;
  }

  // Black percentage is just the inverse
  const blackPercent = 100 - whitePercent;

  return (
    <div className="relative w-7 h-full min-h-[400px] flex flex-col bg-[#1f2937] rounded-md overflow-hidden border border-white/10 shadow-lg">
      {/* Black section (on top) */}
      <div 
        className="w-full bg-[#111827] transition-all duration-700 ease-out" 
        style={{ height: `${blackPercent}%` }} 
      />
      
      {/* White section (on bottom) */}
      <div 
        className="w-full bg-white transition-all duration-700 ease-out" 
        style={{ height: `${whitePercent}%` }} 
      />

      {/* Numerical score label */}
      <div 
        className={`absolute left-0 right-0 text-[10px] font-bold text-center z-20 pointer-events-none ${
          whitePercent > 50 
            ? "bottom-2 text-[#111827]" 
            : "top-2 text-white"
        }`}
      >
        {label}
      </div>
    </div>
  );
};
export default EvaluationBar;
