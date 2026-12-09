# Code Connect & Design System Mapping Guide (`craftPadDesign v1.2.0`)

`craftPadDesign` links reusable design components directly to existing codebase implementations so generated React, Next.js, Tailwind, and React Native output uses real repository components instead of duplicated raw wrappers.

## 1. Extended Variables & Token Aliases
Open the **Tokens** tab in `LeftSidebar.tsx` to define mode-aware tokens across collections:
- Supported variable types: `color`, `spacing`, `radius`, `shadow`, `typography`, `number`, `string`, `boolean`.
- **Variable Aliases:** Select an upstream target variable via **Alias → ...** to link semantic tokens (for example, `card/padding` → `space/md`). `resolveVariableValue()` resolves aliases recursively across active collection modes (`Light` / `Dark`) with built-in cycle protection.
- **Shared Library & Usage References:** Toggle **Pub / Lib** on component cards inside **Assets** to mark library-published components and view live document instance counts.

## 2. Connecting a Component (`Dev Mode → Code Connect`)
1. Select a Component master or Instance on the canvas and open **Dev Mode (`Shift+D`)**.
2. In the **Code Connect** card:
   - Enter **Code Component Name** (e.g., `PrimaryButton`).
   - Enter **Import Path** (e.g., `@/components/ui/PrimaryButton`).
   - Choose **Mapping Framework** (`react-ts`, `react`, `nextjs`, `react-native-ts`, `react-native`, `vue`, `flutter`, `swiftui`).
   - Click **Save Code Mapping** (persisted cleanly in `doc.codeMappings`).

## 3. Codegen & MCP Integration
- When `CodegenPanel` or MCP `generate_react` / `generate_nextjs` / `generate_react_native` runs with compatible mappings:
  - Emits `import { PrimaryButton } from '@/components/ui/PrimaryButton';`
  - Emits `<PrimaryButton ... />` with mapped variants and component props.
- **Honest Fallback:** If a component mapping targets an incompatible framework (for example, a React mapping when generating Flutter) or has missing fields, `resolveNodeCodeMapping` falls back safely to generated native UI markup and surfaces an explicit warning rather than emitting broken imports.
- **MCP Validation Tools:** `list_code_mappings`, `get_component_mapping`, `validate_design_mapping`, and `compare_design_to_code` let AI assistants inspect component mapping coverage automatically.
