import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Plus, Search, X } from 'lucide-react';
import api from '../services/api.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import ProblemRow, { ROW_GRID } from '../components/problems/ProblemRow.jsx';
import Pagination from '../components/problems/Pagination.jsx';

const DIFFICULTIES = [
  { value: '', label: 'All' },
  { value: 'easy', label: 'Easy' },
  { value: 'medium', label: 'Medium' },
  { value: 'hard', label: 'Hard' },
];

// Problems per page.
const LIMIT = 15;

// Columns the list can be sorted by. Must match SORT_FIELDS in the API.
const SORT_FIELDS = ['difficulty', 'acceptance'];

// Two stacked triangles. The one for the current direction is filled in;
// both stay faint when the column isn't the one being sorted.
const SortArrows = ({ dir }) => (
  <svg viewBox="0 0 8 13" className="h-[13px] w-2 shrink-0" aria-hidden="true">
    <path
      d="M4 0 8 5H0z"
      className={`transition-colors ${dir === 'asc' ? 'fill-accent' : 'fill-faint/45'}`}
    />
    <path
      d="M4 13 0 8h8z"
      className={`transition-colors ${dir === 'desc' ? 'fill-accent' : 'fill-faint/45'}`}
    />
  </svg>
);

const SortHeader = ({ label, field, sort, order, onSort }) => {
  const active = sort === field;
  const dir = active ? order : null;
  const next = active && order === 'asc' ? 'descending' : 'ascending';
  return (
    <button
      type="button"
      onClick={() => onSort(field)}
      title={`Sort by ${label.toLowerCase()}, ${next}`}
      className={`inline-flex items-center gap-1.5 -mx-1 px-1 h-7 rounded transition-colors hover:text-ink ${
        active ? 'text-ink' : ''
      }`}
    >
      {label}
      <SortArrows dir={dir} />
      {active && (
        <span className="sr-only">
          , sorted {order === 'asc' ? 'ascending' : 'descending'}
        </span>
      )}
    </button>
  );
};

const EMPTY_RESULT = {
  key: null,
  page: 1,
  problems: [],
  totalPages: 0,
  totalCount: 0,
  error: '',
};

