import { useState } from "react";
import { useT } from "../i18n";
import { Jersey } from "./Jersey";

// 1 to `max` jerseys, one per colour, and a "+" tile. A click on a jersey opens the browser colour picker.
export function ColourRow({ name, label, initial, max }: { name: string; label: string; initial: string[]; max: number }) {
  const t = useT();
  const [colours, setColours] = useState(initial);
  return (
    <fieldset className="colour-row">
      <legend>{label}</legend>
      {colours.map((c, i) => (
        <span key={i} className="colour-square">
          <Jersey kit={[c]} size={40} />
          <input type="color" name={name} value={c} aria-label={label} onChange={(e) => setColours(colours.map((x, j) => (j === i ? e.target.value : x)))} />
          <button type="button" aria-label={t("colours.remove")} onClick={() => setColours(colours.filter((_, j) => j !== i))}>
            ×
          </button>
        </span>
      ))}
      {colours.length < max && (
        <button type="button" className="colour-add" aria-label={t("colours.add")} onClick={() => setColours([...colours, "#3baa74"])}>
          +
        </button>
      )}
    </fieldset>
  );
}

// The colour rows of a Team: one colour for 5-a-side, a home and an away kit for 7-a-side.
export function KitFields({ format, home, away }: { format: string; home: string[] | null; away: string[] | null }) {
  const t = useT();
  if (format === "five") return <ColourRow key="five" name="kitHome" label={t("colours.one")} initial={(home ?? []).slice(0, 1)} max={1} />;
  return (
    <>
      <ColourRow key="home" name="kitHome" label={t("colours.home")} initial={home ?? []} max={3} />
      <ColourRow key="away" name="kitAway" label={t("colours.away")} initial={away ?? []} max={3} />
    </>
  );
}
