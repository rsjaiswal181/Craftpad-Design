import type { DesignDocument, DesignNode } from './types.js';

export interface FramePreset {
  id: string;
  label: string;
  category: 'Mobile' | 'Tablet' | 'Desktop' | 'Presentation';
  width: number;
  height: number;
}

export const FRAME_PRESETS: FramePreset[] = [
  { id: 'iphone-16', label: 'iPhone 16', category: 'Mobile', width: 393, height: 852 },
  { id: 'pixel-9', label: 'Android Compact', category: 'Mobile', width: 412, height: 915 },
  { id: 'ipad-pro', label: 'Tablet Pro 11"', category: 'Tablet', width: 834, height: 1194 },
  { id: 'macbook-pro', label: 'Desktop 1440', category: 'Desktop', width: 1440, height: 900 },
  { id: 'web-1280', label: 'Web 1280', category: 'Desktop', width: 1280, height: 800 },
  { id: 'slide-16-9', label: 'Slide 16:9', category: 'Presentation', width: 1920, height: 1080 },
];

export function createEmptyDocument(id: string, name: string): DesignDocument {
  const pageId = 'page_1';
  const frameId = 'frame_main';
  const titleId = 'text_welcome';
  return {
    id,
    name,
    version: 1,
    updatedAt: new Date().toISOString(),
    activePageId: pageId,
    pages: [
      {
        id: pageId,
        name: 'Page 1',
        rootIds: [frameId],
        backgroundColor: '#1e1e24',
      },
    ],
    nodes: {
      [frameId]: {
        id: frameId,
        type: 'frame',
        name: 'Desktop 1440',
        parentId: null,
        x: 120,
        y: 80,
        width: 1440,
        height: 900,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        clipsContent: true,
        fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
        strokes: [],
        effects: [
          {
            type: 'drop-shadow',
            color: 'rgba(15, 23, 42, 0.25)',
            offsetX: 0,
            offsetY: 16,
            blur: 40,
            visible: true,
          },
        ],
        cornerRadius: 8,
        children: [titleId],
      },
      [titleId]: {
        id: titleId,
        type: 'text',
        name: 'Heading',
        parentId: frameId,
        x: 80,
        y: 80,
        width: 560,
        height: 60,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false,
        fills: [{ type: 'solid', color: '#0f172a', opacity: 1, visible: true }],
        strokes: [],
        effects: [],
        characters: `${name} — Start Designing`,
        fontSize: 36,
        fontWeight: 700,
        fontFamily: 'Inter, system-ui, sans-serif',
        textAlign: 'left',
        lineHeight: 1.2,
      },
    },
    components: {},
    comments: [],
  };
}

export function createStarterTemplates(): Array<{
  templateId: string;
  title: string;
  subtitle: string;
  create: (docId: string) => DesignDocument;
}> {
  return [
    {
      templateId: 'saas-landing',
      title: 'SaaS Landing & Pricing Flow',
      subtitle: 'Desktop web layout with interactive Prototype navigation & reusable CTA component',
      create: (docId) => createSaasLandingTemplate(docId),
    },
    {
      templateId: 'mobile-fintech',
      title: 'Mobile Wallet App',
      subtitle: 'Two-screen iPhone 16 layout with gradient cards, auto-layout stack, and screen flow',
      create: (docId) => createMobileFintechTemplate(docId),
    },
    {
      templateId: 'design-system-starter',
      title: 'Design System Starter',
      subtitle: 'Pre-configured Light/Dark theme variables, Color & Text styles, Button variants, and Auto Layout grid',
      create: (docId) => createDesignSystemStarterTemplate(docId),
    },
    {
      templateId: 'blank-canvas',
      title: 'Blank Design File',
      subtitle: 'Clean Desktop 1440 frame ready for custom UI/UX work',
      create: (docId) => createEmptyDocument(docId, 'Untitled Design'),
    },
  ];
}

function makeNode(base: Partial<DesignNode> & Pick<DesignNode, 'id' | 'type' | 'name'>): DesignNode {
  return {
    parentId: null,
    x: 0,
    y: 0,
    width: 100,
    height: 100,
    rotation: 0,
    opacity: 1,
    visible: true,
    locked: false,
    fills: [],
    strokes: [],
    effects: [],
    ...base,
  };
}

