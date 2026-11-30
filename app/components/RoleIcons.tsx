import { useT } from "../i18n";

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Svg({ children }: { children: React.ReactNode }) {
  return (
    <svg className="role-icon" viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

export const ShieldIcon = () => (
  <Svg>
    <path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6z" {...stroke} />
  </Svg>
);

export const ArchiveIcon = () => (
  <Svg>
    <rect x="3" y="4" width="18" height="5" rx="1" {...stroke} />
    <path d="M5 9v10h14V9M10 13h4" {...stroke} />
  </Svg>
);

export const WarnIcon = () => (
  <Svg>
    <path d="M12 4 3 20h18zM12 10v5M12 17.5v.5" {...stroke} />
  </Svg>
);

export const PlusIcon = () => (
  <Svg>
    <path d="M12 5v14M5 12h14" {...stroke} />
  </Svg>
);

// Role icons left of a name, no text, in this order: shield (Admin), "C" (Capitaine), archive (Ancien.ne). Each has its role name as tooltip.
// A Référent.e séance has none.
export function RoleIcons({ isAdmin, isCaptain, isFormer }: { isAdmin: boolean; isCaptain: boolean; isFormer: boolean }) {
  const t = useT();
  return (
    <span className="role-icons">
      {isAdmin && (
        <span title={t("role.admin")} role="img" aria-label={t("role.admin")}>
          <ShieldIcon />
        </span>
      )}
      {isCaptain && (
        <span className="captain-mark" title={t("role.captain")} role="img" aria-label={t("role.captain")}>
          C
        </span>
      )}
      {isFormer && (
        <span title={t("role.former")} role="img" aria-label={t("role.former")}>
          <ArchiveIcon />
        </span>
      )}
    </span>
  );
}
