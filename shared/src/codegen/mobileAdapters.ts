import type { DesignDocument, DesignNode } from '../types.js';
import {
  paintToPrimaryHex,
  resolveNodeCodeMapping,
  toCamelCase,
  toPascalCase,
  type CodegenOptions,
  type GeneratedFile,
} from './ir.js';

function dartColorLiteral(hex: string): string {
  const clean = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
    return `Color(0xFF${clean.slice(1).toUpperCase()})`;
  }
  return 'Color(0xFF6366F1)';
}

function swiftColorLiteral(hex: string): string {
  const clean = hex.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(clean)) {
    const r = (parseInt(clean.slice(1, 3), 16) / 255).toFixed(3);
    const g = (parseInt(clean.slice(3, 5), 16) / 255).toFixed(3);
    const b = (parseInt(clean.slice(5, 7), 16) / 255).toFixed(3);
    return `Color(red: ${r}, green: ${g}, blue: ${b})`;
  }
  return 'Color.indigo';
}

export function generateMobileCode(
  doc: DesignDocument,
  rootIds: string[],
  opts: CodegenOptions,
): { files: GeneratedFile[]; warnings: string[] } {
  const screenName = toPascalCase(doc.name, 'DesignScreen');
  const warnings: string[] = [];

  if (opts.target === 'react-native' || opts.target === 'react-native-ts') {
    const isTs = opts.target === 'react-native-ts';
    const styleDefs: string[] = [];
    const connectedImports = new Map<string, Set<string>>();
    const renderRn = (nodeId: string, indent = 6): string => {
      const n = doc.nodes[nodeId];
      if (!n || !n.visible) return '';
      const pad = ' '.repeat(indent);
      if (opts.useProjectMappings && n.componentId) {
        const resolved = resolveNodeCodeMapping(doc, n, opts.target);
        if (resolved.warning && !warnings.includes(resolved.warning)) warnings.push(resolved.warning);
        if (resolved.mapping) {
          const set = connectedImports.get(resolved.mapping.importPath) ?? new Set<string>();
          set.add(resolved.mapping.codeName);
          connectedImports.set(resolved.mapping.importPath, set);
          const propsStr = Object.entries(resolved.props)
            .map(([k, v]) => (typeof v === 'boolean' ? (v ? k : `${k}={false}`) : `${k}="${String(v)}"`))
            .join(' ');
          return `${pad}<${resolved.mapping.codeName}${propsStr ? ' ' + propsStr : ''} />`;
        }
      }
      const sKey = toCamelCase(n.name, 'style') + '_' + toCamelCase(n.id, 'id');
      const fill = n.fills.find((f) => f.visible);
      const stroke = n.strokes.find((s) => s.visible);
      const sObj: Record<string, string | number> = {
        width: Math.round(n.width),
        height: Math.round(n.height),
      };
      if (n.layoutMode === 'horizontal' || n.layoutMode === 'vertical') {
        sObj.flexDirection = n.layoutMode === 'horizontal' ? 'row' : 'column';
        sObj.gap = n.itemSpacing ?? 12;
        sObj.paddingTop = n.paddingTop ?? 16;
        sObj.paddingRight = n.paddingRight ?? 16;
        sObj.paddingBottom = n.paddingBottom ?? 16;
        sObj.paddingLeft = n.paddingLeft ?? 16;
      }
      if (n.cornerRadius) sObj.borderRadius = n.cornerRadius;
      if (n.opacity < 1) sObj.opacity = n.opacity;
      if (fill?.type === 'solid') {
        if (n.type === 'text') sObj.color = fill.color;
        else sObj.backgroundColor = fill.color;
      }
      if (stroke) {
        sObj.borderWidth = stroke.width;
        sObj.borderColor = stroke.color;
      }
      if (n.type === 'text') {
        sObj.fontSize = n.fontSize ?? 16;
        sObj.fontWeight = String(n.fontWeight ?? 400);
      }
      styleDefs.push(`  ${sKey}: ${JSON.stringify(sObj)},`);

      if (n.type === 'text') {
        return `${pad}<Text style={styles.${sKey}}>${n.characters ?? ''}</Text>`;
      }
      const children = (n.children ?? []).map((cid) => renderRn(cid, indent + 2)).filter(Boolean).join('\n');
      return children
        ? `${pad}<View style={styles.${sKey}}>\n${children}\n${pad}</View>`
        : `${pad}<View style={styles.${sKey}} />`;
    };
    const tree = rootIds.map((rid) => renderRn(rid, 6)).join('\n');
    const extraImports = [...connectedImports.entries()]
      .map(([path, names]) => `import { ${[...names].sort().join(', ')} } from '${path}';\n`)
      .join('');
    return {
      warnings,
      files: [
        {
          path: `${screenName}.${isTs ? 'tsx' : 'jsx'}`,
          language: isTs ? 'tsx' : 'jsx',
          content: `import { SafeAreaView, StyleSheet, Text, View } from 'react-native';\n${extraImports}\nexport function ${screenName}() {\n  return (\n    <SafeAreaView style={{ flex: 1 }}>\n${tree}\n    </SafeAreaView>\n  );\n}\n\nconst styles = StyleSheet.create({\n${styleDefs.join('\n')}\n});\n`,
        },
      ],
    };
  }

  if (opts.target === 'flutter') {
    const renderDart = (nodeId: string, indent = 10): string => {
      const n = doc.nodes[nodeId];
      if (!n || !n.visible) return '';
      const pad = ' '.repeat(indent);
      const fill = n.fills.find((f) => f.visible);
      if (n.type === 'text') {
        const text = (n.characters ?? '').replaceAll("'", "\\'");
        return `${pad}Text('${text}', style: TextStyle(fontSize: ${n.fontSize ?? 16}, color: ${dartColorLiteral(paintToPrimaryHex(fill, '#0F172A'))})),`;
      }
      const kids = (n.children ?? []).map((cid) => renderDart(cid, indent + 4)).filter(Boolean).join('\n');
      const containerLayout =
        n.layoutMode === 'horizontal'
          ? `Row(children: [\n${kids}\n${pad}  ])`
          : `Column(crossAxisAlignment: CrossAxisAlignment.start, children: [\n${kids}\n${pad}  ])`;
      return `${pad}Container(\n${pad}  width: ${Math.round(n.width)},\n${pad}  height: ${Math.round(n.height)},\n${pad}  decoration: BoxDecoration(\n${pad}    color: ${dartColorLiteral(paintToPrimaryHex(fill, '#FFFFFF'))},\n${pad}    borderRadius: BorderRadius.circular(${n.cornerRadius ?? 0}),\n${pad}  ),\n${pad}  child: ${kids ? containerLayout : 'const SizedBox.shrink()'},\n${pad}),`;
    };
    const body = rootIds.map((rid) => renderDart(rid, 10)).join('\n');
    return {
      warnings,
      files: [
        {
          path: `${screenName}.dart`,
          language: 'dart',
          content: `import 'package:flutter/material.dart';\n\nclass ${screenName} extends StatelessWidget {\n  const ${screenName}({super.key});\n\n  @override\n  Widget build(BuildContext context) {\n    return Scaffold(\n      body: Column(\n        children: [\n${body}\n        ],\n      ),\n    );\n  }\n}\n`,
        },
      ],
    };
  }

  if (opts.target === 'swiftui') {
    const renderSwift = (nodeId: string, indent = 8): string => {
      const n = doc.nodes[nodeId];
      if (!n || !n.visible) return '';
      const pad = ' '.repeat(indent);
      const fill = n.fills.find((f) => f.visible);
      if (n.type === 'text') {
        const txt = (n.characters ?? '').replaceAll('"', '\\"');
        return `${pad}Text("${txt}")\n${pad}  .font(.system(size: ${n.fontSize ?? 16}))\n${pad}  .foregroundColor(${swiftColorLiteral(paintToPrimaryHex(fill, '#0F172A'))})`;
      }
      const stack = n.layoutMode === 'horizontal' ? 'HStack' : 'VStack';
      const kids = (n.children ?? []).map((cid) => renderSwift(cid, indent + 2)).filter(Boolean).join('\n');
      return `${pad}${stack}(spacing: ${n.itemSpacing ?? 12}) {\n${kids || `${pad}  Spacer()`}\n${pad}}\n${pad}.frame(width: ${Math.round(n.width)}, height: ${Math.round(n.height)})\n${pad}.background(${swiftColorLiteral(paintToPrimaryHex(fill, '#FFFFFF'))})\n${pad}.cornerRadius(${n.cornerRadius ?? 0})`;
    };
    const body = rootIds.map((rid) => renderSwift(rid, 6)).join('\n');
    return {
      warnings,
      files: [
        {
          path: `${screenName}View.swift`,
          language: 'swift',
          content: `import SwiftUI\n\nstruct ${screenName}View: View {\n  var body: some View {\n    VStack {\n${body}\n    }\n  }\n}\n`,
        },
      ],
    };
  }

  // jetpack-compose
  const renderKt = (nodeId: string, indent = 4): string => {
    const n: DesignNode | undefined = doc.nodes[nodeId];
    if (!n || !n.visible) return '';
    const pad = ' '.repeat(indent);
    const fill = n.fills.find((f) => f.visible);
    const hex = paintToPrimaryHex(fill, '#FFFFFF').replace('#', '');
    const ktColor = `Color(0xFF${hex.length === 6 ? hex.toUpperCase() : '6366F1'})`;
    if (n.type === 'text') {
      const txt = (n.characters ?? '').replaceAll('"', '\\"');
      return `${pad}Text(text = "${txt}", fontSize = ${n.fontSize ?? 16}.sp, color = ${ktColor})`;
    }
    const compFn = n.layoutMode === 'horizontal' ? 'Row' : 'Column';
    const kids = (n.children ?? []).map((cid) => renderKt(cid, indent + 4)).filter(Boolean).join('\n');
    return `${pad}${compFn}(\n${pad}  modifier = Modifier.size(width = ${Math.round(n.width)}.dp, height = ${Math.round(n.height)}.dp).background(${ktColor}, RoundedCornerShape(${n.cornerRadius ?? 0}.dp)).padding(${n.paddingTop ?? 16}.dp)\n${pad}) {\n${kids}\n${pad}}`;
  };

  return {
    warnings,
    files: [
      {
        path: `${screenName}.kt`,
        language: 'kotlin',
        content: `package com.craftpad.generated\n\nimport androidx.compose.foundation.background\nimport androidx.compose.foundation.layout.*\nimport androidx.compose.foundation.shape.RoundedCornerShape\nimport androidx.compose.material3.Text\nimport androidx.compose.runtime.Composable\nimport androidx.compose.ui.Modifier\nimport androidx.compose.ui.graphics.Color\nimport androidx.compose.ui.unit.dp\nimport androidx.compose.ui.unit.sp\n\n@Composable\nfun ${screenName}() {\n${rootIds.map((rid) => renderKt(rid, 2)).join('\n')}\n}\n`,
      },
    ],
  };
}
