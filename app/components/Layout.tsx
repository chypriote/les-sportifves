import type { ReactNode } from "react";
import { LanguageSwitcher } from "./LanguageSwitcher";

export function Layout({ children }: { children: ReactNode }) {
  return (
    <>
      <header>
        <LanguageSwitcher />
      </header>
      <main>{children}</main>
    </>
  );
}
