import { useId } from "react";
import { useTranslation } from "react-i18next";
import { getAiLevel, PLAYER_IDS, type AiLevel, type GameSetup } from "../game-core";

const levels: AiLevel[] = ["easy", "medium", "hard", "very_hard"];

type PlayerSettingsProps = {
  players: GameSetup["players"];
  onChange: (players: GameSetup["players"]) => void;
};

export function PlayerSettings({ players, onChange }: PlayerSettingsProps) {
  const { t } = useTranslation();
  const groupId = useId();

  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {PLAYER_IDS.map((id) => {
        const config = players[id];
        const aiLevel = getAiLevel(config);
        return (
          <fieldset key={id} className="min-w-0 rounded-lg border border-zinc-200 px-3 pb-3">
            <legend className="px-1 text-sm font-semibold text-zinc-800">
              <span className="inline-flex items-center gap-2">
                <span
                  aria-hidden="true"
                  className={`size-3.5 rounded-full border ${id === "red" ? "border-red-600 bg-red-500" : "border-zinc-700 bg-yellow-300"}`}
                />
                {t(`players.${id}`)}
              </span>
            </legend>
            <div className="mt-2 grid grid-cols-2 gap-1 rounded-md bg-zinc-100 p-1">
              {(["human", "ai"] as const).map((kind) => (
                <label
                  key={kind}
                  className="cursor-pointer rounded px-2 py-2 text-center text-sm font-semibold text-zinc-600 has-checked:bg-white has-checked:text-blue-800 has-checked:shadow-sm has-focus-visible:ring-2 has-focus-visible:ring-blue-600"
                >
                  <input
                    type="radio"
                    className="sr-only"
                    name={`${groupId}-${id}`}
                    checked={config.kind === kind}
                    onChange={() => onChange({ ...players, [id]: { ...config, kind } })}
                  />
                  {t(`players.${kind}`)}
                </label>
              ))}
            </div>
            {aiLevel && (
              <label className="mt-3 block text-sm font-semibold text-zinc-700">
                {t("setup.difficulty")}
                <select
                  className="mt-1 w-full rounded-md border border-zinc-300 bg-white px-3 py-2 font-normal text-zinc-950 focus-visible:outline-blue-600"
                  value={aiLevel}
                  onChange={(event) => {
                    const aiLevel = event.target.value as AiLevel;
                    onChange({ ...players, [id]: { ...config, aiLevel } });
                  }}
                >
                  {levels.map((level) => (
                    <option key={level} value={level}>{t(`difficulty.${level}`)}</option>
                  ))}
                </select>
              </label>
            )}
          </fieldset>
        );
      })}
    </div>
  );
}
