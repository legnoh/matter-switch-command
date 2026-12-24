import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { readConfig, sample } from "../dist/config.js";
import { build } from "../dist/bridge.js";
import { handler, execute } from "../dist/executor.js";
test("validate legacy settings and reject ambiguous commands", () => {
  assert.equal(
    readConfig(sample.replace("mode: momentary", "")).switches[0].mode,
    "toggle",
  );
  assert.throws(() => readConfig(sample.replace("/bin/echo", "echo")));
  assert.throws(() =>
    readConfig(sample + sample.slice(sample.indexOf("  - id"))),
  );
  assert.throws(() => readConfig(sample.replace("1s", "0s")));
});
test("arguments are literal", async () =>
  assert.equal(
    await execute({ path: "/bin/echo", args: ["$HOME", ";"] }),
    "$HOME ;\n",
  ));
test("toggle serializes actions", async () => {
  const s = readConfig(sample.replace("momentary", "toggle")).switches[0];
  s.command.off = { path: "/bin/false", args: [] };
  const calls = [];
  const change = handler(
    s,
    async () => {},
    async (cmd) => {
      calls.push(cmd.path);
      return "";
    },
  );
  change(true);
  change(false);
  await delay(10);
  assert.deepEqual(calls, ["/bin/echo", "/bin/false"]);
});
test("bridge runs a command, resets, and preserves endpoint numbers across reorder", async () => {
  const dir = mkdtempSync(join(tmpdir(), "msc-"));
  const marker = join(dir, "done");
  const config = readConfig(sample.replace("1s", "100ms"));
  const s = config.switches[0];
  s.command.on = { path: "/usr/bin/touch", args: [marker] };
  config.switches.push({ ...s, id: "second", meta: { name: "Second" } });
  let node;
  try {
    const first = await build(config, dir);
    node = first.node;
    const plug = first.hub.parts.get("switch-hello");
    const number = plug.number;
    await plug.set({ onOff: { onOff: true } });
    for (
      let i = 0;
      i < 100 && (plug.state.onOff.onOff || !existsSync(marker));
      i++
    )
      await delay(20);
    assert.ok(existsSync(marker));
    assert.equal(plug.state.onOff.onOff, false);
    const code = node.state.commissioning.pairingCodes.manualPairingCode;
    await delay(100);
    await node.close();
    node = undefined;
    config.switches.reverse();
    const second = await build(config, dir);
    node = second.node;
    assert.equal(second.hub.parts.get("switch-hello").number, number);
    assert.equal(node.state.commissioning.pairingCodes.manualPairingCode, code);
  } finally {
    await node?.close();
    rmSync(dir, { recursive: true, force: true });
  }
});
