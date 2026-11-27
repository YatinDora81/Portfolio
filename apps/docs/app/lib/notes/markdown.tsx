import type { ReactNode } from "react";
import { HtmlPreview, type HtmlPreviewView } from "./html-preview";

export function renderMarkdown(src: string): ReactNode {
  return <>{blocks(src.replace(/\r\n?/g, "\n").split("\n"))}</>;
}

const FENCE = /^ {0,3}```/;
const PREVIEW = /^ {0,3}```html[ \t]+preview\b[ \t]*(?:(code|split)\b[ \t]*)?(.*)$/i;
const HEADING = /^ {0,3}(#{1,6})\s+(.*)$/;
const BULLET = /^ {0,3}[-*]\s+(.*)$/;
const ORDERED = /^ {0,3}(\d{1,9})[.)]\s+(.*)$/;
const QUOTE = /^ {0,3}>\s?(.*)$/;
const TABLE_ROW = /^\s*\|.+\|\s*$/;
const RULE = /^ {0,3}(?:-{3,}|\*{3,}|_{3,})\s*$/;
const SEP_CELL = /^:?-+:?$/;

const OPEN = /^ {0,3}:::[ \t]*(quiz|details|note|tip|warn)\b[ \t]*(.*)$/i;
const CLOSE = /^ {0,3}:::[ \t]*$/;
const CHOICE = /^ {0,3}([+-])\s+(.*)$/;
const BECAUSE = /^ {0,3}=\s?(.*)$/;

const H = ["h1", "h2", "h3", "h4", "h5", "h6"] as const;

const CALLOUT: Record<string, string> = { note: "Note", tip: "Tip", warn: "Careful" };

function hash(s: string): string {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

// unclosed ::: nests quadratically
const MAX_CONTAINER_DEPTH = 16;

function blocks(lines: string[], depth = 0): ReactNode[] {
  const out: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i] ?? "";
    const key = `b${i}`;

    if (!line.trim()) {
      i++;
      continue;
    }

    if (FENCE.test(line)) {
      const preview = PREVIEW.exec(line);
      const body: string[] = [];
      i++;
      while (i < lines.length && !FENCE.test(lines[i] ?? "")) {
        body.push(lines[i] ?? "");
        i++;
      }
      i++;
      const src = body.join("\n");
      if (preview) {
        const view = ((preview[1] ?? "preview").toLowerCase() || "preview") as HtmlPreviewView;
        const title = (preview[2] ?? "").trim() || "untitled.html";
        out.push(
          <HtmlPreview
            key={`${key}-${hash(`${view}${title}${src}`)}`}
            title={title}
            src={src}
            view={view}
          />,
        );
      } else {
        out.push(
          <pre key={key}>
            <code>{src}</code>
          </pre>,
        );
      }
      continue;
    }

    const open = OPEN.exec(line);
    if (open) {
      const kind = (open[1] ?? "").toLowerCase();
      const title = (open[2] ?? "").trim();
      const { body, next } = container(lines, i + 1);
      i = next;
      const id = hash(`${kind}${title}${body.join("\n")}`);
      // consume it even at the cap, or the scanner spins
      out.push(
        depth >= MAX_CONTAINER_DEPTH ? (
          <p key={`${key}-${id}`}>{lineRun([line, ...body], `${key}-${id}`)}</p>
        ) : kind === "quiz" ? (
          quiz(title, body, `${key}-${id}`, id)
        ) : kind === "details" ? (
          accordion(title, body, `${key}-${id}`, depth)
        ) : (
          callout(kind, title, body, `${key}-${id}`, depth)
        ),
      );
      continue;
    }

    const heading = HEADING.exec(line);
    if (heading) {
      const Tag = H[(heading[1] ?? "").length - 1] ?? "h6";
      out.push(<Tag key={key}>{inline(heading[2] ?? "", key)}</Tag>);
      i++;
      continue;
    }

    if (BULLET.test(line)) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = BULLET.exec(lines[i] ?? "");
        if (!m) break;
        items.push(m[1] ?? "");
        i++;
      }
      out.push(<ul key={key}>{items.map((t, n) => <li key={n}>{inline(t, `${key}i${n}`)}</li>)}</ul>);
      continue;
    }

    const first = ORDERED.exec(line);
    if (first) {
      const items: string[] = [];
      while (i < lines.length) {
        const m = ORDERED.exec(lines[i] ?? "");
        if (!m) break;
        items.push(m[2] ?? "");
        i++;
      }
      const from = Number(first[1] ?? "1");
      out.push(
        <ol key={key} start={from === 1 ? undefined : from}>
          {items.map((t, n) => <li key={n}>{inline(t, `${key}i${n}`)}</li>)}
        </ol>,
      );
      continue;
    }

    if (QUOTE.test(line)) {
      const quoted: string[] = [];
      while (i < lines.length) {
        const m = QUOTE.exec(lines[i] ?? "");
        if (!m) break;
        quoted.push(m[1] ?? "");
        i++;
      }
      out.push(<blockquote key={key}>{lineRun(quoted, key)}</blockquote>);
      continue;
    }

    if (RULE.test(line)) {
      out.push(<hr key={key} />);
      i++;
      continue;
    }

    if (isTableStart(lines, i)) {
      const head = splitCells(lines[i] ?? "");
      const align = parseAlign(lines[i + 1] ?? "");
      i += 2;
      const rows: string[][] = [];
      while (i < lines.length && TABLE_ROW.test(lines[i] ?? "")) {
        rows.push(splitCells(lines[i] ?? ""));
        i++;
      }
      out.push(table(head, align, rows, key));
      continue;
    }

    const para: string[] = [];
    while (i < lines.length) {
      const l = lines[i] ?? "";
      if (!l.trim() || opensBlock(l) || isTableStart(lines, i)) break;
      para.push(l);
      i++;
    }
    out.push(<p key={key}>{lineRun(para, key)}</p>);
  }

  return out;
}

