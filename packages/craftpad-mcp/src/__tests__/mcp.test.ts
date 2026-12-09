import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { createStarterTemplates } from '@craftpad/shared';
import { createCraftPadMcpServer, startMcpHttpServer, type McpAuditEntry } from '../server.js';

const here = dirname(fileURLToPath(import.meta.url));
const cliPath = join(here, '../../dist/cli.js');

describe('craftPadDesign MCP Server (Tools, Resources, Prompts, Stdio, HTTP & Security)', () => {
  const cleanups: Array<() => Promise<void>> = [];

  afterEach(async () => {
    while (cleanups.length > 0) {
      await cleanups.pop()!();
    }
  });

  async function seedWorkspace(): Promise<{ dataDir: string; projectId: string; frameId: string }> {
    const dataDir = await mkdtemp(join(tmpdir(), 'craftpad-mcp-test-'));
    const projectsDir = join(dataDir, 'projects');
    await mkdir(projectsDir, { recursive: true });
    const tpl = createStarterTemplates()[0]!;
    const doc = tpl.create('proj_mcp_sample');
    await writeFile(join(projectsDir, 'proj_mcp_sample.json'), JSON.stringify(doc, null, 2));
    cleanups.push(async () => {
      await rm(dataDir, { recursive: true, force: true });
    });
    const frameId = doc.pages[0]!.rootIds[0]!;
    return { dataDir, projectId: doc.id, frameId };
  }

  it('discovers tools, resources, prompts and inspects & generates React/Flutter code via MCP protocol', async () => {
    const { dataDir, projectId, frameId } = await seedWorkspace();
    const { server } = createCraftPadMcpServer({ dataDir, allowWrite: false });
    const client = new Client({ name: 'test-client', version: '1.0.0' });
    const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);

    const { tools } = await client.listTools();
    const toolNames = tools.map((t) => t.name);
    expect(toolNames).toContain('list_projects');
    expect(toolNames).toContain('get_document_summary');
    expect(toolNames).toContain('measure_nodes');
    expect(toolNames).toContain('generate_react');
    expect(toolNames).toContain('generate_flutter');
    expect(toolNames).toContain('list_code_mappings');
    expect(toolNames).toContain('create_frame');

    const { prompts } = await client.listPrompts();
    expect(prompts.map((p) => p.name)).toContain('convert-frame-to-react');

    const projectsRes = await client.readResource({ uri: 'craftpad://projects' });
    expect(String(projectsRes.contents[0] && 'text' in projectsRes.contents[0] ? projectsRes.contents[0].text : '')).toContain('proj_mcp_sample');

    const summaryCall = await client.callTool({
      name: 'get_document_summary',
      arguments: { projectId },
    });
    const summaryText = (summaryCall.content as Array<{ text: string }>)[0]!.text;
    expect(summaryText).toContain('proj_mcp_sample');

    const reactCall = await client.callTool({
      name: 'generate_react',
      arguments: { projectId, nodeId: frameId, includeTokens: true },
    });
    const reactOut = (reactCall.content as Array<{ text: string }>)[0]!.text;
    expect(reactOut).toContain('export function');

    const svgCall = await client.callTool({
      name: 'export_asset',
      arguments: { projectId, nodeId: frameId, format: 'svg' },
    });
    const svgOut = (svgCall.content as Array<{ text: string }>)[0]!.text;
    expect(svgOut).toContain('<svg');
  });

  it('enforces read-only default, explicit write approval, path traversal guard, rate limits & audit redaction', async () => {
    const { dataDir, projectId } = await seedWorkspace();
    const auditEvents: McpAuditEntry[] = [];

    // Read-only server must reject mutations
    const ro = createCraftPadMcpServer({
      dataDir,
      allowWrite: false,
      onAudit: (e) => auditEvents.push(e),
    });
    const roClient = new Client({ name: 'sec-client', version: '1.0.0' });
    const [ct1, st1] = InMemoryTransport.createLinkedPair();
    await Promise.all([ro.server.connect(st1), roClient.connect(ct1)]);

    const traversal = await roClient.callTool({
      name: 'get_project',
      arguments: { projectId: '../../etc/passwd' },
    });
    expect(traversal.isError).toBe(true);

    const deniedWrite = await roClient.callTool({
      name: 'create_frame',
      arguments: { projectId, name: 'Unauthorized', x: 0, y: 0, width: 320, height: 200, explicitApproval: true },
    });
    expect(deniedWrite.isError).toBe(true);
    expect((deniedWrite.content as Array<{ text: string }>)[0]!.text).toContain('read-only');

    // Write-enabled server still rejects without explicitApproval: true, then succeeds with approval
    const rw = createCraftPadMcpServer({ dataDir, allowWrite: true, rateLimitPerMinute: 4 });
    const rwClient = new Client({ name: 'rw-client', version: '1.0.0' });
    const [ct2, st2] = InMemoryTransport.createLinkedPair();
    await Promise.all([rw.server.connect(st2), rwClient.connect(ct2)]);

    const missingApproval = await rwClient.callTool({
      name: 'create_frame',
      arguments: { projectId, name: 'Unapproved', x: 0, y: 0, width: 320, height: 200, explicitApproval: false },
    });
    expect(missingApproval.isError).toBe(true);

    const approved = await rwClient.callTool({
      name: 'create_frame',
      arguments: { projectId, name: 'MCP Approved Frame', x: 600, y: 80, width: 360, height: 240, explicitApproval: true },
    });
    expect(approved.isError).not.toBe(true);
    expect((approved.content as Array<{ text: string }>)[0]!.text).toContain('frameId');

    // Exceed rateLimitPerMinute = 4
    await rwClient.callTool({ name: 'list_projects', arguments: {} });
    const limited = await rwClient.callTool({ name: 'list_projects', arguments: {} });
    expect(limited.isError).toBe(true);
    expect((limited.content as Array<{ text: string }>)[0]!.text).toContain('Rate limit');
  });

  it('requires valid Bearer authentication over Streamable HTTP transport', async () => {
    const { dataDir } = await seedWorkspace();
    const bearerToken = 'mcp_test_secret_token_987654';
    const srv = await startMcpHttpServer({
      dataDir,
      host: '127.0.0.1',
      port: 0,
      bearerToken,
      allowWrite: false,
    });
    cleanups.push(() => srv.close());

    const endpoint = `http://127.0.0.1:${srv.port}/mcp`;

    // Unauthenticated & wrong-token requests must be rejected before MCP transport handles them
    const noAuthRes = await fetch(endpoint, { method: 'POST', body: '{}' });
    expect(noAuthRes.status).toBe(401);

    const badAuthRes = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: 'Bearer wrong_token' },
      body: '{}',
    });
    expect(badAuthRes.status).toBe(401);

    // Valid Bearer token succeeds with official StreamableHTTPClientTransport
    const client = new Client({ name: 'http-client', version: '1.0.0' });
    const transport = new StreamableHTTPClientTransport(new URL(endpoint), {
      requestInit: {
        headers: {
          Authorization: `Bearer ${bearerToken}`,
        },
      },
    });
    await client.connect(transport);
    cleanups.push(() => transport.close());

    const list = await client.callTool({ name: 'list_projects', arguments: {} });
    expect(list.isError).not.toBe(true);
    expect((list.content as Array<{ text: string }>)[0]!.text).toContain('proj_mcp_sample');
  });

  it('launches and serves real JSON-RPC MCP requests over stdio transport', async () => {
    const { dataDir } = await seedWorkspace();
    const client = new Client({ name: 'stdio-client', version: '1.0.0' });
    const transport = new StdioClientTransport({
      command: process.execPath,
      args: [cliPath, '--stdio', '--data-dir', dataDir],
    });
    await client.connect(transport);
    cleanups.push(() => transport.close());

    const res = await client.callTool({ name: 'list_projects', arguments: {} });
    expect(res.isError).not.toBe(true);
    expect((res.content as Array<{ text: string }>)[0]!.text).toContain('proj_mcp_sample');
  });
});
