import React from 'react';
import { Color, DifficultyConfig, GameMode, GameStatus } from '../game/types';

interface PauseModalProps {
  gameMode: GameMode;
  onResume: () => void;
  onSelectMode: (mode: GameMode) => void;
  onRestart: () => void;
  onTitle: () => void;
}

const MODE_LABELS: Record<GameMode, string> = {
  classic: 'Bermain',
  tutorial: 'Tutorial',
  practice: 'Latihan',
};

const MODE_BADGES: Record<GameMode, { label: string; color: string }> = {
  classic: { label: 'Layar Bermain', color: '#d4af63' },
  tutorial: { label: 'Layar Tutorial', color: '#52c4a0' },
  practice: { label: 'Layar Latihan', color: '#6ba8e5' },
};

export const PauseModal: React.FC<PauseModalProps> = ({
  gameMode,
  onResume,
  onSelectMode,
  onRestart,
  onTitle,
}) => {
  const badge = MODE_BADGES[gameMode];
  const otherModes = (['classic', 'tutorial', 'practice'] as GameMode[]).filter((m) => m !== gameMode);

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d1016]/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pause-title"
    >
      <div className="w-full max-w-xs rounded-xl bg-[#1a1f28] border border-[#d4af63]/35 p-6 shadow-2xl text-center">
        <p
          className="text-[10px] font-semibold uppercase tracking-[0.2em]"
          style={{ color: badge.color }}
        >
          {badge.label}
        </p>
        <h2 id="pause-title" className="mt-1 font-display text-2xl text-[#f2ece1] tracking-wider">
          Jeda
        </h2>
        <div className="mt-6 flex flex-col gap-2.5">
          <button
            type="button"
            onClick={onResume}
            className="w-full rounded-lg bg-[#d4af63] py-2.5 text-sm font-semibold text-[#16120c] hover:bg-[#e3c177] transition-colors cursor-pointer"
          >
            Lanjutkan
          </button>
          {otherModes.map((mode) => (
            <button
              key={mode}
              type="button"
              onClick={() => onSelectMode(mode)}
              className={`w-full rounded-lg border py-2 text-sm font-medium transition-colors cursor-pointer ${
                mode === 'tutorial'
                  ? 'bg-[#1d2d2a] border-[#52c4a0]/45 text-[#d9f3ea] hover:border-[#52c4a0]'
                  : mode === 'practice'
                    ? 'bg-[#1a2634] border-[#6ba8e5]/45 text-[#d9ecff] hover:border-[#6ba8e5]'
                    : 'bg-[#2a251b] border-[#d4af63]/45 text-[#f5ecd6] hover:border-[#d4af63]'
              }`}
            >
              Pindah ke {MODE_LABELS[mode]}
            </button>
          ))}
          <button
            type="button"
            onClick={onRestart}
            className="w-full rounded-lg bg-[#252c38] border border-[#3a4252] py-2.5 text-sm font-medium text-[#f2ece1] hover:border-[#d4af63]/60 transition-colors cursor-pointer"
          >
            Mulai Ulang
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full rounded-lg py-2 text-xs text-[#b8ae99] hover:text-[#f2ece1] transition-colors cursor-pointer"
          >
            Kembali ke Judul
          </button>
        </div>
      </div>
    </div>
  );
};

interface GameOverModalProps {
  status: GameStatus;
  winner: Color | null;
  playerColor: Color;
  totalMoves: number;
  capturedCount: number;
  durationSec: number;
  difficulty: DifficultyConfig;
  gameMode: GameMode;
  onPlayAgain: () => void;
  onTitle: () => void;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export const GameOverModal: React.FC<GameOverModalProps> = ({
  status,
  winner,
  playerColor,
  totalMoves,
  capturedCount,
  durationSec,
  difficulty,
  gameMode,
  onPlayAgain,
  onTitle,
}) => {
  const isVictory = winner === playerColor;
  const isDraw = winner === null;

  const title = isDraw
    ? 'Seri'
    : isVictory
      ? 'Menang'
      : 'Skakmat';

  const subtitle =
    status === 'checkmate'
      ? isVictory
        ? 'Anda menaklukkan AI komputer.'
        : 'AI komputer memenangkan pertandingan.'
      : status === 'stalemate'
        ? 'Tidak ada langkah legal tersisa (Remis).'
        : status === 'draw_repetition'
          ? 'Posisi terulang tiga kali.'
          : status === 'draw_fifty'
            ? 'Aturan 50 langkah tanpa tangkapan atau gerak pion.'
            : 'Material tidak mencukupi untuk skakmat.';

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d1016]/78 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gameover-title"
    >
      <div className="w-full max-w-sm rounded-xl bg-[#1a1f28] border border-[#d4af63]/40 p-7 shadow-2xl text-center">
        <p
          className="text-[11px] font-semibold uppercase tracking-[0.2em]"
          style={{ color: isVictory ? '#5ea878' : isDraw ? '#d4af63' : '#d66862' }}
        >
          {status === 'checkmate' ? 'Pertandingan Selesai' : 'Hasil Imbang'}
        </p>
        <h2 id="gameover-title" className="mt-1 font-display text-3xl text-[#f2ece1] tracking-wider">
          {title}
        </h2>
        <p className="mt-2 text-xs text-[#b8ae99] leading-relaxed">
          {subtitle}
        </p>

        <div className="mt-5 grid grid-cols-3 gap-2 border-y border-[#2f3644] py-4 tabular-nums">
          <div>
            <div className="text-lg font-semibold text-[#f2ece1]">{totalMoves}</div>
            <div className="text-[10px] uppercase tracking-wider text-[#9c927f]">Langkah</div>
          </div>
          <div>
            <div className="text-lg font-semibold text-[#f2ece1]">{capturedCount}</div>
            <div className="text-[10px] uppercase tracking-wider text-[#9c927f]">Dimakan</div>
          </div>
          <div>
            <div className="text-lg font-semibold text-[#f2ece1]">{formatDuration(durationSec)}</div>
            <div className="text-[10px] uppercase tracking-wider text-[#9c927f]">Durasi</div>
          </div>
        </div>

        <p className="mt-3 text-xs text-[#b8ae99]">
          Mode: <span className="font-semibold text-[#f2ece1]">{MODE_LABELS[gameMode]}</span> · Level AI: <span className="font-semibold" style={{ color: difficulty.accentColor }}>{difficulty.label}</span> · ~{difficulty.elo} Elo
        </p>

        <div className="mt-5 flex flex-col gap-2.5">
          <button
            type="button"
            data-start="true"
            onClick={onPlayAgain}
            className="w-full rounded-lg bg-[#d4af63] py-2.5 text-sm font-semibold text-[#16120c] hover:bg-[#e3c177] transition-colors cursor-pointer"
          >
            Main Lagi
          </button>
          <button
            type="button"
            onClick={onTitle}
            className="w-full rounded-lg py-2 text-xs text-[#b8ae99] hover:text-[#f2ece1] transition-colors cursor-pointer"
          >
            Layar Utama
          </button>
        </div>
      </div>
    </div>
  );
};
