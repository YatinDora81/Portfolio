import { config } from "@repo/eslint-config/base";
import { globalIgnores } from "eslint/config";

/** @type {import("eslint").Linter.Config[]} */
export default [
  ...config,
  globalIgnores(["src/generated/**", "prisma/migrations/**", "dist/**"]),
];
