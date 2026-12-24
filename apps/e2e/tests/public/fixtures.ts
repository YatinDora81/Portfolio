import { expect, test as base } from "@playwright/test";

const IGNORED = [
  /\/_vercel\//,
  /Content-Security-Policy/i,
  /require-trusted-types-for/i,
  /Report-Only policy/i,
  /cdn\.yatindora\.in/i,
];

export const test = base.extend<{ runtimeErrors: string[] }>({
  runtimeErrors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (error) => errors.push(`pageerror: ${error.message}`));
      page.on("console", (message) => {
        if (message.type() !== "error") return;
        const text = `${message.text()} ${message.location().url}`;
        if (!IGNORED.some((pattern) => pattern.test(text))) errors.push(`console: ${text}`);
      });
      await use(errors);
      expect(errors).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
