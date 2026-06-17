import * as d3 from 'd3';
import { useEffect, useRef } from 'react';
import type { ChartFormatting, HierarchyNode, Orientation } from '../lib/types';
import { buildColorGetter, colorTooltipLine, getContrastTextColor } from '../lib/colorScale';
import {
  buildViewHierarchy,
  canDrillInto,
  parseVisibleLevelCount,
} from '../lib/buildHierarchy';
import { getBandOffset, getLabelPosition, isHorizontalOrientation } from '../lib/chartFormat';
import { wrapLabelText } from '../lib/wrapLabel';
import type { SequentialScheme } from '../lib/types';

interface LayoutNode extends d3.HierarchyRectangularNode<HierarchyNode> {
  target?: {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
  };
  current?: {
    x0: number;
    x1: number;
    y0: number;
    y1: number;
  };
}

interface ChartRuntime {
  width: number;
  height: number;
  render: () => void;
  relayout: () => void;
  zoomReset: () => void;
  zoomToPath: (pathValues: string[]) => void;
}

interface IcicleChartViewProps {
  data: HierarchyNode;
  orientation: Orientation;
  showLabels: boolean;
  formatting: ChartFormatting;
  resolvedColorMode: 'categorical' | 'continuous' | 'none';
  sequentialScheme: SequentialScheme;
  colorColumnName?: string;
  valueColumnName?: string;
  formatValue: (value: number) => string;
  formatColorValue: (value: number | string) => string;
  maxLevels?: string;
  onNodeFocus: (pathValues: string[]) => void;
  onReset: () => void;
  onZoomRef?: React.MutableRefObject<{
    zoomReset: () => void;
    zoomToPath: (pathValues: string[]) => void;
  } | null>;
}

function getDepthSpan(levelCount: number, formatting: ChartFormatting, containerSpan: number): number {
  if (formatting.bandHeightMode === 'fixed') {
    return levelCount * formatting.bandHeight;
  }
  return containerSpan;
}

function partitionLayout(
  root: LayoutNode,
  width: number,
  height: number,
  orientation: Orientation,
  formatting: ChartFormatting,
  levelCount: number,
) {
  const horiz = isHorizontalOrientation(orientation);
  const depthSpan = getDepthSpan(levelCount, formatting, horiz ? width : height);
  const valueSpan = horiz ? height : width;

  // D3 partition always maps x → breadth (value) and y → depth.
  const partition = d3
    .partition<HierarchyNode>()
    .padding(formatting.cellPadding)
    .size([valueSpan, depthSpan]);

  return partition(root);
}

function getDepthOffset(
  viewWidth: number,
  viewHeight: number,
  orientation: Orientation,
  formatting: ChartFormatting,
  levelCount: number,
): number {
  if (formatting.bandHeightMode !== 'fixed') return 0;
  const horiz = isHorizontalOrientation(orientation);
  const containerSpan = horiz ? viewWidth : viewHeight;
  const chartSpan = levelCount * formatting.bandHeight;
  return getBandOffset(containerSpan, chartSpan, formatting.bandAlignment);
}

function getRect(
  node: LayoutNode,
  viewWidth: number,
  viewHeight: number,
  orientation: Orientation,
  depthOffset: number,
): { x: number; y: number; w: number; h: number } {
  const pos = node.target ?? node.current ?? node;
  const horiz = isHorizontalOrientation(orientation);

  if (horiz) {
    const depthStart = orientation === 'rl' ? viewWidth - pos.y1 : pos.y0;
    const depthOffsetSigned = orientation === 'rl' ? -depthOffset : depthOffset;
    return {
      x: depthStart + depthOffsetSigned,
      y: pos.x0,
      w: pos.y1 - pos.y0,
      h: pos.x1 - pos.x0,
    };
  }

  const baseY = orientation === 'bu' ? viewHeight - pos.y1 : pos.y0;
  const depthOffsetSigned = orientation === 'bu' ? -depthOffset : depthOffset;
  return {
    x: pos.x0,
    y: baseY + depthOffsetSigned,
    w: pos.x1 - pos.x0,
    h: pos.y1 - pos.y0,
  };
}

