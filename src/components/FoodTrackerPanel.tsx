import React from 'react';
import { ArrowUp, Compass, Crosshair } from 'lucide-react';
import {
  FoodLogEntry,
  FoodTrackingSnapshot,
  GameState,
  GameStats,
} from '../types/game';
import { FOOD_META } from '../utils/gameLogic';

interface FoodTrackerPanelProps {
  stats: GameStats;
  snakeLength: number;
  tickMs: number;
  tracking: FoodTrackingSnapshot | null;
  foodLog: FoodLogEntry[];
  gameState: GameState;
  showGuideLine: boolean;
  onToggleGuideLine: () => void;
}

export const FoodTrackerPanel: React.FC<FoodTrackerPanelProps> = ({
  stats,
  snakeLength,
  tickMs,
  tracking,
  foodLog,
  gameState,
  showGuideLine,
  onToggleGuideLine,
}) => {
  const speedTilesPerSec = (1000 / tickMs).toFixed(1);
  const bonusPct =
    tracking && tracking.bonusRemainingMs !== null && tracking.bonusDurationMs
      ? Math.max(
          0,
          Math.min(100, (tracking.bonusRemainingMs / tracking.bonusDurationMs) * 100)
        )
      : null;

  return (
    <aside className="flex flex-col gap-5 bg-[#121D19] border border-[#22352D] rounded-xl p-5">
      {/* Primary Score & Snake Metrics */}
      <div>
        <div className="flex items-baseline justify-between gap-4">
          <h2 className="text-xs font-medium text-[#93A89E]">Score</h2>
          <span className="text-xs text-[#93A89E] font-mono tabular-nums">
            Best {stats.highScore}
          </span>
        </div>

        <div className="mt-1 flex items-baseline justify-between gap-3">
          <span className="text-4xl font-bold tracking-tight text-[#F1F5F3] font-mono tabular-nums">
            {stats.score}
          </span>
          <span className="text-xs text-[#93A89E] font-mono tabular-nums">
            {stats.streak > 1 ? `${stats.streak}x streak` : '1x base'}
          </span>
        </div>

        <div className="mt-4 pt-3 border-t border-[#1E2F28] grid grid-cols-3 gap-3 text-left">
          <div>
            <div className="text-xs text-[#7D948A]">Length</div>
            <div className="mt-0.5 text-base font-semibold text-[#E5ECE8] font-mono tabular-nums">
              {snakeLength}
            </div>
          </div>
          <div>
            <div className="text-xs text-[#7D948A]">Pace</div>
            <div className="mt-0.5 text-base font-semibold text-[#E5ECE8] font-mono tabular-nums">
              {speedTilesPerSec} t/s
            </div>
          </div>
          <div>
            <div className="text-xs text-[#7D948A]">Avg Catch</div>
            <div className="mt-0.5 text-base font-semibold text-[#E5ECE8] font-mono tabular-nums">
              {stats.avgCaptureMs > 0
                ? `${(stats.avgCaptureMs / 1000).toFixed(1)}s`
                : '—'}
            </div>
          </div>
        </div>
      </div>

      {/* Live Food Tracking Radar */}
      <div className="pt-4 border-t border-[#1E2F28]">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 text-sm font-semibold text-[#F1F5F3]">
            <Compass className="w-4 h-4 text-emerald-400" aria-hidden="true" />
            <span>Food Tracking</span>
          </div>
          <button
            type="button"
            onClick={onToggleGuideLine}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#93A89E] hover:text-[#F1F5F3] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{showGuideLine ? 'Hide Guide' : 'Show Guide'}</span>
          </button>
        </div>

        {tracking ? (
          <div className="mt-3 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {/* Directional Bearing Compass Arrow */}
                <div
                  className="w-10 h-10 rounded-lg bg-[#0D1713] border border-[#22352D] flex items-center justify-center shrink-0"
                  aria-label={`Bearing ${tracking.bearingLabel}`}
                >
                  <ArrowUp
                    className="w-4 h-4 text-emerald-400 transition-transform duration-150"
                    style={{
                      transform: `rotate(${tracking.angleDeg + 90}deg)`,
                    }}
                  />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-medium text-[#F1F5F3] truncate">
                    {FOOD_META[tracking.target.type].label}
                  </div>
                  <div className="text-xs text-[#93A89E] font-mono tabular-nums">
                    Grid ({tracking.target.position.x}, {tracking.target.position.y}) ·{' '}
                    {tracking.bearingLabel}
                  </div>
                </div>
              </div>

              <div className="text-right shrink-0">
                <div className="text-lg font-semibold text-emerald-400 font-mono tabular-nums">
                  {tracking.distanceTiles}
                </div>
                <div className="text-xs text-[#7D948A]">tiles away</div>
              </div>
            </div>

            {bonusPct !== null && tracking.bonusRemainingMs !== null && (
              <div>
                <div className="flex items-center justify-between text-xs text-amber-400 font-mono tabular-nums">
                  <span>Bonus Citrus Window</span>
                  <span>{(tracking.bonusRemainingMs / 1000).toFixed(1)}s</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#0D1713] overflow-hidden">
                  <div
                    className="h-full bg-amber-400 transition-all duration-100"
                    style={{ width: `${bonusPct}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        ) : (
          <p className="mt-2 text-xs text-[#7D948A]">
            {gameState === 'TITLE_MENU'
              ? 'Start the game to track active food coordinates and distance.'
              : 'Scanning arena for next spawn.'}
          </p>
        )}

        {/* Food Breakdown Tally */}
        <div className="mt-4 pt-3 border-t border-[#1E2F28] flex items-center justify-between text-xs text-[#93A89E] font-mono tabular-nums">
          <span>
            <span className="text-red-400" aria-hidden="true">
              ●
            </span>{' '}
            Apples {stats.applesEaten}
          </span>
          <span aria-hidden="true" className="text-[#354E43]">
            ·
          </span>
          <span>
            <span className="text-sky-400" aria-hidden="true">
              ◆
            </span>{' '}
            Berries {stats.berriesEaten}
          </span>
          <span aria-hidden="true" className="text-[#354E43]">
            ·
          </span>
          <span>
            <span className="text-amber-400" aria-hidden="true">
              ★
            </span>{' '}
            Golden {stats.goldenEaten}
          </span>
        </div>
      </div>

      {/* Recent Food Captures Log */}
      <div className="pt-4 border-t border-[#1E2F28]">
        <div className="flex items-center justify-between">
          <h3 className="text-xs font-medium text-[#93A89E]">Recent Captures</h3>
          <span className="text-xs text-[#7D948A] font-mono tabular-nums">
            Total {stats.totalFoodEaten}
          </span>
        </div>

        {foodLog.length === 0 ? (
          <p className="mt-2.5 text-xs text-[#6B8278]">
            No food collected yet in this run.
          </p>
        ) : (
          <ul className="mt-2.5 space-y-2">
            {foodLog.slice(0, 4).map((entry) => {
              const meta = FOOD_META[entry.type];
              return (
                <li
                  key={entry.id}
                  className="flex items-center justify-between text-xs text-[#CBD7D1]"
                >
                  <span className="flex items-center gap-2 min-w-0 truncate">
                    <span style={{ color: meta.color }} aria-hidden="true">
                      {meta.symbol}
                    </span>
                    <span className="truncate">{entry.label}</span>
                    <span className="text-[#6B8278] font-mono tabular-nums">
                      ({entry.position.x},{entry.position.y})
                    </span>
                  </span>
                  <span className="font-mono tabular-nums text-emerald-400 shrink-0 ml-2">
                    +{entry.points}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </aside>
  );
};
