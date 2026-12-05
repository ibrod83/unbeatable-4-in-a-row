import type { AiLevel, GameSetup } from "../game-core";
import {
  DEFAULT_AI_THINKING_DELAY_MS,
  type AiMoveChooser,
  createDefaultSetup,
  createGameController
} from "./GameController";

function localSetup(startMode: GameSetup["startMode"] = "red"): GameSetup {
  return {
    startMode,
    players: {
      red: { id: "red", kind: "human" },
      yellow: { id: "yellow", kind: "human" }
    }
  };
}

function aiSetup(startMode: GameSetup["startMode"] = "red", aiLevel: AiLevel = "medium"): GameSetup {
  return {
    startMode,
    players: {
      red: { id: "red", kind: "human" },
      yellow: { id: "yellow", kind: "ai", aiLevel }
    }
  };
}

function createDeferred<T>(): {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
} {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((promiseResolve, promiseReject) => {
    resolve = promiseResolve;
    reject = promiseReject;
  });

  return { promise, resolve, reject };
}

async function flushAsyncAi(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
}

describe("GameController", () => {
  it("opens a default game with one red AI move and hands the turn to yellow", () => {
    const controller = createGameController({ scheduler: (run) => run(), chooseMove: () => 3 });
    controller.startGame(createDefaultSetup());
    expect(controller.getSnapshot()).toMatchObject({
      resolvedStarter: "red",
      aiThinking: false,
      game: {
        moveHistory: [{ player: "red", row: 5, column: 3 }],
        status: { type: "in_progress", currentPlayer: "yellow" }
      }
    });
  });

  it("publishes state changes through subscriptions", () => {
    const controller = createGameController();
    const listener = vi.fn();

    controller.subscribe(listener);
    controller.startGame(localSetup("red"));

    expect(listener).toHaveBeenCalled();
  });

  it("uses the selected starter", () => {
    const controller = createGameController();

    controller.startGame(localSetup("yellow"));
    const snapshot = controller.getSnapshot();

    expect(snapshot.phase).toBe("playing");
    expect(snapshot.phase === "playing" ? snapshot.game.status : null).toEqual({
      type: "in_progress",
      currentPlayer: "yellow"
    });
  });

  it("resolves and stores a random starter", () => {
    const controller = createGameController({ random: () => 0.9 });

    controller.startGame(localSetup("random"));
    const snapshot = controller.getSnapshot();

    expect(snapshot.phase === "playing" ? snapshot.resolvedStarter : null).toBe("yellow");
  });

  it("alternates local human turns", () => {
    const controller = createGameController();

    controller.startGame(localSetup("red"));
    controller.dropPiece(0);

    const snapshot = controller.getSnapshot();
    expect(snapshot.phase === "playing" ? snapshot.game.status : null).toEqual({
      type: "in_progress",
      currentPlayer: "yellow"
    });
  });

  it("runs an AI response after a human move", () => {
    const controller = createGameController({
      aiDelayMs: 0,
      scheduler: (callback) => {
        callback();
        return 0;
      },
      chooseMove: () => 1
    });

    controller.startGame(aiSetup("red"));
    controller.dropPiece(0);

    const snapshot = controller.getSnapshot();

    expect(snapshot.phase === "playing" ? snapshot.game.moveHistory : []).toEqual([
      { player: "red", row: 5, column: 0 },
      { player: "yellow", row: 5, column: 1 }
    ]);
  });

  it("keeps AI thinking until an async move chooser resolves", async () => {
    const deferredMove = createDeferred<number>();
    const controller = createGameController({
      aiDelayMs: 0,
      scheduler: (callback) => {
        callback();
        return 0;
      },
      chooseMove: () => deferredMove.promise
    });

    controller.startGame(aiSetup("red"));
    controller.dropPiece(0);

    const thinkingSnapshot = controller.getSnapshot();
    expect(thinkingSnapshot.phase === "playing" ? thinkingSnapshot.aiThinking : false).toBe(
      true
    );
    expect(thinkingSnapshot.phase === "playing" ? thinkingSnapshot.game.moveHistory : []).toEqual([
      { player: "red", row: 5, column: 0 }
    ]);

    deferredMove.resolve(1);
    await flushAsyncAi();

    const snapshot = controller.getSnapshot();
    expect(snapshot.phase === "playing" ? snapshot.aiThinking : true).toBe(false);
    expect(snapshot.phase === "playing" ? snapshot.game.moveHistory : []).toEqual([
      { player: "red", row: 5, column: 0 },
      { player: "yellow", row: 5, column: 1 }
    ]);
  });

  it("ignores stale async AI results after a restart", async () => {
    const deferredMove = createDeferred<number>();
    const controller = createGameController({
      aiDelayMs: 0,
      scheduler: (callback) => {
        callback();
        return 0;
      },
      chooseMove: () => deferredMove.promise
    });

    controller.startGame(aiSetup("red"));
    controller.dropPiece(0);
    controller.restart();

    deferredMove.resolve(1);
    await flushAsyncAi();

    const snapshot = controller.getSnapshot();
    expect(snapshot.phase === "playing" ? snapshot.game.moveHistory : null).toEqual([]);
    expect(snapshot.phase === "playing" ? snapshot.game.status : null).toEqual({
      type: "in_progress",
      currentPlayer: "red"
    });
  });

  it("aborts pending async AI work after a restart", async () => {
    const chooseMove = vi.fn((...args: Parameters<AiMoveChooser>) => {
      const signal = args[3];

      return new Promise<number>((resolve, reject) => {
        signal.addEventListener("abort", () => reject(new Error("aborted")), {
          once: true
        });
        window.setTimeout(() => resolve(1), 10);
      });
    });
    const controller = createGameController({
      aiDelayMs: 0,
      scheduler: (callback) => {
        callback();
        return 0;
      },
      chooseMove
    });

    controller.startGame(aiSetup("red"));
    controller.dropPiece(0);
    controller.restart();
    await flushAsyncAi();

    expect(chooseMove).toHaveBeenCalled();
    const snapshot = controller.getSnapshot();
    expect(snapshot.phase === "playing" ? snapshot.game.moveHistory : null).toEqual([]);
  });

  it("clears AI thinking and stores errors from rejected async move choosers", async () => {
    const controller = createGameController({
      aiDelayMs: 0,
      scheduler: (callback) => {
        callback();
        return 0;
      },
      chooseMove: () => Promise.reject(new Error("AI engine failed."))
    });

    controller.startGame(aiSetup("red"));
    controller.dropPiece(0);
    await flushAsyncAi();

    const snapshot = controller.getSnapshot();
    expect(snapshot.phase === "playing" ? snapshot.aiThinking : true).toBe(false);
    expect(snapshot.phase === "playing" ? snapshot.lastError : null).toBe(
      "AI engine failed."
    );
    expect(snapshot.phase === "playing" ? snapshot.game.moveHistory : []).toEqual([
      { player: "red", row: 5, column: 0 }
    ]);
  });

  it("uses the default AI thinking delay", () => {
    const scheduler = vi.fn();
    const controller = createGameController({
      scheduler,
      chooseMove: () => 1
    });

    controller.startGame(aiSetup("red"));
    controller.dropPiece(0);

    expect(scheduler).toHaveBeenCalledWith(
      expect.any(Function),
      DEFAULT_AI_THINKING_DELAY_MS
    );
  });

  it("lets AI start when selected", () => {
    const controller = createGameController({
      aiDelayMs: 0,
      scheduler: (callback) => {
        callback();
        return 0;
      },
      chooseMove: () => 3
    });

    controller.startGame(aiSetup("yellow"));
    const snapshot = controller.getSnapshot();

    expect(snapshot.phase === "playing" ? snapshot.game.moveHistory : []).toEqual([
      { player: "yellow", row: 5, column: 3 }
    ]);
  });

  it("rejects moves after a completed game", () => {
    const controller = createGameController();

    controller.startGame(localSetup("red"));
    [0, 1, 0, 1, 0, 1, 0].forEach((column) => controller.dropPiece(column));
    const before = controller.getSnapshot();
    controller.dropPiece(2);
    const after = controller.getSnapshot();

    expect(after.phase === "playing" ? after.game.moveHistory.length : 0).toBe(
      before.phase === "playing" ? before.game.moveHistory.length : -1
    );
  });

  it("preserves setup when restarting", () => {
    const controller = createGameController();

    controller.startGame(localSetup("yellow"));
    controller.dropPiece(0);
    controller.restart();
    const snapshot = controller.getSnapshot();

    expect(snapshot.phase === "playing" ? snapshot.resolvedStarter : null).toBe("yellow");
    expect(snapshot.phase === "playing" ? snapshot.game.moveHistory : []).toEqual([]);
  });

  it("hands the current or waiting color to AI without changing the position", () => {
    const queue: (() => void)[] = [];
    const chooseMove = vi.fn<AiMoveChooser>(() => 3);
    const controller = createGameController({ scheduler: (run) => queue.push(run), chooseMove });
    controller.startGame(localSetup());
    [0, 1, 2].forEach((column) => controller.dropPiece(column));
    const before = controller.getSnapshot();
    controller.beginPlayerEdit();
    controller.dropPiece(6);
    controller.applyPlayerEdit(aiSetup().players);
    expect(controller.getSnapshot()).toMatchObject({ game: before.game, aiThinking: true });
    expect(queue).toHaveLength(1);
    queue.shift()!();
    expect(chooseMove).toHaveBeenCalledWith(before.game, "medium", expect.any(Function), expect.any(AbortSignal));
    expect(controller.getSnapshot()).toMatchObject({
      game: { status: { currentPlayer: "red" }, moveHistory: [...before.game!.moveHistory, { row: 5, column: 3, player: "yellow" }] }
    });
    controller.beginPlayerEdit();
    controller.applyPlayerEdit(localSetup().players);
    controller.dropPiece(4);
    controller.dropPiece(5);
    expect(controller.getSnapshot().game?.moveHistory).toHaveLength(6);
    expect(queue).toHaveLength(0);
  });

  it.each(["resolve", "reject"] as const)("ignores a late AI %s across pause, cancel and re-edit", async (outcome) => {
    const queue: (() => void)[] = [];
    const stale = createDeferred<number>();
    const fresh = createDeferred<number>();
    const chooseMove = vi.fn<AiMoveChooser>()
      .mockReturnValueOnce(stale.promise)
      .mockReturnValueOnce(fresh.promise);
    const controller = createGameController({ scheduler: (run) => queue.push(run), chooseMove });
    controller.startGame(aiSetup("yellow"));
    queue.shift()!();
    controller.beginPlayerEdit();
    expect(chooseMove.mock.calls[0][3].aborted).toBe(true);
    controller.cancelPlayerEdit();
    controller.beginPlayerEdit();
    controller.applyPlayerEdit(aiSetup("yellow", "very_hard").players);
    queue.shift()!(); // Timer from the canceled edit.
    queue.shift()!();
    expect(chooseMove.mock.calls.map(([, level]) => level)).toEqual(["medium", "very_hard"]);
    if (outcome === "resolve") stale.resolve(1);
    else stale.reject(new Error("stale"));
    await flushAsyncAi();
    expect(controller.getSnapshot()).toMatchObject({ aiThinking: true, lastError: null, game: { moveHistory: [] } });
    fresh.resolve(4);
    await flushAsyncAi();
    expect(controller.getSnapshot().game?.moveHistory.map((move) => move.column)).toEqual([4]);
    expect(queue).toHaveLength(0);
  });

  it.each([
    { result: "won", moves: [0, 1, 0, 1, 0, 1, 0] },
    {
      result: "draw",
      moves: [
        1, 4, 6, 4, 6, 6, 4, 5, 6, 6, 1, 1, 1, 4, 0, 6, 5, 0, 4, 0, 4,
        0, 1, 1, 3, 2, 5, 3, 2, 2, 2, 2, 3, 5, 2, 5, 5, 3, 3, 3, 0, 0
      ]
    }
  ])("finishes a two-AI game ($result) and stops scheduling", ({ result, moves }) => {
    const queue: (() => void)[] = [];
    const chooseMove = vi.fn<AiMoveChooser>((game) => moves[game.moveHistory.length]);
    const controller = createGameController({ scheduler: (run) => queue.push(run), chooseMove });
    const players: GameSetup["players"] = {
      red: { id: "red", kind: "ai", aiLevel: "easy" }, yellow: { id: "yellow", kind: "ai", aiLevel: "hard" }
    };
    controller.startGame({ startMode: "yellow", players });
    moves.forEach((_, index) => {
      expect(queue).toHaveLength(1);
      controller.dropPiece(6);
      queue.shift()!();
      expect(chooseMove.mock.calls[index][1]).toBe(index % 2 === 0 ? "hard" : "easy");
    });
    expect(controller.getSnapshot().game?.moveHistory.map((move) => move.column)).toEqual(moves);
    expect(controller.getSnapshot().game?.status.type).toBe(result);
    const finished = controller.getSnapshot();
    controller.beginPlayerEdit();
    controller.applyPlayerEdit(localSetup().players);
    controller.cancelPlayerEdit();
    expect(controller.getSnapshot()).toBe(finished);
    expect(queue).toHaveLength(0);
  });

  it("edits the waiting seat and swaps both seats atomically on an existing board", () => {
    const queue: (() => void)[] = [];
    const controller = createGameController({ scheduler: (run) => queue.push(run), chooseMove: () => 3 });
    controller.startGame(localSetup());
    controller.beginPlayerEdit();
    controller.applyPlayerEdit(aiSetup().players);
    expect(queue).toHaveLength(0);
    controller.dropPiece(1);
    expect(queue).toHaveLength(1);
    const before = controller.getSnapshot();
    controller.beginPlayerEdit();
    controller.applyPlayerEdit({
      red: { id: "red", kind: "ai", aiLevel: "easy" }, yellow: { id: "yellow", kind: "human" }
    });
    queue.shift()!();
    expect(controller.getSnapshot().game).toBe(before.game);
    expect(controller.getSnapshot()).toMatchObject({ aiThinking: false, resolvedStarter: "red", playersChangedAfterOpening: true });
    controller.dropPiece(2);
    queue.shift()!();
    expect(controller.getSnapshot().game?.moveHistory.map((move) => move.column)).toEqual([1, 2, 3]);
  });

  it("restarts with applied players, resolves random again, and clears the old AI timer on exit", () => {
    const queue: (() => void)[] = [];
    const chooseMove = vi.fn<AiMoveChooser>(() => 3);
    const random = vi.fn().mockReturnValueOnce(0.1).mockReturnValueOnce(0.9);
    const controller = createGameController({ random, scheduler: (run) => queue.push(run), chooseMove });
    controller.startGame(localSetup("random"));
    controller.dropPiece(0);
    controller.beginPlayerEdit();
    controller.applyPlayerEdit(aiSetup().players);
    controller.restart();
    expect(controller.getSnapshot()).toMatchObject({
      setup: aiSetup("random"), resolvedStarter: "yellow", editingPlayers: false,
      playersChangedAfterOpening: false, game: { moveHistory: [] }
    });
    expect(random).toHaveBeenCalledTimes(2);
    queue.shift()!();
    expect(chooseMove).not.toHaveBeenCalled();
    controller.resetToSetup();
    queue.shift()!();
    expect(chooseMove).not.toHaveBeenCalled();
    expect(controller.getSnapshot()).toMatchObject({ phase: "setup", setup: createDefaultSetup() });
  });

  it("treats cancel and equivalent AI levels as unchanged and can recover a failed AI turn", async () => {
    const controller = createGameController({
      scheduler: (run) => run(), chooseMove: () => Promise.reject(new Error("solver unavailable"))
    });
    const setup = aiSetup();
    delete setup.players.yellow.aiLevel;
    controller.startGame(setup);
    controller.dropPiece(0);
    await flushAsyncAi();
    expect(controller.getSnapshot()).toMatchObject({ lastError: "solver unavailable" });
    controller.beginPlayerEdit();
    controller.cancelPlayerEdit();
    controller.beginPlayerEdit();
    controller.applyPlayerEdit(aiSetup("red", "very_hard").players);
    await flushAsyncAi();
    expect(controller.getSnapshot()).toMatchObject({ playersChangedAfterOpening: false, lastError: "solver unavailable" });
    controller.beginPlayerEdit();
    controller.applyPlayerEdit(localSetup().players);
    controller.dropPiece(2);
    expect(controller.getSnapshot()).toMatchObject({ lastError: null, playersChangedAfterOpening: true });
    expect(controller.getSnapshot().game?.moveHistory.map((move) => move.column)).toEqual([0, 2]);
  });
});
