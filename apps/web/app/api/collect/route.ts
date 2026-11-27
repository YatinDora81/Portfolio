import { after } from "next/server";
import { z } from "zod";
import { EventType, Prisma, prisma } from "db";
import { computeSessionHash, computeVisitorHash, getDailySalt } from "db/analytics-salt";
import { checkRateLimit } from "db/rate-limit";
import { resolveAttribution } from "@repo/shared/attribution";
import { FLAG_KEYS, flagValue } from "@repo/shared/flags";
import { logger } from "@repo/shared/logger";
import { extractGeo, extractIp, isBot, parseDevice } from "@repo/shared/request-facts";
import { runBackgroundJobs } from "@/lib/background-jobs";
import { getFlags } from "@/lib/flags";
import { SITE_URL } from "@/lib/site";
import { isAllowedOrigin, isCrossSiteFetch } from "./guards";

const MAX_BODY_BYTES = 64 * 1024;
const RATE_LIMIT = 200;
const IP_RATE_LIMIT = 1200;
const RATE_WINDOW_MS = 3_600_000;

const eventSchema = z.object({
  type: z.nativeEnum(EventType),
  path: z.string().max(500),
  section: z.string().max(100).optional(),
  label: z.string().max(200).optional(),
  durationMs: z.number().int().min(0).max(300_000).optional(),
});

const bodySchema = z.object({
  events: z.array(eventSchema).min(1).max(50),
  referrer: z.string().max(500).nullish(),
  utm: z
    .object({
      source: z.string().max(200).nullish(),
      medium: z.string().max(200).nullish(),
      campaign: z.string().max(200).nullish(),
      content: z.string().max(512).nullish(),
      term: z.string().max(200).nullish(),
    })
    .nullish(),
  linkSlug: z.string().max(100).nullish(),
  messageId: z.string().max(200).nullish(),
  landingPath: z.string().max(500),
});

type Body = z.infer<typeof bodySchema>;

const noContent = () => new Response(null, { status: 204 });

// content-length is absent on a chunked request
async function readCapped(request: Request, cap: number): Promise<string | null> {
  if (Number(request.headers.get("content-length") ?? 0) > cap) return null;

  const body = request.body;
  if (!body) return request.text();

  const reader = body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > cap) {
      await reader.cancel();
      return null;
    }
    chunks.push(value);
  }

  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return new TextDecoder().decode(merged);
}

function schedulePostResponseWork(): void {
  after(runBackgroundJobs);
}

export async function POST(request: Request) {
  try {
    schedulePostResponseWork();

    if (!flagValue(await getFlags(), FLAG_KEYS.ANALYTICS)) return noContent();

    const userAgent = request.headers.get("user-agent") ?? "";
    if (isBot(userAgent)) return noContent();
    if (request.headers.get("sec-purpose")?.includes("prefetch")) return noContent();
    if (isCrossSiteFetch(request.headers.get("sec-fetch-site"))) return noContent();
    if (!isAllowedOrigin(request.headers.get("origin"), SITE_URL, request.headers.get("host"))) return noContent();

    const raw = await readCapped(request, MAX_BODY_BYTES);
    if (raw === null) return noContent();

    let json: unknown;
    try {
      json = JSON.parse(raw);
    } catch {
      return noContent();
    }

    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) return noContent();
    const body = parsed.data;

    const ip = extractIp(request.headers);
    if (ip) {
      const ipLimited = await checkRateLimit(`collect:ip:${ip}`, IP_RATE_LIMIT, RATE_WINDOW_MS, { failOpen: true });
      if (!ipLimited.allowed) return noContent();
    }

    const salt = await getDailySalt();
    const visitorHash = computeVisitorHash(salt, ip ?? "unknown", userAgent);
    const sessionHash = computeSessionHash(visitorHash);

    const { allowed } = await checkRateLimit(`collect:${visitorHash}`, RATE_LIMIT, RATE_WINDOW_MS, { failOpen: true });
    if (!allowed) return noContent();

    const session = await getOrCreateSession({
      sessionHash,
      visitorHash,
      userAgent,
      headers: request.headers,
      body,
    });
    if (!session) return noContent();

    const pageviews = body.events.filter((e) => e.type === EventType.PAGEVIEW).length;

    await prisma.$transaction([
      prisma.analyticsEvent.createMany({
        data: body.events.map((e) => ({
          sessionId: session.id,
          type: e.type,
          path: e.path,
          section: e.section,
          label: e.label,
          durationMs: e.durationMs,
        })),
      }),
      ...(pageviews > 0
        ? [
            prisma.analyticsSession.update({
              where: { id: session.id },
              data: { pageviews: { increment: pageviews } },
            }),
          ]
        : []),
    ]);

    return noContent();
  } catch (e) {
    logger.error("collect", "collection failed", { err: String(e) });
    return noContent();
  }
}

type SessionInput = {
  sessionHash: string;
  visitorHash: string;
  userAgent: string;
  headers: Headers;
  body: Body;
};

async function trackedLinkChannel(slug: string | null | undefined): Promise<string | null> {
  const trimmed = slug?.trim();
  if (!trimmed) return null;
  try {
    const link = await prisma.trackedLink.findUnique({
      where: { slug: trimmed },
      select: { channel: true },
    });
    return link?.channel ?? null;
  } catch (e) {
    logger.warn("collect", "tracked link lookup failed", { err: String(e) });
    return null;
  }
}

async function getOrCreateSession(input: SessionInput): Promise<{ id: string } | null> {
  const { sessionHash, visitorHash, userAgent, headers, body } = input;

  const existing = await prisma.analyticsSession.findUnique({
    where: { sessionHash },
    select: { id: true },
  });
  if (existing) return existing;

  const linkChannel = await trackedLinkChannel(body.linkSlug);

  const attribution = resolveAttribution({
    linkSlug: body.linkSlug,
    linkChannel,
    utmSource: body.utm?.source,
    utmMedium: body.utm?.medium,
    utmCampaign: body.utm?.campaign,
    referrer: body.referrer,
    userAgent,
    // no secFetchSite: on a beacon it always reads same-origin
    landingPath: body.landingPath,
    ownHost: headers.get("host") ?? SITE_URL,
  });
  const geo = extractGeo(headers);
  const device = parseDevice(userAgent);

  try {
    return await prisma.analyticsSession.create({
      data: {
        sessionHash,
        visitorHash,
        channel: attribution.channel,
        rawSource: attribution.rawSource,
        rawMedium: attribution.rawMedium,
        rawCampaign: attribution.rawCampaign,
        rawContent: body.utm?.content ?? null,
        rawTerm: body.utm?.term ?? null,
        messageId: body.messageId ?? null,
        referrerHost: attribution.referrerHost,
        landingPath: body.landingPath,
        linkSlug: body.linkSlug ?? null,
        country: geo.country,
        region: geo.region,
        city: geo.city,
        deviceType: device.deviceType,
        browser: device.browser,
        os: device.os,
      },
      select: { id: true },
    });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002") {
      return prisma.analyticsSession.findUnique({
        where: { sessionHash },
        select: { id: true },
      });
    }
    throw e;
  }
}