function createSaasLandingTemplate(docId: string): DesignDocument {
  const pageId = 'page_landing';
  const heroFrameId = 'frame_hero';
  const pricingFrameId = 'frame_pricing';
  const compBtnId = 'comp_primary_btn';
  const compBtnLabelId = 'comp_primary_btn_lbl';
  const heroBtnInstId = 'inst_hero_cta';
  const navBarId = 'nav_bar';
  const navLogoId = 'nav_logo';
  const heroBadgeId = 'hero_badge';
  const heroTitleId = 'hero_title';
  const heroSubId = 'hero_sub';
  const previewCardId = 'hero_preview_card';
  const previewCircleId = 'hero_preview_circle';
  const pricingTitleId = 'pricing_title';
  const pricingCardId = 'pricing_card';
  const pricingBackId = 'pricing_back_btn';
  const pricingBackLblId = 'pricing_back_lbl';

  return {
    id: docId,
    name: 'CraftPad Studio Website',
    version: 1,
    updatedAt: new Date().toISOString(),
    activePageId: pageId,
    pages: [
      {
        id: pageId,
        name: 'Web Experience',
        rootIds: [heroFrameId, pricingFrameId, compBtnId],
        backgroundColor: '#18181f',
      },
    ],
    nodes: {
      [heroFrameId]: makeNode({
        id: heroFrameId,
        type: 'frame',
        name: '01 · Landing Hero',
        x: 80,
        y: 80,
        width: 1120,
        height: 720,
        clipsContent: true,
        cornerRadius: 16,
        fills: [
          {
            type: 'linear-gradient',
            startColor: '#0f172a',
            endColor: '#1e1b4b',
            angle: 135,
            opacity: 1,
            visible: true,
          },
        ],
        effects: [
          {
            type: 'drop-shadow',
            color: 'rgba(0,0,0,0.35)',
            offsetX: 0,
            offsetY: 20,
            blur: 48,
            visible: true,
          },
        ],
        children: [navBarId, heroBadgeId, heroTitleId, heroSubId, heroBtnInstId, previewCardId],
      }),
      [navBarId]: makeNode({
        id: navBarId,
        type: 'frame',
        name: 'Top Navigation',
        parentId: heroFrameId,
        x: 64,
        y: 36,
        width: 992,
        height: 56,
        cornerRadius: 12,
        fills: [{ type: 'solid', color: 'rgba(255,255,255,0.06)', opacity: 1, visible: true }],
        strokes: [{ color: 'rgba(255,255,255,0.12)', width: 1, opacity: 1, visible: true }],
        children: [navLogoId],
      }),
      [navLogoId]: makeNode({
        id: navLogoId,
        type: 'text',
        name: 'Brand Wordmark',
        parentId: navBarId,
        x: 24,
        y: 15,
        width: 220,
        height: 28,
        fills: [{ type: 'solid', color: '#f8fafc', opacity: 1, visible: true }],
        characters: 'craftPadDesign',
        fontSize: 20,
        fontWeight: 700,
      }),
      [heroBadgeId]: makeNode({
        id: heroBadgeId,
        type: 'rect',
        name: 'Accent Pill',
        parentId: heroFrameId,
        x: 64,
        y: 148,
        width: 196,
        height: 32,
        cornerRadius: 16,
        fills: [{ type: 'solid', color: '#4f46e5', opacity: 0.28, visible: true }],
        strokes: [{ color: '#818cf8', width: 1, opacity: 0.7, visible: true }],
      }),
      [heroTitleId]: makeNode({
        id: heroTitleId,
        type: 'text',
        name: 'Hero Headline',
        parentId: heroFrameId,
        x: 64,
        y: 204,
        width: 540,
        height: 128,
        fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
        characters: 'Design. Create.\nCollaborate live.',
        fontSize: 54,
        fontWeight: 800,
        lineHeight: 1.15,
      }),
      [heroSubId]: makeNode({
        id: heroSubId,
        type: 'text',
        name: 'Hero Subcopy',
        parentId: heroFrameId,
        x: 64,
        y: 356,
        width: 480,
        height: 76,
        fills: [{ type: 'solid', color: '#cbd5e1', opacity: 1, visible: true }],
        characters:
          'Vector layout, reusable components, interactive prototyping, and multiplayer canvas sync in browser and desktop.',
        fontSize: 18,
        fontWeight: 400,
        lineHeight: 1.45,
      }),
      [heroBtnInstId]: makeNode({
        id: heroBtnInstId,
        type: 'instance',
        name: 'CTA Button (Go to Pricing)',
        parentId: heroFrameId,
        x: 64,
        y: 468,
        width: 210,
        height: 52,
        cornerRadius: 12,
        componentId: 'cmp_primary_button',
        fills: [
          {
            type: 'linear-gradient',
            startColor: '#6366f1',
            endColor: '#06b6d4',
            angle: 90,
            opacity: 1,
            visible: true,
          },
        ],
        interactions: [
          {
            id: 'int_hero_pricing',
            trigger: 'on-click',
            action: 'navigate',
            targetFrameId: pricingFrameId,
            transition: 'slide-left',
          },
        ],
        characters: 'Explore Plans →',
        fontSize: 16,
        fontWeight: 600,
      }),
      [previewCardId]: makeNode({
        id: previewCardId,
        type: 'frame',
        name: 'Canvas Preview Card',
        parentId: heroFrameId,
        x: 620,
        y: 164,
        width: 436,
        height: 440,
        cornerRadius: 20,
        fills: [{ type: 'solid', color: 'rgba(30, 41, 59, 0.72)', opacity: 1, visible: true }],
        strokes: [{ color: 'rgba(148, 163, 184, 0.25)', width: 1.5, opacity: 1, visible: true }],
        children: [previewCircleId],
      }),
      [previewCircleId]: makeNode({
        id: previewCircleId,
        type: 'ellipse',
        name: 'Orb Illustration',
        parentId: previewCardId,
        x: 118,
        y: 120,
        width: 200,
        height: 200,
        fills: [
          {
            type: 'linear-gradient',
            startColor: '#ec4899',
            endColor: '#6366f1',
            angle: 45,
            opacity: 1,
            visible: true,
          },
        ],
        effects: [
          {
            type: 'drop-shadow',
            color: 'rgba(99, 102, 241, 0.5)',
            offsetX: 0,
            offsetY: 18,
            blur: 36,
            visible: true,
          },
        ],
      }),
      [pricingFrameId]: makeNode({
        id: pricingFrameId,
        type: 'frame',
        name: '02 · Pricing Screen',
        x: 1280,
        y: 80,
        width: 1120,
        height: 720,
        clipsContent: true,
        cornerRadius: 16,
        fills: [{ type: 'solid', color: '#f8fafc', opacity: 1, visible: true }],
        effects: [
          {
            type: 'drop-shadow',
            color: 'rgba(0,0,0,0.28)',
            offsetX: 0,
            offsetY: 20,
            blur: 48,
            visible: true,
          },
        ],
        children: [pricingTitleId, pricingCardId, pricingBackId],
      }),
      [pricingTitleId]: makeNode({
        id: pricingTitleId,
        type: 'text',
        name: 'Pricing Heading',
        parentId: pricingFrameId,
        x: 80,
        y: 80,
        width: 500,
        height: 54,
        fills: [{ type: 'solid', color: '#0f172a', opacity: 1, visible: true }],
        characters: 'Simple Collaborative Plans',
        fontSize: 38,
        fontWeight: 700,
      }),
      [pricingCardId]: makeNode({
        id: pricingCardId,
        type: 'rect',
        name: 'Pro Studio Tier',
        parentId: pricingFrameId,
        x: 80,
        y: 180,
        width: 440,
        height: 360,
        cornerRadius: 20,
        fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
        strokes: [{ color: '#6366f1', width: 2, opacity: 1, visible: true }],
        effects: [
          {
            type: 'drop-shadow',
            color: 'rgba(15, 23, 42, 0.1)',
            offsetX: 0,
            offsetY: 12,
            blur: 32,
            visible: true,
          },
        ],
      }),
      [pricingBackId]: makeNode({
        id: pricingBackId,
        type: 'frame',
        name: 'Back to Hero Button',
        parentId: pricingFrameId,
        x: 80,
        y: 590,
        width: 180,
        height: 46,
        cornerRadius: 10,
        fills: [{ type: 'solid', color: '#0f172a', opacity: 1, visible: true }],
        interactions: [
          {
            id: 'int_back_hero',
            trigger: 'on-click',
            action: 'navigate',
            targetFrameId: heroFrameId,
            transition: 'dissolve',
          },
        ],
        children: [pricingBackLblId],
      }),
      [pricingBackLblId]: makeNode({
        id: pricingBackLblId,
        type: 'text',
        name: 'Back Label',
        parentId: pricingBackId,
        x: 24,
        y: 12,
        width: 132,
        height: 22,
        fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
        characters: '← Back to Hero',
        fontSize: 15,
        fontWeight: 600,
        textAlign: 'center',
      }),
      [compBtnId]: makeNode({
        id: compBtnId,
        type: 'component',
        name: '❖ PrimaryButton',
        x: 80,
        y: 860,
        width: 210,
        height: 52,
        cornerRadius: 12,
        componentId: 'cmp_primary_button',
        fills: [
          {
            type: 'linear-gradient',
            startColor: '#6366f1',
            endColor: '#06b6d4',
            angle: 90,
            opacity: 1,
            visible: true,
          },
        ],
        children: [compBtnLabelId],
      }),
      [compBtnLabelId]: makeNode({
        id: compBtnLabelId,
        type: 'text',
        name: 'Button Text',
        parentId: compBtnId,
        x: 20,
        y: 15,
        width: 170,
        height: 24,
        fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
        characters: 'Primary Action',
        fontSize: 16,
        fontWeight: 600,
        textAlign: 'center',
      }),
    },
    components: {
      cmp_primary_button: {
        id: 'cmp_primary_button',
        name: 'PrimaryButton',
        description: 'Reusable gradient CTA button component',
        masterNodeId: compBtnId,
        pageId,
      },
    },
    comments: [
      {
        id: 'cmt_welcome',
        pageId,
        x: 620,
        y: 145,
        author: 'Design Lead',
        color: '#f59e0b',
        text: 'Try Prototype → Present in the top right to click "Explore Plans →"!',
        createdAt: new Date().toISOString(),
        resolved: false,
      },
    ],
  };
}

