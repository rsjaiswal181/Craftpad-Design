import type { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { z } from 'zod';

export function registerAllPrompts(server: McpServer): void {
  const specs: Array<{ name: string; description: string; template: (projectId: string, nodeId?: string) => string }> = [
    {
      name: 'analyze-selected-design',
      description: 'Analyze hierarchy, layout modes, typography, colors, and component reuse of a selected frame.',
      template: (p, n) =>
        `Call get_selected_design on project "${p}"${n ? ` (nodeId "${n}")` : ''}, inspect layout properties and colors, and summarize layout tokens and component structure.`,
    },
    {
      name: 'convert-frame-to-react',
      description: 'Convert a frame in craftPadDesign to clean TypeScript React components.',
      template: (p, n) =>
        `Inspect get_frame_details and get_design_tokens for project "${p}"${n ? ` (frame "${n}")` : ''}, check list_code_mappings, then call generate_react and refine semantic component props.`,
    },
    {
      name: 'convert-design-to-react-native',
      description: 'Convert a mobile design screen to React Native TypeScript components.',
      template: (p, n) =>
        `Call generate_react_native for project "${p}"${n ? ` and nodeId "${n}"` : ''}, verify responsive sizing and font tokens via get_typography, and deliver clean RN components.`,
    },
    {
      name: 'generate-responsive-website',
      description: 'Generate multi-breakpoint responsive web implementation from a craftPadDesign project.',
      template: (p, n) =>
        `Retrieve get_document_summary for "${p}" and call generate_nextjs or generate_html_css${n ? ` targeting "${n}"` : ''} to build responsive flexbox/grid layouts.`,
    },
    {
      name: 'extract-design-system',
      description: 'Extract reusable variables, color styles, typography scale, and component props.',
      template: (p) =>
        `Call get_design_tokens, get_colors, get_typography, and get_component_details on project "${p}" and output a documented design system token reference.`,
    },
    {
      name: 'audit-accessibility',
      description: 'Check color contrast pairs, text sizes, touch target dimensions, and semantic labels.',
      template: (p) =>
        `Inspect get_colors, get_typography, and get_node_tree on project "${p}" to flag low-contrast fills, text under 12px, or small interactive hit areas.`,
    },
    {
      name: 'compare-design-and-implementation',
      description: 'Compare craftPadDesign components against Code Connect repository mappings.',
      template: (p) =>
        `Run validate_design_mapping and compare_design_to_code on project "${p}" and list missing component mappings or token discrepancies.`,
    },
    {
      name: 'generate-component-documentation',
      description: 'Generate props, variants, and usage examples for craftPadDesign components.',
      template: (p) =>
        `Inspect get_component_details and list_code_mappings for project "${p}" to produce Markdown API docs for each component.`,
    },
    {
      name: 'identify-layout-inconsistencies',
      description: 'Detect inconsistent spacing gaps, arbitrary font sizes, or detached component frames.',
      template: (p) =>
        `Analyze get_node_tree and get_design_tokens on project "${p}" to identify off-token colors, inconsistent Auto Layout gaps, and detached instances.`,
    },
  ];

  for (const s of specs) {
    server.registerPrompt(
      s.name,
      {
        description: s.description,
        argsSchema: {
          projectId: z.string(),
          nodeId: z.string().optional(),
        },
      },
      ({ projectId, nodeId }) => ({
        messages: [
          {
            role: 'user',
            content: { type: 'text', text: s.template(projectId, nodeId) },
          },
        ],
      }),
    );
  }
}
