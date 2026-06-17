import type { WorkbookElementColumns, WorkbookElementData } from '@sigmacomputing/plugin';
import type { HierarchyNode, SortBy } from './types';
import { formatCellValue } from './formatValue';
import { isNumericColumnType } from './colorScale';

export const SIGMA_PAGE_SIZE = 25_000;

interface MutableNode {
  name: string;
  pathValues: string[];
  value: number;
  children: Map<string, MutableNode>;
}

interface ColorAccumulator {
  numericSum: number;
  numericWeight: number;
  categories: Map<string, number>;
}

function isRollupRow(
  data: WorkbookElementData,
  colInfo: WorkbookElementColumns,
  hierarchyColIds: string[],
  rowIndex: number,
): boolean {
  if (hierarchyColIds.length < 2) return false;

  const deepestColId = hierarchyColIds[hierarchyColIds.length - 1];
  const deepest = formatCellValue(data[deepestColId]?.[rowIndex], colInfo[deepestColId]);
  if (deepest !== '(empty)') return false;

  return hierarchyColIds.slice(0, -1).some((colId) => {
    const formatted = formatCellValue(data[colId]?.[rowIndex], colInfo[colId]);
    return formatted !== '(empty)';
  });
}

function getPathKey(pathValues: string[]): string {
  return pathValues.join('\0');
}

function addPath(root: MutableNode, pathValues: string[], value: number): void {
  let current = root;
  for (let depth = 0; depth < pathValues.length; depth++) {
    const segment = pathValues[depth];
    let child = current.children.get(segment);
    if (!child) {
      child = {
        name: segment,
        pathValues: pathValues.slice(0, depth + 1),
        value: 0,
        children: new Map(),
      };
      current.children.set(segment, child);
    }
    current = child;
  }
  current.value += value;
}

function getOrCreateAccumulator(
  accumulators: Map<string, ColorAccumulator>,
  pathKey: string,
): ColorAccumulator {
  let acc = accumulators.get(pathKey);
  if (!acc) {
    acc = { numericSum: 0, numericWeight: 0, categories: new Map() };
    accumulators.set(pathKey, acc);
  }
  return acc;
}

function addColorSample(
  accumulators: Map<string, ColorAccumulator>,
  pathValues: string[],
  colorRaw: unknown,
  weight: number,
  isNumericColor: boolean,
  colInfo: WorkbookElementColumns,
  colorColId: string,
): void {
  if (colorRaw == null || colorRaw === '') return;

  for (let depth = 1; depth <= pathValues.length; depth++) {
    const prefixKey = getPathKey(pathValues.slice(0, depth));
    const acc = getOrCreateAccumulator(accumulators, prefixKey);

    if (isNumericColor) {
      const numeric = Number(colorRaw);
      if (!Number.isNaN(numeric)) {
        acc.numericSum += numeric * weight;
        acc.numericWeight += weight;
      }
    } else {
      const category = formatCellValue(colorRaw, colInfo[colorColId]);
      acc.categories.set(category, (acc.categories.get(category) ?? 0) + weight);
    }
  }
}

function resolveColorValue(acc: ColorAccumulator, isNumericColor: boolean): number | string | undefined {
  if (isNumericColor) {
    if (acc.numericWeight === 0) return undefined;
    return acc.numericSum / acc.numericWeight;
  }
  if (acc.categories.size === 0) return undefined;
  let bestCategory = '';
  let bestWeight = -1;
  for (const [category, weight] of acc.categories) {
    if (weight > bestWeight) {
      bestCategory = category;
      bestWeight = weight;
    }
  }
  return bestCategory;
}

function mutableToHierarchy(
  node: MutableNode,
  colorByPrefix: Map<string, ColorAccumulator>,
  isNumericColor: boolean,
): HierarchyNode {
  const pathKey = getPathKey(node.pathValues);
  const colorAcc = colorByPrefix.get(pathKey);
  const colorValue = colorAcc ? resolveColorValue(colorAcc, isNumericColor) : undefined;

  const childNodes = Array.from(node.children.values()).map((child) =>
    mutableToHierarchy(child, colorByPrefix, isNumericColor),
  );

  if (childNodes.length === 0) {
    return {
      name: node.name,
      value: node.value,
      pathValues: node.pathValues,
      colorValue,
    };
  }

  return {
    name: node.name,
    pathValues: node.pathValues,
    colorValue,
    children: childNodes,
  };
}

function sortNodes(nodes: HierarchyNode[], sortBy: SortBy): HierarchyNode[] {
  const sorted = [...nodes];
  switch (sortBy) {
    case 'value-desc':
      sorted.sort((a, b) => leafValue(b) - leafValue(a));
      break;
    case 'value-asc':
      sorted.sort((a, b) => leafValue(a) - leafValue(b));
      break;
    case 'name':
      sorted.sort((a, b) => a.name.localeCompare(b.name));
      break;
    case 'data-order':
    default:
      break;
  }
  return sorted.map((node) => ({
    ...node,
    children: node.children ? sortNodes(node.children, sortBy) : undefined,
  }));
}

export function leafValue(node: HierarchyNode): number {
  if (node.children?.length) {
    return node.children.reduce((sum, child) => sum + leafValue(child), 0);
  }
  return node.value ?? 0;
}

