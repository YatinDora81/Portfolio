import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "db";
import { getAdminFor } from "@/lib/guard";
import { saveAnswerPut } from "@/lib/notes/save-answer-put";
import type { SaveResult } from "@/lib/notes/save-types";

const Body = z.object({
  text: z.string().max(500_000),
  baseRevision: z.number().int().min(0),
});

function reply(result: SaveResult, status: number) {
  return NextResponse.json(result, { status, headers: { "cache-control": "no-store" } });
}

function isSameOrigin(request: Request): boolean {
  if (request.headers.get("sec-fetch-site") === "cross-site") return false;
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}

export async function PUT(request: Request, context: { params: Promise<{ id: string }> }) {
  const admin = await getAdminFor();
  if (!admin) return reply({ ok: false, code: "unauthorized" }, 401);
  if (!isSameOrigin(request)) return reply({ ok: false, code: "invalid" }, 403);

  const parsed = Body.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return reply({ ok: false, code: "invalid" }, 400);
  const { id } = await context.params;
  const { text, baseRevision } = parsed.data;

  const result = await saveAnswerPut(prisma, id, text, baseRevision);
  if (result.ok) return reply(result, 200);
  if (result.code === "gone") return reply(result, 404);
  if (result.code === "conflict") return reply(result, 409);
  return reply(result, 400);
}
