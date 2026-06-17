import type { DataLoadStatus } from '../hooks/useIcicleData';

interface DataStatusBannerProps {
  status: DataLoadStatus;
}

export function DataStatusBanner({ status }: DataStatusBannerProps) {
  if (status.isSampled) {
    return (
      <div className="data-status data-status--warning">
        Showing {status.rowCount.toLocaleString()} rows from the source. Sigma limits plugins to
        25,000 rows per transfer — use a pre-aggregated table grouped through your deepest hierarchy
        level for accurate totals.
      </div>
    );
  }

  if (status.skippedRollups > 0) {
    return (
      <div className="data-status data-status--info">
        Ignored {status.skippedRollups.toLocaleString()} subtotal rows (rows with a blank deepest
        hierarchy level) to prevent double-counting.
      </div>
    );
  }

  return null;
}
