import { z } from "zod";

/** Env flags stored as "true"/"false" (also accepts 1/0). Unset → false. */
export const boolFlag = z.preprocess((value) => {
  if (value === undefined || value === null || value === "") return undefined;
  const normalized = String(value).trim().toLowerCase();
  if (normalized === "true" || normalized === "1") return "true";
  if (normalized === "false" || normalized === "0") return "false";
  return normalized;
}, z.enum(["true", "false"]).optional().transform((value) => value === "true"));
