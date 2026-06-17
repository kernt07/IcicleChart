import { format as d3Format } from 'd3-format';
import type { WorkbookElementColumn } from '@sigmacomputing/plugin';

export const DEFAULT_VALUE_FORMAT = '$.3~s';
export const DEFAULT_COLOR_FORMAT = '$.3~s';

export function formatCellValue(
  value: unknown,
  colInfo?: WorkbookElementColumn,
): string {
  if (value == null || value === '') return '(empty)';
  if (colInfo?.columnType === 'datetime' && typeof value === 'number') {
    return new Date(value).toLocaleDateString();
  }
  return String(value);
}

export function formatMetric(value: number): string {
  if (Math.abs(value) >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(1)}M`;
  }
  if (Math.abs(value) >= 1_000) {
    return `${(value / 1_000).toFixed(1)}K`;
  }
  return value.toLocaleString(undefined, { maximumFractionDigits: 2 });
}

export function createNumberFormatter(spec?: string): (value: number) => string {
  const trimmed = spec?.trim();
  if (!trimmed) {
    return (value: number) => formatMetric(value);
  }

  try {
    const formatter = d3Format(trimmed);
    return (value: number) => {
      if (!Number.isFinite(value)) return String(value);
      return formatter(value);
    };
  } catch {
    return (value: number) => formatMetric(value);
  }
}

export function createColorValueFormatter(
  formatSpec: string | undefined,
  isNumeric: boolean,
): (value: number | string) => string {
  if (!isNumeric) {
    return (value) => String(value);
  }
  const numericFormatter = createNumberFormatter(formatSpec);
  return (value) => numericFormatter(Number(value));
}
