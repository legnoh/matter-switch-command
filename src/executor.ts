import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { Switch } from "./config.js";
export async function execute(cmd: NonNullable<Switch["command"]["on"]>) {
  const child = promisify(execFile)(cmd.path, cmd.args, {
    shell: false,
    timeout: 30000,
    killSignal: "SIGKILL",
  });
  child.child.stdin?.end();
  try {
    return (await child).stdout;
  } catch (e) {
    throw Error("Command failed: " + (e as NodeJS.ErrnoException).code);
  }
}
export function handler(s: Switch, reset: () => Promise<void>, run = execute) {
  let busy = false;
  let pending: boolean | undefined;
  let timer: NodeJS.Timeout | undefined;
  return function change(on: boolean): void {
    if (s.mode === "momentary") {
      clearTimeout(timer);
      if (!on) return;
      timer = setTimeout(
        () => void reset().catch(console.error),
        s.reset_after,
      );
    }
    const cmd = on ? s.command.on : s.command.off;
    if (busy) {
      if (s.mode === "toggle") pending = on;
      else console.warn(s.id, "busy, skipped");
      return;
    }
    if (!cmd) return;
    busy = true;
    void run(cmd)
      .then(
        () => console.log(s.id, on ? "on" : "off", "completed"),
        (err) => console.error(s.id, err.message),
      )
      .finally(() => {
        busy = false;
        if (pending !== undefined) {
          const next = pending;
          pending = undefined;
          change(next);
        }
      });
  };
}
