export interface HierarchyNode {
  name: string;
  value?: number;
  children?: HierarchyNode[];
  pathValues: string[];
  colorValue?: number | string;
  _meta?: {
    skippedRollups?: number;
    uniquePaths?: number;
  };
}

export type Orientation = 'lr' | 'rl' | 'td' | 'bu';

export type SortBy = 'value-desc' | 'value-asc' | 'name' | 'data-order';

export type ColorScaleMode = 'auto' | 'categorical' | 'continuous';

export type SequentialScheme = 'blues' | 'oranges' | 'reds' | 'greens' | 'purples' | 'viridis';

export type BandHeightMode = 'auto' | 'fixed';

export type BandAlignment = 'start' | 'center' | 'end';

export type LabelAlignment =
  | 'top-left'
  | 'top-center'
  | 'top-right'
  | 'middle-left'
  | 'middle-center'
  | 'middle-right'
  | 'bottom-left'
  | 'bottom-center'
  | 'bottom-right';

export interface ChartFormatting {
  bandHeightMode: BandHeightMode;
  bandHeight: number;
  bandAlignment: BandAlignment;
  cellPadding: number;
  strokeWidth: number;
  fillOpacity: number;
  labelMinWidth: number;
  labelAlignment: LabelAlignment;
  colorScaleMode: ColorScaleMode;
  sequentialScheme: SequentialScheme;
}

export interface IciclePluginConfig {
  source?: string;
  hierarchy?: string[];
  value?: string;
  colorBy?: string;
  colorScaleMode?: ColorScaleMode;
  sequentialScheme?: SequentialScheme;
  maxLevels?: string;
  orientation?: Orientation;
  sortBy?: SortBy;
  showLabels?: boolean;
  bandHeightMode?: BandHeightMode;
  bandHeight?: string;
  bandAlignment?: BandAlignment;
  cellPadding?: string;
  strokeWidth?: string;
  fillOpacity?: string;
  labelMinWidth?: string;
  labelAlignment?: LabelAlignment;
  valueFormat?: string;
  colorFormat?: string;
  filterLevel1?: string;
  filterLevel2?: string;
  filterLevel3?: string;
  filterLevel4?: string;
  filterLevel5?: string;
  filterLevel6?: string;
  filterLevel7?: string;
  filterLevel8?: string;
  clearFilterControlLinks?: boolean;
  selectedPath?: string;
  onCellSelect?: string;
  resetDrill?: string;
}

export const MAX_HIERARCHY_LEVELS = 8;

export const FILTER_LEVEL_KEYS = [
  'filterLevel1',
  'filterLevel2',
  'filterLevel3',
  'filterLevel4',
  'filterLevel5',
  'filterLevel6',
  'filterLevel7',
  'filterLevel8',
] as const satisfies readonly (keyof IciclePluginConfig)[];

export const DEFAULT_FORMATTING: ChartFormatting = {
  bandHeightMode: 'auto',
  bandHeight: 40,
  bandAlignment: 'start',
  cellPadding: 0,
  strokeWidth: 0.5,
  fillOpacity: 0.85,
  labelMinWidth: 36,
  labelAlignment: 'middle-left',
  colorScaleMode: 'auto',
  sequentialScheme: 'blues',
};
