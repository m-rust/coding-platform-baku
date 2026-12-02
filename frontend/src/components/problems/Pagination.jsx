import { ChevronLeft, ChevronRight } from 'lucide-react';

// Page numbers to show: always the first and last page, plus the current page
// and its neighbours, with null standing in for a gap ("…").
const pageList = (current, total) => {
  const wanted = new Set([1, total, current - 1, current, current + 1]);
  const pages = [...wanted].filter((p) => p >= 1 && p <= total).sort((a, b) => a - b);
  const out = [];
  pages.forEach((p, i) => {
    if (i > 0 && p - pages[i - 1] > 1) {
      // A gap of exactly one page is cheaper to show than an ellipsis.
      if (p - pages[i - 1] === 2) out.push(p - 1);
      else out.push(null);
    }
    out.push(p);
  });
  return out;
};

const Pagination = ({ page, totalPages, onChange, disabled }) => {
  if (totalPages <= 1) return null;

  const base =
    'h-9 min-w-9 px-2 inline-flex items-center justify-center rounded-md text-sm font-medium tabular-nums transition-colors';

  return (
    <nav className="flex items-center gap-1" aria-label="Problem pages">
      <button
        type="button"
        onClick={() => onChange(page - 1)}
        disabled={disabled || page <= 1}
        className={`${base} gap-1 pr-3 text-graphite hover:text-ink hover:bg-sunken disabled:opacity-40 disabled:hover:bg-transparent`}
        aria-label="Previous page"
      >
        <ChevronLeft size={16} />
        <span className="hidden sm:inline">Previous</span>
      </button>

      {pageList(page, totalPages).map((p, i) =>
        p === null ? (
          <span key={`gap-${i}`} className="w-6 text-center text-faint select-none" aria-hidden="true">
            …
          </span>
        ) : (
          <button
            key={p}
            type="button"
            onClick={() => onChange(p)}
            disabled={disabled}
            aria-current={p === page ? 'page' : undefined}
            aria-label={`Page ${p}`}
            className={`${base} ${
              p === page
                ? 'bg-ink text-paper'
                : 'text-graphite hover:text-ink hover:bg-sunken'
            }`}
          >
            {p}
          </button>
        )
      )}

      <button
        type="button"
        onClick={() => onChange(page + 1)}
        disabled={disabled || page >= totalPages}
        className={`${base} gap-1 pl-3 text-graphite hover:text-ink hover:bg-sunken disabled:opacity-40 disabled:hover:bg-transparent`}
        aria-label="Next page"
      >
        <span className="hidden sm:inline">Next</span>
        <ChevronRight size={16} />
      </button>
    </nav>
  );
};

export default Pagination;