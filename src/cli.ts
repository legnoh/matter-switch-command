#!/usr/bin/env node
import { Command } from "commander";
import { homedir } from "node:os";
import { join } from "node:path";
import {
  mkdirSync,
  readFileSync,
  writeFileSync,
  rmSync,
  renameSync,
  existsSync,
} from "node:fs";
import qr from "qrcode-terminal";
import { readConfig, sample } from "./config.js";
import { execute } from "./executor.js";
process.umask(0o077);
const dir = join(homedir(), ".matter-switch-command");
const file = join(dir, "config.yml");
const codes = join(dir, "pairing.json");
const config = () => readConfig(readFileSync(file, "utf8"));
const cli = new Command().name("matter-switch-command");
cli
  .command("init")
  .description("Create a sample config")
  .action(() => {
    mkdirSync(dir, { recursive: true });
    writeFileSync(file, sample, { flag: "wx" });
    console.log(file);
  });
cli
  .command("validate")
  .action(() => console.log(config().switches.length, "switches OK"));
cli.command("list").action(() => {
  for (const s of config().switches) console.log(s.id, s.mode, s.meta.name);
});
cli
  .command("test <id> [state]")
  .description("Execute a configured command locally")
  .action(async (id, state = "on") => {
    if (state !== "on" && state !== "off") throw Error("Expected on or off");
    const cmd = config().switches.find((s) => s.id === id)?.command[
      state as "on" | "off"
    ];
    if (!cmd) throw Error("No matching command");
    console.log(await execute(cmd));
  });
cli
  .command("pair")
  .description("Show initial pairing QR and manual code")
  .action(() => {
    if (!existsSync(codes))
      throw Error(
        "Start the service first. For a paired bridge use sharing in your controller.",
      );
    const { qrPairingCode, manualPairingCode } = JSON.parse(
      readFileSync(codes, "utf8"),
    );
    qr.generate(qrPairingCode, { small: true });
    console.log(manualPairingCode);
  });
cli
  .command("reset")
  .requiredOption("--confirm")
  .description(
    "After stopping the service, archive Matter identity and storage",
  )
  .action(() => {
    const backup = dir + "/backup-" + Date.now();
    mkdirSync(backup);
    for (const f of ["storage", "identity.json", "pairing.json"])
      if (existsSync(dir + "/" + f))
        renameSync(dir + "/" + f, backup + "/" + f);
    console.log("Archived in", backup);
  });
cli.command("serve", { isDefault: true }).action(async () => {
  const settings = config();
  const { build } = await import("./bridge.js");
  const { node } = await build(settings, dir);
  const clear = () => rmSync(codes, { force: true });
  clear();
  node.lifecycle.commissioned.on(clear);
  await node.start();
  if (!node.state.commissioning.commissioned)
    writeFileSync(codes, JSON.stringify(node.state.commissioning.pairingCodes));
  console.log("Bridge started");
  for (const signal of ["SIGTERM", "SIGINT"] as const)
    process.once(signal, async () => {
      clear();
      await node.close();
      process.exit(0);
    });
});
cli.parseAsync().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
