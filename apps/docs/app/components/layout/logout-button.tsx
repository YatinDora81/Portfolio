"use client";

import type { ReactNode } from "react";
import { logout } from "@/lib/actions/auth";
import { drafts } from "@/(dashboard)/notes/draft-store";

export function LogoutButton({
  className,
  title = "Log out",
  "aria-label": ariaLabel = "Log out",
  children,
}: {
  className?: string;
  title?: string;
  "aria-label"?: string;
  children: ReactNode;
}) {
  return (
    <form
      action={logout}
      onSubmit={(event) => {
        if (drafts.list().length > 0) {
          const proceed = window.confirm(
            "Some answers have text that was not saved. Log out and discard that text?",
          );
          if (!proceed) {
            event.preventDefault();
            return;
          }
        }
        drafts.clearAll();
      }}
    >
      <button className={className} type="submit" title={title} aria-label={ariaLabel}>
        {children}
      </button>
    </form>
  );
}
