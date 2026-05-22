/**
 * Stockfish Engine API wrapper for evaluations and AI matchmaking
 */

export interface StockfishResponse {
  success: boolean;
  evaluation: number | null; // Centipawn evaluation (e.g., +0.5, -1.2)
  mate: number | null;       // Moves to mate if applicable (e.g., 3, -2)
  bestMove: string | null;   // UCI move string (e.g., "e2e4")
}

export class StockfishService {
  private static API_URL = "https://stockfish.online/api/s/v2.php";

  /**
   * Fetch analysis from Stockfish engine for a given FEN position
   * @param fen Chess position FEN
   * @param depth Search depth (1 to 13)
   */
  static async analyzePosition(fen: string, depth = 8): Promise<StockfishResponse> {
    try {
      const encodedFen = encodeURIComponent(fen);
      const url = `${this.API_URL}?fen=${encodedFen}&depth=${depth}`;
      
      const res = await fetch(url);
      if (!res.ok) throw new Error("Stockfish API request failed");
      
      const data = await res.json();
      
      // Parse evaluation, which comes as a string in the API sometimes
      let evalNum: number | null = null;
      let mateNum: number | null = null;

      const rawEval = data.evaluation;
      const rawMate = data.mate;

      if (rawMate !== undefined && rawMate !== null) {
        mateNum = parseInt(rawMate, 10);
      } else if (rawEval !== undefined && rawEval !== null) {
        evalNum = parseFloat(rawEval);
      }

      // Parse best move from raw string (e.g., "bestmove e2e4 ponder e7e5")
      let bestMove: string | null = null;
      if (data.bestmove && data.bestmove.startsWith("bestmove")) {
        const parts = data.bestmove.split(" ");
        if (parts.length > 1) {
          bestMove = parts[1]; // e2e4
        }
      }

      return {
        success: true,
        evaluation: evalNum,
        mate: mateNum,
        bestMove
      };
    } catch (e) {
      console.error("Failed to analyze position via Stockfish:", e);
      return {
        success: false,
        evaluation: 0,
        mate: null,
        bestMove: null
      };
    }
  }

  /**
   * Convert UCI move string (e.g., "e2e4", "e7e8q") into Chess.js compatible parameters
   */
  static parseUciMove(uci: string) {
    if (uci.length < 4) return null;
    const from = uci.substring(0, 2);
    const to = uci.substring(2, 4);
    const promotion = uci.length > 4 ? uci.charAt(4) : undefined;
    return { from, to, promotion };
  }
}
