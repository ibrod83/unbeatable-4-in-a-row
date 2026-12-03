import { Play } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { getAiLevel, PLAYER_IDS, type GameSetup, type StartMode } from "../game-core";
import { createDefaultSetup } from "../controller/GameController";
import { PlayerSettings } from "./PlayerSettings";
import { ShareButtons } from "./ShareButtons";

type SetupScreenProps = {
  onStart: (setup: GameSetup) => void;
};

export function SetupScreen({ onStart }: SetupScreenProps) {
  const { t } = useTranslation();
  const [setup, setSetup] = useState(createDefaultSetup);
  const { players, startMode } = setup;
  const showVeryHardAiStartsNote = startMode !== "random" && getAiLevel(players[startMode]) === "very_hard";

  return (
    <form
      className="mx-auto w-full max-w-2xl rounded-lg border border-zinc-200 bg-white p-4 shadow-sm sm:p-6"
      onSubmit={(event) => {
        event.preventDefault();
        onStart(setup);
      }}
    >
      <div className="mb-5 flex items-center justify-between gap-4">
        <h1 className="text-2xl font-semibold text-zinc-950">{t("setup.title")}</h1>
      </div>

      <PlayerSettings players={players} onChange={(players) => setSetup({ ...setup, players })} />
      <label className="my-5 block">
        <span className="mb-1 block text-sm font-semibold text-zinc-700">{t("setup.starter")}</span>
        <select
          className="w-full rounded-md border border-zinc-300 bg-white px-3 py-2 text-zinc-950 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600"
          value={startMode}
          onChange={(event) => setSetup({ ...setup, startMode: event.target.value as StartMode })}
        >
          {PLAYER_IDS.map((id) => <option key={id} value={id}>{t(`players.${id}`)}</option>)}
          <option value="random">{t("setup.randomStarts")}</option>
        </select>
      </label>

      {showVeryHardAiStartsNote ? (
        <p className="mb-5 rounded-md border border-blue-100 bg-blue-50 px-3 py-2 text-sm font-medium text-blue-900">
          {t("setup.veryHardAiStartsNote")}
        </p>
      ) : null}

      <button
        className="inline-flex w-full items-center justify-center gap-2 rounded-md bg-blue-700 px-4 py-3 text-sm font-semibold text-white shadow-sm outline-none hover:bg-blue-800 focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
        type="submit"
      >
        <Play aria-hidden="true" className="size-4" />
        {t("setup.start")}
      </button>

      <ShareButtons
        heading={t("share.inviteHeading")}
        message={t("share.invite")}
        url={
          typeof window !== "undefined"
            ? `${window.location.origin}${window.location.pathname}`
            : ""
        }
      />
    </form>
  );
}
