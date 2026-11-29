import { pick, type Section } from "../sections";
import type { Lang } from "../i18n";

export function SectionView({ section, lang }: { section: Section; lang: Lang }) {
  const { kind, content } = section;
  const title = pick(lang, content.title);
  const text = pick(lang, content.text);
  const image = content.image && kind !== "text" && kind !== "buttons" ? `/section-images/${content.image}` : null;
  return (
    <section>
      {title && <h2>{title}</h2>}
      {image && <img src={image} alt={title} />}
      {text && <p style={{ whiteSpace: "pre-line" }}>{text}</p>}
      {content.buttons.map((button, i) => (
        <a key={i} href={button.url}>
          {pick(lang, button.label)}
        </a>
      ))}
    </section>
  );
}
