import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { ControlsPad } from './components/ControlsPad';
import { FoodTrackerPanel } from './components/FoodTrackerPanel';
import { SnakeCanvas } from './components/SnakeCanvas';
import {
  Difficulty,
  Direction,
  FloatingPopup,
  FoodItem,
  FoodLogEntry,
  GameState,
  GameStats,
  Point,
  WallMode,
} from './types/game';
import {
  computeFoodTracking,
  computeTickIntervalMs,
  createInitialSnake,
  DIFFICULTY_LABELS,
  FOOD_META,
  getNextHead,
  GRID_SIZE,
  isOppositeDirection,
  loadHighScore,
  loadPrefs,
  pointsEqual,
  saveHighScore,
  savePrefs,
  spawnFood,
  STREAK_WINDOW_MS,
  wrapPoint,
} from './utils/gameLogic';
import { soundEngine } from './utils/sound';

export default function App() {
  const initialPrefs = useMemo(() => loadPrefs(), []);

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [difficulty, setDifficulty] = useState<Difficulty>(initialPrefs.difficulty);
  const [wallMode, setWallMode] = useState<WallMode>(initialPrefs.wallMode);
  const [showGuideLine, setShowGuideLine] = useState<boolean>(
    initialPrefs.showGuideLine
  );
  const [muted, setMuted] = useState<boolean>(initialPrefs.muted);
  const [showRulesModal, setShowRulesModal] = useState<boolean>(false);

  const [snake, setSnake] = useState<Point[]>(() => createInitialSnake());
  const [prevSnake, setPrevSnake] = useState<Point[]>(() => createInitialSnake());
  const [direction, setDirection] = useState<Direction>('RIGHT');
  const [foods, setFoods] = useState<FoodItem[]>(() => {
    const startSnake = createInitialSnake();
    const first = spawnFood(startSnake, 'APPLE', performance.now());
    return first ? [first] : [];
  });
  const [popups, setPopups] = useState<FloatingPopup[]>([]);
  const [foodLog, setFoodLog] = useState<FoodLogEntry[]>([]);
  const [isNewBest, setIsNewBest] = useState<boolean>(false);

  const [stats, setStats] = useState<GameStats>(() => ({
    score: 0,
    highScore: loadHighScore(),
    applesEaten: 0,
    goldenEaten: 0,
    berriesEaten: 0,
    totalFoodEaten: 0,
    streak: 0,
    bestStreak: 0,
    avgCaptureMs: 0,
    movesCount: 0,
    deathReason: null,
  }));

  const [nowTick, setNowTick] = useState<number>(() => performance.now());

  // Mutable refs for deterministic 60fps loop & buffered turn inputs
  const snakeRef = useRef<Point[]>(snake);
  const directionRef = useRef<Direction>(direction);
  const dirQueueRef = useRef<Direction[]>([]);
  const foodsRef = useRef<FoodItem[]>(foods);
  const statsRef = useRef<GameStats>(stats);
  const pendingGrowthRef = useRef<number>(0);
  const lastEatTimeRef = useRef<number>(0);
  const totalCaptureTimeRef = useRef<number>(0);
  const tickProgressRef = useRef<number>(1);
  const lastStepTimeRef = useRef<number>(performance.now());
  const gameStateRef = useRef<GameState>(gameState);

  useEffect(() => {
    soundEngine.setMuted(muted);
  }, [muted]);

  useEffect(() => {
    savePrefs({ difficulty, wallMode, showGuideLine, muted });
  }, [difficulty, wallMode, showGuideLine, muted]);

  useEffect(() => {
    gameStateRef.current = gameState;
  }, [gameState]);

  const startNewGame = useCallback(() => {
    const now = performance.now();
    const freshSnake = createInitialSnake();
    const firstFood = spawnFood(freshSnake, 'APPLE', now);
    const freshFoods = firstFood ? [firstFood] : [];
    const savedBest = loadHighScore();

    snakeRef.current = freshSnake;
    directionRef.current = 'RIGHT';
    dirQueueRef.current = [];
    foodsRef.current = freshFoods;
    pendingGrowthRef.current = 0;
    lastEatTimeRef.current = now;
    totalCaptureTimeRef.current = 0;
    lastStepTimeRef.current = now;
    tickProgressRef.current = 0;

    const resetStats: GameStats = {
      score: 0,
      highScore: savedBest,
      applesEaten: 0,
      goldenEaten: 0,
      berriesEaten: 0,
      totalFoodEaten: 0,
      streak: 0,
      bestStreak: 0,
      avgCaptureMs: 0,
      movesCount: 0,
      deathReason: null,
    };
    statsRef.current = resetStats;

    setSnake(freshSnake);
    setPrevSnake(freshSnake);
    setDirection('RIGHT');
    setFoods(freshFoods);
    setPopups([]);
    setFoodLog([]);
    setIsNewBest(false);
    setStats(resetStats);
    setShowRulesModal(false);
    setNowTick(now);
    setGameState('PLAYING');
  }, []);

  const queueDirection = useCallback((nextDir: Direction) => {
    if (gameStateRef.current !== 'PLAYING') return;
    const queue = dirQueueRef.current;
    const lastPlanned = queue.length > 0 ? queue[queue.length - 1] : directionRef.current;
    if (nextDir === lastPlanned || isOppositeDirection(nextDir, lastPlanned)) {
      return;
    }
    if (queue.length < 2) {
      queue.push(nextDir);
      soundEngine.playTurn();
    }
  }, []);

  const togglePause = useCallback(() => {
    setGameState((prev) => {
      if (prev === 'PLAYING') {
        soundEngine.playPause(true);
        return 'PAUSED';
      }
      if (prev === 'PAUSED') {
        lastStepTimeTimeSync();
        soundEngine.playPause(false);
        return 'PLAYING';
      }
      return prev;
    });
  }, []);

  const lastStepTimeTimeSync = () => {
    lastStepTimeRef.current = performance.now();
    tickProgressRef.current = 0;
  };

  // Keyboard controls (Arrows / WASD / Space / P / R / M)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key;
      if (
        ['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(key)
      ) {
        e.preventDefault();
      }

      if (key === 'ArrowUp' || key === 'w' || key === 'W') {
        queueDirection('UP');
      } else if (key === 'ArrowDown' || key === 's' || key === 'S') {
        queueDirection('DOWN');
      } else if (key === 'ArrowLeft' || key === 'a' || key === 'A') {
        queueDirection('LEFT');
      } else if (key === 'ArrowRight' || key === 'd' || key === 'D') {
        queueDirection('RIGHT');
      } else if (key === ' ' || key === 'p' || key === 'P') {
        if (gameStateRef.current === 'TITLE_MENU' || gameStateRef.current === 'GAME_OVER') {
          startNewGame();
        } else {
          togglePause();
        }
      } else if (key === 'r' || key === 'R') {
        startNewGame();
      } else if (key === 'm' || key === 'M') {
        setMuted((m) => !m);
      } else if (key === 'Escape') {
        setShowRulesModal(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [queueDirection, startNewGame, togglePause]);

  const tickIntervalMs = computeTickIntervalMs(difficulty, stats.totalFoodEaten);

  // Core fixed-timestep game loop
  useEffect(() => {
    if (gameState !== 'PLAYING') return;

    let rafId = 0;
    lastStepTimeRef.current = performance.now();

    const stepLoop = (now: number) => {
      const currentStats = statsRef.current;
      const interval = computeTickIntervalMs(difficulty, currentStats.totalFoodEaten);
      const elapsed = now - lastStepTimeRef.current;
      tickProgressRef.current = Math.min(1, elapsed / interval);

      if (elapsed >= interval) {
        lastStepTimeRef.current = now - (elapsed % interval);
        tickProgressRef.current = 0;

        // 1. Pop next queued direction
        const nextDir = dirQueueRef.current.shift() ?? directionRef.current;
        directionRef.current = nextDir;
        setDirection(nextDir);

        const currSnake = snakeRef.current;
        let nextHead = getNextHead(currSnake[0], nextDir);

        // 2. Wall collision / wrap handling
        if (wallMode === 'WRAP') {
          nextHead = wrapPoint(nextHead);
        } else if (
          nextHead.x < 0 ||
          nextHead.x >= GRID_SIZE ||
          nextHead.y < 0 ||
          nextHead.y >= GRID_SIZE
        ) {
          soundEngine.playGameOver();
          const finalStats: GameStats = {
            ...currentStats,
            deathReason: 'Hit the arena wall',
          };
          statsRef.current = finalStats;
          setStats(finalStats);
          setGameState('GAME_OVER');
          return;
        }

        // 3. Check if eating food at nextHead
        const activeFoods = foodsRef.current.filter(
          (f) => f.expiresAt === null || f.expiresAt > now
        );
        const eatenIdx = activeFoods.findIndex((f) =>
          pointsEqual(f.position, nextHead)
        );
        const eatenFood = eatenIdx >= 0 ? activeFoods[eatenIdx] : null;

        // Body segments to check self-collision (tail moves away unless growing)
        const willGrow = pendingGrowthRef.current > 0 || eatenFood !== null;
        const bodyToCheck = willGrow ? currSnake : currSnake.slice(0, -1);
        const hitSelf = bodyToCheck.some((seg) => pointsEqual(seg, nextHead));

        if (hitSelf) {
          soundEngine.playGameOver();
          const finalStats: GameStats = {
            ...currentStats,
            deathReason: 'Collided with your own tail',
          };
          statsRef.current = finalStats;
          setStats(finalStats);
          setGameState('GAME_OVER');
          return;
        }

        // 4. Advance snake
        const nextSnake = [nextHead, ...currSnake];
        if (pendingGrowthRef.current > 0) {
          pendingGrowthRef.current -= 1;
        } else if (!eatenFood) {
          nextSnake.pop();
        } else {
          // If eatenFood grants >1 growth (e.g. Golden Citrus +2), keep tail and queue remaining growth
          if (eatenFood.growth > 1) {
            pendingGrowthRef.current += eatenFood.growth - 1;
          }
        }

        setPrevSnake(currSnake);
        snakeRef.current = nextSnake;
        setSnake(nextSnake);

        // 5. Handle food consumption, streak, log & respawning
        let nextFoods = [...activeFoods];
        let nextStats: GameStats = {
          ...currentStats,
          movesCount: currentStats.movesCount + 1,
        };

        if (eatenFood) {
          nextFoods.splice(eatenIdx, 1);

          const reactionMs = Math.max(200, Math.round(now - lastEatTimeRef.current));
          const withinStreakWindow = reactionMs <= STREAK_WINDOW_MS;
          const nextStreak = withinStreakWindow ? currentStats.streak + 1 : 1;
          const streakMultiplier = 1 + Math.min(4, Math.floor((nextStreak - 1) / 2)) * 0.25;
          const earnedPoints = Math.round(eatenFood.points * streakMultiplier);

          lastEatTimeRef.current = now;
          totalCaptureTimeRef.current += reactionMs;

          const nextTotalFood = currentStats.totalFoodEaten + 1;
          const nextScore = currentStats.score + earnedPoints;
          const beatRecord = nextScore > currentStats.highScore;
          const nextHigh = beatRecord ? nextScore : currentStats.highScore;

          if (beatRecord) {
            saveHighScore(nextHigh);
            setIsNewBest(true);
          }

          nextStats = {
            ...nextStats,
            score: nextScore,
            highScore: nextHigh,
            applesEaten:
              currentStats.applesEaten + (eatenFood.type === 'APPLE' ? 1 : 0),
            berriesEaten:
              currentStats.berriesEaten + (eatenFood.type === 'BERRY' ? 1 : 0),
            goldenEaten:
              currentStats.goldenEaten + (eatenFood.type === 'GOLDEN' ? 1 : 0),
            totalFoodEaten: nextTotalFood,
            streak: nextStreak,
            bestStreak: Math.max(currentStats.bestStreak, nextStreak),
            avgCaptureMs: Math.round(totalCaptureTimeRef.current / nextTotalFood),
          };

          soundEngine.playEat(nextStreak, eatenFood.type === 'GOLDEN');

          // Spawn floating popup
          const meta = FOOD_META[eatenFood.type];
          setPopups((prev) => [
            ...prev.filter((p) => now - p.createdAt < 750),
            {
              id: eatenFood.id,
              x: eatenFood.position.x,
              y: eatenFood.position.y,
              text: `+${earnedPoints}`,
              color: meta.color,
              createdAt: now,
            },
          ]);

          // Record in food capture log
          setFoodLog((prev) => [
            {
              id: eatenFood.id,
              type: eatenFood.type,
              label: meta.label,
              points: earnedPoints,
              position: eatenFood.position,
              reactionMs,
              streak: nextStreak,
            },
            ...prev.slice(0, 14),
          ]);

          // Ensure primary food (Apple or Berry) exists
          const hasPrimary = nextFoods.some(
            (f) => f.type === 'APPLE' || f.type === 'BERRY'
          );
          if (!hasPrimary) {
            const occupied = [...nextSnake, ...nextFoods.map((f) => f.position)];
            const nextPrimaryType = nextTotalFood % 4 === 0 ? 'BERRY' : 'APPLE';
            const spawned = spawnFood(occupied, nextPrimaryType, now);
            if (spawned) nextFoods.push(spawned);
          }

          // Periodically spawn a timed Golden Citrus bonus every 5 foods
          const hasGolden = nextFoods.some((f) => f.type === 'GOLDEN');
          if (!hasGolden && nextTotalFood % 5 === 0) {
            const occupied = [...nextSnake, ...nextFoods.map((f) => f.position)];
            const golden = spawnFood(occupied, 'GOLDEN', now);
            if (golden) nextFoods.push(golden);
          }
        } else {
          // Ensure primary food is always present even if somehow missing
          if (nextFoods.length === 0) {
            const spawned = spawnFood(nextSnake, 'APPLE', now);
            if (spawned) nextFoods.push(spawned);
          }
        }

        foodsRef.current = nextFoods;
        setFoods(nextFoods);
        statsRef.current = nextStats;
        setStats(nextStats);
        setNowTick(now);
      } else if (foodsRef.current.some((f) => f.expiresAt !== null)) {
        // Keep bonus timer bar ticking smoothly in HUD
        setNowTick(now);
      }

      rafId = requestAnimationFrame(stepLoop);
    };

    rafId = requestAnimationFrame(stepLoop);
    return () => cancelAnimationFrame(rafId);
  }, [gameState, difficulty, wallMode]);

  const tracking = useMemo(
    () => computeFoodTracking(snake[0], foods, wallMode, nowTick),
    [snake, foods, wallMode, nowTick]
  );

  const primaryCtaLabel =
    gameState === 'PLAYING'
      ? 'Pause'
      : gameState === 'PAUSED'
        ? 'Resume'
        : gameState === 'GAME_OVER'
          ? 'Play Again'
          : 'Start Game';

  const handlePrimaryCta = () => {
    if (gameState === 'PLAYING' || gameState === 'PAUSED') {
      togglePause();
    } else {
      startNewGame();
    }
  };

  return (
    <div className="min-h-screen bg-[#0B1310] text-[#F1F5F3] flex flex-col">
      {/* Three-Zone Top Bar */}
      <header className="border-b border-[#1C2C25] bg-[#0B1310]/95">
        <div className="max-w-[1200px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single-element brand wordmark */}
          <span
            className="text-xl font-bold tracking-tight text-[#F1F5F3] whitespace-nowrap shrink-0"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Verdant Snake
          </span>

          {/* Zone 2: Concise single-line text nav actions */}
          <nav className="hidden sm:flex items-center gap-6 text-sm font-medium text-[#93A89E]">
            <button
              type="button"
              onClick={() => setShowRulesModal((v) => !v)}
              className="hover:text-[#F1F5F3] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Rules
            </button>
            <button
              type="button"
              onClick={() => setShowGuideLine((v) => !v)}
              className="hover:text-[#F1F5F3] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {showGuideLine ? 'Tracking Guide On' : 'Tracking Guide Off'}
            </button>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              className="inline-flex items-center gap-1.5 hover:text-[#F1F5F3] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {muted ? (
                <VolumeX className="w-4 h-4 text-[#7D948A]" aria-hidden="true" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
              )}
              <span>{muted ? 'Audio Off' : 'Audio On'}</span>
            </button>
          </nav>

          {/* Zone 3: Single primary action */}
          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#062217] text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {primaryCtaLabel}
            </button>
          </div>
        </div>
      </header>

      {/* Main Arena Layout */}
      <main className="flex-1 w-full max-w-[1200px] mx-auto px-4 sm:px-6 py-6 flex items-center justify-center">
        <div className="w-full grid grid-cols-1 lg:grid-cols-[minmax(0,640px)_360px] justify-center items-start gap-6">
          {/* Dominant Focal Anchor: Game Canvas + State Overlays */}
          <div className="relative w-full max-w-[640px] mx-auto">
            <SnakeCanvas
              snake={snake}
              prevSnake={prevSnake}
              direction={direction}
              foods={foods}
              popups={popups}
              gameState={gameState}
              wallMode={wallMode}
              showGuideLine={showGuideLine}
              tickProgressRef={tickProgressRef}
              onSwipeDirection={queueDirection}
            />

            {/* Title Menu Overlay */}
            {gameState === 'TITLE_MENU' && (
              <div className="absolute inset-0 rounded-xl bg-[#0B1310]/88 backdrop-blur-sm flex items-center justify-center p-6">
                <div className="w-full max-w-sm text-center space-y-5">
                  <div className="space-y-2">
                    <h1
                      className="text-3xl sm:text-4xl font-bold tracking-tight text-[#F1F5F3]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Navigate &amp; Collect
                    </h1>
                    <p className="text-sm text-[#9CB0A6] leading-relaxed">
                      Steer with Arrows, WASD, or swipe. Follow the live food tracker
                      to build streaks and capture timed Golden Citrus.
                    </p>
                  </div>

                  {/* Pace Selection */}
                  <div className="space-y-2 text-left">
                    <span className="block text-xs font-medium text-[#93A89E]">
                      Starting Pace
                    </span>
                    <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[#121D19] border border-[#22352D]">
                      {(['RELAXED', 'STANDARD', 'TURBO'] as Difficulty[]).map(
                        (level) => (
                          <button
                            key={level}
                            type="button"
                            onClick={() => setDifficulty(level)}
                            className={`py-2 px-2 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                              difficulty === level
                                ? 'bg-emerald-500 text-[#062217] font-semibold'
                                : 'text-[#9CB0A6] hover:text-white'
                            }`}
                          >
                            {DIFFICULTY_LABELS[level]}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Wall Rule Selection */}
                  <div className="space-y-2 text-left">
                    <span className="block text-xs font-medium text-[#93A89E]">
                      Arena Boundary
                    </span>
                    <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#121D19] border border-[#22352D]">
                      <button
                        type="button"
                        onClick={() => setWallMode('SOLID')}
                        className={`py-2 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          wallMode === 'SOLID'
                            ? 'bg-emerald-500 text-[#062217] font-semibold'
                            : 'text-[#9CB0A6] hover:text-white'
                        }`}
                      >
                        Solid Walls
                      </button>
                      <button
                        type="button"
                        onClick={() => setWallMode('WRAP')}
                        className={`py-2 px-3 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                          wallMode === 'WRAP'
                            ? 'bg-emerald-500 text-[#062217] font-semibold'
                            : 'text-[#9CB0A6] hover:text-white'
                        }`}
                      >
                        Wrap Portals
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={startNewGame}
                    className="w-full py-3 px-6 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#062217] font-semibold text-sm transition-colors cursor-pointer"
                  >
                    Start Game
                  </button>
                </div>
              </div>
            )}

            {/* Paused Overlay */}
            {gameState === 'PAUSED' && (
              <div className="absolute inset-0 rounded-xl bg-[#0B1310]/80 backdrop-blur-sm flex items-center justify-center p-6">
                <div className="w-full max-w-xs text-center space-y-5">
                  <div className="space-y-1">
                    <h2
                      className="text-2xl font-bold text-[#F1F5F3]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Game Paused
                    </h2>
                    <p className="text-xs text-[#93A89E] font-mono tabular-nums">
                      Score {stats.score} · Length {snake.length}
                    </p>
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={togglePause}
                      className="w-full py-2.5 px-5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#062217] font-semibold text-sm transition-colors cursor-pointer"
                    >
                      Resume
                    </button>
                    <button
                      type="button"
                      onClick={startNewGame}
                      className="w-full py-2.5 px-5 rounded-lg bg-[#16241E] hover:bg-[#1E3129] border border-[#273E34] text-[#E5ECE8] font-medium text-sm transition-colors cursor-pointer"
                    >
                      Restart Run
                    </button>
                    <button
                      type="button"
                      onClick={() => setGameState('TITLE_MENU')}
                      className="w-full py-2 text-xs font-medium text-[#93A89E] hover:text-white transition-colors cursor-pointer"
                    >
                      Change Rules &amp; Pace
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Game Over Overlay */}
            {gameState === 'GAME_OVER' && (
              <div className="absolute inset-0 rounded-xl bg-[#0B1310]/88 backdrop-blur-sm flex items-center justify-center p-6">
                <div className="w-full max-w-sm text-center space-y-5">
                  <div className="space-y-1.5">
                    <p className="text-xs font-medium text-red-400">
                      {stats.deathReason ?? 'Run ended'}
                    </p>
                    <h2
                      className="text-3xl font-bold text-[#F1F5F3]"
                      style={{ fontFamily: 'var(--font-display)' }}
                    >
                      Game Over
                    </h2>
                    {isNewBest && (
                      <p className="text-xs font-semibold text-amber-400">
                        New Personal Best
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-3 gap-3 py-3 border-y border-[#22352D]">
                    <div>
                      <div className="text-xs text-[#7D948A]">Final Score</div>
                      <div className="mt-0.5 text-xl font-bold text-[#F1F5F3] font-mono tabular-nums">
                        {stats.score}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#7D948A]">Best</div>
                      <div className="mt-0.5 text-xl font-bold text-emerald-400 font-mono tabular-nums">
                        {stats.highScore}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#7D948A]">Foods</div>
                      <div className="mt-0.5 text-xl font-bold text-[#F1F5F3] font-mono tabular-nums">
                        {stats.totalFoodEaten}
                      </div>
                    </div>
                  </div>

                  <div className="text-xs text-[#93A89E] font-mono tabular-nums">
                    Final Length {snake.length} · Best Streak {stats.bestStreak}x
                  </div>

                  <div className="flex flex-col gap-2.5">
                    <button
                      type="button"
                      onClick={startNewGame}
                      className="w-full py-3 px-6 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-[#062217] font-semibold text-sm transition-colors cursor-pointer"
                    >
                      Play Again
                    </button>
                    <button
                      type="button"
                      onClick={() => setGameState('TITLE_MENU')}
                      className="w-full py-2 text-xs font-medium text-[#93A89E] hover:text-white transition-colors cursor-pointer"
                    >
                      Change Pace or Boundary
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Right HUD & Controls Column */}
          <div className="w-full max-w-[640px] lg:max-w-none mx-auto flex flex-col gap-4">
            <FoodTrackerPanel
              stats={stats}
              snakeLength={snake.length}
              tickMs={tickIntervalMs}
              tracking={tracking}
              foodLog={foodLog}
              gameState={gameState}
              showGuideLine={showGuideLine}
              onToggleGuideLine={() => setShowGuideLine((v) => !v)}
            />

            <ControlsPad
              gameState={gameState}
              onMove={queueDirection}
              onTogglePause={togglePause}
              onRestart={startNewGame}
            />

            {/* Compact unboxed footer metadata for current rule context */}
            <div className="px-1 flex items-center justify-between text-xs text-[#7D948A]">
              <span>
                {DIFFICULTY_LABELS[difficulty]} ·{' '}
                {wallMode === 'WRAP' ? 'Wrap Portals' : 'Solid Walls'}
              </span>
              <span className="font-mono tabular-nums">
                {GRID_SIZE}×{GRID_SIZE} Grid
              </span>
            </div>
          </div>
        </div>
      </main>

      {/* Lightweight Rules & Scoring Modal */}
      {showRulesModal && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="rules-heading"
          onClick={() => setShowRulesModal(false)}
        >
          <div
            className="w-full max-w-md rounded-xl bg-[#121D19] border border-[#24382F] p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2
                id="rules-heading"
                className="text-lg font-bold text-[#F1F5F3]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                How to Play
              </h2>
              <button
                type="button"
                onClick={() => setShowRulesModal(false)}
                className="text-xs font-medium text-[#93A89E] hover:text-white cursor-pointer"
              >
                Close
              </button>
            </div>

            <div className="space-y-3 text-sm text-[#CBD7D1] leading-relaxed">
              <p>
                Steer the snake across the 20×20 grid using Arrow keys, WASD,
                swipe gestures, or the directional pad.
              </p>
              <div className="pt-2 border-t border-[#1E2F28] space-y-1.5 text-xs">
                <div className="flex items-center justify-between">
                  <span>
                    <span className="text-red-400 mr-1.5">●</span>Crimson Apple
                  </span>
                  <span className="font-mono tabular-nums text-[#93A89E]">
                    +10 pts · +1 length
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>
                    <span className="text-sky-400 mr-1.5">◆</span>Azure Berry (every
                    4th)
                  </span>
                  <span className="font-mono tabular-nums text-[#93A89E]">
                    +15 pts · +1 length
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>
                    <span className="text-amber-400 mr-1.5">★</span>Golden Citrus
                    (timed)
                  </span>
                  <span className="font-mono tabular-nums text-[#93A89E]">
                    +35 pts · +2 length
                  </span>
                </div>
              </div>
              <p className="pt-2 border-t border-[#1E2F28] text-xs text-[#93A89E]">
                Collect consecutive foods within 6.5 seconds to build a combo
                streak multiplier up to 2.0x.
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
