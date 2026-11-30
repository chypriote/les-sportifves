import { Fragment } from "react";
import { parseDiscount, pick, videoId, type Icon as IconName, type Item, type Section, type Variant } from "../sections";
import { Icon } from "./Icon";
import { translate, type Lang } from "../i18n";
import { en } from "../i18n/en";
import { fr, type MessageKey } from "../i18n/fr";

const imageSrc = (key: string) => `/section-images/${key}`;

// Icons of the principles that have none of their own.
const DEFAULT_ICONS: IconName[] = ["player", "venus", "team", "mars"];

// "Durée : 1h" shows its label in bold; list items ("- ...") keep their text as it is.
function Labelled({ text }: { text: string }) {
  return (
    <>
      {text.split("\n").map((line, i) => {
        const match = line.match(/^([^:\n-][^:\n]{0,28} :)(.*)$/);
        return (
          <Fragment key={i}>
            {i > 0 && "\n"}
            {match ? (
              <>
                <strong>{match[1]}</strong>
                {match[2]}
              </>
            ) : (
              line
            )}
          </Fragment>
        );
      })}
    </>
  );
}

function Items({ section, lang, variant }: { section: Section; lang: Lang; variant?: Variant }) {
  const items = section.content.items ?? [];
  if (section.kind === "faq") {
    return (
      <>
        {items.map((item, i) => (
          <details key={i} open={i === 0}>
            <summary>{pick(lang, item.title)}</summary>
            <p>{pick(lang, item.text)}</p>
          </details>
        ))}
      </>
    );
  }
  const body = (item: Item, i: number) => {
    const icon = item.icon ?? (variant === "principles" ? DEFAULT_ICONS[i % DEFAULT_ICONS.length] : undefined);
    const text = pick(lang, item.text);
    const picture = item.image && <img src={imageSrc(item.image)} alt={section.kind === "press" ? pick(lang, item.title) : ""} />;
    if (section.kind === "press") {
      return (
        <>
          {picture}
          <div>
            {text && <p>{text}</p>}
            <h3>{pick(lang, item.title)}</h3>
          </div>
        </>
      );
    }
    return (
      <>
        {icon && <Icon name={icon} />}
        {!icon && variant !== "events" && picture}
        <div>
          <h3>{pick(lang, item.title)}</h3>
          {text && <p>{variant === "sports" ? <Labelled text={text} /> : text}</p>}
        </div>
        {!icon && variant === "events" && picture}
      </>
    );
  };
  return (
    <ul>
      {items.map((item, i) => (
        <li key={i} className={[item.icon && "has-icon", variant === "events" && item.image && "has-image"].filter(Boolean).join(" ") || undefined}>
          {section.kind === "press" ? <a href={item.url}>{body(item, i)}</a> : body(item, i)}
        </li>
      ))}
    </ul>
  );
}

function Discount({ text, lang }: { text: string; lang: Lang }) {
  const t = (key: MessageKey) => translate(lang, { fr, en }, key);
  const { intro, email, rows } = parseDiscount(text);
  return (
    <>
      <div className="discount-side">
        {email && <a className="mail" href={`mailto:${email}`}>{email}</a>}
        <p>{intro}</p>
      </div>
      <table>
        <thead>
          <tr>
            <th>{t("home.discount.case")}</th>
            <th>{t("home.discount.proof")}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map(([name, proof]) => (
            <tr key={name}>
              <td>{name}</td>
              <td>{proof}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}

export function SectionView({ section, lang, turnstileSiteKey, variant, hideTitle }: { section: Section; lang: Lang; turnstileSiteKey?: string; variant?: Variant; hideTitle?: boolean }) {
  const t = (key: MessageKey) => translate(lang, { fr, en }, key);
  const { kind, content } = section;
  const title = pick(lang, content.title);
  const text = pick(lang, content.text);
  const image = kind === "hero" ? (content.image ? imageSrc(content.image) : "/header-photo.jpg") : kind === "text_image" && content.image ? imageSrc(content.image) : null;
  const video = kind === "video" ? videoId(content.video ?? "") : null;
  const discount = variant === "discount" && parseDiscount(text).rows.length > 0;
  return (
    <section className={kind === "hero" ? "hero" : [`s-${kind}`, variant === "discount" && !discount ? undefined : variant].filter(Boolean).join(" ")}>
      {title && !hideTitle && <h2>{title}</h2>}
      {image && (
        <img
          src={image}
          alt={kind === "hero" ? "" : title}
          style={kind === "hero" && content.focus ? { objectPosition: `${content.focus.x}% ${content.focus.y}%` } : undefined}
        />
      )}
      {text && !discount && <p>{text}</p>}
      {discount && <Discount text={text} lang={lang} />}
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
      {(kind === "blocks" || kind === "press" || kind === "faq") && <Items section={section} lang={lang} variant={variant} />}
      {content.buttons.map((button, i) => (
        <a key={i} className="button" href={button.url}>
          {pick(lang, button.label)}
        </a>
      ))}
    </section>
  );
}
