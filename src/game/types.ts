export type Color = 'w' | 'b';

export type PieceType = 'p' | 'n' | 'b' | 'r' | 'q' | 'k';

export interface Piece {
  type: PieceType;
  color: Color;
  id: number;
}

/** Square index 0..63 where 0 = a8, 7 = h8, 56 = a1, 63 = h1 */
export type Square = number;

export interface CastlingRights {
  wK: boolean;
  wQ: boolean;
  bK: boolean;
  bQ: boolean;
}

export interface Move {
  from: Square;
  to: Square;
  piece: PieceType;
  captured?: PieceType;
  promotion?: PieceType;
  isEnPassant?: boolean;
  isCastle?: 'k' | 'q';
}

export interface MoveRecord {
  move: Move;
  san: string;
  color: Color;
  fen: string;
}

export type GameStatus =
  | 'playing'
  | 'check'
  | 'checkmate'
  | 'stalemate'
  | 'draw_repetition'
  | 'draw_fifty'
  | 'draw_insufficient';

export interface UndoEntry {
  board: (Piece | null)[];
  turn: Color;
  castling: CastlingRights;
  enPassantSquare: Square | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  capturedWhite: Piece[];
  capturedBlack: Piece[];
  positionCounts: Map<string, number>;
  history: MoveRecord[];
  lastMove: Move | null;
}

export interface GameState {
  board: (Piece | null)[];
  turn: Color;
  castling: CastlingRights;
  enPassantSquare: Square | null;
  halfMoveClock: number;
  fullMoveNumber: number;
  capturedWhite: Piece[]; // White pieces captured by Black
  capturedBlack: Piece[]; // Black pieces captured by White
  positionCounts: Map<string, number>;
  history: MoveRecord[];
  lastMove: Move | null;
  status: GameStatus;
  winner: Color | null;
  undoStack: UndoEntry[];
}

export type DifficultyId = 'easy' | 'medium' | 'hard' | 'expert' | 'advance';

export interface DifficultyConfig {
  id: DifficultyId;
  index: number;
  label: string;
  elo: number;
  description: string;
  depth: number;
  timeBudgetMs: number;
  quiescenceDepth: number;
  noiseCp: number;
  blunderChance: number;
  topK: number;
  useOpeningBook: boolean;
  accentColor: string;
}

/**
 * Exact 5-tier scale ordered as requested:
 * Easy -> Medium -> Hard -> Expert -> Advance
 */
export const DIFFICULTY_LEVELS: readonly DifficultyConfig[] = [
  {
    id: 'easy',
    index: 0,
    label: 'Easy',
    elo: 800,
    description: 'Santai, cocok untuk pemula dan belajar pola dasar.',
    depth: 1,
    timeBudgetMs: 180,
    quiescenceDepth: 0,
    noiseCp: 220,
    blunderChance: 0.28,
    topK: 5,
    useOpeningBook: false,
    accentColor: '#5ea878',
  },
  {
    id: 'medium',
    index: 1,
    label: 'Medium',
    elo: 1200,
    description: 'Seimbang, mulai menjaga bidak dan membaca ancaman.',
    depth: 2,
    timeBudgetMs: 320,
    quiescenceDepth: 1,
    noiseCp: 90,
    blunderChance: 0.08,
    topK: 3,
    useOpeningBook: false,
    accentColor: '#7eb2b8',
  },
  {
    id: 'hard',
    index: 2,
    label: 'Hard',
    elo: 1600,
    description: 'Taktis, tajam memanfaatkan kesalahan posisi.',
    depth: 3,
    timeBudgetMs: 600,
    quiescenceDepth: 3,
    noiseCp: 20,
    blunderChance: 0,
    topK: 1,
    useOpeningBook: true,
    accentColor: '#d4af63',
  },
  {
    id: 'expert',
    index: 3,
    label: 'Expert',
    elo: 2000,
    description: 'Perhitungan dalam dengan kontrol pusat dan keamanan raja.',
    depth: 4,
    timeBudgetMs: 1050,
    quiescenceDepth: 4,
    noiseCp: 6,
    blunderChance: 0,
    topK: 1,
    useOpeningBook: true,
    accentColor: '#d98a4a',
  },
  {
    id: 'advance',
    index: 4,
    label: 'Advance',
    elo: 2350,
    description: 'Tingkat master, pencarian terdalam dan evaluasi endgame.',
    depth: 5,
    timeBudgetMs: 1850,
    quiescenceDepth: 5,
    noiseCp: 0,
    blunderChance: 0,
    topK: 1,
    useOpeningBook: true,
    accentColor: '#c95a52',
  },
] as const;

export function getDifficultyByIndex(index: number): DifficultyConfig {
  const clamped = Math.max(0, Math.min(DIFFICULTY_LEVELS.length - 1, Math.round(index)));
  return DIFFICULTY_LEVELS[clamped];
}

export function getDifficultyById(id: DifficultyId): DifficultyConfig {
  return DIFFICULTY_LEVELS.find((d) => d.id === id) ?? DIFFICULTY_LEVELS[1];
}

export type AppPhase = 'title' | 'playing' | 'paused' | 'gameover';

export type GameMode = 'classic' | 'tutorial' | 'practice';

export const PIECE_VALUES: Record<PieceType, number> = {
  p: 1,
  n: 3,
  b: 3,
  r: 5,
  q: 9,
  k: 0,
};

export const PIECE_NAMES_ID: Record<PieceType, string> = {
  p: 'Pion',
  n: 'Kuda',
  b: 'Luncur',
  r: 'Benteng',
  q: 'Menteri',
  k: 'Raja',
};
