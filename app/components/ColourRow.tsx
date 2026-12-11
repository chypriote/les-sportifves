import { useState } from "react";
import { useT } from "../i18n";
import { Jersey } from "./Jersey";
import type { Kit } from "../kits";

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

// The jersey itself is the colour editor. Body, sleeves and chest band are three zones: a click on a zone opens
// the browser colour picker for it. A 5-a-side jersey has one zone. Only the colours that differ are sent.
const ZONES = [
  { key: "body", left: 30, top: 12.5, width: 40, height: 75 },
  { key: "sleeves", left: 7.5, top: 12.5, width: 22.5, height: 40 },
  { key: "sleeves", left: 70, top: 12.5, width: 22.5, height: 40 },
  { key: "band", left: 30, top: 57.5, width: 40, height: 12.5 },
] as const;
const ZONE_COLOUR = { body: 0, sleeves: 1, band: 2 } as const;

export function JerseyPicker({ name, label, initial, size, single }: { name: string; label: string; initial: Kit | null; size: 16 | 24 | 40 | 64; single: boolean }) {
  const t = useT();
  const [kit, setKit] = useState<string[]>(initial ?? []);
  const [body, sleeves = body, band = body] = kit;
  const set = (index: number, value: string) => {
    const full = [body ?? value, sleeves ?? value, band ?? value];
    full[index] = value;
    setKit(single ? [value] : full);
  };
  const sent = !body ? [] : single || (sleeves === body && band === body) ? [body] : band === body ? [body, sleeves] : [body, sleeves, band];
  const fallback = body ?? "#cccccc";
  return (
    <span className="jersey-picker" style={{ width: size, height: size }} title={label}>
      <Jersey kit={body ? [body, sleeves, band] : null} size={size} />
      {sent.map((c, i) => (
        <input key={i} type="hidden" name={name} value={c} />
      ))}
      {(single ? [ZONES[0]] : ZONES).map((zone, i) => {
        const index = ZONE_COLOUR[zone.key];
        const style = single ? { left: "7.5%", top: "12.5%", width: "85%", height: "75%" } : { left: `${zone.left}%`, top: `${zone.top}%`, width: `${zone.width}%`, height: `${zone.height}%`, zIndex: zone.key === "body" ? 1 : 2 };
        return (
          <input
            key={i}
            type="color"
            className="jersey-zone"
            style={style}
            value={kit.length ? [body, sleeves, band][index] : fallback}
            aria-label={single ? label : `${label} : ${t(`colours.${zone.key}`)}`}
            title={single ? label : t(`colours.${zone.key}`)}
            onChange={(e) => set(index, e.target.value)}
          />
        );
      })}
    </span>
  );
}

// The jerseys of a Team in edit mode: the same drawing as in view mode, home and for 7-a-side an away one.
export function KitPickers({ format, home, away, size }: { format: string; home: Kit | null; away: Kit | null; size: 64 }) {
  const t = useT();
  const five = format === "five";
  return (
    <span className="jerseys">
      <JerseyPicker name="kitHome" label={five ? t("colours.one") : t("colours.home")} initial={home} size={size} single={five} />
      {!five && (
        <span className="jersey-away">
          <JerseyPicker name="kitAway" label={t("colours.away")} initial={away} size={40} single={false} />
        </span>
      )}
    </span>
  );
}