const Problems = () => {
  // The page number lives in the URL (?page=3) so the back button and shared
  // links land on the same page.
  const [searchParams, setSearchParams] = useSearchParams();
  const page = Math.max(1, Number.parseInt(searchParams.get('page'), 10) || 1);
  // Sort lives in the URL too (?sort=difficulty&order=desc). No sort means
  // the API's default order, newest first.
  const sortParam = searchParams.get('sort');
  const sort = SORT_FIELDS.includes(sortParam) ? sortParam : '';
  const order = searchParams.get('order') === 'desc' ? 'desc' : 'asc';

  const [search, setSearch] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [difficulty, setDifficulty] = useState('');
  const [selectedTags, setSelectedTags] = useState([]);
  const [availableTags, setAvailableTags] = useState([]);
  const [retry, setRetry] = useState(0);

  const topRef = useRef(null);

  const setPage = (next, { replace = false } = {}) => {
    setSearchParams(
      (prev) => {
        const params = new URLSearchParams(prev);
        if (next <= 1) params.delete('page');
        else params.set('page', String(next));
        return params;
      },
      { replace }
    );
  };

  const goToPage = (next) => {
    setPage(next);
    topRef.current?.scrollIntoView({ block: 'start' });
  };

  // Query string for the API. Changing it triggers a fetch.
  const query = useMemo(() => {
    const params = new URLSearchParams();
    if (search.trim()) params.set('search', search.trim());
    if (difficulty) params.set('difficulty', difficulty);
    selectedTags.forEach((t) => params.append('tags', t));
    if (sort) {
      params.set('sort', sort);
      params.set('order', order);
    }
    params.set('page', String(page));
    params.set('limit', String(LIMIT));
    return params.toString();
  }, [search, difficulty, selectedTags, sort, order, page]);

  const requestKey = `${query}#${retry}`;

  // The last response we got, tagged with the request it answers. While a new
  // request is in flight the previous page stays on screen, dimmed.
  const [result, setResult] = useState(EMPTY_RESULT);
  const isLoading = result.key !== requestKey;

  useEffect(() => {
    const controller = new AbortController();
    api
      .get(`/problems?${query}`, { signal: controller.signal })
      .then((response) => {
        const pag = response.data.pagination || {};
        setResult({
          key: requestKey,
          page,
          problems: response.data.problems || [],
          totalPages: pag.totalPages ?? 1,
          totalCount: pag.totalCount ?? 0,
          error: '',
        });
      })
      .catch((err) => {
        if (controller.signal.aborted) return;
        setResult((prev) => ({
          ...prev,
          key: requestKey,
          error: err.response?.data?.error || err.message || 'Failed to load problems',
        }));
      });
    return () => controller.abort();
  }, [query, requestKey, page]);

  useEffect(() => {
    const loadTags = async () => {
      try {
        const res = await api.get('/problems/tags/list');
        setAvailableTags(res.data?.tags ?? []);
      } catch {
        setAvailableTags([]);
      }
    };
    loadTags();
  }, []);

  // Debounced search. A new search starts again from page 1.
  useEffect(() => {
    if (searchInput === search) return;
    const t = setTimeout(() => {
      setSearch(searchInput);
      setPage(1, { replace: true });
    }, 400);
    return () => clearTimeout(t);
    // setPage only wraps setSearchParams, which is stable.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchInput, search]);

  // First click on a column sorts it ascending (easy first, lowest acceptance
  // first); each further click on the same column flips the order. A new
  // sort starts again from page 1.
  const applySort = (field) => {
    const nextOrder = sort === field && order === 'asc' ? 'desc' : 'asc';
    setSearchParams((prev) => {
      const params = new URLSearchParams(prev);
      params.set('sort', field);
      params.set('order', nextOrder);
      params.delete('page');
      return params;
    });
  };

  const applyDifficulty = (value) => {
    setDifficulty(value);
    setPage(1, { replace: true });
  };

  const toggleTag = (tag) => {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
    setPage(1, { replace: true });
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    if (searchInput !== search) {
      setSearch(searchInput);
      setPage(1, { replace: true });
    }
  };

  const hasFilters = Boolean(search.trim() || difficulty || selectedTags.length);
  const clearFilters = () => {
    setSearchInput('');
    setSearch('');
    setDifficulty('');
    setSelectedTags([]);
    setPage(1, { replace: true });
  };

  const { problems, totalPages, totalCount, error } = result;
  const hasLoadedOnce = result.key !== null;
  const firstShown = ((result.page ?? page) - 1) * LIMIT + 1;
  const lastShown = firstShown + problems.length - 1;

  return (
    <div className="space-y-6">
      <header ref={topRef} className="flex flex-wrap items-end justify-between gap-4 scroll-mt-8">
        <div>
          <h1 className="text-[28px] leading-tight font-bold tracking-tight text-ink">Problems</h1>
          <p className="mt-1 text-sm text-graphite">
            {!hasLoadedOnce
              ? 'Loading the problem set'
              : `${totalCount} ${totalCount === 1 ? 'problem' : 'problems'}${
                  hasFilters ? ' match your filters' : ' in the set'
                }`}
          </p>
        </div>
        <Link to="/problems/new" className="btn btn-soft">
          <Plus size={16} strokeWidth={2.5} />
          New problem
        </Link>
      </header>

      <div className="space-y-3">
        <div className="flex flex-col md:flex-row gap-3">
          <form onSubmit={handleSearchSubmit} className="relative flex-1 min-w-0" role="search">
            <Search
              size={16}
              className="absolute left-3 top-1/2 -translate-y-1/2 text-faint pointer-events-none"
            />
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search titles and statements"
              aria-label="Search problems"
              className="field h-9 pl-9"
            />
          </form>

          <div
            className="inline-flex h-9 p-0.5 rounded-md bg-sunken border border-rule w-fit"
            role="radiogroup"
            aria-label="Difficulty"
          >
            {DIFFICULTIES.map((d) => (
              <button
                key={d.value || 'all'}
                type="button"
                role="radio"
                aria-checked={difficulty === d.value}
                onClick={() => applyDifficulty(d.value)}
                className={`px-3 rounded text-sm font-medium transition-colors ${
                  difficulty === d.value
                    ? 'bg-sheet text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]'
                    : 'text-graphite hover:text-ink'
                }`}
              >
                {d.label}
              </button>
            ))}
          </div>
        </div>

        {availableTags.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {availableTags.map((tag) => {
              const on = selectedTags.includes(tag);
              return (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={on}
                  onClick={() => toggleTag(tag)}
                  className={`h-7 px-2.5 rounded-full text-[13px] border transition-colors ${
                    on
                      ? 'bg-accent text-accent-ink border-accent'
                      : 'bg-sheet text-graphite border-rule hover:text-ink hover:border-faint'
                  }`}
                >
                  {tag}
                </button>
              );
            })}
            {hasFilters && (
              <button type="button" onClick={clearFilters} className="btn btn-ghost btn-sm ml-1">
                <X size={14} />
                Clear filters
              </button>
            )}
          </div>
        )}
      </div>

      {error && !isLoading ? (
        <div className="panel px-5 py-8 text-center">
          <p className="text-sm text-bad">Couldn&apos;t load problems: {error}</p>
          <button type="button" onClick={() => setRetry((n) => n + 1)} className="btn btn-secondary mt-4">
            Try again
          </button>
        </div>
      ) : !hasLoadedOnce ? (
        <LoadingSpinner label="Loading problems" />
      ) : problems.length === 0 && !isLoading ? (
        page > 1 && totalCount > 0 ? (
          <div className="panel px-5 py-12 text-center">
            <p className="text-[15px] font-medium text-ink">There&apos;s no page {page}</p>
            <p className="mt-1 text-sm text-graphite">
              The list has {totalPages} {totalPages === 1 ? 'page' : 'pages'}.
            </p>
            <button type="button" onClick={() => goToPage(1)} className="btn btn-secondary mt-5">
              Go to page 1
            </button>
          </div>
        ) : (
          <div className="panel px-5 py-12 text-center">
            <p className="text-[15px] font-medium text-ink">
              {hasFilters ? 'No problems match these filters' : 'No problems yet'}
            </p>
            <p className="mt-1 text-sm text-graphite">
              {hasFilters
                ? 'Loosen the search or clear a tag to see more.'
                : 'Write the first one: a statement and a few test cases are enough.'}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              {hasFilters && (
                <button type="button" onClick={clearFilters} className="btn btn-secondary">
                  Clear filters
                </button>
              )}
              <Link to="/problems/new" className="btn btn-soft">
                <Plus size={16} strokeWidth={2.5} />
                New problem
              </Link>
            </div>
          </div>
        )
      ) : (
        <div
          className={`panel overflow-hidden transition-opacity ${isLoading ? 'opacity-60' : ''}`}
          aria-busy={isLoading}
        >
          <div
            className={`${ROW_GRID} px-4 sm:px-5 h-10 bg-sunken/60 border-b border-rule text-[13px] font-medium text-graphite`}
          >
            <span><span className="sr-only">Status</span></span>
            <span className="hidden sm:block">#</span>
            <span>Title</span>
            <span>
              <SortHeader label="Difficulty" field="difficulty" sort={sort} order={order} onSort={applySort} />
            </span>
            <span className="hidden sm:flex justify-end">
              <SortHeader label="Acceptance" field="acceptance" sort={sort} order={order} onSort={applySort} />
            </span>
            <span className="hidden lg:block text-right">Submissions</span>
          </div>
          {problems.map((problem) => (
            <ProblemRow key={problem.id} problem={problem} />
          ))}
        </div>
      )}

      {problems.length > 0 && (
        <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3">
          <span className="text-sm text-graphite tabular-nums">
            {firstShown}–{lastShown} of {totalCount}
          </span>
          <Pagination page={page} totalPages={totalPages} onChange={goToPage} disabled={isLoading} />
        </div>
      )}
    </div>
  );
};

export default Problems;