# craftPadDesign MCP Setup Guide

Connect AI coding assistants (Claude Desktop, Claude Code, Cursor, VS Code MCP extensions, Codex MCP clients) to local or networked `craftPadDesign` projects via the standard Model Context Protocol server (`packages/craftpad-mcp/`).

## 1. Build the Server Binary

From the repository root:

```bash
npm run build:mcp
```

Compiled CLI entry point: `packages/craftpad-mcp/dist/cli.js`
Default data directory read by craftPadDesign: `$HOME/.craftpaddesign` (override with `--data-dir` or `CRAFTPAD_DATA_DIR`).

## 2. Client Configuration Examples (`stdio` Transport)

Replace `/ABS/PATH/TO/CraftPadDesign` with your actual checked-out repository path:

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "craftpadDesign": {
      "command": "node",
      "args": [
        "/ABS/PATH/TO/CraftPadDesign/packages/craftpad-mcp/dist/cli.js",
        "--stdio",
        "--data-dir",
        "/Users/YOUR_USER/.craftpaddesign"
      ]
    }
  }
}
```

### Claude Code

```bash
claude mcp add craftpadDesign -- node /ABS/PATH/TO/CraftPadDesign/packages/craftpad-mcp/dist/cli.js --stdio
```

### Cursor (`.cursor/mcp.json`) / VS Code MCP Settings

```json
{
  "mcpServers": {
    "craftpadDesign": {
      "command": "node",
      "args": [
        "/ABS/PATH/TO/CraftPadDesign/packages/craftpad-mcp/dist/cli.js",
        "--stdio"
      ],
      "env": {
        "CRAFTPAD_MCP_ALLOW_WRITE": "false"
      }
    }
  }
}
```

## 3. Remote / Streamable HTTP Mode

For remote or sandboxed coding agents requiring HTTPS/HTTP access:

```bash
CRAFTPAD_MCP_TOKEN="replace-with-strong-32-char-token" \
node packages/craftpad-mcp/dist/cli.js --http --port 4320
```

Clients send HTTP `POST http://127.0.0.1:4320/mcp` with `Authorization: Bearer <token>`. Write operations remain disabled unless `CRAFTPAD_MCP_ALLOW_WRITE=true` **and** `explicitApproval: true` is passed on the tool call.
