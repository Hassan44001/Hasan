import React, { useEffect, useRef } from 'react';
import {
  Direction,
  FloatingPopup,
  FoodItem,
  GameState,
  Point,
  WallMode,
} from '../types/game';
import { FOOD_META, GRID_SIZE } from '../utils/gameLogic';

interface SnakeCanvasProps {
  snake: Point[];
  prevSnake: Point[];
  direction: Direction;
  foods: FoodItem[];
  popups: FloatingPopup[];
  gameState: GameState;
  wallMode: WallMode;
  showGuideLine: boolean;
  tickProgressRef: React.MutableRefObject<number>;
  onSwipeDirection: (dir: Direction) => void;
}

function interpolateSegment(prev: Point, curr: Point, t: number): Point {
  const dx = curr.x - prev.x;
  const dy = curr.y - prev.y;
  // Avoid interpolating across portal wrap edges
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
    return curr;
  }
  return {
    x: prev.x + dx * t,
    y: prev.y + dy * t,
  };
}

export const SnakeCanvas: React.FC<SnakeCanvasProps> = ({
  snake,
  prevSnake,
  direction,
  foods,
  popups,
  gameState,
  wallMode,
  showGuideLine,
  tickProgressRef,
  onSwipeDirection,
}) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);

  // Store latest props in refs so the 60fps render loop never drops frames on React re-renders
  const stateRef = useRef({
    snake,
    prevSnake,
    direction,
    foods,
    popups,
    gameState,
    wallMode,
    showGuideLine,
  });

  useEffect(() => {
    stateRef.current = {
      snake,
      prevSnake,
      direction,
      foods,
      popups,
      gameState,
      wallMode,
      showGuideLine,
    };
  }, [snake, prevSnake, direction, foods, popups, gameState, wallMode, showGuideLine]);

  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const resizeCanvas = () => {
      const rect = container.getBoundingClientRect();
      const size = Math.floor(Math.min(rect.width, rect.height));
      if (size <= 0) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = size * dpr;
      canvas.height = size * dpr;
      canvas.style.width = `${size}px`;
      canvas.style.height = `${size}px`;
    };

    resizeCanvas();
    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(container);

    let rafId = 0;

    const draw = (now: number) => {
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        rafId = requestAnimationFrame(draw);
        return;
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const cssWidth = canvas.width / dpr;
      const cssHeight = canvas.height / dpr;
      const cell = cssWidth / GRID_SIZE;

      ctx.save();
      ctx.scale(dpr, dpr);

      const {
        snake: currSnake,
        prevSnake: oldSnake,
        direction: dir,
        foods: activeFoods,
        popups: activePopups,
        gameState: gState,
        wallMode: wMode,
        showGuideLine: guide,
      } = stateRef.current;

      // 1. Arena Background
      ctx.fillStyle = '#0D1713';
      ctx.fillRect(0, 0, cssWidth, cssHeight);

      // Subtle checkerboard micro-tiles for tactile grid readability
      for (let y = 0; y < GRID_SIZE; y++) {
        for (let x = 0; x < GRID_SIZE; x++) {
          if ((x + y) % 2 === 0) {
            ctx.fillStyle = 'rgba(255, 255, 255, 0.016)';
            ctx.fillRect(x * cell, y * cell, cell, cell);
          }
        }
      }

      // Subtle grid hairlines
      ctx.strokeStyle = 'rgba(148, 163, 184, 0.055)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < GRID_SIZE; i++) {
        const pos = Math.round(i * cell) + 0.5;
        ctx.moveTo(pos, 0);
        ctx.lineTo(pos, cssHeight);
        ctx.moveTo(0, pos);
        ctx.lineTo(cssWidth, pos);
      }
      ctx.stroke();

      // Wall mode border visual cue (dashed emerald for wrap portals, solid slate for walls)
      if (wMode === 'WRAP') {
        ctx.save();
        ctx.strokeStyle = 'rgba(16, 185, 129, 0.35)';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        ctx.strokeRect(1, 1, cssWidth - 2, cssHeight - 2);
        ctx.restore();
      }

      // Determine interpolation t
      const rawT = gState === 'PLAYING' ? tickProgressRef.current : 1;
      const t = Math.max(0, Math.min(1, rawT));

      const interpPoints: Point[] = currSnake.map((seg, idx) => {
        const prevSeg = oldSnake[idx] ?? oldSnake[oldSnake.length - 1] ?? seg;
        return interpolateSegment(prevSeg, seg, t);
      });

      const headPt = interpPoints[0];

      // 2. Live Food Tracking Visual Guide Line + Reticle
      if (guide && headPt && activeFoods.length > 0) {
        const primaryFood =
          activeFoods.find((f) => f.type === 'GOLDEN') ?? activeFoods[0];
        const hx = (headPt.x + 0.5) * cell;
        const hy = (headPt.y + 0.5) * cell;
        const fx = (primaryFood.position.x + 0.5) * cell;
        const fy = (primaryFood.position.y + 0.5) * cell;

        // Subtle dashed trajectory line from head to tracked food
        ctx.save();
        ctx.strokeStyle =
          primaryFood.type === 'GOLDEN'
            ? 'rgba(245, 158, 11, 0.25)'
            : 'rgba(16, 185, 129, 0.18)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([4, 5]);
        ctx.beginPath();
        ctx.moveTo(hx, hy);
        ctx.lineTo(fx, fy);
        ctx.stroke();

        // Corner tracking reticle around primary food
        const pad = cell * 0.14;
        const rx = primaryFood.position.x * cell - pad;
        const ry = primaryFood.position.y * cell - pad;
        const rw = cell + pad * 2;
        const corner = Math.max(4, cell * 0.22);

        ctx.setLineDash([]);
        ctx.strokeStyle =
          primaryFood.type === 'GOLDEN'
            ? 'rgba(245, 158, 11, 0.65)'
            : 'rgba(16, 185, 129, 0.48)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        // Top-left
        ctx.moveTo(rx, ry + corner);
        ctx.lineTo(rx, ry);
        ctx.lineTo(rx + corner, ry);
        // Top-right
        ctx.moveTo(rx + rw - corner, ry);
        ctx.lineTo(rx + rw, ry);
        ctx.lineTo(rx + rw, ry + corner);
        // Bottom-right
        ctx.moveTo(rx + rw, ry + rw - corner);
        ctx.lineTo(rx + rw, ry + rw);
        ctx.lineTo(rx + rw - corner, ry + rw);
        // Bottom-left
        ctx.moveTo(rx + corner, ry + rw);
        ctx.lineTo(rx, ry + rw);
        ctx.lineTo(rx, ry + rw - corner);
        ctx.stroke();
        ctx.restore();
      }

      // 3. Render Foods
      activeFoods.forEach((food) => {
        const cx = (food.position.x + 0.5) * cell;
        const cy = (food.position.y + 0.5) * cell;
        const pulse = 1 + Math.sin(now * 0.006) * 0.07;
        const radius = cell * 0.34 * pulse;
        const meta = FOOD_META[food.type];

        // Soft ambient glow
        const grad = ctx.createRadialGradient(cx, cy, radius * 0.2, cx, cy, cell * 0.72);
        grad.addColorStop(0, `${meta.color}44`);
        grad.addColorStop(1, `${meta.color}00`);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.72, 0, Math.PI * 2);
        ctx.fill();

        if (food.type === 'GOLDEN' && food.expiresAt !== null) {
          const total = food.expiresAt - food.spawnedAt;
          const remaining = Math.max(0, food.expiresAt - now);
          const ratio = total > 0 ? remaining / total : 0;

          // Countdown arc
          ctx.save();
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.85)';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.arc(
            cx,
            cy,
            cell * 0.44,
            -Math.PI / 2,
            -Math.PI / 2 + Math.PI * 2 * ratio
          );
          ctx.stroke();
          ctx.restore();

          // Diamond/star citrus body
          ctx.fillStyle = meta.color;
          ctx.beginPath();
          ctx.arc(cx, cy, radius * 0.92, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#FEF3C7';
          ctx.beginPath();
          ctx.arc(cx - radius * 0.25, cy - radius * 0.25, radius * 0.26, 0, Math.PI * 2);
          ctx.fill();
        } else if (food.type === 'BERRY') {
          // Faceted azure berry
          ctx.fillStyle = meta.color;
          ctx.beginPath();
          ctx.moveTo(cx, cy - radius);
          ctx.lineTo(cx + radius, cy);
          ctx.lineTo(cx, cy + radius);
          ctx.lineTo(cx - radius, cy);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = '#E0F2FE';
          ctx.beginPath();
          ctx.arc(cx - radius * 0.2, cy - radius * 0.2, radius * 0.22, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Crimson apple with stem leaf
          ctx.fillStyle = meta.color;
          ctx.beginPath();
          ctx.arc(cx, cy + cell * 0.03, radius, 0, Math.PI * 2);
          ctx.fill();

          // Highlight
          ctx.fillStyle = 'rgba(255, 255, 255, 0.38)';
          ctx.beginPath();
          ctx.arc(cx - radius * 0.3, cy - radius * 0.22, radius * 0.25, 0, Math.PI * 2);
          ctx.fill();

          // Stem + leaf
          ctx.strokeStyle = '#84CC16';
          ctx.lineWidth = Math.max(1.5, cell * 0.08);
          ctx.beginPath();
          ctx.moveTo(cx, cy - radius * 0.72);
          ctx.quadraticCurveTo(cx + cell * 0.14, cy - cell * 0.42, cx + cell * 0.22, cy - cell * 0.32);
          ctx.stroke();
        }
      });

      // 4. Render Articulated Snake Body (tail to head)
      const totalSegs = interpPoints.length;
      for (let i = totalSegs - 1; i >= 0; i--) {
        const pt = interpPoints[i];
        const cx = (pt.x + 0.5) * cell;
        const cy = (pt.y + 0.5) * cell;
        const ratio = totalSegs > 1 ? i / (totalSegs - 1) : 0;

        // Taper gently toward the tail
        const sizeFactor = i === 0 ? 0.86 : 0.8 - ratio * 0.22;
        const segSize = cell * sizeFactor;
        const half = segSize / 2;
        const cornerR = segSize * (i === 0 ? 0.38 : 0.34);

        // Color gradient from bright emerald head to deep forest tail
        const r = Math.round(16 - ratio * 10);
        const g = Math.round(185 - ratio * 75);
        const b = Math.round(129 - ratio * 48);
        ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;

        // Draw rounded square segment
        ctx.beginPath();
        ctx.roundRect(cx - half, cy - half, segSize, segSize, cornerR);
        ctx.fill();

        if (i === 0) {
          // Subtle inner sheen on head
          ctx.strokeStyle = 'rgba(209, 250, 229, 0.35)';
          ctx.lineWidth = 1.2;
          ctx.stroke();

          // Eyes oriented in direction of travel
          const eyeOffsetForward = segSize * 0.18;
          const eyeOffsetSide = segSize * 0.22;
          const eyeRadius = Math.max(1.8, segSize * 0.11);

          let e1x = cx;
          let e1y = cy;
          let e2x = cx;
          let e2y = cy;

          if (dir === 'RIGHT') {
            e1x = cx + eyeOffsetForward;
            e1y = cy - eyeOffsetSide;
            e2x = cx + eyeOffsetForward;
            e2y = cy + eyeOffsetSide;
          } else if (dir === 'LEFT') {
            e1x = cx - eyeOffsetForward;
            e1y = cy - eyeOffsetSide;
            e2x = cx - eyeOffsetForward;
            e2y = cy + eyeOffsetSide;
          } else if (dir === 'UP') {
            e1x = cx - eyeOffsetSide;
            e1y = cy - eyeOffsetForward;
            e2x = cx + eyeOffsetSide;
            e2y = cy - eyeOffsetForward;
          } else {
            e1x = cx - eyeOffsetSide;
            e1y = cy + eyeOffsetForward;
            e2x = cx + eyeOffsetSide;
            e2y = cy + eyeOffsetForward;
          }

          ctx.fillStyle = '#052E16';
          ctx.beginPath();
          ctx.arc(e1x, e1y, eyeRadius, 0, Math.PI * 2);
          ctx.arc(e2x, e2y, eyeRadius, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = '#ECFDF5';
          ctx.beginPath();
          ctx.arc(e1x - eyeRadius * 0.2, e1y - eyeRadius * 0.2, eyeRadius * 0.38, 0, Math.PI * 2);
          ctx.arc(e2x - eyeRadius * 0.2, e2y - eyeRadius * 0.2, eyeRadius * 0.38, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 5. Floating Score Popups
      activePopups.forEach((p) => {
        const age = now - p.createdAt;
        const progress = Math.min(1, age / 750);
        if (progress >= 1) return;
        const px = (p.x + 0.5) * cell;
        const py = (p.y + 0.2) * cell - progress * cell * 0.9;
        ctx.save();
        ctx.globalAlpha = 1 - progress;
        ctx.font = `700 ${Math.max(11, Math.round(cell * 0.44))}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = p.color;
        ctx.fillText(p.text, px, py);
        ctx.restore();
      });

      ctx.restore();
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(rafId);
      observer.disconnect();
    };
  }, [tickProgressRef]);

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
  };

  const handleTouchEnd = (e: React.TouchEvent<HTMLDivElement>) => {
    const start = touchStartRef.current;
    const touch = e.changedTouches[0];
    touchStartRef.current = null;
    if (!start || !touch) return;

    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;
    const absX = Math.abs(dx);
    const absY = Math.abs(dy);

    if (Math.max(absX, absY) < 22) return;
    if (absX > absY) {
      onSwipeDirection(dx > 0 ? 'RIGHT' : 'LEFT');
    } else {
      onSwipeDirection(dy > 0 ? 'DOWN' : 'UP');
    }
  };

  return (
    <div
      ref={containerRef}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative w-full aspect-square max-h-[640px] flex items-center justify-center rounded-xl overflow-hidden border border-[#22352D] bg-[#0D1713] touch-none select-none"
    >
      <canvas ref={canvasRef} className="block" />
    </div>
  );
};
