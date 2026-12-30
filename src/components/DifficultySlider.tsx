import React from 'react';
import { soundSynth } from '../audio/soundSynth';
import { DIFFICULTY_LEVELS, DifficultyConfig } from '../game/types';

interface DifficultySliderProps {
  value: number; // 0..4
  onChange: (nextIndex: number) => void;
  compact?: boolean;
  showDescription?: boolean;
}

/**
 * Custom 5-tier Difficulty Slider with a visible graduated line directly
 * ABOVE the slider thumb showing: Easy, Medium, Hard, Expert, Advance.
 */
export const DifficultySlider: React.FC<DifficultySliderProps> = ({
  value,
  onChange,
  compact = false,
  showDescription = false,
}) => {
  const safeValue = Math.max(0, Math.min(DIFFICULTY_LEVELS.length - 1, Math.round(value)));
  const current: DifficultyConfig = DIFFICULTY_LEVELS[safeValue];
  const progressPct = (safeValue / (DIFFICULTY_LEVELS.length - 1)) * 100;

  const handleSet = (idx: number) => {
    const clamped = Math.max(0, Math.min(DIFFICULTY_LEVELS.length - 1, idx));
    if (clamped !== safeValue) {
      soundSynth.unlock();
      soundSynth.playSliderTick(clamped);
      onChange(clamped);
    }
  };

  return (
    <div
      className={`w-full select-none ${compact ? 'px-1' : 'px-1'}`}
      style={{ '--slider-accent': current.accentColor } as React.CSSProperties}
    >
      {/* Top header row: label & live Elo readout */}
      <div className={`flex items-baseline justify-between gap-3 ${compact ? 'mb-1' : 'mb-2'}`}>
        <span className="text-[11px] font-semibold tracking-[0.14em] uppercase text-[#c9bfa9]">
          Tingkat Kesulitan AI
        </span>
        <span className="text-xs tabular-nums flex items-center gap-1.5 whitespace-nowrap">
          <span className="font-semibold" style={{ color: current.accentColor }}>
            {current.label}
          </span>
          <span className="text-[#8e8575]" aria-hidden="true">·</span>
          <span className="text-[#d6ccb8]">~{current.elo} Elo</span>
        </span>
      </div>

      {/* Tier labels aligned directly above the graduated difficulty line */}
      <div className={`relative flex items-end justify-between ${compact ? 'mb-1' : 'mb-1.5'}`}>
        {DIFFICULTY_LEVELS.map((tier, idx) => {
          const isActive = idx === safeValue;
          const isPassed = idx <= safeValue;
          const alignClass =
            idx === 0
              ? 'text-left'
              : idx === DIFFICULTY_LEVELS.length - 1
                ? 'text-right'
                : 'text-center';
          return (
            <button
              key={tier.id}
              type="button"
              onClick={() => handleSet(idx)}
              aria-pressed={isActive}
              aria-label={`Set level ${tier.label}`}
              className={`group flex flex-col ${
                idx === 0
                  ? 'items-start'
                  : idx === DIFFICULTY_LEVELS.length - 1
                    ? 'items-end'
                    : 'items-center'
              } ${alignClass} cursor-pointer bg-transparent border-0 p-0 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-[#d4af63] rounded`}
            >
              <span
                className={`text-[11px] sm:text-xs font-medium tracking-wide transition-colors whitespace-nowrap ${
                  isActive
                    ? 'font-semibold text-[#f5efe2]'
                    : isPassed
                      ? 'text-[#c9bfa9] group-hover:text-[#f5efe2]'
                      : 'text-[#878073] group-hover:text-[#cfc6b4]'
                }`}
              >
                {tier.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Graduated difficulty line directly ABOVE the slider thumb */}
      <div className={`relative w-full ${compact ? 'h-4' : 'h-4.5'} flex items-end`} aria-hidden="true">
        {/* Base multi-tier graduated scale line aligned to thumb center travel range (11px..100%-11px) */}
        <div
          className="relative h-[3px] rounded-full overflow-hidden mx-[11px] flex-1"
          style={{
            background:
              'linear-gradient(90deg, rgba(94,168,120,0.34) 0%, rgba(126,178,184,0.34) 25%, rgba(212,175,99,0.34) 50%, rgba(217,138,74,0.34) 75%, rgba(201,90,82,0.34) 100%)',
          }}
        >
          {/* Active filled line segment up to current level */}
          <div
            className="h-full rounded-full transition-all duration-150 ease-out"
            style={{
              width: `${progressPct}%`,
              background:
                'linear-gradient(90deg, #5ea878 0%, #7eb2b8 25%, #d4af63 50%, #d98a4a 75%, #c95a52 100%)',
            }}
          />
        </div>

        {/* Vertical tick marks rising along the graduated scale line */}
        {DIFFICULTY_LEVELS.map((tier, idx) => {
          const pct = (idx / (DIFFICULTY_LEVELS.length - 1)) * 100;
          const isActive = idx === safeValue;
          const isPassed = idx <= safeValue;
          return (
            <span
              key={tier.id}
              className="absolute bottom-0 -translate-x-1/2 rounded-full transition-all duration-150"
              style={{
                left: `calc(${pct}% + ${11 - (pct / 100) * 22}px)`,
                width: isActive ? '2.5px' : '1.5px',
                height: isActive ? '12px' : '8px',
                backgroundColor: isPassed ? tier.accentColor : 'rgba(201,191,169,0.35)',
              }}
            />
          );
        })}

        {/* Downward pointer triangle centered directly above slider thumb */}
        <span
          className="absolute -bottom-[6px] -translate-x-1/2 transition-all duration-150 ease-out"
          style={{
            left: `calc(${progressPct}% + ${11 - (progressPct / 100) * 22}px)`,
            width: 0,
            height: 0,
            borderLeft: '5px solid transparent',
            borderRight: '5px solid transparent',
            borderTop: `6px solid ${current.accentColor}`,
          }}
        />
      </div>

      {/* Actual interactive slider knob track right beneath the graduated line */}
      <div className="relative w-full h-7 flex items-center mt-0.5">
        {/* Track groove aligned to thumb travel range */}
        <div className="pointer-events-none absolute inset-x-[11px] h-[6px] rounded-full bg-[#2b313d] border border-[#3d4554]/80 overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-150 ease-out"
            style={{
              width: `${progressPct}%`,
              backgroundColor: current.accentColor,
              opacity: 0.9,
            }}
          />
        </div>

        <input
          type="range"
          min={0}
          max={DIFFICULTY_LEVELS.length - 1}
          step={1}
          value={safeValue}
          onChange={(e) => handleSet(parseInt(e.target.value, 10))}
          data-testid="difficulty-slider"
          aria-label="Tingkat kesulitan AI catur"
          aria-valuetext={`${current.label} (${current.elo} Elo)`}
          className="chess-range relative z-10"
        />
      </div>

      {showDescription && (
        <p className="mt-1.5 text-center text-xs text-[#b8ae99] leading-snug">
          {current.description}
        </p>
      )}
    </div>
  );
};
