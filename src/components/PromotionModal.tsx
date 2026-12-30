import React from 'react';
import { Color, PIECE_NAMES_ID, PieceType } from '../game/types';
import { ChessPieceSvg } from './ChessIcons';

interface PromotionModalProps {
  color: Color;
  onSelect: (piece: PieceType) => void;
  onCancel: () => void;
}

const CHOICES: PieceType[] = ['q', 'r', 'b', 'n'];

export const PromotionModal: React.FC<PromotionModalProps> = ({ color, onSelect, onCancel }) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#0d1016]/75 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="promotion-title"
    >
      <div className="w-full max-w-sm rounded-xl bg-[#1a1f28] border border-[#d4af63]/35 p-6 shadow-2xl">
        <h2 id="promotion-title" className="font-display text-xl text-center text-[#f2ece1] tracking-wide">
          Promosi Pion
        </h2>
        <p className="mt-1 text-center text-xs text-[#b8ae99]">
          Pilih bidak pengganti
        </p>
        <div className="mt-5 grid grid-cols-4 gap-2.5">
          {CHOICES.map((type) => (
            <button
              key={type}
              type="button"
              onClick={() => onSelect(type)}
              className="flex flex-col items-center gap-2 rounded-lg bg-[#242a36] border border-[#3a4252] py-3.5 px-2 text-[#f2ece1] hover:border-[#d4af63] hover:bg-[#2c3342] transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#d4af63]"
            >
              <ChessPieceSvg
                type={type}
                fill={color === 'w' ? '#f2e8d4' : '#2f3540'}
                stroke={color === 'w' ? '#1c1813' : '#d4af63'}
                className="w-9 h-9"
              />
              <span className="text-[11px] font-medium whitespace-nowrap">
                {PIECE_NAMES_ID[type]}
              </span>
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={onCancel}
          className="mt-4 w-full py-2 text-xs text-[#b8ae99] hover:text-[#f2ece1] transition-colors cursor-pointer"
        >
          Batal
        </button>
      </div>
    </div>
  );
};
