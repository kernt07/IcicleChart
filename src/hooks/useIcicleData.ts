import { useElementColumns, useElementData } from '@sigmacomputing/plugin';
import { useMemo, useRef } from 'react';
import {
  buildHierarchy,
  getRowCount,
  leafValue,
  SIGMA_PAGE_SIZE,
} from '../lib/buildHierarchy';
import { resolveColorMode, isNumericColumnType } from '../lib/colorScale';
import {
  createColorValueFormatter,
  createNumberFormatter,
  DEFAULT_COLOR_FORMAT,
  DEFAULT_VALUE_FORMAT,
} from '../lib/formatValue';
import type { HierarchyNode, IciclePluginConfig, SortBy } from '../lib/types';
import { parseFormatting } from '../lib/chartFormat';

export interface DataLoadStatus {
  rowCount: number;
  isSampled: boolean;
  skippedRollups: number;
  uniquePaths: number;
}

export function useIcicleData(config: IciclePluginConfig): {
  data: HierarchyNode | null;
  isConfigured: boolean;
  hierarchyLabels: string[];
  loadStatus: DataLoadStatus;
  colorColumnName?: string;
  valueColumnName?: string;
  formatValue: (value: number) => string;
  formatColorValue: (value: number | string) => string;
  resolvedColorMode: 'categorical' | 'continuous' | 'none';
  formatting: ReturnType<typeof parseFormatting>;
} {
  const sourceId = config.source ?? '';
  const columns = useElementColumns(sourceId);
  const sigmaData = useElementData(sourceId);
  const formatting = useMemo(
    () => parseFormatting(config),
    [
      config.bandHeightMode,
      config.bandHeight,
      config.bandAlignment,
      config.cellPadding,
      config.strokeWidth,
      config.fillOpacity,
      config.labelMinWidth,
      config.colorScaleMode,
      config.sequentialScheme,
    ],
  );

  const hierarchyColIds = config.hierarchy ?? [];
  const valueColId = config.value ?? '';
  const colorColId = config.colorBy;
  const rowCount = getRowCount(sigmaData);

  const hierarchyLabels = useMemo(
    () => hierarchyColIds.map((id) => columns[id]?.name ?? id),
    [hierarchyColIds, columns],
  );

  const colorColumnName = colorColId ? columns[colorColId]?.name : undefined;
  const valueColumnName = valueColId ? columns[valueColId]?.name : undefined;
  const isNumericColor = colorColId ? isNumericColumnType(columns[colorColId]?.columnType) : false;

  const formatValue = useMemo(
    () => createNumberFormatter(config.valueFormat ?? DEFAULT_VALUE_FORMAT),
    [config.valueFormat],
  );

  const formatColorValue = useMemo(
    () =>
      createColorValueFormatter(
        config.colorFormat?.trim() || config.valueFormat?.trim() || DEFAULT_COLOR_FORMAT,
        isNumericColor,
      ),
    [config.colorFormat, config.valueFormat, isNumericColor],
  );

  const resolvedColorMode = resolveColorMode(
    formatting.colorScaleMode,
    Boolean(colorColId),
    colorColId ? columns[colorColId]?.columnType : undefined,
  );

  const data = useMemo(() => {
    if (!sourceId || !hierarchyColIds.length || !valueColId || rowCount === 0) return null;
    return buildHierarchy(
      sigmaData,
      columns,
      hierarchyColIds,
      valueColId,
      (config.sortBy as SortBy) ?? 'value-desc',
      colorColId,
    );
  }, [
    sourceId,
    hierarchyColIds,
    valueColId,
    colorColId,
    sigmaData,
    columns,
    config.sortBy,
    rowCount,
  ]);

  const stableDataRef = useRef<HierarchyNode | null>(null);
  const dataFingerprintRef = useRef('');
  const fingerprint = data
    ? `${rowCount}:${data._meta?.uniquePaths ?? 0}:${data._meta?.skippedRollups ?? 0}:${leafValue(data)}`
    : '';
  if (!data) {
    if (rowCount === 0) {
      // Keep last tree during transient Sigma reloads (e.g. after setVariable).
    } else {
      stableDataRef.current = null;
      dataFingerprintRef.current = '';
    }
  } else if (fingerprint !== dataFingerprintRef.current) {
    dataFingerprintRef.current = fingerprint;
    stableDataRef.current = data;
  }
  const stableData = stableDataRef.current;

  const isConfigured = Boolean(sourceId && hierarchyColIds.length > 0 && valueColId);

  const loadStatus: DataLoadStatus = {
    rowCount,
    isSampled: rowCount >= SIGMA_PAGE_SIZE,
    skippedRollups: stableData?._meta?.skippedRollups ?? 0,
    uniquePaths: stableData?._meta?.uniquePaths ?? 0,
  };

  return {
    data: stableData,
    isConfigured,
    hierarchyLabels,
    loadStatus,
    colorColumnName,
    valueColumnName,
    formatValue,
    formatColorValue,
    resolvedColorMode,
    formatting,
  };
}
