import React from 'react';
import { AlertTriangle, ChevronDown, ChevronUp, Lightbulb, ShieldAlert, Swords, X } from 'lucide-react';
import { MoveExplanation } from '../game/moveExplainer';

interface MoveExplanationCardProps {
  explanation: MoveExplanation;
  collapsed: boolean;
  onToggleCollapse: () => void;
  onClose: () => void;
}

export const MoveExplanationCard: React.FC<MoveExplanationCardProps> = ({
  explanation,
  collapsed,
  onToggleCollapse,
  onClose,
}) => {
  const isHint = explanation.kind === 'hint';
  const isEnemy = explanation.kind === 'enemy';
  const isUrgentEnemy = isEnemy && explanation.isUrgent;

  const borderClass = isHint
    ? 'border-[#52c4a0]/55'
    : isUrgentEnemy
      ? 'border-[#e06b62]/65'
      : 'border-[#d4af63]/40';

  const labelColor = isHint
    ? 'text-[#52c4a0]'
    : isUrgentEnemy
      ? 'text-[#f0837a]'
      : 'text-[#d4af63]';

  const badgeBg = isHint
    ? 'bg-[#17302a] border-[#52c4a0]/35'
    : isUrgentEnemy
      ? 'bg-[#331a1a] border-[#e06b62]/40'
      : 'bg-[#232018] border-[#d4af63]/30';

  return (
    <div
      role="status"
      aria-live="polite"
      className={`pointer-events-auto mt-1.5 sm:mt-2 w-full max-w-[440px] lg:max-w-[272px] rounded-xl bg-[#12161d]/95 border ${borderClass} px-2.5 py-1.5 sm:px-3.5 sm:py-2.5 shadow-xl`}
    >
      <div className="flex items-center justify-between gap-1.5 sm:gap-2">
        <button
          type="button"
          onClick={onToggleCollapse}
          className="flex min-w-0 flex-1 items-center gap-1.5 sm:gap-2 text-left cursor-pointer"
          aria-expanded={!collapsed}
        >
          <span className={`flex h-5 w-5 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-md border ${badgeBg}`}>
            {isHint ? (
              <Lightbulb className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#52c4a0]" />
            ) : isUrgentEnemy ? (
              <ShieldAlert className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#f0837a]" />
            ) : (
              <Swords className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-[#d4af63]" />
            )}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap leading-none">
              <span className={`text-[9.5px] sm:text-[10px] font-semibold uppercase tracking-wider ${labelColor}`}>
                {explanation.headline}
              </span>
              <span className="text-[10.5px] sm:text-[11px] font-semibold text-[#f2ece1] tabular-nums">
                {explanation.pieceName} {explanation.fromAlg} → {explanation.toAlg}
              </span>
            </div>
          </div>
          {collapsed ? (
            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[#b8ae99]" />
          ) : (
            <ChevronUp className="h-3.5 w-3.5 shrink-0 text-[#b8ae99]" />
          )}
        </button>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup penjelasan"
          title="Tutup"
          className="flex h-5 w-5 sm:h-6 sm:w-6 shrink-0 items-center justify-center rounded-md text-[#9e9482] hover:bg-[#242a36] hover:text-[#f2ece1] transition-colors cursor-pointer"
        >
          <X className="h-3 w-3 sm:h-3.5 sm:w-3.5" />
        </button>
      </div>

      {!collapsed && (
        <div className="mt-1.5 sm:mt-2 space-y-1 sm:space-y-1.5 border-t border-[#28303e] pt-1.5 sm:pt-2 text-[10px] sm:text-xs leading-[1.28] sm:leading-snug text-[#e8dfce]">
          <p>
            <span className={`font-semibold ${labelColor}`}>
              {isHint ? 'Mengapa ke sana: ' : 'Tujuan langkah: '}
            </span>
            {explanation.whySquare}
          </p>
          <p className="text-[#cfc5b2]">
            <span className="font-semibold text-[#f2ece1]">
              Mengapa pakai {explanation.pieceName}:{' '}
            </span>
            {explanation.whyPiece}
          </p>
          {explanation.enemyPlan && (
            <p className="rounded-md bg-[#1a212c] border border-[#344054] px-1.5 py-0.5 sm:px-2 sm:py-1 text-[10px] sm:text-[11px] leading-[1.26] sm:leading-snug text-[#dce4f0]">
              <span className={`font-semibold ${isHint ? 'text-[#6bd4b4]' : 'text-[#e3c177]'}`}>
                {isHint ? 'Incaran lanjutan: ' : 'Mau ke mana / incar apa: '}
              </span>
              {explanation.enemyPlan}
            </p>
          )}
          {explanation.warning && (
            <p className="flex items-start gap-1.5 rounded-md bg-[#2f1a1a] border border-[#e06b62]/35 px-1.5 py-0.5 sm:px-2 sm:py-1 text-[10px] sm:text-[11px] text-[#f5b4ad]">
              <AlertTriangle className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0 mt-0.5 text-[#f0837a]" />
              <span>{explanation.warning}</span>
            </p>
          )}
        </div>
      )}
    </div>
  );
};
