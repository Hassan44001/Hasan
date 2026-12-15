import {
  Difficulty,
  Direction,
  FoodItem,
  FoodTrackingSnapshot,
  FoodType,
  Point,
  WallMode,
} from '../types/game';

export const GRID_SIZE = 20;
export const BONUS_DURATION_MS = 12000;
export const STREAK_WINDOW_MS = 6500;

export const HIGH_SCORE_STORAGE_KEY = 'verdant_snake_high_score_v1';
export const PREFS_STORAGE_KEY = 'verdant_snake_prefs_v1';

export const DIFFICULTY_BASE_MS: Record<Difficulty, number> = {
  RELAXED: 235,
  STANDARD: 185,
  TURBO: 130,
};

export const DIFFICULTY_LABELS: Record<Difficulty, string> = {
  RELAXED: 'Relaxed',
  STANDARD: 'Standard',
  TURBO: 'Turbo',
};

export const FOOD_META: Record<
  FoodType,
  { label: string; points: number; growth: number; color: string; symbol: string }
> = {
  APPLE: {
    label: 'Crimson Apple',
    points: 10,
    growth: 1,
    color: '#EF4444',
    symbol: '●',
  },
  BERRY: {
    label: 'Azure Berry',
    points: 15,
    growth: 1,
    color: '#38BDF8',
    symbol: '◆',
  },
  GOLDEN: {
    label: 'Golden Citrus',
    points: 35,
    growth: 2,
    color: '#F59E0B',
    symbol: '★',
  },
};

export function createInitialSnake(): Point[] {
  const centerY = Math.floor(GRID_SIZE / 2);
  return [
    { x: 5, y: centerY },
    { x: 4, y: centerY },
    { x: 3, y: centerY },
    { x: 2, y: centerY },
  ];
}

export function isOppositeDirection(a: Direction, b: Direction): boolean {
  return (
    (a === 'UP' && b === 'DOWN') ||
    (a === 'DOWN' && b === 'UP') ||
    (a === 'LEFT' && b === 'RIGHT') ||
    (a === 'RIGHT' && b === 'LEFT')
  );
}

export function getNextHead(head: Point, direction: Direction): Point {
  switch (direction) {
    case 'UP':
      return { x: head.x, y: head.y - 1 };
    case 'DOWN':
      return { x: head.x, y: head.y + 1 };
    case 'LEFT':
      return { x: head.x - 1, y: head.y };
    case 'RIGHT':
      return { x: head.x + 1, y: head.y };
  }
}

export function wrapPoint(pt: Point): Point {
  return {
    x: (pt.x + GRID_SIZE) % GRID_SIZE,
    y: (pt.y + GRID_SIZE) % GRID_SIZE,
  };
}

export function pointsEqual(a: Point, b: Point): boolean {
  return a.x === b.x && a.y === b.y;
}

export function spawnFood(
  occupied: Point[],
  type: FoodType,
  now: number
): FoodItem | null {
  const occupiedSet = new Set(occupied.map((p) => `${p.x},${p.y}`));
  const available: Point[] = [];

  for (let y = 0; y < GRID_SIZE; y++) {
    for (let x = 0; x < GRID_SIZE; x++) {
      if (!occupiedSet.has(`${x},${y}`)) {
        available.push({ x, y });
      }
    }
  }

  if (available.length === 0) return null;

  const chosen = available[Math.floor(Math.random() * available.length)];
  const meta = FOOD_META[type];

  return {
    id: `${type}_${now}_${Math.random().toString(36).slice(2, 7)}`,
    position: chosen,
    type,
    points: meta.points,
    growth: meta.growth,
    spawnedAt: now,
    expiresAt: type === 'GOLDEN' ? now + BONUS_DURATION_MS : null,
  };
}

export function computeTickIntervalMs(
  difficulty: Difficulty,
  totalFoodEaten: number
): number {
  const base = DIFFICULTY_BASE_MS[difficulty];
  const speedup = Math.min(35, Math.floor(totalFoodEaten * 0.7));
  return Math.max(95, base - speedup);
}

export function computeFoodTracking(
  head: Point,
  foods: FoodItem[],
  wallMode: WallMode,
  now: number
): FoodTrackingSnapshot | null {
  if (foods.length === 0) return null;

  // Prioritize active golden citrus if present, otherwise nearest primary food
  const golden = foods.find((f) => f.type === 'GOLDEN');
  const primary = golden ?? foods[0];

  let dx = primary.position.x - head.x;
  let dy = primary.position.y - head.y;

  if (wallMode === 'WRAP') {
    if (Math.abs(dx) > GRID_SIZE / 2) {
      dx = dx > 0 ? dx - GRID_SIZE : dx + GRID_SIZE;
    }
    if (Math.abs(dy) > GRID_SIZE / 2) {
      dy = dy > 0 ? dy - GRID_SIZE : dy + GRID_SIZE;
    }
  }

  const distanceTiles = Math.abs(dx) + Math.abs(dy);
  const angleRad = Math.atan2(dy, dx);
  const angleDeg = (angleRad * 180) / Math.PI;

  const bearingLabel = getCompassBearing(dx, dy);
  const bonusRemainingMs =
    primary.expiresAt !== null ? Math.max(0, primary.expiresAt - now) : null;

  return {
    target: primary,
    distanceTiles,
    dx,
    dy,
    bearingLabel,
    angleDeg,
    bonusRemainingMs,
    bonusDurationMs: primary.expiresAt !== null ? BONUS_DURATION_MS : null,
  };
}

function getCompassBearing(dx: number, dy: number): string {
  if (dx === 0 && dy === 0) return 'ON TARGET';
  const horiz = dx > 0 ? 'E' : dx < 0 ? 'W' : '';
  const vert = dy > 0 ? 'S' : dy < 0 ? 'N' : '';
  return `${vert}${horiz}`;
}

export function loadHighScore(): number {
  try {
    const raw = localStorage.getItem(HIGH_SCORE_STORAGE_KEY);
    const parsed = raw ? parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function saveHighScore(score: number): void {
  try {
    localStorage.setItem(HIGH_SCORE_STORAGE_KEY, String(score));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadPrefs(): {
  difficulty: Difficulty;
  wallMode: WallMode;
  showGuideLine: boolean;
  muted: boolean;
} {
  try {
    const raw = localStorage.getItem(PREFS_STORAGE_KEY);
    if (!raw) {
      return {
        difficulty: 'STANDARD',
        wallMode: 'SOLID',
        showGuideLine: true,
        muted: false,
      };
    }
    const parsed = JSON.parse(raw);
    return {
      difficulty:
        parsed.difficulty === 'RELAXED' ||
        parsed.difficulty === 'STANDARD' ||
        parsed.difficulty === 'TURBO'
          ? parsed.difficulty
          : 'STANDARD',
      wallMode: parsed.wallMode === 'WRAP' ? 'WRAP' : 'SOLID',
      showGuideLine: typeof parsed.showGuideLine === 'boolean' ? parsed.showGuideLine : true,
      muted: typeof parsed.muted === 'boolean' ? parsed.muted : false,
    };
  } catch {
    return {
      difficulty: 'STANDARD',
      wallMode: 'SOLID',
      showGuideLine: true,
      muted: false,
    };
  }
}

export function savePrefs(prefs: {
  difficulty: Difficulty;
  wallMode: WallMode;
  showGuideLine: boolean;
  muted: boolean;
}): void {
  try {
    localStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}
