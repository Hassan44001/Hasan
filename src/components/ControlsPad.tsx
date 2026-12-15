import React from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Pause,
  Play,
  RotateCcw,
} from 'lucide-react';
import { Direction, GameState } from '../types/game';

interface ControlsPadProps {
  gameState: GameState;
  onMove: (dir: Direction) => void;
  onTogglePause: () => void;
  onRestart: () => void;
}

export const ControlsPad: React.FC<ControlsPadProps> = ({
  gameState,
  onMove,
  onTogglePause,
  onRestart,
}) => {
  const canMove = gameState === 'PLAYING';

  return (
    <div className="bg-[#121D19] border border-[#22352D] rounded-xl p-4 flex items-center justify-between gap-4">
      {/* Directional Pad for mouse & touch */}
      <div className="grid grid-cols-3 gap-1.5 w-[144px] shrink-0" role="group" aria-label="Snake movement controls">
        <div />
        <button
          type="button"
          onClick={() => onMove('UP')}
          disabled={!canMove}
          aria-label="Move Up"
          className="h-11 w-11 flex items-center justify-center rounded-lg bg-[#0D1713] border border-[#24382F] text-[#E5ECE8] hover:border-emerald-500/60 hover:text-emerald-300 active:scale-95 disabled:opacity-40 transition-all cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronUp className="w-5 h-5" />
        </button>
        <div />

        <button
          type="button"
          onClick={() => onMove('LEFT')}
          disabled={!canMove}
          aria-label="Move Left"
          className="h-11 w-11 flex items-center justify-center rounded-lg bg-[#0D1713] border border-[#24382F] text-[#E5ECE8] hover:border-emerald-500/60 hover:text-emerald-300 active:scale-95 disabled:opacity-40 transition-all cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronLeft className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => onMove('DOWN')}
          disabled={!canMove}
          aria-label="Move Down"
          className="h-11 w-11 flex items-center justify-center rounded-lg bg-[#0D1713] border border-[#24382F] text-[#E5ECE8] hover:border-emerald-500/60 hover:text-emerald-300 active:scale-95 disabled:opacity-40 transition-all cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronDown className="w-5 h-5" />
        </button>
        <button
          type="button"
          onClick={() => onMove('RIGHT')}
          disabled={!canMove}
          aria-label="Move Right"
          className="h-11 w-11 flex items-center justify-center rounded-lg bg-[#0D1713] border border-[#24382F] text-[#E5ECE8] hover:border-emerald-500/60 hover:text-emerald-300 active:scale-95 disabled:opacity-40 transition-all cursor-pointer disabled:cursor-not-allowed"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>

      {/* Quick Actions & Shortcut Reference */}
      <div className="flex flex-col items-end justify-between gap-3 flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePause}
            disabled={gameState === 'TITLE_MENU' || gameState === 'GAME_OVER'}
            className="h-10 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-[#1A2A24] border border-[#283F36] text-xs font-medium text-[#E5ECE8] hover:bg-[#21352E] disabled:opacity-40 transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:cursor-not-allowed"
          >
            {gameState === 'PAUSED' ? (
              <>
                <Play className="w-3.5 h-3.5 text-emerald-400" />
                <span>Resume</span>
              </>
            ) : (
              <>
                <Pause className="w-3.5 h-3.5 text-emerald-400" />
                <span>Pause</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onRestart}
            className="h-10 px-3.5 inline-flex items-center gap-1.5 rounded-lg bg-[#0D1713] border border-[#24382F] text-xs font-medium text-[#CBD7D1] hover:text-white hover:border-[#355246] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Restart</span>
          </button>
        </div>

        <p className="text-xs text-[#7D948A] text-right leading-relaxed">
          Move with Arrows, WASD, or swipe
          <br />
          Space to pause · R to restart
        </p>
      </div>
    </div>
  );
};
