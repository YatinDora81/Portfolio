"use client";

import { useEffect, useId, useRef, useState } from "react";
import {
  IconCheck,
  IconCode,
  IconCopy,
  IconLock,
  IconMaximize,
  IconRefresh,
  IconX,
} from "@tabler/icons-react";
import { cn } from "@/lib/utils";

export type HtmlPreviewView = "preview" | "code" | "split";

export interface HtmlPreviewProps {
  title: string;
  src: string;
  view?: HtmlPreviewView;
}

const CSP =
  "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; img-src data: blob:; font-src data:; media-src data: blob:";
const MIN_H = 72;
const MAX_H = 420;

type FrameMsg = { nt: string; h?: number; err?: string };

function docFor(src: string, id: string): string {
  // no closing </head>/</body>/</html> tags — live-reload injectors look for those in the
  // surrounding HTML file and would cut a script mid-string if they appeared here as text
  const probe =
    "<script>(()=>{const id=" +
    JSON.stringify(id) +
    ";" +
    "const post=(m)=>parent.postMessage(Object.assign({nt:id},m),'*');" +
    "addEventListener('error',(e)=>post({err:String(e.message||'Script error')}));" +
    "addEventListener('unhandledrejection',(e)=>post({err:'Unhandled rejection: '+String(e.reason)}));" +
    "addEventListener('securitypolicyviolation',(e)=>post({err:'Blocked, previews are offline: '+e.blockedURI}));" +
    "const size=()=>{const r=document.documentElement;const b=document.body;" +
    "post({h:Math.ceil(Math.max(r.scrollHeight,r.offsetHeight,b?b.scrollHeight:0,b?b.offsetHeight:0))});};" +
    "addEventListener('load',size);new ResizeObserver(size).observe(document.documentElement);" +
    "if(document.body)new ResizeObserver(size).observe(document.body);size();})()<\/script>";
  const head = `<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${CSP}">${probe}`;
  // omit closing head/body/html tags as text — live-reload injectors scan for them
  return /<head[^>]*>/i.test(src)
    ? src.replace(/<head[^>]*>/i, (m) => m + head)
    : `<!doctype html><html><head>${head}<body>${src}`;
}

async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const t = document.createElement("textarea");
    t.value = text;
    document.body.append(t);
    t.select();
    document.execCommand("copy");
    t.remove();
  }
}

function lineNumbers(src: string): string {
  return src.split("\n").map((_, i) => String(i + 1)).join("\n");
}

