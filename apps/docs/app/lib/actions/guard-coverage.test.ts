import { expect, test } from "bun:test";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const APP_DIR = fileURLToPath(new URL("../../", import.meta.url));

const GUARD_CALLS = ["getAdminFor(", "requirePageAdmin("];

const PUBLIC_ACTIONS = new Set<string>([
  "lib/actions/auth.ts#login",
  "lib/actions/auth.ts#sendLoginOtp",
  "lib/actions/auth.ts#verifyLoginOtp",
  "lib/actions/auth.ts#forgotPassword",
  "lib/actions/auth.ts#resetPassword",
  "lib/actions/auth.ts#logout",
]);

function walk(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name)) out.push(full);
  }
  return out;
}

function isUseServerModule(sf: ts.SourceFile): boolean {
  for (const st of sf.statements) {
    if (ts.isExpressionStatement(st) && ts.isStringLiteral(st.expression)) {
      if (st.expression.text === "use server") return true;
      continue;
    }
    break;
  }
  return false;
}

function exportedFunctions(sf: ts.SourceFile): { name: string; body: string }[] {
  const found: { name: string; body: string }[] = [];
  for (const st of sf.statements) {
    const mods = ts.canHaveModifiers(st) ? ts.getModifiers(st) : undefined;
    if (!mods?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword)) continue;
    if (ts.isFunctionDeclaration(st) && st.name && st.body) {
      found.push({ name: st.name.text, body: st.body.getText(sf) });
    } else if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        const init = d.initializer;
        if (ts.isIdentifier(d.name) && init && (ts.isArrowFunction(init) || ts.isFunctionExpression(init))) {
          found.push({ name: d.name.text, body: init.body.getText(sf) });
        }
      }
    }
  }
  return found;
}

test("every exported server action calls the auth guard", () => {
  const unguarded: string[] = [];
  let seen = 0;
  for (const file of walk(APP_DIR)) {
    const text = readFileSync(file, "utf8");
    if (!text.includes("use server")) continue;
    const kind = file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
    const sf = ts.createSourceFile(file, text, ts.ScriptTarget.Latest, true, kind);
    if (!isUseServerModule(sf)) continue;
    const rel = relative(APP_DIR, file).split(sep).join("/");
    for (const fn of exportedFunctions(sf)) {
      seen += 1;
      const key = `${rel}#${fn.name}`;
      if (PUBLIC_ACTIONS.has(key)) continue;
      if (!GUARD_CALLS.some((call) => fn.body.includes(call))) unguarded.push(key);
    }
  }
  expect(seen).toBeGreaterThan(0);
  expect(unguarded).toEqual([]);
});
