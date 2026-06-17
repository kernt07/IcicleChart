import type { ValueType } from '@sigmacomputing/plugin';
import { color as d3Color, type RGBColor } from 'd3-color';
import type { HierarchyNode, ColorScaleMode, SequentialScheme } from './types';
import { scaleOrdinal, scaleSequential } from 'd3-scale';
import {
  interpolateBlues,
  interpolateGreens,
  interpolateOranges,
  interpolatePurples,
  interpolateReds,
  interpolateViridis,
} from 'd3-scale-chromatic';
import { schemeTableau10 } from 'd3-scale-chromatic';

const SEQUENTIAL_INTERPOLATORS: Record<SequentialScheme, (t: number) => string> = {
  blues: interpolateBlues,
  oranges: interpolateOranges,
  reds: interpolateReds,
  greens: interpolateGreens,
  purples: interpolatePurples,
  viridis: interpolateViridis,
};

function relativeLuminance(r: number, g: number, b: number): number {
  const transform = (channel: number) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * transform(r) + 0.7152 * transform(g) + 0.0722 * transform(b);
}

function blendChannel(foreground: number, background: number, alpha: number): number {
  return foreground * alpha + background * (1 - alpha);
}

function compositeRgb(foreground: RGBColor, background: RGBColor, alpha: number): RGBColor {
  return {
    r: blendChannel(foreground.r, background.r, alpha),
    g: blendChannel(foreground.g, background.g, alpha),
    b: blendChannel(foreground.b, background.b, alpha),
    opacity: 1,
  } as RGBColor;
}

export function getContrastTextColor(
  background: string,
  fillOpacity = 1,
  backdrop = '#ffffff',
): string {
  const foreground = d3Color(background);
  const backgroundColor = d3Color(backdrop);
  if (!foreground || !backgroundColor) return '#111827';

  const alpha = fillOpacity * foreground.opacity;
  const composite = compositeRgb(foreground as RGBColor, backgroundColor as RGBColor, alpha);
  const luminance = relativeLuminance(composite.r, composite.g, composite.b);

  const contrastWithWhite = 1.05 / (luminance + 0.05);
  const contrastWithBlack = (luminance + 0.05) / 0.05;
  return contrastWithWhite >= contrastWithBlack ? '#ffffff' : '#111827';
}

export function isNumericColumnType(columnType?: ValueType): boolean {
  return columnType === 'number' || columnType === 'integer';
}

export function resolveColorMode(
  mode: ColorScaleMode,
  hasColorColumn: boolean,
  columnType?: ValueType,
): 'categorical' | 'continuous' | 'none' {
  if (!hasColorColumn) return 'none';
  if (mode === 'categorical') return 'categorical';
  if (mode === 'continuous') return 'continuous';
  return isNumericColumnType(columnType) ? 'continuous' : 'categorical';
}

function collectNodesInScope(root: HierarchyNode): HierarchyNode[] {
  const nodes: HierarchyNode[] = [];
  const walk = (node: HierarchyNode) => {
    nodes.push(node);
    node.children?.forEach(walk);
  };
  walk(root);
  return nodes;
}

function collectColorValues(nodes: HierarchyNode[]): Array<number | string> {
  const values: Array<number | string> = [];
  const walk = (node: HierarchyNode) => {
    if (node.colorValue != null && node.colorValue !== '') {
      values.push(node.colorValue);
    }
    node.children?.forEach(walk);
  };
  nodes.forEach(walk);
  return values;
}

function getTopLevelKey(pathValues: string[]): string {
  return pathValues[0] ?? '';
}

export function buildColorGetter(
  scopeRoot: HierarchyNode,
  resolvedMode: 'categorical' | 'continuous' | 'none',
  scheme: SequentialScheme,
): (node: HierarchyNode) => string {
  if (resolvedMode === 'none') {
    const isFullTreeRoot = scopeRoot.pathValues.length === 0;
    if (isFullTreeRoot) {
      const topLevelNames = [...new Set((scopeRoot.children ?? []).map((child) => child.name))];
      const ordinal = scaleOrdinal<string, string>(schemeTableau10).domain(topLevelNames);
      return (node) => ordinal(getTopLevelKey(node.pathValues));
    }
    const names = [...new Set(collectNodesInScope(scopeRoot).map((node) => node.name))];
    const ordinal = scaleOrdinal<string, string>(schemeTableau10).domain(names);
    return (node) => ordinal(node.name);
  }

  const scopedNodes = scopeRoot.pathValues.length === 0
    ? (scopeRoot.children ?? [])
    : collectNodesInScope(scopeRoot);
  const values = collectColorValues(scopedNodes);
  if (values.length === 0) {
    return () => '#6b8cae';
  }

  if (resolvedMode === 'continuous') {
    const numbers = values.map((v) => Number(v)).filter((v) => !Number.isNaN(v));
    if (numbers.length === 0) {
      return () => '#6b8cae';
    }
    const min = Math.min(...numbers);
    const max = Math.max(...numbers);
    const interpolator = SEQUENTIAL_INTERPOLATORS[scheme];
    const scale =
      min === max
        ? scaleSequential(interpolator).domain([0, 1])
        : scaleSequential(interpolator).domain([min, max]);
    return (node) => {
      const numeric = Number(node.colorValue);
      if (Number.isNaN(numeric)) return '#cbd5e1';
      return min === max ? scale(0.6) : scale(numeric);
    };
  }

  const categories = [...new Set(values.map(String))];
  const ordinal = scaleOrdinal<string, string>(schemeTableau10).domain(categories);
  return (node) => {
    if (node.colorValue == null || node.colorValue === '') return '#cbd5e1';
    return ordinal(String(node.colorValue));
  };
}

export function colorTooltipLine(
  node: HierarchyNode,
  colorColumnName?: string,
  formatColorValue?: (value: number | string) => string,
): string {
  if (node.colorValue == null || node.colorValue === '' || !colorColumnName) return '';
  const formatted = formatColorValue
    ? formatColorValue(node.colorValue)
    : String(node.colorValue);
  return `${colorColumnName}: ${formatted}`;
}
