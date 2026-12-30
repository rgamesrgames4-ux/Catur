import React from 'react';
import { PieceType } from '../game/types';

export function TitleLockup({ className = '' }: { className?: string }) {
  return (
    <div className={`flex flex-col items-center ${className}`}>
      <svg
        viewBox="0 0 320 112"
        className="w-[240px] sm:w-[300px] h-auto"
        role="img"
        aria-label="Catur 3D"
      >
        <defs>
          <linearGradient id="goldLeaf" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#f5e3b0" />
            <stop offset="55%" stopColor="#d4af63" />
            <stop offset="100%" stopColor="#9f7a38" />
          </linearGradient>
        </defs>
        {/* Minimalist crown crest */}
        <g transform="translate(160, 26)">
          <line x1="-68" y1="16" x2="-24" y2="16" stroke="#d4af63" strokeWidth="1.2" opacity="0.6" />
          <line x1="24" y1="16" x2="68" y2="16" stroke="#d4af63" strokeWidth="1.2" opacity="0.6" />
          <path
            d="M-16 14 L-20 -2 L-9 5 L0 -12 L9 5 L20 -2 L16 14 Z"
            fill="url(#goldLeaf)"
            stroke="#1b140d"
            strokeWidth="1.4"
            strokeLinejoin="round"
          />
          <rect x="-15" y="15" width="30" height="4" rx="1.5" fill="url(#goldLeaf)" />
          <circle cx="0" cy="-16" r="2.8" fill="#f5e3b0" />
        </g>
        {/* Display wordmark */}
        <text
          x="160"
          y="88"
          textAnchor="middle"
          fill="#f2ece1"
          stroke="#0f1218"
          strokeWidth="4"
          paintOrder="stroke fill"
          style={{
            fontFamily: '"Cinzel", Georgia, serif',
            fontWeight: 700,
            fontSize: '46px',
            letterSpacing: '0.14em',
          }}
        >
          CATUR
        </text>
        <text
          x="160"
          y="108"
          textAnchor="middle"
          fill="#d4af63"
          style={{
            fontFamily: '"Plus Jakarta Sans", sans-serif',
            fontWeight: 600,
            fontSize: '12px',
            letterSpacing: '0.38em',
          }}
        >
          EDISI 3D
        </text>
      </svg>
    </div>
  );
}

export function ChessPieceSvg({
  type,
  fill = '#f2ece1',
  stroke = '#161a22',
  className = 'w-6 h-6',
}: {
  type: PieceType;
  fill?: string;
  stroke?: string;
  className?: string;
}) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      {type === 'k' && (
        <path
          d="M5.5 18.5L4.5 9l4 3.5L12 5l3.5 7.5 4-3.5-1 9.5h-13zM6 20h12v1.6H6V20z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
      {type === 'q' && (
        <path
          d="M5 7h2.5v3h2V6.5h5V10h2V7H19l-1.5 11.5h-11L5 7zm1 12.5h12V21H6v-1.5z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
      {type === 'r' && (
        <path
          d="M6 4h3v2.5h2V4h2v2.5h2V4h3v5l-2 1.5V18l1.5 1.5V21h-11v-1.5L8 18v-7.5L6 9V4z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
      {type === 'b' && (
        <path
          d="M10.4 2.8h3.2v3.1h-3.2V2.8zM8.5 8.5L12 5.5l3.5 3-1 5.2L16 20v1.5H8V20l1.5-6.3-1-5.2zm1.5 1.5l4 2.8"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
      {type === 'n' && (
        <path
          d="M15.8 4l-1 2.2c2.1 1.4 3.2 3.8 3.2 6.8v5H6.8l2-4.5c-.8-.6-1.9-.5-2.6-.1l-1.2-2.3L9.5 6l2.8-1.5L15.8 4zM6 19.5h12.5V21H6v-1.5z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
      {type === 'p' && (
        <path
          d="M8.8 5h6.4v6.2H8.8V5zm.4 7h5.6l-1 4.2L16.5 19v2h-9v-2l2.7-2.8-1-4.2z"
          fill={fill}
          stroke={stroke}
          strokeWidth="1.2"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
