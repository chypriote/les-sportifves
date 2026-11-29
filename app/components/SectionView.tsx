import { pick, videoId, type Item, type Section } from "../sections";
import type { Lang } from "../i18n";

const imageSrc = (key: string) => `/section-images/${key}`;

function Items({ section, lang }: { section: Section; lang: Lang }) {
  const items = section.content.items ?? [];
  if (section.kind === "faq") {
    return (
      <>
        {items.map((item, i) => (
          <details key={i}>
            <summary>{pick(lang, item.title)}</summary>
            <p style={{ whiteSpace: "pre-line" }}>{pick(lang, item.text)}</p>
          </details>
        ))}
      </>
    );
  }
  const body = (item: Item) => (
    <>
      {item.image && <img src={imageSrc(item.image)} alt={section.kind === "press" ? pick(lang, item.title) : ""} />}
      <h3>{pick(lang, item.title)}</h3>
      {pick(lang, item.text) && <p style={{ whiteSpace: "pre-line" }}>{pick(lang, item.text)}</p>}
    </>
  );
  return (
    <ul>
      {items.map((item, i) => (
        <li key={i}>{section.kind === "press" ? <a href={item.url}>{body(item)}</a> : body(item)}</li>
      ))}
    </ul>
  );
}

export function SectionView({ section, lang }: { section: Section; lang: Lang }) {
  const { kind, content } = section;
  const title = pick(lang, content.title);
  const text = pick(lang, content.text);
  const image = content.image && (kind === "hero" || kind === "text_image") ? imageSrc(content.image) : null;
  const video = kind === "video" ? videoId(content.video ?? "") : null;
  return (
    <section>
      {title && <h2>{title}</h2>}
      {image && <img src={image} alt={title} />}
      {text && <p style={{ whiteSpace: "pre-line" }}>{text}</p>}
      {video && (
        <iframe
          src={`https://www.youtube-nocookie.com/embed/${video}`}
          title={title}
          allowFullScreen
          loading="lazy"
          referrerPolicy="strict-origin-when-cross-origin"
          width={560}
          height={315}
        />
      )}
      {(kind === "blocks" || kind === "press" || kind === "faq") && <Items section={section} lang={lang} />}
      {content.buttons.map((button, i) => (
        <a key={i} href={button.url}>
          {pick(lang, button.label)}
        </a>
      ))}
    </section>
  );
}
