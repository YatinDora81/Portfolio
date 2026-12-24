import { devices, type PlaywrightTestConfig } from "@playwright/test";
import type { Suite } from "./env";

type Device = (typeof devices)[string];

export type BrowserTarget = {
  name: string;
  device: Device;
  /** Human label for reports / docs */
  label: string;
  kind: "desktop" | "mobile";
};

/** Strip `channel: msedge` so Linux CI can use bundled Chromium with Edge UA/viewport. */
function chromiumOnly(device: Device): Device {
  return {
    userAgent: device.userAgent,
    viewport: device.viewport!,
    deviceScaleFactor: device.deviceScaleFactor,
    isMobile: device.isMobile,
    hasTouch: device.hasTouch,
    defaultBrowserType: "chromium",
  };
}

/** Desktop browsers (4 engines/profiles people actually use + HiDPI Chrome). */
export const DESKTOP: BrowserTarget[] = [
  { name: "chromium", label: "Desktop Chrome", kind: "desktop", device: devices["Desktop Chrome"] },
  { name: "firefox", label: "Desktop Firefox", kind: "desktop", device: devices["Desktop Firefox"] },
  { name: "webkit", label: "Desktop Safari", kind: "desktop", device: devices["Desktop Safari"] },
  {
    name: "edge",
    label: "Desktop Edge (Chromium)",
    kind: "desktop",
    device: chromiumOnly(devices["Desktop Edge"]),
  },
  {
    name: "chrome-hidpi",
    label: "Desktop Chrome HiDPI",
    kind: "desktop",
    device: devices["Desktop Chrome HiDPI"],
  },
];

/**
 * High-share phones (portrait).
 * iPhone → WebKit · Pixel / Galaxy → Chromium mobile emulation.
 */
export const MOBILE: BrowserTarget[] = [
  { name: "iphone-se", label: "iPhone SE (3rd gen)", kind: "mobile", device: devices["iPhone SE (3rd gen)"] },
  { name: "iphone-13", label: "iPhone 13", kind: "mobile", device: devices["iPhone 13"] },
  { name: "iphone-14", label: "iPhone 14", kind: "mobile", device: devices["iPhone 14"] },
  { name: "iphone-15-pro", label: "iPhone 15 Pro", kind: "mobile", device: devices["iPhone 15 Pro"] },
  { name: "iphone-16", label: "iPhone 16", kind: "mobile", device: devices["iPhone 16"] },
  { name: "pixel-7", label: "Pixel 7", kind: "mobile", device: devices["Pixel 7"] },
  { name: "pixel-8", label: "Pixel 8", kind: "mobile", device: devices["Pixel 8"] },
  { name: "pixel-9", label: "Pixel 9", kind: "mobile", device: devices["Pixel 9"] },
  { name: "galaxy-s24", label: "Galaxy S24", kind: "mobile", device: devices["Galaxy S24"] },
  { name: "galaxy-a55", label: "Galaxy A55", kind: "mobile", device: devices["Galaxy A55"] },
];

export const AUTH_STATE = "playwright/.auth/admin.json";

export function targetsForSuite(suite: Suite): BrowserTarget[] {
  switch (suite) {
    case "smoke":
      return DESKTOP.filter((t) => t.name === "chromium");
    case "desktop":
      // CI: the three engines. Edge/HiDPI are Chromium skins — local `desktop` keeps them.
      if (process.env.CI) {
        return DESKTOP.filter((t) =>
          t.name === "chromium" || t.name === "firefox" || t.name === "webkit",
        );
      }
      return DESKTOP;
    case "mobile":
      return MOBILE;
    case "all":
      return [...DESKTOP, ...MOBILE];
  }
}

const NOTES_SPECS = [/tests\/notes\/.*\.e2e\.ts/, /tests\/notes-harness\.e2e\.ts/];
const PUBLIC_SPECS = /tests\/public\/.*\.e2e\.ts/;

export function browserProjects(
  suite: Suite,
): NonNullable<PlaywrightTestConfig["projects"]> {
  return targetsForSuite(suite).map((target) => ({
    name: target.name,
    metadata: { label: target.label, kind: target.kind },
    testMatch: NOTES_SPECS,
    use: { ...target.device, storageState: AUTH_STATE },
    dependencies: ["setup"],
    // Phones: shell/auth only. Full vault CRUD stays on desktop engines.
    grep: target.kind === "mobile" ? /@shell/ : undefined,
  }));
}

export function publicBrowserProjects(
  suite: Suite,
  webBaseURL: string,
): NonNullable<PlaywrightTestConfig["projects"]> {
  return targetsForSuite(suite).map((target) => ({
    name: `public-${target.name}`,
    metadata: { label: target.label, kind: target.kind, app: "web" },
    testMatch: PUBLIC_SPECS,
    use: { ...target.device, baseURL: webBaseURL },
  }));
}