export function parseVisibleLevelCount(maxLevels?: string): number | null {
  if (!maxLevels || maxLevels === 'All') return null;
  const parsed = parseInt(maxLevels, 10);
  if (Number.isNaN(parsed) || parsed <= 0) return null;
  return parsed;
}

export function limitSubtreeDepth(node: HierarchyNode, remainingLevels: number): HierarchyNode {
  const hasChildren = Boolean(node.children?.length);
  if (!hasChildren || remainingLevels <= 1) {
    return {
      name: node.name,
      pathValues: node.pathValues,
      colorValue: node.colorValue,
      value: hasChildren ? leafValue(node) : node.value,
    };
  }

  return {
    name: node.name,
    pathValues: node.pathValues,
    colorValue: node.colorValue,
    children: node.children!.map((child) => limitSubtreeDepth(child, remainingLevels - 1)),
  };
}

export function buildViewHierarchy(
  fullRoot: HierarchyNode,
  focusPath: string[],
  maxLevels: number | null,
): { viewRoot: HierarchyNode; hideRootBand: boolean } {
  if (maxLevels === null) {
    if (focusPath.length === 0) {
      return { viewRoot: fullRoot, hideRootBand: true };
    }
    const focusNode = findNodeByPath(fullRoot, focusPath);
    if (!focusNode) return { viewRoot: fullRoot, hideRootBand: true };
    return { viewRoot: focusNode, hideRootBand: false };
  }

  if (focusPath.length === 0) {
    return {
      viewRoot: limitSubtreeDepth(fullRoot, maxLevels + 1),
      hideRootBand: true,
    };
  }

  const focusNode = findNodeByPath(fullRoot, focusPath);
  if (!focusNode) {
    return {
      viewRoot: limitSubtreeDepth(fullRoot, maxLevels + 1),
      hideRootBand: true,
    };
  }

  return {
    viewRoot: limitSubtreeDepth(focusNode, maxLevels),
    hideRootBand: false,
  };
}

export function canDrillInto(fullRoot: HierarchyNode, pathValues: string[]): boolean {
  const node = findNodeByPath(fullRoot, pathValues);
  return Boolean(node?.children?.length);
}

export function getRowCount(data: WorkbookElementData): number {
  const columns = Object.keys(data);
  if (columns.length === 0) return 0;
  return data[columns[0]]?.length ?? 0;
}

export function isLikelyPartialPage(rowCount: number): boolean {
  return rowCount > 0 && rowCount % SIGMA_PAGE_SIZE === 0;
}

export function buildHierarchy(
  data: WorkbookElementData,
  colInfo: WorkbookElementColumns,
  hierarchyColIds: string[],
  valueColId: string,
  sortBy: SortBy = 'value-desc',
  colorColId?: string,
): HierarchyNode | null {
  if (!hierarchyColIds.length || !valueColId) return null;

  const activeHierarchy = hierarchyColIds;
  const rowCount = getRowCount(data);
  if (rowCount === 0) return null;

  const isNumericColor = colorColId
    ? isNumericColumnType(colInfo[colorColId]?.columnType)
    : false;

  const pathTotals = new Map<string, number>();
  const colorByPrefix = new Map<string, ColorAccumulator>();
  let skippedRollups = 0;

  for (let i = 0; i < rowCount; i++) {
    if (isRollupRow(data, colInfo, activeHierarchy, i)) {
      skippedRollups += 1;
      continue;
    }

    const pathValues = activeHierarchy.map((colId) =>
      formatCellValue(data[colId]?.[i], colInfo[colId]),
    );

    if (pathValues.some((segment) => segment === '(empty)')) continue;

    const value = Number(data[valueColId]?.[i]) || 0;
    const pathKey = getPathKey(pathValues);
    pathTotals.set(pathKey, (pathTotals.get(pathKey) ?? 0) + value);

    if (colorColId) {
      addColorSample(
        colorByPrefix,
        pathValues,
        data[colorColId]?.[i],
        value || 1,
        isNumericColor,
        colInfo,
        colorColId,
      );
    }
  }

  const rootMutable: MutableNode = {
    name: 'root',
    pathValues: [],
    value: 0,
    children: new Map(),
  };

  for (const [pathKey, value] of pathTotals) {
    addPath(rootMutable, pathKey.split('\0'), value);
  }

  const children = sortNodes(
    Array.from(rootMutable.children.values()).map((child) =>
      mutableToHierarchy(child, colorByPrefix, isNumericColor),
    ),
    sortBy,
  );

  if (children.length === 0) return null;

  return {
    name: 'root',
    pathValues: [],
    children,
    _meta: { skippedRollups, uniquePaths: pathTotals.size },
  } as HierarchyNode;
}

export function findNodeByPath(root: HierarchyNode, pathValues: string[]): HierarchyNode | null {
  if (pathValues.length === 0) return root;
  const [head, ...rest] = pathValues;
  const child = root.children?.find((c) => c.name === head);
  if (!child) return null;
  if (rest.length === 0) return child;
  return findNodeByPath(child, rest);
}

export function getTreeDepth(node: HierarchyNode): number {
  if (!node.children?.length) return 0;
  return 1 + Math.max(...node.children.map(getTreeDepth));
}
