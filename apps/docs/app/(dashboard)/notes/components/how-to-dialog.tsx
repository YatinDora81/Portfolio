"use client";

import { useState } from "react";
import { IconBook2, IconExternalLink } from "@tabler/icons-react";
import { Dialog } from "@/components/ui/dialog";
import { HOW_TO_HREF, HOW_TO_MARKDOWN } from "@/lib/notes/how-to-guide";
import { renderMarkdown } from "@/lib/notes/markdown";
import { NoteLink } from "./vault-provider";

export function HowToDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Dialog
      open={open}
      onClose={onClose}
      className="nt-howto-modal"
      maxWidth={720}
      icon={IconBook2}
      title="How to use"
      footer={
        <>
          <NoteLink className="btn ghost" href={HOW_TO_HREF} onClick={onClose}>
            <IconExternalLink size={14} stroke={1.7} />
            Open as note
          </NoteLink>
          <button type="button" className="btn pri" onClick={onClose}>
            Got it
          </button>
        </>
      }
    >
      <p className="nt-howto-lead">
        Full authoring contract — every text type, HTML preview, quizzes, callouts, import JSON. Copy it to
        Claude so notes render correctly.
      </p>
      <div className="nt-answer nt-howto-body">{renderMarkdown(HOW_TO_MARKDOWN)}</div>
    </Dialog>
  );
}

export function HowToButton({
  variant = "btn",
  className,
}: {
  variant?: "btn" | "icon" | "ghost";
  className?: string;
}) {
  const [open, setOpen] = useState(false);

  return (
    <>
      {variant === "icon" ? (
        <button
          type="button"
          className={className ?? "nt-iconbtn"}
          data-tip="How to use"
          title="How to use"
          aria-label="How to use"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <IconBook2 size={15} stroke={1.7} />
        </button>
      ) : (
        <button
          type="button"
          className={className ?? (variant === "ghost" ? "btn ghost" : "btn")}
          title="How to use"
          aria-haspopup="dialog"
          onClick={() => setOpen(true)}
        >
          <IconBook2 size={13} stroke={1.7} />
          How to use
        </button>
      )}
      <HowToDialog open={open} onClose={() => setOpen(false)} />
    </>
  );
}