function collapseHiddenRootBand(root: LayoutNode) {
  const hiddenDepth = root.y1 - root.y0;
  if (hiddenDepth <= 0) return;

  let maxDepthEnd = hiddenDepth;
  root.each((node) => {
    if (node.y1 > maxDepthEnd) maxDepthEnd = node.y1;
  });

  const visibleSpan = maxDepthEnd - hiddenDepth;
  if (visibleSpan <= 0) return;

  const scale = maxDepthEnd / visibleSpan;
  root.each((node) => {
    const layoutNode = node as LayoutNode;
    layoutNode.y0 = (layoutNode.y0 - hiddenDepth) * scale;
    layoutNode.y1 = (layoutNode.y1 - hiddenDepth) * scale;
  });
}

function resetZoomTargets(root: LayoutNode) {
  root.each((node) => {
    const layoutNode = node as LayoutNode;
    layoutNode.target = {
      x0: layoutNode.x0,
      x1: layoutNode.x1,
      y0: layoutNode.y0,
      y1: layoutNode.y1,
    };
    layoutNode.current = layoutNode.target;
  });
}

export function IcicleChartView({
  data,
  orientation,
  showLabels,
  formatting,
  resolvedColorMode,
  sequentialScheme,
  colorColumnName,
  valueColumnName,
  formatValue,
  formatColorValue,
  maxLevels,
  onNodeFocus,
  onReset,
  onZoomRef,
}: IcicleChartViewProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const drilledPathRef = useRef<string[]>([]);
  const rootRef = useRef<LayoutNode | null>(null);
  const fullDataRef = useRef(data);
  const hideRootBandRef = useRef(true);
  const depthLevelCountRef = useRef(1);
  const runtimeRef = useRef<ChartRuntime | null>(null);
  const onNodeFocusRef = useRef(onNodeFocus);
  const onResetRef = useRef(onReset);
  const maxLevelsRef = useRef(maxLevels);
  const resolvedColorModeRef = useRef(resolvedColorMode);
  const sequentialSchemeRef = useRef(sequentialScheme);

  const colorGetterRef = useRef<(node: HierarchyNode) => string>(() => '#6b8cae');
  const formattingRef = useRef(formatting);
  const formatValueRef = useRef(formatValue);
  const formatColorValueRef = useRef(formatColorValue);
  const valueColumnNameRef = useRef(valueColumnName);
  const colorColumnNameRef = useRef(colorColumnName);
  onNodeFocusRef.current = onNodeFocus;
  onResetRef.current = onReset;
  maxLevelsRef.current = maxLevels;
  fullDataRef.current = data;
  resolvedColorModeRef.current = resolvedColorMode;
  sequentialSchemeRef.current = sequentialScheme;
  formattingRef.current = formatting;
  formatValueRef.current = formatValue;
  formatColorValueRef.current = formatColorValue;
  valueColumnNameRef.current = valueColumnName;
  colorColumnNameRef.current = colorColumnName;

  useEffect(() => {
    if (!onZoomRef) return;
    onZoomRef.current = {
      zoomReset: () => runtimeRef.current?.zoomReset(),
      zoomToPath: (pathValues) => runtimeRef.current?.zoomToPath(pathValues),
    };
    return () => {
      onZoomRef.current = null;
    };
  }, [onZoomRef]);

  useEffect(() => {
    if (!containerRef.current || !svgRef.current) return;

    const width = containerRef.current.clientWidth;
    const height = containerRef.current.clientHeight;
    if (width <= 0 || height <= 0) return;

    const svg = d3.select(svgRef.current);
    svg.attr('width', width).attr('height', height);

    function getDimensions() {
      return {
        width: containerRef.current?.clientWidth ?? width,
        height: containerRef.current?.clientHeight ?? height,
      };
    }

    function buildLayoutHierarchy(): LayoutNode {
      const visibleLevels = parseVisibleLevelCount(maxLevelsRef.current);
      const { viewRoot, hideRootBand } = buildViewHierarchy(
        fullDataRef.current,
        drilledPathRef.current,
        visibleLevels,
      );
      hideRootBandRef.current = hideRootBand;
      colorGetterRef.current = buildColorGetter(
        viewRoot,
        resolvedColorModeRef.current,
        sequentialSchemeRef.current,
      );

      const { width: viewWidth, height: viewHeight } = getDimensions();
      if (viewWidth <= 0 || viewHeight <= 0) {
        return rootRef.current ?? (d3.hierarchy(viewRoot) as LayoutNode);
      }

      svg.attr('width', viewWidth).attr('height', viewHeight);

      const hierarchyRoot = d3
        .hierarchy(viewRoot)
        .sum((d) => (d.children?.length ? 0 : d.value ?? 0))
        .sort((a, b) => (b.value ?? 0) - (a.value ?? 0)) as LayoutNode;

      const totalDepthLevels = hierarchyRoot.height + 1;
      depthLevelCountRef.current = totalDepthLevels;
      partitionLayout(
        hierarchyRoot,
        viewWidth,
        viewHeight,
        orientation,
        formattingRef.current,
        totalDepthLevels,
      );
      if (hideRootBand) {
        collapseHiddenRootBand(hierarchyRoot);
      }
      resetZoomTargets(hierarchyRoot);
      rootRef.current = hierarchyRoot;
      return hierarchyRoot;
    }

    function render() {
      const root = rootRef.current;
      if (!root) return;

      const fmt = formattingRef.current;
      const getColor = colorGetterRef.current;
      const { width: viewWidth, height: viewHeight } = getDimensions();
      const depthOffset = getDepthOffset(
        viewWidth,
        viewHeight,
        orientation,
        fmt,
        depthLevelCountRef.current,
      );
      const minDepth = hideRootBandRef.current ? 1 : 0;
      const nodes = root.descendants().filter((node) => node.depth >= minDepth);

      const cell = svg
        .selectAll<SVGGElement, LayoutNode>('g.node')
        .data(nodes, (node) => node.data.pathValues.join('/') || node.data.name);

      cell.exit().remove();

      const cellEnter = cell
        .enter()
        .append('g')
        .attr('class', 'node')
        .style('cursor', (node) =>
          canDrillInto(fullDataRef.current, node.data.pathValues) ? 'pointer' : 'default',
        );

      cellEnter.append('rect');
      cellEnter.append('title');
      cellEnter.append('text').attr('pointer-events', 'none').attr('dy', '0.35em');

      const cellMerge = cellEnter.merge(cell);

      cellMerge
        .select('rect')
        .on('click', (event, node) => {
          event.stopPropagation();
          const path = node.data.pathValues;
          if (canDrillInto(fullDataRef.current, path)) {
            drilledPathRef.current = path;
            buildLayoutHierarchy();
            render();
          }
          queueMicrotask(() => onNodeFocusRef.current(path));
        })
        .attr('fill', (node) => getColor(node.data))
        .attr('fill-opacity', fmt.fillOpacity)
        .attr('stroke', '#ffffff')
        .attr('stroke-width', fmt.strokeWidth)
        .attr('x', (node) => getRect(node, viewWidth, viewHeight, orientation, depthOffset).x)
        .attr('y', (node) => getRect(node, viewWidth, viewHeight, orientation, depthOffset).y)
        .attr('width', (node) =>
          Math.max(0, getRect(node, viewWidth, viewHeight, orientation, depthOffset).w),
        )
        .attr('height', (node) =>
          Math.max(0, getRect(node, viewWidth, viewHeight, orientation, depthOffset).h),
        );

      cellMerge.style('cursor', (node) =>
        canDrillInto(fullDataRef.current, node.data.pathValues) ? 'pointer' : 'default',
      );

      cellMerge.select('title').text((node) => {
        const path = node.data.pathValues.join(' → ');
        const valueLabel = valueColumnNameRef.current ?? 'Value';
        const valueLine = `${valueLabel}: ${formatValueRef.current(node.value ?? 0)}`;
        const colorLine = colorTooltipLine(
          node.data,
          colorColumnNameRef.current,
          formatColorValueRef.current,
        );
        return `${path}\n${valueLine}${colorLine ? `\n${colorLine}` : ''}`;
      });

      cellMerge.select('text').each(function (node) {
        const textEl = d3.select(this);
        textEl.selectAll('tspan').remove();

        if (!showLabels) {
          textEl.attr('display', 'none');
          return;
        }

        const rect = getRect(node, viewWidth, viewHeight, orientation, depthOffset);
        if (rect.w < fmt.labelMinWidth || rect.h <= 14) {
          textEl.attr('display', 'none');
          return;
        }

        const wrapped = wrapLabelText(node.data.name, rect.w, rect.h);
        if (!wrapped) {
          textEl.attr('display', 'none');
          return;
        }

        const { lines, fontSize, lineHeight } = wrapped;
        const blockHeight = lines.length * lineHeight;
        const { x, y, textAnchor } = getLabelPosition(rect, fmt.labelAlignment, blockHeight, fontSize);
        const textColor = getContrastTextColor(getColor(node.data), fmt.fillOpacity);

        textEl
          .attr('display', null)
          .attr('font-size', fontSize)
          .attr('fill', textColor)
          .attr('text-anchor', textAnchor)
          .attr('x', x)
          .attr('y', y);

        lines.forEach((line, index) => {
          textEl
            .append('tspan')
            .attr('x', x)
            .attr('dy', index === 0 ? 0 : lineHeight)
            .text(line);
        });
      });
    }

    function zoomReset() {
      drilledPathRef.current = [];
      buildLayoutHierarchy();
      render();
    }

    function zoomToPath(pathValues: string[]) {
      drilledPathRef.current = pathValues;
      buildLayoutHierarchy();
      render();
    }

    function relayout() {
      if (!containerRef.current) return;
      buildLayoutHierarchy();
    }

    runtimeRef.current = { width, height, render, relayout, zoomReset, zoomToPath };

    if (onZoomRef) {
      onZoomRef.current = {
        zoomReset: () => runtimeRef.current?.zoomReset(),
        zoomToPath: (pathValues) => runtimeRef.current?.zoomToPath(pathValues),
      };
    }

    buildLayoutHierarchy();
    render();

    const observer = new ResizeObserver(() => {
      relayout();
      runtimeRef.current = {
        width: containerRef.current?.clientWidth ?? width,
        height: containerRef.current?.clientHeight ?? height,
        render,
        relayout,
        zoomReset,
        zoomToPath,
      };
      render();
    });

    observer.observe(containerRef.current);

    const svgNode = svgRef.current;
    svg.on('click', (event) => {
      if (event.target !== svgNode) return;
      zoomReset();
      onResetRef.current();
    });

    return () => {
      observer.disconnect();
      svg.on('click', null);
      runtimeRef.current = null;
    };
  }, [data, orientation, showLabels, colorColumnName, maxLevels, resolvedColorMode, sequentialScheme]);

  useEffect(() => {
    runtimeRef.current?.relayout();
    runtimeRef.current?.render();
  }, [formatting, showLabels, formatValue, formatColorValue, valueColumnName, colorColumnName]);

  return (
    <div ref={containerRef} className="icicle-chart">
      <svg ref={svgRef} className="icicle-chart__svg" />
    </div>
  );
}
