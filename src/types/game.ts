export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type Direction = 'UP' | 'DOWN' | 'LEFT' | 'RIGHT';

export type Difficulty = 'RELAXED' | 'STANDARD' | 'TURBO';

export type WallMode = 'SOLID' | 'WRAP';

export type FoodType = 'APPLE' | 'GOLDEN' | 'BERRY';

export interface Point {
  x: number;
  y: number;
}

export interface FoodItem {
  id: string;
  position: Point;
  type: FoodType;
  points: number;
  growth: number;
  spawnedAt: number;
  expiresAt: number | null;
}

export interface FloatingPopup {
  id: string;
  x: number;
  y: number;
  text: string;
  color: string;
  createdAt: number;
}

export interface FoodLogEntry {
  id: string;
  type: FoodType;
  label: string;
  points: number;
  position: Point;
  reactionMs: number;
  streak: number;
}

export interface FoodTrackingSnapshot {
  target: FoodItem;
  distanceTiles: number;
  dx: number;
  dy: number;
  bearingLabel: string;
  angleDeg: number;
  bonusRemainingMs: number | null;
  bonusDurationMs: number | null;
}

export interface GameStats {
  score: number;
  highScore: number;
  applesEaten: number;
  goldenEaten: number;
  berriesEaten: number;
  totalFoodEaten: number;
  streak: number;
  bestStreak: number;
  avgCaptureMs: number;
  movesCount: number;
  deathReason: string | null;
}
