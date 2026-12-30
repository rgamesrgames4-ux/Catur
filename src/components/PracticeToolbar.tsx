import React from 'react';
import { Eraser, Move as MoveIcon, Play, RotateCcw, Trash2 } from 'lucide-react';
import { ChessPieceSvg } from './ChessIcons';
import { PracticeBrush, PracticeTool } from '../game/practiceEngine';
import { Color, PIECE_NAMES_ID, PieceType } from '../game/types';

const PIECE_ORDER: readonly PieceType[] = ['p', 'n', 'b', 'r', 'q', 'k'];

interface PracticeSetupPanelProps {
  tool: PracticeTool;
  brush: PracticeBrush;
  playerColor: Color;
  startTurn: Color;
  totalPieces: number;
  whiteCount: number;
  blackCount: number;
  selectedMoveFromAlg: string | null;
  onSelectTool: (tool: PracticeTool) => void;
  onSelectBrush: (brush: PracticeBrush) => void;
  onPlayerColorChange: (color: Color) => void;
  onStartTurnChange: (color: Color) => void;
  onClearBoard: () => void;
  onResetStandard: () => void;
  onStartPractice: () => void;
}

export const PracticeSetupPanel: React.FC<PracticeSetupPanelProps> = ({
  tool,
  brush,
  playerColor,
  startTurn,
  totalPieces,
  whiteCount,
  blackCount,
  selectedMoveFromAlg,
  onSelectTool,
  onSelectBrush,
  onPlayerColorChange,
  onStartTurnChange,
  onClearBoard,
  onResetStandard,
  onStartPractice,
}) => {
  const activeHint =
    tool === 'erase'
      ? 'Ketuk bidak di papan untuk menghapusnya.'
      : tool === 'move'
        ? selectedMoveFromAlg
          ? `Pilih kotak tujuan untuk memindahkan bidak dari ${selectedMoveFromAlg}.`
          : 'Ketuk bidak di papan untuk dipindahkan bebas.'
        : `Ketuk kotak mana saja untuk menaruh ${PIECE_NAMES_ID[brush.type]} ${brush.color === 'w' ? 'Putih' : 'Hitam'}.`;

  const renderPaletteRow = (color: Color) => {
    const isWhite = color === 'w';
    const rowLabel = isWhite ? 'Putih' : 'Hitam';
    const rowCount = isWhite ? whiteCount : blackCount;
    return (
      <div className="flex items-center gap-1.5 min-w-0">
        <div
          className={`w-10 sm:w-12 shrink-0 flex flex-col items-start leading-tight ${
            isWhite ? 'text-[#e6dac3]' : 'text-[#9bbde0]'
          }`}
        >
          <span className="text-[10px] font-semibold uppercase tracking-wide">{rowLabel}</span>
          <span className="text-[9px] text-[#8e8676] tabular-nums">{rowCount} bidak</span>
        </div>
        <div className="grid grid-cols-6 gap-1 flex-1 min-w-0">
          {PIECE_ORDER.map((type) => {
            const active = tool === 'place' && brush.color === color && brush.type === type;
            const pieceName = `${PIECE_NAMES_ID[type]} ${rowLabel}`;
            return (
              <button
                key={`${color}-${type}`}
                type="button"
                aria-label={`Taruh ${pieceName}`}
                aria-pressed={active}
                title={`Taruh ${pieceName}`}
                onClick={() => onSelectBrush({ color, type })}
                className={`flex flex-col items-center justify-center rounded-md border py-1 sm:py-1.5 px-0.5 transition-colors cursor-pointer ${
                  active
                    ? isWhite
                      ? 'bg-[#2f2b22] border-[#d4af63] text-[#f5eedf]'
                      : 'bg-[#1c2b3a] border-[#6ba8e5] text-[#eef6ff]'
                    : 'bg-[#1c212b] border-[#313947] text-[#c7beab] hover:border-[#606b80]'
                }`}
              >
                <ChessPieceSvg
                  type={type}
                  fill={isWhite ? '#f2ead9' : '#1b2029'}
                  stroke={isWhite ? '#1a1510' : '#d8ceba'}
                  className="w-4 h-4 sm:w-5 sm:h-5"
                />
                <span className="mt-0.5 hidden sm:block text-[9px] leading-none tracking-tight truncate max-w-full">
                  {PIECE_NAMES_ID[type]}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <div
      className="pointer-events-auto w-full max-w-[780px] rounded-xl bg-[#12161d]/94 border border-[#6ba8e5]/38 px-3 py-2.5 sm:px-4 sm:py-3 shadow-2xl"
      role="region"
      aria-label="Pengaturan Papan Latihan"
    >
      {/* Row 1: Board Tools + User Color + First Turn */}
      <div className="flex flex-wrap items-center justify-between gap-1.5 sm:gap-2 mb-2">
        <div className="flex items-center gap-1 flex-wrap">
          <button
            type="button"
            aria-pressed={tool === 'move'}
            onClick={() => onSelectTool('move')}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tool === 'move'
                ? 'bg-[#2d281f] border-[#d4af63] text-[#f5eedf]'
                : 'bg-[#1c212b] border-[#323a48] text-[#c9bfa9] hover:border-[#606b80]'
            }`}
          >
            <MoveIcon className="w-3 h-3" />
            Pindah
          </button>
          <button
            type="button"
            aria-pressed={tool === 'erase'}
            onClick={() => onSelectTool('erase')}
            className={`flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
              tool === 'erase'
                ? 'bg-[#361e20] border-[#e06b62] text-[#ffd7d3]'
                : 'bg-[#1c212b] border-[#323a48] text-[#c9bfa9] hover:border-[#606b80]'
            }`}
          >
            <Eraser className="w-3 h-3" />
            Hapus
          </button>
          <button
            type="button"
            onClick={onClearBoard}
            className="flex items-center gap-1 rounded-md border border-[#323a48] bg-[#1c212b] px-2 py-1 text-[11px] font-medium text-[#e0938c] hover:border-[#e06b62]/70 transition-colors cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3 h-3" />
            Kosongkan
          </button>
          <button
            type="button"
            onClick={onResetStandard}
            className="flex items-center gap-1 rounded-md border border-[#323a48] bg-[#1c212b] px-2 py-1 text-[11px] font-medium text-[#c9bfa9] hover:border-[#d4af63]/65 transition-colors cursor-pointer whitespace-nowrap"
          >
            <RotateCcw className="w-3 h-3" />
            Awal
          </button>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
          {/* Player Color */}
          <div
            className="flex items-center rounded-md bg-[#1a1f28] border border-[#323a48] p-0.5"
            role="group"
            aria-label="Pilih warna Anda di latihan"
          >
            <span className="px-1.5 text-[10px] text-[#9b9280] font-medium">Anda</span>
            <button
              type="button"
              aria-pressed={playerColor === 'w'}
              onClick={() => onPlayerColorChange('w')}
              className={`rounded px-2 py-0.5 text-[10px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                playerColor === 'w' ? 'bg-[#e6dac3] text-[#16120c]' : 'text-[#b8ae99] hover:text-[#f2ece1]'
              }`}
            >
              Putih
            </button>
            <button
              type="button"
              aria-pressed={playerColor === 'b'}
              onClick={() => onPlayerColorChange('b')}
              className={`rounded px-2 py-0.5 text-[10px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                playerColor === 'b' ? 'bg-[#2a3342] text-[#f2ece1] border border-[#6ba8e5]/60' : 'text-[#b8ae99] hover:text-[#f2ece1]'
              }`}
            >
              Hitam
            </button>
          </div>

          {/* First Turn */}
          <div
            className="flex items-center rounded-md bg-[#1a1f28] border border-[#323a48] p-0.5"
            role="group"
            aria-label="Giliran pertama"
          >
            <span className="px-1.5 text-[10px] text-[#9b9280] font-medium">Jalan</span>
            <button
              type="button"
              aria-pressed={startTurn === 'w'}
              onClick={() => onStartTurnChange('w')}
              className={`rounded px-2 py-0.5 text-[10px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                startTurn === 'w' ? 'bg-[#e6dac3] text-[#16120c]' : 'text-[#b8ae99] hover:text-[#f2ece1]'
              }`}
            >
              Putih
            </button>
            <button
              type="button"
              aria-pressed={startTurn === 'b'}
              onClick={() => onStartTurnChange('b')}
              className={`rounded px-2 py-0.5 text-[10px] sm:text-[11px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                startTurn === 'b' ? 'bg-[#2a3342] text-[#f2ece1] border border-[#6ba8e5]/60' : 'text-[#b8ae99] hover:text-[#f2ece1]'
              }`}
            >
              Hitam
            </button>
          </div>
        </div>
      </div>

      {/* Row 2: Piece Palettes (Both White & Black editable) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 sm:gap-2.5">
        {renderPaletteRow('w')}
        {renderPaletteRow('b')}
      </div>

      {/* Row 3: Live Status Hint + Primary Start Practice CTA */}
      <div className="mt-2 flex items-center justify-between gap-2.5">
        <p className="text-[11px] text-[#b8ae99] leading-snug min-w-0 truncate">
          <span className="hidden sm:inline">{activeHint} </span>
          <span className="sm:hidden">
            {tool === 'erase'
              ? 'Mode Hapus'
              : tool === 'move'
                ? 'Mode Pindah'
                : `${PIECE_NAMES_ID[brush.type]} ${brush.color === 'w' ? 'Putih' : 'Hitam'}`}{' '}
            ·{' '}
          </span>
          <span className="text-[#968e7e] tabular-nums">{totalPieces} bidak</span>
        </p>
        <button
          type="button"
          onClick={onStartPractice}
          disabled={totalPieces === 0}
          className="flex shrink-0 items-center gap-1.5 rounded-lg bg-[#6ba8e5] px-3.5 sm:px-4 py-1.5 sm:py-2 text-xs font-semibold text-[#0d1824] hover:bg-[#82b9ef] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer whitespace-nowrap"
        >
          <Play className="w-3.5 h-3.5 fill-current" />
          Mulai Latihan
        </button>
      </div>
    </div>
  );
};