function opensBlock(line: string): boolean {
  return (
    FENCE.test(line) ||
    HEADING.test(line) ||
    BULLET.test(line) ||
    ORDERED.test(line) ||
    QUOTE.test(line) ||
    OPEN.test(line) ||
    RULE.test(line)
  );
}

function isTableStart(lines: string[], i: number): boolean {
  const head = lines[i] ?? "";
  const sep = lines[i + 1] ?? "";
  if (!TABLE_ROW.test(head) || !sep.includes("|") || !sep.includes("-")) return false;
  const cells = splitCells(sep);
  return cells.length > 0 && cells.every((c) => SEP_CELL.test(c) && c.includes("-"));
}

function splitCells(line: string): string[] {
  const raw = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return raw.split("|").map((c) => c.trim());
}

function parseAlign(line: string): ("left" | "center" | "right" | null)[] {
  return splitCells(line).map((cell) => {
    const left = cell.startsWith(":");
    const right = cell.endsWith(":");
    if (left && right) return "center";
    if (right) return "right";
    if (left) return "left";
    return null;
  });
}

function table(
  head: string[],
  align: (("left" | "center" | "right" | null) | undefined)[],
  rows: string[][],
  key: string,
): ReactNode {
  const cols = Math.max(head.length, ...rows.map((r) => r.length), align.length);
  const pad = (cells: string[]) =>
    Array.from({ length: cols }, (_, n) => cells[n] ?? "");

  return (
    <div key={key} className="nt-table">
      <table>
        <thead>
          <tr>
            {pad(head).map((cell, n) => (
              <th key={n} style={align[n] ? { textAlign: align[n]! } : undefined}>
                {inline(cell, `${key}h${n}`)}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {pad(row).map((cell, n) => (
                <td key={n} style={align[n] ? { textAlign: align[n]! } : undefined}>
                  {inline(cell, `${key}r${r}c${n}`)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function container(lines: string[], start: number): { body: string[]; next: number } {
  const body: string[] = [];
  let depth = 1;
  let fenced = false;
  let i = start;

  while (i < lines.length) {
    const l = lines[i] ?? "";
    if (FENCE.test(l)) fenced = !fenced;
    else if (!fenced) {
      if (CLOSE.test(l)) {
        depth--;
        if (!depth) {
          i++;
          break;
        }
      } else if (OPEN.test(l)) depth++;
    }
    body.push(l);
    i++;
  }

  return { body, next: i };
}

function quiz(title: string, lines: string[], key: string, id: string): ReactNode {
  const prompt: string[] = title ? [title] : [];
  const choices: { ok: boolean; text: string }[] = [];
  const because: string[] = [];

  for (const l of lines) {
    const c = CHOICE.exec(l);
    if (c) {
      choices.push({ ok: c[1] === "+", text: c[2] ?? "" });
      continue;
    }
    const b = BECAUSE.exec(l);
    if (b) {
      because.push(b[1] ?? "");
      continue;
    }
    if (!l.trim()) continue;
    (choices.length ? because : prompt).push(l.trim());
  }

  const right = choices.filter((c) => c.ok);
  const many = right.length > 1;

  return (
    <div className="nt-q" key={key}>
      {prompt.length ? <p className="nt-q-ask">{lineRun(prompt, `${key}q`)}</p> : null}
      {choices.length ? (
        <div className="nt-q-opts" role="group">
          {choices.map((c, n) => (
            <label className={c.ok ? "nt-q-o ok" : "nt-q-o"} key={n}>
              <input type={many ? "checkbox" : "radio"} name={`q${id}`} />
              <span className="nt-q-box" aria-hidden="true" />
              <span className="nt-q-t">{inline(c.text, `${key}o${n}`)}</span>
            </label>
          ))}
        </div>
      ) : null}
      {right.length || because.length ? (
        <details className="nt-q-why">
          <summary>Show answer</summary>
          {right.length ? (
            <p className="nt-q-ans">
              {right.map((c, n) => (
                <strong key={n}>
                  {n ? " · " : null}
                  {inline(c.text, `${key}a${n}`)}
                </strong>
              ))}
            </p>
          ) : null}
          {because.length ? <p>{lineRun(because, `${key}w`)}</p> : null}
        </details>
      ) : null}
    </div>
  );
}

function accordion(title: string, body: string[], key: string, depth = 0): ReactNode {
  return (
    <details className="nt-acc" key={key}>
      <summary>{title ? inline(title, `${key}s`) : "Details"}</summary>
      <div className="nt-acc-b">{blocks(body, depth + 1)}</div>
    </details>
  );
}

function callout(kind: string, title: string, body: string[], key: string, depth = 0): ReactNode {
  return (
    <aside className={`nt-call ${kind}`} key={key}>
      <p className="nt-call-t">{title ? inline(title, `${key}t`) : (CALLOUT[kind] ?? "Note")}</p>
      {blocks(body, depth + 1)}
    </aside>
  );
}

function lineRun(lines: string[], key: string): ReactNode[] {
  const out: ReactNode[] = [];
  lines.forEach((l, n) => {
    if (n) out.push(<br key={`${key}br${n}`} />);
    out.push(...inline(l, `${key}l${n}`));
  });
  return out;
}

// bold before italic, so **x** is not empty emphasis
const INLINE = /(`[^`\n]+`)|(\[[^\]\n]*\]\([^)\n]*\))|(\*\*[^\n]+?\*\*)|(\*[^*\n]+\*)/;

function inline(src: string, key: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = new RegExp(INLINE.source, "g");
  let last = 0;
  let n = 0;
  let m: RegExpExecArray | null;

  while ((m = re.exec(src)) !== null) {
    const token = m[0];
    if (m.index > last) out.push(src.slice(last, m.index));
    const k = `${key}m${n++}`;
    if (m[1]) out.push(<code key={k}>{token.slice(1, -1)}</code>);
    else if (m[2]) out.push(link(token, k));
    else if (m[3]) out.push(<strong key={k}>{inline(token.slice(2, -2), k)}</strong>);
    else out.push(<em key={k}>{inline(token.slice(1, -1), k)}</em>);
    last = m.index + token.length;
  }

  if (last < src.length) out.push(src.slice(last));
  return out;
}

function link(token: string, key: string): ReactNode {
  const m = /^\[([^\]\n]*)\]\(([^)\n]*)\)$/.exec(token);
  const href = safeHref(m?.[2] ?? "");
  if (!m || !href) return token;
  return (
    <a key={key} href={href}>
      {inline(m[1] ?? "", key)}
    </a>
  );
}

function safeHref(url: string): string | null {
  const u = url.trim();
  if (/^https?:\/\//i.test(u)) return u;
  if (/^mailto:/i.test(u)) return u;
  if (u.startsWith("#")) return u;
  if (u.startsWith("/") && !u.startsWith("//")) return u;
  return null;
}
