import { createServer, type Server } from 'node:http';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { registerAllPrompts } from './prompts.js';
import { registerAllResources } from './resources.js';
import { McpProjectAccess, verifyBearerToken, type McpServerConfig } from './storage.js';
import { registerAllTools } from './tools.js';

export * from './storage.js';
export * from './tools.js';
export * from './resources.js';
export * from './prompts.js';

export function createCraftPadMcpServer(config: McpServerConfig): {
  server: McpServer;
  access: McpProjectAccess;
} {
  const access = new McpProjectAccess(config);
  const server = new McpServer({
    name: 'craftpad-mcp',
    version: '1.2.0',
  });
  registerAllTools(server, access);
  registerAllResources(server, access);
  registerAllPrompts(server);
  return { server, access };
}

export async function startMcpStdioServer(config: McpServerConfig): Promise<McpServer> {
  const { server } = createCraftPadMcpServer(config);
  const transport = new StdioServerTransport();
  await server.connect(transport);
  return server;
}

export async function startMcpHttpServer(
  config: McpServerConfig & { host?: string; port?: number },
): Promise<{
  httpServer: Server;
  port: number;
  close: () => Promise<void>;
}> {
  if (!config.bearerToken || config.bearerToken.length < 12) {
    throw new Error(
      'Streamable HTTP MCP server requires a strong bearerToken / CRAFTPAD_MCP_TOKEN (min 12 chars).',
    );
  }

  const host = config.host ?? '127.0.0.1';
  const requestedPort = config.port ?? 4320;
  const httpServer = createServer(async (req, res) => {
    try {
      const reqUrl = new URL(req.url ?? '/', 'http://127.0.0.1');
      if (reqUrl.pathname === '/health') {
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true, server: 'craftpad-mcp', version: '1.2.0' }));
        return;
      }
      if (reqUrl.pathname !== '/mcp') {
        res.writeHead(404, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Not found' }));
        return;
      }

      // Mandatory Bearer Auth BEFORE transport initialization or session creation
      if (!verifyBearerToken(req.headers.authorization, config.bearerToken)) {
        res.writeHead(401, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Unauthorized: valid Bearer token required' }));
        return;
      }

      if (req.method === 'POST') {
        const chunks: Buffer[] = [];
        let total = 0;
        for await (const ch of req) {
          const buf = Buffer.isBuffer(ch) ? ch : Buffer.from(ch);
          total += buf.byteLength;
          if (total > 2_000_000) {
            res.writeHead(413, { 'Content-Type': 'application/json' });
            res.end(JSON.stringify({ error: 'Request payload too large' }));
            return;
          }
          chunks.push(buf);
        }
        const parsedBody = chunks.length > 0 ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : undefined;
        const { server } = createCraftPadMcpServer(config);
        const transport = new StreamableHTTPServerTransport({
          sessionIdGenerator: undefined,
          enableJsonResponse: true,
        });
        await server.connect(transport);
        await transport.handleRequest(req, res, parsedBody);
        await server.close();
        return;
      }

      res.writeHead(405, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'Method not allowed; use POST /mcp' }));
    } catch {
      if (!res.headersSent) {
        res.writeHead(400, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ error: 'Invalid MCP HTTP request' }));
      }
    }
  });

  await new Promise<void>((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(requestedPort, host, () => resolve());
  });
  const addr = httpServer.address();
  const actualPort = typeof addr === 'object' && addr ? addr.port : requestedPort;

  return {
    httpServer,
    port: actualPort,
    close: async () => {
      await new Promise<void>((resolve, reject) => {
        httpServer.close((err) => (err ? reject(err) : resolve()));
        httpServer.closeAllConnections?.();
      });
    },
  };
}
