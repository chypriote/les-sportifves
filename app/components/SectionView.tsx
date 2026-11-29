import { pick, videoId, type Item, type Section } from "../sections";
import { Icon } from "./Icon";
import { translate, type Lang } from "../i18n";
import { en } from "../i18n/en";
import { fr, type MessageKey } from "../i18n/fr";

const imageSrc = (key: string) => `/section-images/${key}`;

function Items({ section, lang }: { section: Section; lang: Lang }) {
  const items = section.content.items ?? [];
  if (section.kind === "faq") {
    return (
      <>
        {items.map((item, i) => (
          <details key={i}>
            <summary>{pick(lang, item.title)}</summary>
            <p>{pick(lang, item.text)}</p>
          </details>
        ))}
      </>
    );
  }
  const body = (item: Item) => (
    <>
      {item.icon && <Icon name={item.icon} />}
      {!item.icon && item.image && <img src={imageSrc(item.image)} alt={section.kind === "press" ? pick(lang, item.title) : ""} />}
      <h3>{pick(lang, item.title)}</h3>
      {pick(lang, item.text) && <p>{pick(lang, item.text)}</p>}
    </>
  );
  return (
    <ul>
      {items.map((item, i) => (
        <li key={i} className={item.icon ? "has-icon" : undefined}>{section.kind === "press" ? <a href={item.url}>{body(item)}</a> : body(item)}</li>
      ))}
    </ul>
  );
}

export function SectionView({ section, lang, turnstileSiteKey }: { section: Section; lang: Lang; turnstileSiteKey?: string }) {
  const t = (key: MessageKey) => translate(lang, { fr, en }, key);
  const { kind, content } = section;
  const title = pick(lang, content.title);
  const text = pick(lang, content.text);
  const image = kind === "hero" ? (content.image ? imageSrc(content.image) : "/header-photo.jpg") : kind === "text_image" && content.image ? imageSrc(content.image) : null;
  const video = kind === "video" ? videoId(content.video ?? "") : null;
  return (
    <section className={kind === "hero" ? "hero" : undefined}>
      {title && <h2>{title}</h2>}
      {image && (
        <img
          src={image}
          alt={kind === "hero" ? "" : title}
          style={kind === "hero" && content.focus ? { objectPosition: `${content.focus.x}% ${content.focus.y}%` } : undefined}
        />
      )}
      {text && <p>{text}</p>}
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
      {kind === "contact_form" && (
        <form method="post" action={lang === "en" ? "/en/contact" : "/contact"}>
          <input type="hidden" name="sectionId" value={section.id} />
          <p>
            <label>
              {t("contact.name")} <input name="name" required maxLength={200} autoComplete="name" />
            </label>
          </p>
          <p>
            <label>
              {t("contact.email")} <input type="email" name="email" required autoComplete="email" />
            </label>
          </p>
          <p>
            <label>
              {t("contact.message")} <textarea name="message" required rows={6} maxLength={5000} />
            </label>
          </p>
          <script src="https://challenges.cloudflare.com/turnstile/v0/api.js" async defer />
          <div className="cf-turnstile" data-sitekey={turnstileSiteKey} />
          <button type="submit">{t("contact.send")}</button>
        </form>
      )}
      {(kind === "blocks" || kind === "press" || kind === "faq") && <Items section={section} lang={lang} />}
      {content.buttons.map((button, i) => (
        <a key={i} className="button" href={button.url}>
          {pick(lang, button.label)}
        </a>
      ))}
    </section>
  );
}
