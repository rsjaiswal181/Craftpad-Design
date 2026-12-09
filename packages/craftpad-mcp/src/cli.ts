#!/usr/bin/env node
import { defaultCraftPadDataDir } from './storage.js';
import { startMcpHttpServer, startMcpStdioServer } from './server.js';

function parseArgs(argv: string[]) {
  const args = argv.slice(2);
  let transport: 'stdio' | 'http' = 'stdio';
  let dataDir = defaultCraftPadDataDir();
  let port = Number(process.env.CRAFTPAD_MCP_PORT ?? '4320');
  let host = process.env.CRAFTPAD_MCP_HOST ?? '127.0.0.1';
  let allowWrite = process.env.CRAFTPAD_MCP_ALLOW_WRITE === 'true';

  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--http') transport = 'http';
    else if (arg === '--stdio') transport = 'stdio';
    else if (arg === '--allow-write') allowWrite = true;
    else if (arg === '--data-dir' && args[i + 1]) dataDir = args[++i]!;
    else if (arg === '--port' && args[i + 1]) port = Number(args[++i]!) || 4320;
    else if (arg === '--host' && args[i + 1]) host = args[++i]!;
  }

  return { transport, dataDir, port, host, allowWrite };
}

async function main() {
  const opts = parseArgs(process.argv);
  const config = {
    dataDir: opts.dataDir,
    allowWrite: opts.allowWrite,
    bearerToken: process.env.CRAFTPAD_MCP_TOKEN,
    onAudit: (entry: { timestamp: string; action: string; projectId?: string; outcome: string }) => {
      // Never write to stdout in stdio mode (stdout is reserved for JSON-RPC frames)
      process.stderr.write(`[craftpad-mcp] ${entry.timestamp} ${entry.action} ${entry.outcome}\n`);
    },
  };

  if (opts.transport === 'http') {
    const srv = await startMcpHttpServer({
      ...config,
      host: opts.host,
      port: opts.port,
    });
    process.stderr.write(`[craftpad-mcp] Streamable HTTP listening at http://${opts.host}:${srv.port}/mcp\n`);
  } else {
    await startMcpStdioServer(config);
  }
}

main().catch((err) => {
  process.stderr.write(`[craftpad-mcp] Fatal: ${err instanceof Error ? err.message : String(err)}\n`);
  process.exit(1);
});
