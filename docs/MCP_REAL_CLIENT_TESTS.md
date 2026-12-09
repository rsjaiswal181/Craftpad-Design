# MCP Real Client & Protocol Validation (`@craftpad/mcp v1.2.0`)

Tested two distinct live MCP client transports against **actual persisted project workspaces** (**`CraftPad Studio Website`** & **`NovaPay Mobile UI`** written on disk via `ProjectStore`):

1. **Client 1 — Official `@modelcontextprotocol/sdk` `StdioClientTransport`** (exact spawn model used by Claude Code `2.1.288`, Claude Desktop, Cursor, and VS Code MCP extensions against `packages/craftpad-mcp/dist/cli.js --stdio --data-dir <workspace>`).
2. **Client 2 — Official `@modelcontextprotocol/sdk` `StreamableHTTPClientTransport` + Unauthenticated HTTP Probe** (against `cli.js --http --port <ephemeral>`).

## Client Validation Matrix

| Test Scenario | Client 1 (`stdio`) | Client 2 (`Streamable HTTP`) | Status | Observed Evidence |
| :--- | :--- | :--- | :--- | :--- |
| 1. Project discovery (`list_projects`) | **PASS** (`2` real projects) | — | **PASS** | Discovered both persisted projects from disk |
| 2. Frame inspection (`get_frame_details`, `get_document_summary`) | **PASS** (`01 · Landing Hero` retrieved) | **PASS** (`NovaPay Mobile UI` summary) | **PASS** | Exact dimensions, children IDs, `devStatus` returned |
| 3. Selected node & hierarchy (`get_selected_design`, `get_node_tree`) | **PASS** | Covered in `mcp.test.ts` | **PASS** | Full node tree JSON returned |
| 4. Design token extraction (`get_design_tokens`, `get_colors`, `get_typography`) | **PASS** (`3` collections/vars/styles keys) | Covered in `mcp.test.ts` | **PASS** | Extracted Light/Dark variables + colors + styles |
| 5. Asset retrieval & export (`export_asset` SVG) | **PASS** (`1,099` bytes SVG) | — | **PASS** | Returned valid `<svg xmlns="http://www.w3.org/2000/svg"...>` |
| 6. React generation (`generate_react`) | **PASS** (`CraftPadStudioWebsite.tsx`, `components/PrimaryButton.tsx`, `styles.css`) | — | **PASS** | Compiled with **0 strict TypeScript diagnostics** (`tsc --noEmit`) |
| 7. React Native generation (`generate_react_native`) | **PASS** (`NovaPayMobileUI.tsx`) | — | **PASS** | Transpiled cleanly with **0 diagnostics** |
| 8. Auth & path/security restrictions (`POST /mcp` without token, `../`) | **PASS** (`mcp.test.ts`) | **PASS** (HTTP `401 Unauthorized`) | **PASS** | Unauthenticated HTTP rejected with `401` pre-session |
| 9. Write-operation approval (`create_frame` in read-only vs explicit opt-in) | **PASS** (`isError: true` audit logged `write_project denied`) | — | **PASS** | Fails closed unless BOTH `CRAFTPAD_MCP_ALLOW_WRITE=true` AND `explicitApproval: true` |
| External Commercial IDE Interactive UI (Claude Code `2.1.288` / VS Code `1.148.0` interactive chat) | — | — | **NOT_TESTED** | Binaries installed locally; interactive LLM session requires user account/API session outside automated harness |