export function HtmlPreview({ title, src, view: initial = "preview" }: HtmlPreviewProps) {
  const reactId = useId().replace(/:/g, "");
  const [view, setView] = useState<HtmlPreviewView>(initial);
  const [height, setHeight] = useState(200);
  const [sizeLabel, setSizeLabel] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const [expWidth, setExpWidth] = useState<"fill" | "375" | "768" | "1280">("fill");
  const [tick, setTick] = useState(0);

  const frameRef = useRef<HTMLIFrameElement>(null);
  const expRef = useRef<HTMLIFrameElement>(null);
  const frameId = useRef(`hp${reactId}`);

  useEffect(() => {
    setView(initial);
  }, [initial]);

  useEffect(() => {
    const onMsg = (e: MessageEvent<FrameMsg>) => {
      const d = e.data;
      if (!d || typeof d.nt !== "string" || d.nt !== frameId.current) return;
      const win = frameRef.current?.contentWindow;
      const exp = expRef.current?.contentWindow;
      if (e.source !== win && e.source !== exp) return;
      if (typeof d.h === "number" && d.h > 0 && e.source === win) {
        const shown = Math.min(MAX_H, Math.max(MIN_H, d.h));
        setHeight(shown);
        const w = frameRef.current?.clientWidth;
        setSizeLabel(`${w ? Math.round(w) : "—"} × ${d.h}px`);
      }
      if (typeof d.err === "string") setError(d.err);
    };
    window.addEventListener("message", onMsg);
    return () => window.removeEventListener("message", onMsg);
  }, []);

  useEffect(() => {
    setError(null);
    setHeight(200);
    setSizeLabel("");
    const id = `hp${reactId}-${tick}`;
    frameId.current = id;
    const doc = docFor(src, id);
    // key={tick} remounts the frame so a moved iframe never gets a second srcdoc;
    // wait a frame so the new ref is attached before writing srcdoc
    const run = () => {
      if (frameRef.current) frameRef.current.srcdoc = doc;
      if (expanded && expRef.current) expRef.current.srcdoc = doc;
    };
    const raf = requestAnimationFrame(run);
    return () => cancelAnimationFrame(raf);
  }, [src, tick, reactId, expanded]);

  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [expanded]);

  const copy = async () => {
    await copyText(src);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  };

  return (
    <>
      <figure className="nt-html" data-view={view}>
        <figcaption className="nt-html-bar">
          <span className="nt-html-ic" aria-hidden>
            <IconCode size={14} stroke={1.6} />
          </span>
          <span className="nt-html-name">{title}</span>
          <span className="nt-seg" role="group" aria-label="Show">
            {(["preview", "code", "split"] as const).map((v) => (
              <button
                key={v}
                type="button"
                aria-pressed={view === v}
                onClick={() => setView(v)}
              >
                {v === "preview" ? "Preview" : v === "code" ? "Code" : "Split"}
              </button>
            ))}
          </span>
          <span className="nt-html-tools">
            <button
              type="button"
              className="nt-html-btn"
              title="Run again"
              aria-label="Run again"
              onClick={() => setTick((n) => n + 1)}
            >
              <IconRefresh size={14} stroke={1.6} />
            </button>
            <button
              type="button"
              className={cn("nt-html-btn", copied && "done")}
              title="Copy HTML"
              aria-label="Copy HTML"
              onClick={copy}
            >
              {copied ? <IconCheck size={14} stroke={1.6} /> : <IconCopy size={14} stroke={1.6} />}
            </button>
            <button
              type="button"
              className="nt-html-btn"
              title="Open large"
              aria-label="Open large"
              onClick={() => setExpanded(true)}
            >
              <IconMaximize size={14} stroke={1.6} />
            </button>
          </span>
        </figcaption>

        <div className="nt-html-body">
          <div className="nt-html-cw">
            <div className="nt-html-code">
              <span className="nt-html-gut" aria-hidden>
                {lineNumbers(src)}
              </span>
              <pre>
                <code>{src}</code>
              </pre>
            </div>
          </div>
          <div className="nt-html-frame">
            <iframe
              key={tick}
              ref={frameRef}
              title={`Preview of ${title}`}
              sandbox="allow-scripts"
              referrerPolicy="no-referrer"
              style={{ height }}
            />
          </div>
        </div>

        <div className="nt-html-foot">
          <span className="nt-html-lock">
            <IconLock size={11} stroke={1.6} /> sandboxed · offline
          </span>
          {error ? (
            <span className="nt-html-err" title={error}>
              {error}
            </span>
          ) : null}
          <span className="nt-html-size">{sizeLabel}</span>
        </div>
      </figure>

      {expanded ? (
        <div
          className="nt-ov"
          role="dialog"
          aria-modal="true"
          aria-label={`Expanded preview of ${title}`}
          onClick={(e) => {
            if (e.target === e.currentTarget) setExpanded(false);
          }}
        >
          <div className="nt-ov-card">
            <div className="nt-html-bar">
              <span className="nt-html-ic" aria-hidden>
                <IconCode size={14} stroke={1.6} />
              </span>
              <span className="nt-html-name">{title}</span>
              <span className="nt-seg" role="group" aria-label="Viewport width">
                {(["375", "768", "1280", "fill"] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    aria-pressed={expWidth === w}
                    onClick={() => setExpWidth(w)}
                  >
                    {w === "fill" ? "Fill" : w}
                  </button>
                ))}
              </span>
              <span className="nt-html-tools">
                <button
                  type="button"
                  className="nt-html-btn"
                  title="Run again"
                  aria-label="Run again"
                  onClick={() => setTick((n) => n + 1)}
                >
                  <IconRefresh size={14} stroke={1.6} />
                </button>
                <button
                  type="button"
                  className="nt-html-btn"
                  title="Close (Esc)"
                  aria-label="Close"
                  onClick={() => setExpanded(false)}
                >
                  <IconX size={14} stroke={1.6} />
                </button>
              </span>
            </div>
            <div className="nt-ov-stage">
              <iframe
                ref={expRef}
                title={`Expanded preview of ${title}`}
                sandbox="allow-scripts"
                referrerPolicy="no-referrer"
                style={{ maxWidth: expWidth === "fill" ? "100%" : `${expWidth}px` }}
              />
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
