# matter-switch-command

Run local commands from a Matter controller. One matter.js bridge exposes each switch as an On/Off Plug-in Unit. This is experimental software using development credentials. Controller support for uncertified devices varies.

## Homebrew

```sh
brew install legnoh/etc/matter-switch-command
matter-switch-command init
vi ~/.matter-switch-command/config.yml
matter-switch-command validate
brew services start matter-switch-command
matter-switch-command pair
```

Scan the QR code in your controller on a LAN with IPv6 and mDNS. Allow a few seconds for startup. Keep the code private. Restart the service to reopen an expired initial pairing window. After pairing, share from the existing controller to add another controller.

## Configuration

```yaml
name: matter-switch-command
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
  - id: example
    meta:
      name: Example
    mode: toggle
    command:
      on:
        path: /bin/echo
        args: ["on"]
      off:
        path: /bin/echo
        args: ["off"]
```

Restart with `brew services restart matter-switch-command` after changes. Keep IDs stable. Legacy hap-switch-command entries without IDs use a hash of the name. The old HomeKit PIN and extra metadata are ignored. Quote numeric strings and use absolute executable paths.

- `momentary` runs only on activation. It resets after 1s by default (1ms to 600s). Repeated activations during execution are skipped.
- `toggle` (default) reacts to state changes. While a command runs, only the latest pending state is retained. The switch reflects the requested state, not command success. Startup does not replay commands.

Anyone able to control a plug, including through scenes or group commands, can trigger its action. Use a least-privileged account and protect the configuration and scripts. Commands run directly without shell expansion. The direct child has a 30s timeout and bounded output. Avoid destructive actions.

## CLI

- `list` shows IDs, modes and names.
- `test hello on` actually runs the command and prints stdout.
- `serve` runs in the foreground. Service logs are in `$(brew --prefix)/var/log/matter-switch-command.log` on macOS.
- To reset, remove the bridge in your controller, stop the service, then run `matter-switch-command reset --confirm`. This archives sensitive state under the config directory. Restart and pair again.

## Development

Use Node.js 24 or later. Run `npm ci && npm test`, then `node dist/cli.js init` and `node dist/cli.js serve`. Run `node dist/cli.js pair` in a second terminal. Only run one instance per home directory.

Tag a version with v followed by the package version to create a GitHub release after CI. Update the Homebrew tap URL and SHA256 separately.
