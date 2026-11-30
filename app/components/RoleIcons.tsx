import { useT } from "../i18n";

// Role and status icons left of a person's name: Admin, Captain, Former. No text; the name is the tooltip.
export function RoleIcons({ isAdmin, isCaptain, isFormer }: { isAdmin: boolean; isCaptain: boolean; isFormer: boolean }) {
  const t = useT();
  const mark = (name: string, children: React.ReactNode) => (
    <span className="role-icon" role="img" tabIndex={0} aria-label={name} data-tip={name}>
      {children}
    </span>
  );
  const svg = (path: React.ReactNode) => (
    <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {path}
    </svg>
  );
  return (
    <span className="role-icons">
      {isAdmin && mark(t("roles.admin"), svg(<path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" />))}
      {isCaptain && mark(t("roles.captain"), <span className="captain-mark">C</span>)}
      {isFormer && mark(t("roles.former"), svg(<path d="M3 4h18v4H3zM5 8v12h14V8M10 12h4" />))}
    </span>
  );
}
