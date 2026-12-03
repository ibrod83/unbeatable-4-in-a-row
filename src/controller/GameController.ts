import { chooseDefaultAiMove } from "../ai/defaultAi";
import type { AiMoveChooser, AiMoveResult } from "../ai/types";
import {
  applyMove,
  createInitialGame,
  getLegalMoves
} from "../game-core/game";
import { resolveStarter, type RandomSource } from "../game-core/starter";
import { getAiLevel, PLAYER_IDS } from "../game-core/types";
import type {
  AiLevel,
  GameSetup,
  GameState,
  PlayerId
} from "../game-core/types";

export const DEFAULT_AI_THINKING_DELAY_MS = 1000;

export type GameSnapshot =
  | {
      phase: "setup";
      setup: GameSetup;
      game: null;
      resolvedStarter: null;
      aiThinking: false;
      lastError: string | null;
    }
  | {
      phase: "playing";
      setup: GameSetup;
      game: GameState;
      resolvedStarter: PlayerId;
      openingPlayers: GameSetup["players"];
      playersChangedAfterOpening: boolean;
      editingPlayers: boolean;
      legalMoves: number[];
      aiThinking: boolean;
      lastError: string | null;
    };

type PlayingSnapshot = Extract<GameSnapshot, { phase: "playing" }>;

export type GameController = {
  getSnapshot(): GameSnapshot;
  subscribe(listener: () => void): () => void;
  startGame(setup: GameSetup): void;
  dropPiece(column: number): void;
  beginPlayerEdit(): void;
  applyPlayerEdit(players: GameSetup["players"]): void;
  cancelPlayerEdit(): void;
  restart(): void;
  resetToSetup(): void;
};

export type { AiMoveChooser, AiMoveResult };

type Scheduler = (callback: () => void, delay: number) => unknown;

export type ControllerOptions = {
  random?: RandomSource;
  aiDelayMs?: number;
  scheduler?: Scheduler;
  chooseMove?: AiMoveChooser;
};

export function createDefaultSetup(): GameSetup {
  return {
    startMode: "yellow",
    players: {
      red: {
        id: "red",
        kind: "human"
      },
      yellow: {
        id: "yellow",
        kind: "ai",
        aiLevel: "very_hard"
      }
    }
  };
}

export function createGameController(options: ControllerOptions = {}): GameController {
  return new ConnectFourController(options);
}

class ConnectFourController implements GameController {
  private snapshot: GameSnapshot;
  private readonly listeners = new Set<() => void>();
  private readonly random: RandomSource;
  private readonly scheduler: Scheduler;
  private readonly chooseMove: AiMoveChooser;
  private readonly aiDelayMs: number;
  private aiAbortController: AbortController | null = null;
  private turnToken = 0;

  constructor(options: ControllerOptions) {
    this.random = options.random ?? Math.random;
    this.scheduler = options.scheduler ?? ((callback, delay) => window.setTimeout(callback, delay));
    this.chooseMove = options.chooseMove ?? chooseDefaultAiMove;
    this.aiDelayMs = options.aiDelayMs ?? DEFAULT_AI_THINKING_DELAY_MS;
    this.snapshot = {
      phase: "setup",
      setup: createDefaultSetup(),
      game: null,
      resolvedStarter: null,
      aiThinking: false,
      lastError: null
    };
  }

