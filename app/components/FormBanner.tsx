import type { ReactNode } from "react";

// A red-bar banner for a form that was refused. The typed values stay in the form.
export function FormBanner({ children }: { children: ReactNode }) {
  return (
    <p className="form-banner" role="alert">
      {children}
    </p>
  );
}
