# craftPadDesign MCP Tool, Resource & Prompt Reference

Server package: `packages/craftpad-mcp/` (`@craftpad/mcp` v1.2.0).

## Tools

### Document Tools
- `list_projects()` — Lists all valid projects in `CRAFTPAD_DATA_DIR`.
- `get_project({ projectId })` — Returns complete `DesignDocument` JSON.
- `list_pages({ projectId })` — Lists pages and active page ID.
- `get_page({ projectId, pageId })` — Returns page layers tree.
- `get_document_summary({ projectId })` — Returns counts, components, variables, and top frames with `devStatus`.

### Design Inspection Tools
- `get_node({ projectId, nodeId })` — Returns node properties and containing page.
- `get_node_tree({ projectId, nodeId? })` — Returns recursive subtree tree.
- `get_selected_design({ projectId, nodeId? })` — Inspects specified node or first frame on active page.
- `get_frame_details({ projectId, frameId })` — Returns frame properties and direct child nodes.
- `get_layout_properties({ projectId, nodeId })` — Returns Auto Layout direction, spacing, padding, sizing, and constraints.
- `get_typography({ projectId })` — Returns all text nodes with font family, size, weight, line height, and letter spacing.
- `get_colors({ projectId })` — Extracts solid/gradient fill and stroke colors with usage counts.
- `get_design_tokens({ projectId })` — Returns variable collections, variables across modes, and styles.
- `get_component_details({ projectId, componentId? })` — Returns component defs and live instance counts.
- `get_prototype_details({ projectId })` — Returns node prototype interactions and targets.
- `measure_nodes({ projectId, fromNodeId, toNodeId })` — Computes canvas distances between two nodes.

### Asset Tools
- `list_assets({ projectId })` — Lists `image`, `path`, and `component` nodes.
- `get_asset({ projectId, nodeId })` — Returns image data URL and serialized SVG markup.
- `export_asset({ projectId, nodeId, format })` — Exports single node as `svg` or `json`.
- `export_selected_assets({ projectId, nodeIds })` — Batch exports SVG assets.

### Code Generation Tools
- `generate_react`, `generate_nextjs`, `generate_html_css`, `generate_vue`, `generate_angular`, `generate_svelte`, `generate_react_native`, `generate_flutter`, `generate_swiftui`, `generate_jetpack_compose`
  - Inputs: `{ projectId, nodeId?, includeTokens? }`.

### Code Connect Tools
- `list_code_mappings({ projectId })`
- `get_component_mapping({ projectId, componentId })`
- `validate_design_mapping({ projectId })`
- `compare_design_to_code({ projectId })`

### Write Operations (`CRAFTPAD_MCP_ALLOW_WRITE=true` + `explicitApproval: true`)
- `create_design_from_json({ documentJson, explicitApproval })`
- `create_frame({ projectId, name, x, y, width, height, backgroundColor?, explicitApproval })`
- `create_component({ projectId, nodeId, componentName, explicitApproval })`
- `update_node_properties({ projectId, nodeId, patch, explicitApproval })`

## Resources & Prompts

- Resources: `craftpad://projects`, `craftpad://project/{projectId}`, `craftpad://project/{projectId}/pages`, `craftpad://page/{pageId}`, `craftpad://node/{nodeId}`, `craftpad://tokens/{projectId}`, `craftpad://components/{projectId}`, `craftpad://assets/{projectId}`.
- Prompts: `analyze-selected-design`, `convert-frame-to-react`, `convert-design-to-react-native`, `generate-responsive-website`, `extract-design-system`, `audit-accessibility`, `compare-design-and-implementation`, `generate-component-documentation`, `identify-layout-inconsistencies`.
