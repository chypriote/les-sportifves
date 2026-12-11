import type { ComponentProps, ReactNode } from "react";
import { Link } from "react-router";

type Common = {
  /** Tooltip text; also the accessible name unless `name` is given. */
  label: string;
  /** Accessible name when it must say more than the tooltip (for example the person's name). */
  name?: string;
  danger?: boolean;
  className?: string;
  children: ReactNode;
};

type AsButton = Common & Omit<ComponentProps<"button">, "children" | "className" | "aria-label">;
type AsLink = Common & { to: string } & Omit<ComponentProps<typeof Link>, "children" | "className" | "aria-label" | "to">;
type AsAnchor = Common & { href: string } & Omit<ComponentProps<"a">, "children" | "className" | "aria-label" | "href">;

// The control for every clickable icon (DESIGN.md "Icon button"): a button for an action, a link when it only
// goes to a page. One look, one tooltip (`data-tip`), always an accessible name.
export function IconButton(props: AsButton | AsLink | AsAnchor) {
  const { label, name, danger, className, children, ...rest } = props;
  const cls = ["icon-button", "secondary", danger && "danger", className].filter(Boolean).join(" ");
  const common = { className: cls, "aria-label": name ?? label, "data-tip": label };
  if ("to" in rest) return <Link {...(rest as Omit<AsLink, keyof Common>)} {...common}>{children}</Link>;
  if ("href" in rest) return <a {...(rest as Omit<AsAnchor, keyof Common>)} {...common}>{children}</a>;
  return <button type="button" {...(rest as Omit<AsButton, keyof Common>)} {...common}>{children}</button>;
}
