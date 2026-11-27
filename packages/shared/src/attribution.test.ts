import { describe, expect, test } from "bun:test";
import { CHANNELS, resolveAttribution } from "./attribution";

describe("resolveAttribution link slug", () => {
  test("uses the tracked link's channel when it is a known channel", () => {
    for (const channel of CHANNELS) {
      expect(resolveAttribution({ linkSlug: "abc123", linkChannel: channel }).channel).toBe(channel);
    }
  });

  test("falls back to resume when the link has no channel", () => {
    expect(resolveAttribution({ linkSlug: "abc123" }).channel).toBe("resume");
    expect(resolveAttribution({ linkSlug: "abc123", linkChannel: null }).channel).toBe("resume");
    expect(resolveAttribution({ linkSlug: "abc123", linkChannel: "" }).channel).toBe("resume");
  });

  test("falls back to resume when the channel is not a known channel", () => {
    expect(resolveAttribution({ linkSlug: "abc123", linkChannel: "myspace" }).channel).toBe("resume");
    expect(resolveAttribution({ linkSlug: "abc123", linkChannel: "LinkedIn" }).channel).toBe("resume");
  });

  test("ignores the link channel when there is no slug", () => {
    expect(resolveAttribution({ linkChannel: "linkedin" }).channel).toBe("direct");
    expect(resolveAttribution({ linkSlug: "  ", linkChannel: "linkedin" }).channel).toBe("direct");
  });

  test("keeps the raw utm fields alongside the link channel", () => {
    const result = resolveAttribution({
      linkSlug: "abc123",
      linkChannel: "github",
      utmSource: "gh",
      referrer: "https://t.co/x",
    });
    expect(result.channel).toBe("github");
    expect(result.rawSource).toBe("gh");
    expect(result.referrerHost).toBe("t.co");
  });
});
