interface BreadcrumbProps {
  labels: string[];
  pathValues: string[];
  onNavigate: (depth: number) => void;
}

export function Breadcrumbs({ labels, pathValues, onNavigate }: BreadcrumbProps) {
  if (pathValues.length === 0) return null;

  return (
    <nav className="breadcrumbs" aria-label="Hierarchy path">
      <button type="button" className="breadcrumbs__item" onClick={() => onNavigate(0)}>
        All
      </button>
      {pathValues.map((segment, index) => {
        const label = labels[index] ?? `Level ${index + 1}`;
        return (
          <span key={`${label}-${segment}-${index}`} className="breadcrumbs__segment">
            <span className="breadcrumbs__sep" aria-hidden="true">
              ›
            </span>
            <button
              type="button"
              className="breadcrumbs__item"
              onClick={() => onNavigate(index + 1)}
              title={label}
            >
              {segment}
            </button>
          </span>
        );
      })}
    </nav>
  );
}
