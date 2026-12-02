import { Link } from 'react-router-dom';
import { Check } from 'lucide-react';
import { difficultyOf, percent } from '../../lib/judge.js';

// Column layout shared with the header row in Problems.jsx.
// Order: status, #, title, difficulty, acceptance, submissions.
// The number columns end flush with the table's right edge. Submissions (lg+)
// and # (sm+) are hidden on smaller screens; hidden cells take no grid track,
// so each breakpoint lists only the columns it shows.
export const ROW_GRID =
  'grid items-center gap-x-4 sm:gap-x-6 ' +
  'grid-cols-[1.25rem_1fr_5.5rem] ' +
  'sm:grid-cols-[1.25rem_2.25rem_1fr_5.5rem_6rem] ' +
  'lg:grid-cols-[1.25rem_2.25rem_1fr_5.5rem_6rem_6.5rem]';

const StatusMark = ({ status }) => {
  if (status === 'solved') {
    return (
      <span className="h-5 w-5 rounded-full bg-ok/15 text-ok grid place-items-center" title="Solved">
        <Check size={13} strokeWidth={3} />
      </span>
    );
  }
  if (status && status !== 'not_attempted') {
    return (
      <span
        className="h-5 w-5 rounded-full border-2 border-warn/70 block"
        title="Attempted, not solved yet"
      />
    );
  }
  return <span className="sr-only">Not attempted</span>;
};

const ProblemRow = ({ problem }) => {
  const diff = difficultyOf(problem.difficulty);
  const tags = problem.tags || [];

  return (
    <Link
      to={`/problems/${problem.id}`}
      className={`${ROW_GRID} px-4 sm:px-5 py-3 border-t border-rule first:border-t-0 hover:bg-sunken/70 transition-colors group`}
    >
      <span className="flex items-center">
        <StatusMark status={problem.myStatus} />
      </span>

      <span className="hidden sm:block text-sm text-faint tabular-nums">{problem.id}</span>

      <span className="min-w-0">
        <span className="block text-[15px] font-medium text-ink truncate group-hover:text-accent">
          {problem.title}
        </span>
        {tags.length > 0 && (
          <span className="mt-1 flex flex-wrap gap-1.5">
            {tags.slice(0, 4).map((tag) => (
              <span key={tag} className="text-xs text-graphite">
                {tag}
              </span>
            ))}
            {tags.length > 4 && <span className="text-xs text-faint">+{tags.length - 4}</span>}
          </span>
        )}
      </span>

      <span className={`flex items-center gap-1.5 text-sm font-medium ${diff.text}`}>
        <span className={`h-1.5 w-1.5 rounded-full ${diff.dot}`} />
        {diff.label}
      </span>

      <span className="hidden sm:block text-sm text-graphite tabular-nums text-right">
        {percent(problem.acceptanceRate)}
      </span>

      <span className="hidden lg:block text-sm text-graphite tabular-nums text-right">
        {problem.totalSubmissions ?? 0}
      </span>
    </Link>
  );
};

export default ProblemRow;