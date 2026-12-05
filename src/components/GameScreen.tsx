import type { MouseEvent } from "react";
import { RotateCcw, Settings, Users } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { GameController, GameSnapshot } from "../controller/GameController";
import { getAiLevel, getOpponent, type GameSetup, type PlayerId } from "../game-core";
import { GameBoard } from "./GameBoard";
import { ShareButtons } from "./ShareButtons";
import { PlayerEditDialog } from "./PlayerEditDialog";

type Translator = (key: string, options?: Record<string, string>) => string;

type GameScreenProps = {
  snapshot: Extract<GameSnapshot, { phase: "playing" }>;
  controller: GameController;
  onBackToSetup: () => void;
};

export function GameScreen({ snapshot, controller, onBackToSetup }: GameScreenProps) {
  const { t } = useTranslation();
  const { game } = snapshot;
  const statusText = getStatusText(snapshot, t);
  const { players } = snapshot.setup;
  const starter = snapshot.resolvedStarter;
  const starterLabel = players[starter].kind === "ai" ? "players.ai" : playerLabelKey(players, starter);
  const sameKind = players.red.kind === players.yellow.kind;
  const humanTurn = game.status.type === "in_progress" &&
    players[game.status.currentPlayer].kind === "human";
  const isGameOver = game.status.type === "won" || game.status.type === "draw";
  const shareMessage = getShareMessage(snapshot, t);
  const shareUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}${window.location.pathname}`
      : "";
  const backToSetupLabel = t("game.backToSetup");

  const handleBackToSetupClick = (event: MouseEvent<HTMLAnchorElement>) => {
    event.preventDefault();
    onBackToSetup();
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl grid-cols-1 gap-3 sm:gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <section className="rounded-lg sm:border sm:border-zinc-200 sm:bg-white sm:p-4 sm:shadow-sm">
        <GameBoard
          disabled={snapshot.editingPlayers || !humanTurn}
          game={game}
          legalMoves={snapshot.legalMoves}
          showThinkingIndicator={snapshot.aiThinking}
          onBackToSetup={onBackToSetup}
          onDrop={(column) => controller.dropPiece(column)}
        />
      </section>

      <aside className="rounded-lg border border-zinc-200 bg-white p-4 shadow-sm">
        <div className="mb-4">
          <p className="text-sm font-semibold text-zinc-500">
            {t("game.starter", {
              player: t(starterLabel),
              color: t(`players.${starter}`)
            })}
          </p>
          {isGameOver ? (
            <h1
              aria-atomic="true"
              aria-live="polite"
              className="mt-1 text-2xl font-semibold text-zinc-950"
            >
              {statusText}
            </h1>
          ) : (
            <>
              <h1 className="sr-only">{t("app.title")}</h1>
              <p
                aria-atomic="true"
                aria-live="polite"
                className={sameKind || (!humanTurn && snapshot.lastError) ? "mt-1 font-semibold text-zinc-950" : "sr-only"}
              >
                {statusText}
              </p>
            </>
          )}
        </div>

        <div className="mb-5 grid grid-cols-2 gap-2">
          <PlayerBadge player="red" snapshot={snapshot} />
          <PlayerBadge player="yellow" snapshot={snapshot} />
        </div>

        <div className="flex flex-col gap-2">
          {!isGameOver && (
            <button
              type="button"
              onClick={() => controller.beginPlayerEdit()}
              className="inline-flex items-center justify-center gap-2 rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-800 hover:bg-zinc-50 focus-visible:outline-blue-600"
            >
              <Users aria-hidden="true" className="size-4" />
              {t("game.changePlayers")}
            </button>
          )}
          <button
            className="inline-flex items-center justify-center gap-2 rounded-md border border-zinc-300 bg-white px-4 py-2 text-sm font-semibold text-zinc-800 outline-none hover:bg-zinc-50 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            type="button"
            onClick={() => controller.restart()}
          >
            <RotateCcw aria-hidden="true" className="size-4" />
            {t("game.restart")}
          </button>
          <a
            className="inline-flex items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white outline-none hover:bg-blue-800 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            href="/"
            onClick={handleBackToSetupClick}
          >
            <Settings aria-hidden="true" className="size-4" />
            {backToSetupLabel}
          </a>
        </div>

        {isGameOver ? <ShareButtons message={shareMessage} url={shareUrl} /> : null}
      </aside>
      {snapshot.editingPlayers && (
        <PlayerEditDialog
          players={players}
          onApply={(next) => controller.applyPlayerEdit(next)}
          onCancel={() => controller.cancelPlayerEdit()}
        />
      )}
    </div>
  );
}

function getShareMessage(
  snapshot: Extract<GameSnapshot, { phase: "playing" }>,
  t: Translator
): string {
  const { game } = snapshot;

  if (game.status.type === "won" && !snapshot.playersChangedAfterOpening) {
    const { players } = snapshot.setup;
    const winner = game.status.winner;
    const aiDifficulty = getAiLevel(players[getOpponent(winner)]);
    if (players[winner].kind === "human" && aiDifficulty) {
      return t("share.beatAi", { difficulty: t(`difficulty.${aiDifficulty}`) });
    }
  }

  return t("share.invite");
}

function PlayerBadge({
  player,
  snapshot
}: {
  player: PlayerId;
  snapshot: Extract<GameSnapshot, { phase: "playing" }>;
}) {
  const { t } = useTranslation();
  const aiLevel = getAiLevel(snapshot.setup.players[player]);

  return (
    <div className="rounded-md border border-zinc-200 bg-zinc-50 p-3">
      <div
        className={`mb-2 h-4 w-4 rounded-full border ${
          player === "red" ? "border-red-600 bg-red-500" : "border-zinc-700 bg-yellow-300"
        }`}
      />
      <p className="truncate text-sm font-semibold text-zinc-950">
        {t(playerLabelKey(snapshot.setup.players, player))}
      </p>
      {aiLevel && (
        <p className="mt-1 text-sm text-zinc-600">
          <span className="sr-only">{t("setup.difficulty")} </span>
          <span>{t(`difficulty.${aiLevel}`)}</span>
        </p>
      )}
    </div>
  );
}

function getStatusText(
  snapshot: Extract<GameSnapshot, { phase: "playing" }>,
  t: Translator
): string {
  const { game } = snapshot;

  if (game.status.type === "won") {
    const winner = playerLabelKey(snapshot.setup.players, game.status.winner);

    if (winner === "players.you") {
      return t("game.youWin");
    }

    return t("game.winner", {
      player: t(winner)
    });
  }

  if (game.status.type === "draw") {
    return t("game.draw");
  }

  if (snapshot.editingPlayers) return t("game.paused");
  const player = playerLabelKey(snapshot.setup.players, game.status.currentPlayer);
  if (snapshot.lastError && snapshot.setup.players[game.status.currentPlayer].kind === "ai") {
    return t("game.aiFailed");
  }

  if (snapshot.aiThinking) {
    return t("game.aiThinking", { player: t(player) });
  }

  if (player === "players.you") {
    return t("game.yourTurn");
  }

  return t("game.turn", { player: t(player) });
}

function playerLabelKey(players: GameSetup["players"], player: PlayerId) {
  if (players.red.kind !== players.yellow.kind) {
    return players[player].kind === "ai" ? "players.ai" : "players.you";
  }
  if (players[player].kind === "ai") {
    return player === "red" ? "players.redAi" : "players.yellowAi";
  }
  return player === "red" ? "players.player1" : "players.player2";
}
