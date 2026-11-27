import { z } from "zod";

/** Env flags stored as the strings "true" / "false". Unset → false. */
export const boolFlag = z
  .enum(["true", "false"])
  .optional()
  .transform((value) => value === "true");