function createMobileFintechTemplate(docId: string): DesignDocument {
  const pageId = 'page_mobile';
  const homeId = 'mob_home';
  const detailId = 'mob_detail';
  const cardId = 'mob_card';
  const balanceId = 'mob_balance';
  const sendBtnId = 'mob_send_btn';
  const detailTitleId = 'mob_detail_title';
  const backBtnId = 'mob_back_btn';

  return {
    id: docId,
    name: 'NovaPay Mobile UI',
    version: 1,
    updatedAt: new Date().toISOString(),
    activePageId: pageId,
    pages: [
      {
        id: pageId,
        name: 'Mobile Screens',
        rootIds: [homeId, detailId],
        backgroundColor: '#16161c',
      },
    ],
    nodes: {
      [homeId]: makeNode({
        id: homeId,
        type: 'frame',
        name: 'iPhone 16 · Home',
        x: 120,
        y: 80,
        width: 393,
        height: 852,
        cornerRadius: 42,
        clipsContent: true,
        fills: [{ type: 'solid', color: '#09090b', opacity: 1, visible: true }],
        strokes: [{ color: '#27272a', width: 2, opacity: 1, visible: true }],
        children: [cardId, sendBtnId],
      }),
      [cardId]: makeNode({
        id: cardId,
        type: 'frame',
        name: 'Balance Card',
        parentId: homeId,
        x: 24,
        y: 88,
        width: 345,
        height: 200,
        cornerRadius: 24,
        fills: [
          {
            type: 'linear-gradient',
            startColor: '#7c3aed',
            endColor: '#2563eb',
            angle: 120,
            opacity: 1,
            visible: true,
          },
        ],
        children: [balanceId],
      }),
      [balanceId]: makeNode({
        id: balanceId,
        type: 'text',
        name: 'Balance Amount',
        parentId: cardId,
        x: 24,
        y: 72,
        width: 280,
        height: 48,
        fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
        characters: '$14,820.50',
        fontSize: 36,
        fontWeight: 700,
      }),
      [sendBtnId]: makeNode({
        id: sendBtnId,
        type: 'rect',
        name: 'Transfer Action',
        parentId: homeId,
        x: 24,
        y: 320,
        width: 345,
        height: 54,
        cornerRadius: 14,
        fills: [{ type: 'solid', color: '#22c55e', opacity: 1, visible: true }],
        interactions: [
          {
            id: 'int_mob_transfer',
            trigger: 'on-click',
            action: 'navigate',
            targetFrameId: detailId,
            transition: 'slide-left',
          },
        ],
      }),
      [detailId]: makeNode({
        id: detailId,
        type: 'frame',
        name: 'iPhone 16 · Transfer',
        x: 600,
        y: 80,
        width: 393,
        height: 852,
        cornerRadius: 42,
        clipsContent: true,
        fills: [{ type: 'solid', color: '#fafafa', opacity: 1, visible: true }],
        children: [detailTitleId, backBtnId],
      }),
      [detailTitleId]: makeNode({
        id: detailTitleId,
        type: 'text',
        name: 'Transfer Title',
        parentId: detailId,
        x: 28,
        y: 88,
        width: 320,
        height: 40,
        fills: [{ type: 'solid', color: '#09090b', opacity: 1, visible: true }],
        characters: 'Send Instant Payment',
        fontSize: 26,
        fontWeight: 700,
      }),
      [backBtnId]: makeNode({
        id: backBtnId,
        type: 'rect',
        name: 'Return Home',
        parentId: detailId,
        x: 28,
        y: 720,
        width: 337,
        height: 52,
        cornerRadius: 14,
        fills: [{ type: 'solid', color: '#18181b', opacity: 1, visible: true }],
        interactions: [
          {
            id: 'int_mob_back',
            trigger: 'on-click',
            action: 'navigate',
            targetFrameId: homeId,
            transition: 'dissolve',
          },
        ],
      }),
    },
    components: {},
    comments: [],
  };
}

