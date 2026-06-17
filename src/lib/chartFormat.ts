import type {
  BandAlignment,
  BandHeightMode,
  ChartFormatting,
  IciclePluginConfig,
  LabelAlignment,
  Orientation,
} from './types';
import { DEFAULT_FORMATTING } from './types';

export const LABEL_ALIGNMENT_OPTIONS = [
  'Top left',
  'Top center',
  'Top right',
  'Middle left',
  'Middle center',
  'Middle right',
  'Bottom left',
  'Bottom center',
  'Bottom right',
] as const;

const LABEL_ALIGNMENT_ALIASES: Record<string, LabelAlignment> = {
  'top-left': 'top-left',
  'top-center': 'top-center',
  'top-right': 'top-right',
  'middle-left': 'middle-left',
  'middle-center': 'middle-center',
  'middle-right': 'middle-right',
  'bottom-left': 'bottom-left',
  'bottom-center': 'bottom-center',
  'bottom-right': 'bottom-right',
  'Top left': 'top-left',
  'Top center': 'top-center',
  'Top right': 'top-right',
  'Middle left': 'middle-left',
  'Middle center': 'middle-center',
  'Middle right': 'middle-right',
  'Bottom left': 'bottom-left',
  'Bottom center': 'bottom-center',
  'Bottom right': 'bottom-right',
};

export function normalizeLabelAlignment(value?: string): LabelAlignment {
  if (!value) return DEFAULT_FORMATTING.labelAlignment;
  return LABEL_ALIGNMENT_ALIASES[value] ?? LABEL_ALIGNMENT_ALIASES[value.toLowerCase()] ?? DEFAULT_FORMATTING.labelAlignment;
}

const LABEL_PADDING = 4;

export function getLabelPosition(
  rect: { x: number; y: number; w: number; h: number },
  alignment: LabelAlignment,
  blockHeight: number,
  fontSize: number,
): { x: number; y: number; textAnchor: 'start' | 'middle' | 'end' } {
  const [vertical, horizontal] = alignment.split('-') as ['top' | 'middle' | 'bottom', 'left' | 'center' | 'right'];

  let x = rect.x + LABEL_PADDING;
  let textAnchor: 'start' | 'middle' | 'end' = 'start';
  if (horizontal === 'center') {
    x = rect.x + rect.w / 2;
    textAnchor = 'middle';
  } else if (horizontal === 'right') {
    x = rect.x + rect.w - LABEL_PADDING;
    textAnchor = 'end';
  }

  let y = rect.y + (rect.h - blockHeight) / 2 + fontSize * 0.35;
  if (vertical === 'top') {
    y = rect.y + LABEL_PADDING + fontSize * 0.35;
  } else if (vertical === 'bottom') {
    y = rect.y + rect.h - blockHeight - LABEL_PADDING + fontSize * 0.35;
  }

  return { x, y, textAnchor };
}

export const ORIENTATION_OPTIONS = [
  'Top down',
  'Bottom up',
  'Left right',
  'Right left',
] as const;

export type OrientationOption = (typeof ORIENTATION_OPTIONS)[number];

const ORIENTATION_ALIASES: Record<string, Orientation> = {
  td: 'td',
  bu: 'bu',
  lr: 'lr',
  rl: 'rl',
  'top down': 'td',
  'bottom up': 'bu',
  'left right': 'lr',
  'right left': 'rl',
  'Top down': 'td',
  'Bottom up': 'bu',
  'Left right': 'lr',
  'Right left': 'rl',
};

export function normalizeOrientation(value?: string): Orientation {
  if (!value) return 'td';
  const normalized = ORIENTATION_ALIASES[value] ?? ORIENTATION_ALIASES[value.toLowerCase()];
  return normalized ?? 'td';
}

function parseNumber(value: string | undefined, fallback: number): number {
  if (!value) return fallback;
  const parsed = Number(value);
  return Number.isNaN(parsed) ? fallback : parsed;
}

export function parseFormatting(config: IciclePluginConfig): ChartFormatting {
  return {
    bandHeightMode: (config.bandHeightMode ?? DEFAULT_FORMATTING.bandHeightMode) as BandHeightMode,
    bandHeight: parseNumber(config.bandHeight, DEFAULT_FORMATTING.bandHeight),
    bandAlignment: (config.bandAlignment ?? DEFAULT_FORMATTING.bandAlignment) as BandAlignment,
    cellPadding: parseNumber(config.cellPadding, DEFAULT_FORMATTING.cellPadding),
    strokeWidth: parseNumber(config.strokeWidth, DEFAULT_FORMATTING.strokeWidth),
    fillOpacity: parseNumber(config.fillOpacity, DEFAULT_FORMATTING.fillOpacity),
    labelMinWidth: parseNumber(config.labelMinWidth, DEFAULT_FORMATTING.labelMinWidth),
    labelAlignment: normalizeLabelAlignment(config.labelAlignment),
    colorScaleMode: config.colorScaleMode ?? DEFAULT_FORMATTING.colorScaleMode,
    sequentialScheme: config.sequentialScheme ?? DEFAULT_FORMATTING.sequentialScheme,
  };
}

export function getBandOffset(
  containerSpan: number,
  chartSpan: number,
  alignment: BandAlignment,
): number {
  if (chartSpan >= containerSpan) return 0;
  switch (alignment) {
    case 'center':
      return (containerSpan - chartSpan) / 2;
    case 'end':
      return containerSpan - chartSpan;
    case 'start':
    default:
      return 0;
  }
}

export function isHorizontalOrientation(orientation: string): boolean {
  return orientation === 'lr' || orientation === 'rl';
}
