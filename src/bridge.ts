import {
  Endpoint,
  Environment,
  ServerNode,
  VendorId,
  Logger,
  LogLevel,
} from "@matter/main";
import { AggregatorEndpoint } from "@matter/main/endpoints/aggregator";
import { OnOffPlugInUnitDevice } from "@matter/main/devices/on-off-plug-in-unit";
import { BridgedDeviceBasicInformationServer } from "@matter/main/behaviors/bridged-device-basic-information";
import { digest, type readConfig } from "./config.js";
import { handler } from "./executor.js";
import { randomBytes, randomInt } from "node:crypto";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
export async function build(
  config: ReturnType<typeof readConfig>,
  dir: string,
) {
  Logger.defaultLogLevel = LogLevel.WARN;
  Environment.default.vars.set("storage.path", dir + "/storage");
  const file = dir + "/identity.json";
  if (!existsSync(file)) {
    let passcode;
    do {
      passcode = randomInt(1, 99999999);
    } while (
      /^(\d)\1{7}$|^12345678$|^87654321$/.test(
        String(passcode).padStart(8, "0"),
      )
    );
    writeFileSync(
      file,
      JSON.stringify({
        passcode,
        discriminator: randomInt(4096),
        uniqueId: randomBytes(12).toString("hex"),
      }),
      { flag: "wx", mode: 0o600 },
    );
  }
  const { passcode, discriminator, uniqueId } = JSON.parse(
    readFileSync(file, "utf8"),
  );
  const node = await ServerNode.create({
    id: "bridge",
    commissioning: { passcode, discriminator },
    productDescription: {
      name: config.name,
      deviceType: AggregatorEndpoint.deviceType,
    },
    basicInformation: {
      vendorName: "legnoh",
      vendorId: VendorId(0xfff1),
      productId: 0x8000,
      productName: config.name,
      nodeLabel: config.name,
      uniqueId,
      serialNumber: "msc-" + uniqueId,
      hardwareVersion: 1,
      softwareVersion: 1,
    },
  });
  const hub = new Endpoint(AggregatorEndpoint, { id: "aggregator" });
  await node.add(hub);
  for (const s of config.switches) {
    const serial = digest(uniqueId + s.id);
    const plug = new Endpoint(
      OnOffPlugInUnitDevice.with(BridgedDeviceBasicInformationServer),
      {
        id: "switch-" + s.id,
        bridgedDeviceBasicInformation: {
          nodeLabel: s.meta.name,
          productName: s.meta.name,
          reachable: true,
          serialNumber: "msc-" + serial,
          uniqueId: serial,
        },
      },
    );
    await hub.add(plug);
    if (s.mode === "momentary") await plug.set({ onOff: { onOff: false } });
    plug.events.onOff.onOff$Changed.on(
      handler(s, () => plug.set({ onOff: { onOff: false } })),
    );
  }
  return { node, hub };
}
