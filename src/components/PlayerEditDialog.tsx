import { useId, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { GameSetup } from "../game-core";
import { PlayerSettings } from "./PlayerSettings";

type PlayerEditDialogProps = {
  players: GameSetup["players"];
  onApply: (players: GameSetup["players"]) => void;
  onCancel: () => void;
};

export function PlayerEditDialog({ players, onApply, onCancel }: PlayerEditDialogProps) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(players);
  const dialogRef = useRef<HTMLDialogElement>(null);
  const titleId = useId();

  useLayoutEffect(() => {
    const dialog = dialogRef.current!;
    dialog.showModal();
    return () => dialog.close();
  }, []);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      className="m-auto max-h-[90dvh] w-[min(34rem,calc(100%-2rem))] rounded-lg border border-zinc-200 bg-white p-4 text-zinc-950 shadow-xl backdrop:bg-zinc-950/45 sm:p-5"
      onCancel={(event) => {
        event.preventDefault();
        onCancel();
      }}
    >
      <h2 id={titleId} className="mb-4 text-xl font-semibold">{t("game.changePlayers")}</h2>
      <PlayerSettings players={draft} onChange={setDraft} />
      <div className="mt-5 flex flex-wrap justify-end gap-2">
        <button
          type="button"
          className="rounded-md border border-zinc-300 px-4 py-2 text-sm font-semibold hover:bg-zinc-50 focus-visible:outline-blue-600"
          onClick={onCancel}
        >
          {t("game.cancel")}
        </button>
        <button
          type="button"
          className="rounded-md bg-blue-700 px-4 py-2 text-sm font-semibold text-white hover:bg-blue-800 focus-visible:outline-blue-600"
          onClick={() => onApply(draft)}
        >
          {t("game.applyResume")}
        </button>
      </div>
    </dialog>
  );
}