  getSnapshot(): GameSnapshot {
    return this.snapshot;
  }

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);

    return () => {
      this.listeners.delete(listener);
    };
  }

  startGame(setup: GameSetup): void {
    const nextSetup = { ...setup, players: clonePlayers(setup.players) };
    const resolvedStarter = resolveStarter(nextSetup.startMode, this.random);
    const game = createInitialGame(resolvedStarter);

    this.cancelAiTurn();
    this.snapshot = {
      phase: "playing",
      setup: nextSetup,
      game,
      resolvedStarter,
      openingPlayers: nextSetup.players,
      playersChangedAfterOpening: false,
      editingPlayers: false,
      legalMoves: getLegalMoves(game),
      aiThinking: false,
      lastError: null
    };
    this.emit();
    this.scheduleAiTurnIfNeeded();
  }

  dropPiece(column: number): void {
    if (this.snapshot.phase !== "playing") {
      return;
    }

    if (this.snapshot.editingPlayers || this.snapshot.game.status.type !== "in_progress") {
      return;
    }

    const currentPlayer = this.snapshot.game.status.currentPlayer;

    if (this.snapshot.setup.players[currentPlayer].kind !== "human") {
      return;
    }

    this.applyColumn(column);
  }

  beginPlayerEdit(): void {
    const snapshot = this.snapshot;
    if (snapshot.phase !== "playing" || snapshot.editingPlayers || snapshot.game.status.type !== "in_progress") {
      return;
    }

    this.cancelAiTurn();
    this.snapshot = { ...snapshot, editingPlayers: true, aiThinking: false };
    this.emit();
  }

  applyPlayerEdit(players: GameSetup["players"]): void {
    const snapshot = this.snapshot;
    if (snapshot.phase !== "playing" || !snapshot.editingPlayers) {
      return;
    }

    const changed = PLAYER_IDS.some(
      (id) => getAiLevel(players[id]) !== getAiLevel(snapshot.setup.players[id])
    );
    const nextPlayers = changed ? clonePlayers(players) : snapshot.setup.players;
    const hasMoves = snapshot.game.moveHistory.length > 0;
    this.snapshot = {
      ...snapshot,
      setup: { ...snapshot.setup, players: nextPlayers },
      openingPlayers: hasMoves ? snapshot.openingPlayers : nextPlayers,
      playersChangedAfterOpening: snapshot.playersChangedAfterOpening || (hasMoves && changed),
      editingPlayers: false,
      lastError: null
    };
    this.emit();
    this.scheduleAiTurnIfNeeded();
  }

  cancelPlayerEdit(): void {
    if (this.snapshot.phase === "playing" && this.snapshot.editingPlayers) {
      this.applyPlayerEdit(this.snapshot.setup.players);
    }
  }

  restart(): void {
    this.startGame(this.snapshot.setup);
  }

  resetToSetup(): void {
    this.cancelAiTurn();
    this.snapshot = {
      phase: "setup",
      setup: createDefaultSetup(),
      game: null,
      resolvedStarter: null,
      aiThinking: false,
      lastError: null
    };
    this.emit();
  }

  private applyColumn(column: number): void {
    if (this.snapshot.phase !== "playing") {
      return;
    }

    try {
      const game = applyMove(this.snapshot.game, column);
      this.snapshot = {
        ...this.snapshot,
        game,
        legalMoves: getLegalMoves(game),
        aiThinking: false,
        lastError: null
      };
    } catch (error) {
      this.snapshot = {
        ...this.snapshot,
        aiThinking: false,
        lastError: error instanceof Error ? error.message : "Move failed."
      };
      this.emit();
      return;
    }
    this.emit();
    this.scheduleAiTurnIfNeeded();
  }

  private scheduleAiTurnIfNeeded(): void {
    if (this.snapshot.phase !== "playing") {
      return;
    }

    if (this.snapshot.editingPlayers || this.snapshot.aiThinking || this.snapshot.game.status.type !== "in_progress") {
      return;
    }

    const currentPlayer = this.snapshot.game.status.currentPlayer;
    const config = this.snapshot.setup.players[currentPlayer];

    const aiLevel = getAiLevel(config);
    if (aiLevel === null) {
      return;
    }

    const token = ++this.turnToken;
    const abortController = new AbortController();
    this.aiAbortController = abortController;
    this.snapshot = {
      ...this.snapshot,
      aiThinking: true,
      lastError: null
    };
    this.emit();

    this.scheduler(() => this.runScheduledAiTurn(token, aiLevel), this.aiDelayMs);
  }

  private runScheduledAiTurn(token: number, aiLevel: AiLevel): void {
    const snapshot = this.getCurrentAiSnapshot(token);

    if (!snapshot) {
      return;
    }

    try {
      const signal = this.aiAbortController?.signal;

      if (!signal) {
        return;
      }

      const result = this.chooseMove(snapshot.game, aiLevel, this.random, signal);

      if (isPromiseLike(result)) {
        void Promise.resolve(result).then(
          (column) => this.finishAiTurn(token, column),
          (error: unknown) => this.failAiTurn(token, error)
        );
        return;
      }

      this.finishAiTurn(token, result);
    } catch (error) {
      this.failAiTurn(token, error);
    }
  }

  private finishAiTurn(token: number, column: number): void {
    if (!this.getCurrentAiSnapshot(token)) {
      return;
    }

    this.aiAbortController = null;
    this.applyColumn(column);
  }

  private failAiTurn(token: number, error: unknown): void {
    const snapshot = this.getCurrentAiSnapshot(token);

    if (!snapshot) {
      return;
    }

    this.aiAbortController = null;
    this.snapshot = {
      ...snapshot,
      aiThinking: false,
      lastError: error instanceof Error ? error.message : "AI move failed."
    };
    this.emit();
  }

  private getCurrentAiSnapshot(token: number): PlayingSnapshot | null {
    const snapshot = this.snapshot;

    if (
      snapshot.phase !== "playing" ||
      token !== this.turnToken ||
      !snapshot.aiThinking ||
      snapshot.game.status.type !== "in_progress"
    ) {
      return null;
    }

    return snapshot;
  }

  private emit(): void {
    this.listeners.forEach((listener) => listener());
  }

  private cancelAiTurn(): void {
    this.turnToken += 1;
    this.aiAbortController?.abort();
    this.aiAbortController = null;
  }
}

function clonePlayers(players: GameSetup["players"]): GameSetup["players"] {
  return { red: { ...players.red }, yellow: { ...players.yellow } };
}

function isPromiseLike(result: AiMoveResult): result is PromiseLike<number> {
  return (
    typeof result === "object" &&
    result !== null &&
    "then" in result &&
    typeof result.then === "function"
  );
}
