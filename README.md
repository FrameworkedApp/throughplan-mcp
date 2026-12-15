# ThroughPlan Local MCP

ThroughPlan Local MCP connects your own AI agent to your ThroughPlan planner. It is open source and runs on your computer: your agent reads your planner and proposes changes, and you approve them in the app. The door lets your agent read your plan in bounded views. It proposes at most ten changes at a time. You review and apply them in ThroughPlan.

Verify the package name, `@throughplan/mcp`, and its [public source](https://github.com/FrameworkedApp/throughplan-mcp) before running it. The package contains one readable bundle, with no dependency or install script to run at install time.

You need a ThroughPlan account, Node 22 or later, and a client that supports stdio MCP. The door supports macOS, Linux and Windows. Windows behavior is covered by platform-switch tests; it has not been tested on a native Windows machine.

## Connect

1. On your Settings page, create a Local MCP token with **Local MCP: read and propose** and a 30- or 90-day expiry. Copy it once.
2. Give the door that token. On macOS, prefer the Keychain command below. Elsewhere, use your client's own user-level configuration or the environment it inherits, never a project file that is committed.
3. Add the door to your client, then ask it: “Read my plan and help me decide what to work on today.”

One token per plan: creating a Local MCP token or a document token replaces the other.

### macOS Keychain, for every client

```sh
security add-generic-password -U -s throughplan-mcp -a throughplan.tech -w
```

Paste the token at the prompt. Add the door without a token setting. The door reads the Keychain again at each call.

### Client commands

| Client | Add the door | Check |
| --- | --- | --- |
| Claude Code | `claude mcp add --scope user --transport stdio throughplan -- npx -y @throughplan/mcp@latest` | `claude mcp list`, then `/mcp` |
| Codex | `codex mcp add throughplan -- npx -y @throughplan/mcp@latest` | `codex mcp list`, then `/mcp` |
| Cursor | Use the user-level JSON below | Customize, MCP; the MCP Logs output |
| Gemini CLI | `gemini mcp add -s user throughplan npx -y @throughplan/mcp@latest` | `gemini mcp list`, then `/mcp` |
| Any other stdio client | Command `npx`, arguments `-y @throughplan/mcp@latest` | The client's own list |

**Claude Code without the Keychain:** add `--env THROUGHPLAN_TOKEN=<token>` after `--scope user`. It stores the value in `~/.claude.json`.

A token typed on a command line stays in your shell's history. Prefer the Keychain on macOS; keep user-level configuration private and revoke a token that was exposed.

**Codex without the Keychain:** set `THROUGHPLAN_TOKEN` in your user's shell profile, then add `env_vars = ["THROUGHPLAN_TOKEN"]` under `[mcp_servers.throughplan]` in `~/.codex/config.toml`. This forwards the variable; it does not put its value in the TOML file.

**Cursor:** put this in `~/.cursor/mcp.json`, with `THROUGHPLAN_TOKEN` in your user's environment. Omit `env` when using the macOS Keychain.

```json
{
  "mcpServers": {
    "throughplan": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "@throughplan/mcp@latest"],
      "env": { "THROUGHPLAN_TOKEN": "${env:THROUGHPLAN_TOKEN}" }
    }
  }
}
```

**Gemini CLI without the Keychain:** add `-e THROUGHPLAN_TOKEN=<token>`. The user scope writes it to `~/.gemini/settings.json`.

A token typed on a command line stays in your shell's history. Prefer the Keychain on macOS; keep user-level configuration private and revoke a token that was exposed.

These methods use each client's user-level configuration. The client documentation checked for this release gives no Windows-specific `npx` wrapper. If your client cannot find Node or `npx`, make them available in the environment that starts the client.

## Token and privacy

`THROUGHPLAN_TOKEN` is the one public environment variable. When set, it takes precedence over the macOS Keychain, even if malformed. The door trims whitespace and one pair of surrounding quotes, captures it before loading other modules, then removes it from its process environment. The published door talks only to `https://throughplan.tech`.

A Local MCP token can read your plan and propose changes. It cannot apply, import, export or perform account actions. Plan text reaches the AI service you chose, under your agreement with that service. If the token leaks, use Revoke on your Settings page and replace it in the client.

## Updating and verifying

The commands use `@latest`. Restart your agent to start the door again. npm can reuse its cache according to your cache and network settings; `@latest` does not promise a registry request on every start. When an update is required, add `--prefer-online` to your client's configured `npx` arguments, then restart your agent.

To pin a version, replace `@throughplan/mcp@latest` with `@throughplan/mcp@1.1.0`. Check the version's provenance on [npm](https://www.npmjs.com/package/@throughplan/mcp) against the tagged commit in the public source. To verify registry signatures and provenance locally, install that exact version in a clean directory with `npm install --ignore-scripts @throughplan/mcp@1.1.0`, then run `npm audit signatures` there.

If the door asks for Node 22, update Node. If it reports no token, create a Local MCP token and store it as above. If authentication fails, replace the token and reconnect. If a proposal is already waiting, review or discard it in ThroughPlan first. The [Connect page](https://throughplan.tech/connect) explains every door message and the [plan document](https://throughplan.tech/docs/document-format).

## Source, license and security

[Source](https://github.com/FrameworkedApp/throughplan-mcp) · [MIT license](LICENSE) · [Security policy](SECURITY.md)

Client configuration references, checked 2026-11-25: [Claude Code](https://code.claude.com/docs/en/mcp), [Codex](https://developers.openai.com/codex/mcp/), [Cursor](https://cursor.com/docs/mcp), [Gemini CLI](https://geminicli.com/docs/tools/mcp-server/). npm cache behavior: [npm exec](https://docs.npmjs.com/cli/v11/commands/npm-exec/).
