# craftPadDesign — Model Context Protocol (MCP) Server Architecture

## Overview

`packages/craftpad-mcp/` provides an independent, standard-compliant Model Context Protocol (MCP) server built on `@modelcontextprotocol/sdk`, enabling AI coding assistants (Claude Desktop, Claude Code, Cursor, VS Code MCP clients, Codex MCP clients) to inspect live craftPadDesign documents, extract design tokens/assets, validate Code Connect mappings, and generate multi-framework production code.

```
[AI Assistant (Claude / Cursor / VS Code)]
       │
       ├── stdio transport (local project store / API URL)
       └── Streamable HTTP + Bearer Token (remote / desktop local server)
                 │
                 ▼
       [packages/craftpad-mcp]
         ├── Auth, Rate Limit & Path Guard
         ├── Zod Schema Validation
         ├── Read-Only ProjectStore / HTTP Adapter
         ├── Explicit-Opt-In Write Gate (CRAFTPAD_MCP_ALLOW_WRITE=true)
         └── Codegen / Tokens / Asset / Code Connect Engine (reused from shared + client codegen)
```

---

## 1. Transports & Configuration

1. **`stdio` Transport (`craftpad-mcp`):** Default local integration spawned by desktop AI clients. Configured via environment variables:
   - `CRAFTPAD_DATA_DIR` (defaults to local craftPadDesign workspace data folder, or `--data-dir`)
   - `CRAFTPAD_SERVER_URL` & `CRAFTPAD_API_TOKEN` (optional HTTP upstream mode)
   - `CRAFTPAD_MCP_ALLOW_WRITE=false` (read-only by default!)
2. **Streamable HTTP Transport (`craftpad-mcp --http --port 4320`):**
   - Exposes `POST /mcp`, `GET /mcp`, `DELETE /mcp` following the MCP Streamable HTTP specification.
   - Requires `Authorization: Bearer <CRAFTPAD_MCP_TOKEN>` using constant-time comparison (`timingSafeEqual`) before session creation or tool dispatch.

---

## 2. Security & Least-Privilege Guarantees

- **Strict Read-Only Default:** `create_design_from_json`, `create_frame`, `create_component`, and `update_node_properties` fail closed with explicit authorization errors unless `CRAFTPAD_MCP_ALLOW_WRITE=true` AND an authorized write token/confirmation flag is present.
- **No Arbitrary Shell / FS Access:** File operations use `isSafeIdentifier()` and `path.resolve()` prefix containment strictly bounded inside `CRAFTPAD_DATA_DIR`, blocking `../`, symlink escapes, and prototype keys (`__proto__`, `constructor`, `prototype`).
- **Sliding-Window Rate Limiting:** Protects expensive asset rasterization and multi-file project code generation from DoS bursts (`429`/structured MCP error).
- **Redacted Audit Logging:** Logs timestamp, client/session ID, tool name, and project ID; never logs tokens, cookie values, or PAT secrets.

---

## 3. Capabilities Surface

### Tools
- **Document:** `list_projects`, `get_project`, `list_pages`, `get_page`, `get_document_summary`
- **Inspection:** `get_node`, `get_node_tree`, `get_selected_design`, `get_frame_details`, `get_layout_properties`, `get_typography`, `get_colors`, `get_design_tokens`, `get_component_details`, `get_prototype_details`, `measure_nodes`
- **Assets:** `list_assets`, `get_asset`, `export_asset`, `export_selected_assets`
- **Code Generation:** `generate_react`, `generate_nextjs`, `generate_html_css`, `generate_vue`, `generate_angular`, `generate_svelte`, `generate_react_native`, `generate_flutter`, `generate_swiftui`, `generate_jetpack_compose`
- **Code Connect / Integration:** `list_code_mappings`, `get_component_mapping`, `validate_design_mapping`, `compare_design_to_code`
- **Authorized Write Operations:** `create_design_from_json`, `create_frame`, `create_component`, `update_node_properties`

### Resources
- `craftpad://projects`, `craftpad://project/{projectId}`, `craftpad://project/{projectId}/pages`, `craftpad://page/{pageId}`, `craftpad://node/{nodeId}`, `craftpad://tokens/{projectId}`, `craftpad://components/{projectId}`, `craftpad://assets/{projectId}`

### Prompts
- `analyze-selected-design`, `convert-frame-to-react`, `convert-design-to-react-native`, `generate-responsive-website`, `extract-design-system`, `audit-accessibility`, `compare-design-and-implementation`, `generate-component-documentation`, `identify-layout-inconsistencies`
