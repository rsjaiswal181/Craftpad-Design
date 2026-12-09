import {
  convertFigmaFileToDocument,
  parseFigmaFileKey,
  sanitizeImageDataUrl,
  type DesignDocument,
  type FigmaFileInput,
  type FigmaNode,
  type ImportQualityReport,
} from '@craftpad/shared';

export type FetchLike = typeof fetch;

export class FigmaImportError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function collectImageNodes(root: FigmaNode, out: Array<{ nodeId: string; imageRef?: string }> = []): Array<{ nodeId: string; imageRef?: string }> {
  for (const fill of root.fills ?? []) {
    if (fill.visible !== false && fill.type === 'IMAGE') {
      out.push({ nodeId: root.id, imageRef: fill.imageRef });
      break;
    }
  }
  for (const child of root.children ?? []) {
    collectImageNodes(child, out);
  }
  return out;
}

async function fetchFigmaImagesMap(
  fileKey: string,
  token: string,
  nodeIds: string[],
  fetchFn: FetchLike,
): Promise<Record<string, string>> {
  const uniqueIds = Array.from(new Set(nodeIds.filter(Boolean))).slice(0, 24);
  if (uniqueIds.length === 0) return {};
  const url = `https://api.figma.com/v1/images/${encodeURIComponent(fileKey)}?ids=${encodeURIComponent(uniqueIds.join(','))}&format=png&scale=2`;
  const res = await fetchFn(url, {
    headers: { 'X-Figma-Token': token },
  });
  if (!res.ok) return {};
  const payload = (await res.json()) as { images?: Record<string, string | null> };
  const resolved: Record<string, string> = {};
  for (const [nid, imgUrl] of Object.entries(payload.images ?? {})) {
    if (!imgUrl || !/^https:\/\//i.test(imgUrl)) continue;
    try {
      const imgRes = await fetchFn(imgUrl);
      if (!imgRes.ok) continue;
      const arr = await imgRes.arrayBuffer();
      if (arr.byteLength > 1_200_000) continue;
      const b64 = Buffer.from(arr).toString('base64');
      const dataUrl = sanitizeImageDataUrl(`data:image/png;base64,${b64}`);
      if (dataUrl) {
        resolved[nid] = dataUrl;
      }
    } catch {
      // Leave unresolved so ImportQualityReport records it for retry
    }
  }
  return resolved;
}

export async function importFromFigmaApi(
  opts: {
    fileUrlOrKey: string;
    token: string;
    depth?: number;
    projectName?: string;
  },
  fetchFn: FetchLike = fetch,
): Promise<{ document: DesignDocument; report: ImportQualityReport; fileKey: string }> {
  const fileKey = parseFigmaFileKey(opts.fileUrlOrKey);
  if (!fileKey) {
    throw new FigmaImportError(
      400,
      'Invalid Figma file URL or file key. Expected https://www.figma.com/design/<KEY>/... or an alphanumeric file key.',
    );
  }
  const token = opts.token.trim();
  if (!token || token.length < 10 || token.length > 256) {
    throw new FigmaImportError(400, 'A valid Figma Personal Access Token or OAuth token is required.');
  }

  const depth = Math.max(1, Math.min(8, Math.round(opts.depth ?? 4)));
  const apiUrl = `https://api.figma.com/v1/files/${encodeURIComponent(fileKey)}?geometry=paths&depth=${depth}`;
  const res = await fetchFn(apiUrl, {
    headers: {
      'X-Figma-Token': token,
    },
  });

  if (res.status === 401 || res.status === 403) {
    throw new FigmaImportError(
      res.status,
      'Figma API rejected the token (401/403). Verify file permissions and token scope (file_read).',
    );
  }
  if (res.status === 404) {
    throw new FigmaImportError(404, 'Figma file not found (404). Verify the file URL or access permissions.');
  }
  if (res.status === 429) {
    const retryAfter = res.headers.get('retry-after') || '60';
    throw new FigmaImportError(
      429,
      `Figma API rate limit reached (429). Retry after ${retryAfter} seconds.`,
    );
  }
  if (!res.ok) {
    throw new FigmaImportError(502, `Figma API error (HTTP ${res.status}).`);
  }

  const raw = (await res.json()) as FigmaFileInput;
  if (!raw || typeof raw !== 'object' || !raw.document) {
    throw new FigmaImportError(502, 'Unexpected response from Figma API: missing document root.');
  }

  const imageTargets = collectImageNodes(raw.document);
  const imageMap = await fetchFigmaImagesMap(
    fileKey,
    token,
    imageTargets.map((i) => i.nodeId),
    fetchFn,
  );

  // Map imageRef keys as well when Figma node ID succeeded
  for (const t of imageTargets) {
    if (imageMap[t.nodeId] && t.imageRef) {
      imageMap[t.imageRef] = imageMap[t.nodeId]!;
    }
  }

  const { document, report } = convertFigmaFileToDocument(raw, {
    fileKey,
    projectName: opts.projectName,
    source: 'figma-api',
    imageMap,
  });

  return { document, report, fileKey };
}

export async function retryFigmaAssets(
  doc: DesignDocument,
  opts: { fileUrlOrKey: string; token: string },
  fetchFn: FetchLike = fetch,
): Promise<{ document: DesignDocument; recoveredCount: number }> {
  const fileKey = parseFigmaFileKey(opts.fileUrlOrKey);
  if (!fileKey) {
    throw new FigmaImportError(400, 'Invalid Figma file URL or file key.');
  }
  const token = opts.token.trim();
  if (!token || token.length < 10) {
    throw new FigmaImportError(400, 'A valid Figma token is required to retry asset downloads.');
  }

  const failed = doc.importReport?.failedAssets ?? [];
  if (failed.length === 0) return { document: doc, recoveredCount: 0 };

  const targetPairs = failed
    .map((item) => ({
      reportItem: item,
      figmaId: doc.nodes[item.nodeId]?.sourceFigmaId,
    }))
    .filter((p): p is { reportItem: (typeof failed)[number]; figmaId: string } => Boolean(p.figmaId));

  const resolvedMap = await fetchFigmaImagesMap(
    fileKey,
    token,
    targetPairs.map((p) => p.figmaId),
    fetchFn,
  );

  const nextNodes = { ...doc.nodes };
  let recoveredCount = 0;
  const remainingFailed = [...failed];

  for (const pair of targetPairs) {
    const dataUrl = resolvedMap[pair.figmaId];
    const existing = nextNodes[pair.reportItem.nodeId];
    if (dataUrl && existing) {
      nextNodes[existing.id] = {
        ...existing,
        type: 'image',
        imageUrl: dataUrl,
      };
      recoveredCount += 1;
      const idx = remainingFailed.findIndex((f) => f.nodeId === pair.reportItem.nodeId);
      if (idx >= 0) remainingFailed.splice(idx, 1);
    }
  }

  const nextDoc: DesignDocument = {
    ...doc,
    nodes: nextNodes,
    version: doc.version + 1,
    updatedAt: new Date().toISOString(),
    ...(doc.importReport
      ? {
          importReport: {
            ...doc.importReport,
            failedAssets: remainingFailed,
            preservedProperties: doc.importReport.preservedProperties + recoveredCount,
          },
        }
      : {}),
  };

  return { document: nextDoc, recoveredCount };
}
