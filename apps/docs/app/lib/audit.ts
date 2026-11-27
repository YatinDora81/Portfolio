import type { AdminRole, AuditAction, AuditChangeKind, AuditSurface } from "db";
import type { Entity } from "@/lib/actions/staging";

export type AuditActor = { userId: string; name: string; email: string; role: AdminRole };

export interface PendingChange {
  seq: number;
  kind: AuditChangeKind;
  entity: string;
  entityLabel: string;
  rowId: string | null;
  rowLabel: string | null;
  field: string;
  before: string | null;
  after: string | null;
  redacted: boolean;
  truncated: boolean;
}

export const WHERE: Record<Entity, string> = {
  heroTitle: "Hero · titles",
  heroSkillBadge: "Hero · skill badges",
  heroContent: "Hero · copy and live version",
  aboutParagraph: "About · paragraphs",
  education: "About · education",
  skill: "Skills",
  quote: "Quotes",
  contactPurpose: "Contact purposes",
  socialLink: "Social links",
  adminUser: "Admin users",
};

const SECRET: Record<string, Set<string>> = {
  adminUser: new Set(["password", "otp", "otpExpiresAt", "resetTokenHash", "resetTokenExpiresAt"]),
};

const IGNORED = new Set(["id", "createdAt", "updatedAt"]);

export const CAP = 2000;

function norm(v: unknown): string | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return v.toISOString();
  if (Array.isArray(v)) return v.join(", ");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

export function excerpt(
  before: string | null,
  after: string | null
): { before: string | null; after: string | null; truncated: boolean } {
  const head = (v: string | null) =>
    v !== null && v.length > CAP ? { v: v.slice(0, CAP), cut: true } : { v, cut: false };

  if (before === null || after === null) {
    const b = head(before);
    const a = head(after);
    return { before: b.v, after: a.v, truncated: b.cut || a.cut };
  }
  if (before.length <= CAP && after.length <= CAP) return { before, after, truncated: false };

  let i = 0;
  while (i < before.length && i < after.length && before[i] === after[i]) i++;
  const start = Math.max(0, i - 60);
  const slice = (v: string) => {
    const cut = v.slice(start, start + CAP);
    return (start > 0 ? "…" : "") + cut + (start + CAP < v.length ? "…" : "");
  };
  return { before: slice(before), after: slice(after), truncated: true };
}

export function labelOf(entity: string, row: Record<string, unknown> | null): string {
  if (!row) return "";
  const pick = (...keys: string[]) => {
    for (const k of keys) {
      const v = row[k];
      if (typeof v === "string" && v.trim()) return v.trim();
    }
    return "";
  };
  switch (entity) {
    case "heroTitle": return pick("title");
    case "heroSkillBadge": return pick("label", "skillName");
    case "heroContent": return `${pick("version") || "hero"} copy`;
    case "aboutParagraph": return pick("content").slice(0, 60);
    case "education": return pick("institution", "degree");
    case "quote": return pick("quote").slice(0, 60);
    case "contactPurpose": return pick("label");
    case "adminUser": return pick("name", "username", "email");
    case "contactMessage": return "message";
    default: return pick("name", "title", "label");
  }
}

export function badgeFor(action: string, publishState: string):
  { label: string; tone: "neutral" | "good" | "bad" } {
  if (publishState === "FAILED") return { label: "publish failed", tone: "bad" };
  if (action === "PUBLISH") return { label: "published", tone: "good" };
  if (action === "SAVE_AND_PUBLISH") {
    return publishState === "OK"
      ? { label: "saved & published", tone: "good" }
      : { label: "saved · publish pending", tone: "neutral" };
  }
  return { label: "saved", tone: "neutral" };
}

export class AuditDraft {
  readonly changes: PendingChange[] = [];
  private readonly surfaces = new Set<string>();

  constructor(
    readonly action: AuditAction,
    readonly surface: AuditSurface,
    readonly actor: AuditActor
  ) {}

  row(input: {
    entity: string;
    entityLabel: string;
    rowId: string;
    rowLabel: string;
    kind: Exclude<AuditChangeKind, "REORDER">;
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
  }): void {
    const { entity, entityLabel, rowId, rowLabel, kind } = input;
    const before = input.before ?? null;
    const after = input.after ?? null;
    const secret = SECRET[entity];

    const keys = kind === "UPDATE"
      ? Object.keys(after ?? {})
      : Object.keys((kind === "CREATE" ? after : before) ?? {});

    for (const key of keys) {
      if (IGNORED.has(key)) continue;
      const b = norm(before?.[key]);
      const a = norm(after?.[key]);
      if (b === a) continue;

      if (secret?.has(key)) {
        this.push({ entity, entityLabel, rowId, rowLabel, kind, field: key,
          before: null, after: null, redacted: true, truncated: false });
        continue;
      }
      const cut = excerpt(b, a);
      this.push({ entity, entityLabel, rowId, rowLabel, kind, field: key,
        before: cut.before, after: cut.after, redacted: false, truncated: cut.truncated });
    }
  }

  reorder(input: {
    entity: string;
    entityLabel: string;
    before: string[];
    after: string[];
    labels: Map<string, string>;
  }): void {
    const name = (id: string) => input.labels.get(id) || id.slice(0, 8);
    const b = input.before.map(name).join(" → ");
    const a = input.after.map(name).join(" → ");
    if (b === a) return;
    const cut = excerpt(b, a);
    this.push({
      entity: input.entity, entityLabel: input.entityLabel, rowId: null, rowLabel: null,
      kind: "REORDER", field: "order", before: cut.before, after: cut.after,
      redacted: false, truncated: cut.truncated,
    });
  }

  private push(c: Omit<PendingChange, "seq">): void {
    this.changes.push({ ...c, seq: this.changes.length });
    this.surfaces.add(c.entityLabel);
  }

  get isEmpty(): boolean {
    return this.changes.length === 0;
  }

  get summary(): string {
    const n = this.changes.length;
    const where = [...this.surfaces].join(", ");
    if (n === 0) return this.action === "PUBLISH" ? "Published the site" : "No changes";
    return `${n} change${n === 1 ? "" : "s"} · ${where}`;
  }
}

export function draft(action: AuditAction, surface: AuditSurface, actor: AuditActor): AuditDraft {
  return new AuditDraft(action, surface, actor);
}
