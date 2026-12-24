import { z } from "zod";
import { parse } from "yaml";
import { createHash } from "node:crypto";
import { isAbsolute } from "node:path";
const command = z.strictObject({
  path: z.string().refine(isAbsolute, "Use an absolute path"),
  args: z.array(z.string()).default([]),
});
const label = z
  .string()
  .trim()
  .min(1)
  .refine((s) => Buffer.byteLength(s) <= 32, "Maximum 32 UTF-8 bytes");
const device = z
  .strictObject({
    id: z
      .string()
      .regex(/^[a-zA-Z0-9_-]{1,48}$/)
      .optional(),
    meta: z.object({ name: label }),
    mode: z.enum(["toggle", "momentary"]).default("toggle"),
    reset_after: z
      .string()
      .regex(/^[1-9]\d*(ms|s)$/)
      .default("1s")
      .transform((s) => parseInt(s) * (s.endsWith("ms") ? 1 : 1000))
      .pipe(z.number().max(600000)),
    command: z.strictObject({
      on: command.optional(),
      off: command.optional(),
    }),
  })
  .transform((s) => ({ ...s, id: s.id ?? digest(s.meta.name) }));
export function digest(value: string) {
  return createHash("sha256").update(value).digest("hex").slice(0, 24);
}
export type Switch = z.output<typeof device>;
export function readConfig(input: string) {
  const config = z
    .strictObject({
      name: label.default("matter-switch-command"),
      pin: z.string().optional(),
      switches: z.array(device).min(1),
    })
    .parse(parse(input));
  const seen = new Set<string>();
  for (const s of config.switches) {
    if (seen.has(s.id)) throw Error("Duplicate switch ID: " + s.id);
    seen.add(s.id);
    if (!s.command.on && !s.command.off)
      throw Error("Missing command for " + s.id);
    if (s.mode === "momentary" && (!s.command.on || s.command.off))
      throw Error("Momentary switches require only command.on");
  }
  return config;
}
export const sample = `name: matter-switch-command
switches:
  - id: hello
    meta:
      name: Hello
    mode: momentary
    reset_after: 1s
    command:
      on:
        path: /bin/echo
        args: ["Hello from Matter"]
`;
