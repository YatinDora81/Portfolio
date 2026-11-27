"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { cn } from "@/lib/utils";
import { IconX } from "@tabler/icons-react";

/** Topmost open dialog id — Escape / veil click only closes that one. */
let topDialog: string | null = null;
const stack: string[] = [];

function pushDialog(id: string) {
  if (!stack.includes(id)) stack.push(id);
  topDialog = stack[stack.length - 1] ?? null;
}

function popDialog(id: string) {
  const i = stack.lastIndexOf(id);
  if (i >= 0) stack.splice(i, 1);
  topDialog = stack[stack.length - 1] ?? null;
}

export function Dialog({
  open,
  onClose,
  title,
  icon: Icon,
  children,
  footer,
  wide,
  className,
  maxWidth,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  icon?: React.ComponentType<{ size?: number; color?: string }>;
  children: React.ReactNode;
  footer?: React.ReactNode;
  wide?: boolean;
  className?: string;
  /** Override max width (px). \`wide\` defaults to 620. */
  maxWidth?: number;
}) {
  const id = useId();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const [z, setZ] = useState(110);

  useEffect(() => {
    if (!open) return;
    pushDialog(id);
    setZ(110 + Math.max(0, stack.indexOf(id)));
    const h = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (topDialog !== id) return;
      e.stopImmediatePropagation();
      onCloseRef.current();
    };
    window.addEventListener("keydown", h, true);
    return () => {
      window.removeEventListener("keydown", h, true);
      popDialog(id);
    };
  }, [open, id]);

  // fixed positioning breaks inside a transformed ancestor, so portal out
  const [host, setHost] = useState<Element | null>(null);
  useEffect(() => {
    setHost(document.querySelector(".cr") ?? document.body);
  }, []);

  if (!open || !host) return null;

  const width = maxWidth ?? (wide ? 620 : undefined);

  return createPortal(
    <div
      className="veil"
      style={{ zIndex: z }}
      onMouseDown={(e) => {
        if (e.target !== e.currentTarget) return;
        if (topDialog !== id) return;
        onClose();
      }}
    >
      <div className={cn("modal", className)} style={width ? { maxWidth: width } : undefined}>
        <div className="modal-h">
          {Icon ? <Icon size={16} color="var(--amber)" /> : null}
          <div className="modal-t">{title}</div>
          <button className="ibtn" style={{ marginLeft: "auto" }} onClick={onClose} aria-label="Close">
            <IconX size={16} />
          </button>
        </div>
        <div className="modal-b">{children}</div>
        {footer ? <div className="modal-f">{footer}</div> : null}
      </div>
    </div>,
    host,
  );
}