function createDesignSystemStarterTemplate(docId: string): DesignDocument {
  const pageId = 'page_ds';
  const boardId = 'frame_ds_board';
  const cardId = 'frame_ds_card';
  const cardTitleId = 'txt_ds_card_title';
  const compPrimaryId = 'cmp_ds_btn_primary';
  const compSecondaryId = 'cmp_ds_btn_secondary';
  const primLblId = 'txt_ds_prim_lbl';
  const secLblId = 'txt_ds_sec_lbl';
  const instBtnId = 'inst_ds_btn';
  const instBtnLblId = 'inst_ds_btn_lbl';

  return {
    id: docId,
    name: 'CraftPad Design System v1.1',
    version: 1,
    updatedAt: new Date().toISOString(),
    activePageId: pageId,
    pages: [
      {
        id: pageId,
        name: 'Foundations & Components',
        rootIds: [boardId, compPrimaryId, compSecondaryId],
        backgroundColor: '#18181f',
      },
    ],
    styles: {
      sty_brand: {
        id: 'sty_brand',
        name: 'Brand/Primary',
        kind: 'color',
        paint: { type: 'solid', color: '#6366f1', opacity: 1, visible: true },
      },
      sty_heading: {
        id: 'sty_heading',
        name: 'Heading/Display',
        kind: 'text',
        text: {
          fontFamily: 'Inter, system-ui, sans-serif',
          fontSize: 28,
          fontWeight: 700,
          lineHeight: 1.2,
          letterSpacing: -0.4,
        },
      },
    },
    variableCollections: {
      col_theme: {
        id: 'col_theme',
        name: 'Theme',
        modes: [
          { id: 'mode_light', name: 'Light' },
          { id: 'mode_dark', name: 'Dark' },
        ],
        activeModeId: 'mode_light',
      },
    },
    variables: {
      var_surface: {
        id: 'var_surface',
        collectionId: 'col_theme',
        name: 'surface/canvas',
        type: 'color',
        valuesByMode: { mode_light: '#ffffff', mode_dark: '#14151c' },
      },
      var_ink: {
        id: 'var_ink',
        collectionId: 'col_theme',
        name: 'text/primary',
        type: 'color',
        valuesByMode: { mode_light: '#0f172a', mode_dark: '#f8fafc' },
      },
    },
    nodes: {
      [boardId]: makeNode({
        id: boardId,
        type: 'frame',
        name: 'Design Tokens Preview',
        x: 80,
        y: 80,
        width: 720,
        height: 460,
        cornerRadius: 16,
        layoutMode: 'vertical',
        paddingTop: 32,
        paddingRight: 32,
        paddingBottom: 32,
        paddingLeft: 32,
        itemSpacing: 20,
        fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
        variableBindings: { fillColor: 'var_surface' },
        children: [cardId],
      }),
      [cardId]: makeNode({
        id: cardId,
        type: 'frame',
        name: 'Starter Card',
        parentId: boardId,
        x: 32,
        y: 32,
        width: 656,
        height: 200,
        cornerRadius: 12,
        layoutMode: 'vertical',
        paddingTop: 24,
        paddingRight: 24,
        paddingBottom: 24,
        paddingLeft: 24,
        itemSpacing: 16,
        fills: [{ type: 'solid', color: '#f1f5f9', opacity: 1, visible: true }],
        children: [cardTitleId, instBtnId],
      }),
      [cardTitleId]: makeNode({
        id: cardTitleId,
        type: 'text',
        name: 'Card Heading',
        parentId: cardId,
        x: 24,
        y: 24,
        width: 500,
        height: 36,
        characters: 'Design Tokens & Variants',
        fontSize: 28,
        fontWeight: 700,
        textStyleId: 'sty_heading',
        fills: [{ type: 'solid', color: '#0f172a', opacity: 1, visible: true }],
        variableBindings: { fillColor: 'var_ink' },
      }),
      [instBtnId]: makeNode({
        id: instBtnId,
        type: 'instance',
        name: 'Button / Primary',
        parentId: cardId,
        sourceNodeId: compPrimaryId,
        componentId: 'cmp_btn_primary',
        x: 24,
        y: 76,
        width: 180,
        height: 48,
        cornerRadius: 10,
        fills: [{ type: 'solid', color: '#6366f1', opacity: 1, visible: true }],
        fillStyleId: 'sty_brand',
        children: [instBtnLblId],
      }),
      [instBtnLblId]: makeNode({
        id: instBtnLblId,
        type: 'text',
        name: 'Label',
        parentId: instBtnId,
        sourceNodeId: primLblId,
        x: 24,
        y: 13,
        width: 132,
        height: 22,
        characters: 'Explore Tokens',
        fontSize: 15,
        fontWeight: 600,
        textAlign: 'center',
        fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
      }),
      [compPrimaryId]: makeNode({
        id: compPrimaryId,
        type: 'component',
        name: 'Button / Primary',
        componentId: 'cmp_btn_primary',
        x: 860,
        y: 80,
        width: 180,
        height: 48,
        cornerRadius: 10,
        fills: [{ type: 'solid', color: '#6366f1', opacity: 1, visible: true }],
        fillStyleId: 'sty_brand',
        children: [primLblId],
      }),
      [primLblId]: makeNode({
        id: primLblId,
        type: 'text',
        name: 'Label',
        parentId: compPrimaryId,
        x: 24,
        y: 13,
        width: 132,
        height: 22,
        characters: 'Primary CTA',
        fontSize: 15,
        fontWeight: 600,
        textAlign: 'center',
        fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
      }),
      [compSecondaryId]: makeNode({
        id: compSecondaryId,
        type: 'component',
        name: 'Button / Secondary',
        componentId: 'cmp_btn_secondary',
        x: 860,
        y: 156,
        width: 180,
        height: 48,
        cornerRadius: 10,
        fills: [{ type: 'solid', color: '#0f172a', opacity: 1, visible: true }],
        children: [secLblId],
      }),
      [secLblId]: makeNode({
        id: secLblId,
        type: 'text',
        name: 'Label',
        parentId: compSecondaryId,
        x: 24,
        y: 13,
        width: 132,
        height: 22,
        characters: 'Secondary CTA',
        fontSize: 15,
        fontWeight: 600,
        textAlign: 'center',
        fills: [{ type: 'solid', color: '#ffffff', opacity: 1, visible: true }],
      }),
    },
    components: {
      cmp_btn_primary: {
        id: 'cmp_btn_primary',
        name: 'Button / Primary',
        masterNodeId: compPrimaryId,
        pageId,
        variantGroup: 'Button',
        variantProperties: { Variant: 'Primary' },
        props: [
          {
            id: 'prop_btn_label',
            name: 'Label',
            type: 'text',
            defaultValue: 'Primary CTA',
            targetNodeId: primLblId,
          },
        ],
      },
      cmp_btn_secondary: {
        id: 'cmp_btn_secondary',
        name: 'Button / Secondary',
        masterNodeId: compSecondaryId,
        pageId,
        variantGroup: 'Button',
        variantProperties: { Variant: 'Secondary' },
      },
    },
    comments: [],
  };
}
