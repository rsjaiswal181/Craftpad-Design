# Design-to-Code Compilation & Visual Comparison (`v1.2.0`)

Generated production output from **`CraftPad Studio Website`** (`01 · Landing Hero`, `1120×720`) and **`NovaPay Mobile UI`** (`iPhone 16 · Home`, `393×852`) was compiled with TypeScript and rendered directly in Chromium for pixel/layout comparison against the source design studio canvas.

## 1. Compiler Verification Results

| Target Project & Framework | Files Generated | Compiler Check | Status |
| :--- | :--- | :--- | :--- |
| `CraftPad Studio Website` → `react-ts` | `CraftPadStudioWebsite.tsx`, `components/PrimaryButton.tsx`, `styles.css` | `tsc --strict --jsx react-jsx --noEmit` against `@types/react` → **0 diagnostics** | **PASS** |
| `NovaPay Mobile UI` → `react-native-ts` | `NovaPayMobileUI.tsx` | `ts.transpileModule` (`ReactJSX`, ES2022) → **0 diagnostics** | **PASS** |
| Website & Mobile → `html-css` | `index.html`, `styles.css`, `tokens.css` | Chromium `1440×900` & `420×880` layout DOM audit | **PASS** |

## 2. Critical Visual Fidelity Bugs Found & Fixed During Audit

Initial Chromium visual comparison caught four concrete CSS/HTML fidelity bugs in `shared/src/codegen/ir.ts` and `shared/src/codegen/webAdapters.ts`, which were **fixed immediately** prior to finalizing `v1.2.0`:

1. **`box-sizing: border-box` missing:** Bordered `393×852` mobile frames inflated to `397×856` under default CSS `content-box`. Fixed by emitting `box-sizing: border-box;` on generated layers — rendered dimensions now match `1120×720` and `393×852` exactly.
2. **Translucent Fill Opacity Ignored:** `Accent Pill` (`#4f46e5` at `opacity: 0.28`) rendered solid `#4f46e5` instead of `rgba(79, 70, 229, 0.28)`. Fixed cleanly in `paintToCssBackground`.
3. **Interactive `<button>` Default Browser Chrome:** Interactive `PrimaryButton` (`CTA Button`) inherited user-agent silver button border and black text color instead of white `#ffffff` label typography. Fixed by emitting `border: none;` (when no stroke is defined), white text color, `font-size`/`font-weight`, flex centering, and `cursor: pointer`.
4. **Empty Shape Buttons Inventing Text:** Interactive border/rect primitives without characters (such as mobile `"Transfer Action"`) now keep `aria-label` cleanly instead of injecting fallback text inside `<button>`.

## 3. Side-by-Side Visual Comparison

### Website Landing Page (`1120 × 720`)
| Source Design Canvas | Generated HTML/CSS Rendered in Chromium |
| :---: | :---: |
| ![Source Website Canvas](assets/validation/source-website-canvas.png) | ![Generated Website Rendered](assets/validation/generated-website-rendered.png) |

### Mobile Application Screen (`393 × 852`)
| Source Mobile Canvas | Generated Mobile HTML/CSS Rendered in Chromium |
| :---: | :---: |
| ![Source Mobile Canvas](assets/validation/source-mobile-canvas.png) | ![Generated Mobile Rendered](assets/validation/generated-mobile-rendered.png) |

## 4. Remaining Limitations (Honest Disclosure)
- Complex vector `path` curves (`SVG` nodes inside frames) currently export cleanly as `.svg` assets via Dev Inspect/Handoff ZIP rather than inline `<svg>` inside `webAdapters.ts` HTML (`v1.2.x` improvement candidate).
- Multi-font Google Font `<link>` fetching is not injected offline in generated `index.html`; system/fallback typography stacks apply unless the target project imports the webfont.
