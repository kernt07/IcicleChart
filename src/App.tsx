import './App.css';
import './config/editorPanel';
import {
  useActionEffect,
  useActionTrigger,
  useConfig,
  useLoadingState,
  usePluginStyle,
  useUrlParameter,
} from '@sigmacomputing/plugin';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Breadcrumbs } from './components/Breadcrumbs';
import { DataStatusBanner } from './components/DataStatusBanner';
import { EmptyState } from './components/EmptyState';
import { IcicleChartView } from './components/IcicleChartView';
import { useFilterBindingClear } from './hooks/useFilterBindingClear';
import { useFilterVariables } from './hooks/useFilterVariables';
import { useIcicleData } from './hooks/useIcicleData';
import { findNodeByPath } from './lib/buildHierarchy';
import { normalizeOrientation } from './lib/chartFormat';
import type { IciclePluginConfig } from './lib/types';

function parseStoredPath(raw?: string): string[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.map(String) : [];
  } catch {
    return raw ? [raw] : [];
  }
}

function App() {
  const config = useConfig() as IciclePluginConfig;
  const [, setLoading] = useLoadingState(true);
  const style = usePluginStyle();
  const {
    data,
    isConfigured,
    hierarchyLabels,
    loadStatus,
    colorColumnName,
    valueColumnName,
    formatValue,
    formatColorValue,
    resolvedColorMode,
    formatting,
  } = useIcicleData(config);
  const { applyPathFilters, clearFilters } = useFilterVariables(config);
  const triggerCellSelectAction = useActionTrigger(config.onCellSelect ?? '');
  const [selectedPath, setSelectedPath] = useUrlParameter(config.selectedPath ?? '');
  const [focusPath, setFocusPath] = useState<string[]>([]);
  const zoomRef = useRef<{
    zoomReset: () => void;
    zoomToPath: (pathValues: string[]) => void;
  } | null>(null);
  const restoredFromUrl = useRef(false);

  const orientation = normalizeOrientation(config.orientation);
  const showLabels = config.showLabels !== false;
  const maxLevels = config.maxLevels;

  useFilterBindingClear(config);

  const syncSelection = useCallback(
    (pathValues: string[], options?: { triggerAction?: boolean }) => {
      setFocusPath(pathValues);
      // Defer filter writes so D3 zoom paints before Sigma re-renders the plugin.
      requestAnimationFrame(() => {
        applyPathFilters(pathValues);
        if (config.selectedPath) {
          setSelectedPath(pathValues.length > 0 ? JSON.stringify(pathValues) : '');
        }
        if (options?.triggerAction && config.onCellSelect) {
          // Let workbook controls absorb filter updates before linked actions run.
          requestAnimationFrame(() => {
            triggerCellSelectAction();
          });
        }
      });
    },
    [
      applyPathFilters,
      config.onCellSelect,
      config.selectedPath,
      setSelectedPath,
      triggerCellSelectAction,
    ],
  );

  const handleNodeFocus = useCallback(
    (pathValues: string[]) => {
      syncSelection(pathValues, { triggerAction: true });
    },
    [syncSelection],
  );

  const handleReset = useCallback(() => {
    setFocusPath([]);
    clearFilters();
    if (config.selectedPath) {
      setSelectedPath('');
    }
  }, [clearFilters, config.selectedPath, setSelectedPath]);

  const handleBreadcrumbNavigate = useCallback(
    (depth: number) => {
      if (!data) return;
      if (depth === 0) {
        zoomRef.current?.zoomReset();
        handleReset();
        return;
      }
      const pathSlice = focusPath.slice(0, depth);
      const node = findNodeByPath(data, pathSlice);
      if (node) {
        zoomRef.current?.zoomToPath(pathSlice);
        syncSelection(pathSlice);
      }
    },
    [data, focusPath, handleReset, syncSelection],
  );

  useActionEffect(config.resetDrill ?? '', () => {
    zoomRef.current?.zoomReset();
    handleReset();
  });

  useEffect(() => {
    if (restoredFromUrl.current || !data || !selectedPath?.value) return;
    const path = parseStoredPath(selectedPath.value);
    if (path.length === 0) return;
    const node = findNodeByPath(data, path);
    if (node) {
      setFocusPath(path);
      applyPathFilters(path);
      zoomRef.current?.zoomToPath(path);
      restoredFromUrl.current = true;
    }
  }, [data, selectedPath, applyPathFilters]);

  useEffect(() => {
    setLoading(false);
  }, [data, isConfigured, setLoading]);

  if (!isConfigured) {
    return (
      <div className="plugin" style={{ backgroundColor: style?.backgroundColor }}>
        <EmptyState
          title="Configure the Icicle Chart"
          message="Select a data source, one or more hierarchy columns (in order, e.g. Region → Category → SubCategory → Product), and a size metric."
        />
      </div>
    );
  }

  if (!data?.children?.length) {
    return (
      <div className="plugin" style={{ backgroundColor: style?.backgroundColor }}>
        <DataStatusBanner status={loadStatus} />
        <EmptyState
          title="No data to display"
          message="The source has no rows, or the hierarchy and metric columns produced an empty tree. Ensure the source is grouped through your deepest hierarchy level and the size metric is already aggregated."
        />
      </div>
    );
  }

  return (
    <div className="plugin" style={{ backgroundColor: style?.backgroundColor }}>
      <DataStatusBanner status={loadStatus} />
      <Breadcrumbs
        labels={hierarchyLabels}
        pathValues={focusPath}
        onNavigate={handleBreadcrumbNavigate}
      />
      <IcicleChartView
        data={data}
        orientation={orientation}
        showLabels={showLabels}
        formatting={formatting}
        resolvedColorMode={resolvedColorMode}
        sequentialScheme={formatting.sequentialScheme}
        colorColumnName={colorColumnName}
        valueColumnName={valueColumnName}
        formatValue={formatValue}
        formatColorValue={formatColorValue}
        maxLevels={maxLevels}
        onNodeFocus={handleNodeFocus}
        onReset={handleReset}
        onZoomRef={zoomRef}
      />
    </div>
  );
}

export default App;
