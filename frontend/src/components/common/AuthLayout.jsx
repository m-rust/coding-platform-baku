import { useEffect, useState } from 'react';
import api from '../../services/api.js';

// Shared frame for the log-in and sign-up pages: what Baku does on the left,
// the form on the right. The left side shows a judge run filling in test by
// test, cycling through a handful of real problems from the database.

const SAMPLE_SIZE = 6;
// How long each problem stays on screen after "Accepted" appears, before it
// starts clearing out. A full cycle is the fill-in (1–2 s) + HOLD_MS + the
// exit (under 1 s). Raise this to slow the cycle down.
const HOLD_MS = 7000;
// Exit: tests clear right to left, one every EXIT_STAGGER_MS.
const EXIT_STAGGER_MS = 70;
const EXIT_CELL_MS = 240;
const MIN_TESTS = 4;
const MAX_TESTS = 10;

// Used until the API answers, and if it fails or has no problems yet.
const FALLBACK = [{ title: 'Longest balanced substring', tests: 9 }];
const FALLBACK_LANGUAGES = ['Python', 'C++'];

// A stable, believable runtime per problem so the same problem always shows
// the same number instead of a new random one each cycle.
const runtimeFor = (title, language) => {
  let h = 0;
  for (const c of title + language) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const base = language === 'Python' ? 60 : 8;
  return base + (h % 90);
};

const prefersReducedMotion = () =>
  typeof window !== 'undefined' &&
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const JudgeDemo = () => {
  const [problems, setProblems] = useState(FALLBACK);
  const [languages, setLanguages] = useState(FALLBACK_LANGUAGES);
  const [step, setStep] = useState(0);
  const [paused, setPaused] = useState(false);
  // True while the current problem is animating out.
  const [leaving, setLeaving] = useState(false);

  // One small request for a few problems, plus the language list.
  useEffect(() => {
    let ignore = false;
    api
      .get('/problems', { params: { limit: SAMPLE_SIZE } })
      .then((res) => {
        const list = (res.data.problems || [])
          .filter((p) => p.title)
          .map((p) => ({
            title: p.title,
            tests: Math.min(MAX_TESTS, Math.max(MIN_TESTS, p.testCaseCount || MIN_TESTS)),
          }));
        if (!ignore && list.length) setProblems(list);
      })
      .catch(() => {});
    api
      .get('/languages')
      .then((res) => {
        const labels = (res.data.languages || []).map((l) => l.label).filter(Boolean);
        if (!ignore && labels.length) setLanguages(labels);
      })
      .catch(() => {});
    return () => { ignore = true; };
  }, []);

  const problem = problems[step % problems.length];
  const language = languages[step % languages.length];
  const cellDelay = Math.min(180, 1600 / problem.tests);
  const verdictDelay = 250 + problem.tests * cellDelay + 150;
  const lastCellExit = 100 + (problem.tests - 1) * EXIT_STAGGER_MS;
  const titleExitDelay = lastCellExit;
  const exitMs = lastCellExit + EXIT_CELL_MS + 80;

  // Hold the problem, play the exit, then move to the next one. Stops while
  // hovered, and never starts for people who asked for reduced motion.
  useEffect(() => {
    if (paused || problems.length < 2 || prefersReducedMotion()) return;
    const holdUntil = verdictDelay + HOLD_MS;
    const toLeave = setTimeout(() => setLeaving(true), holdUntil);
    const toNext = setTimeout(() => {
      setStep((s) => s + 1);
      setLeaving(false);
    }, holdUntil + exitMs);
    return () => {
      clearTimeout(toLeave);
      clearTimeout(toNext);
    };
  }, [step, paused, problems.length, verdictDelay, exitMs]);

  return (
    <div
      className="panel p-5 max-w-sm shadow-[0_1px_0_var(--rule),0_12px_32px_-16px_rgb(22_27_38/0.25)]"
      onMouseEnter={() => {
        setPaused(true);
        setLeaving(false);
      }}
      onMouseLeave={() => setPaused(false)}
      aria-hidden="true"
    >
      {/* Keyed on the step so every swap remounts and replays the animations. */}
      {/* Exit order: the verdict fades, then the tests clear from the last one
          back to the first, then the title and language go. */}
      <div key={step} className={leaving ? 'is-leaving' : ''}>
        <div className="flex items-baseline justify-between gap-4">
          <span
            className="judge-swap min-w-0 truncate text-sm font-semibold text-ink"
            style={{ animationDelay: leaving ? `${titleExitDelay}ms` : '0ms' }}
          >
            {problem.title}
          </span>
          <span
            className="judge-swap shrink-0 text-xs text-graphite"
            style={{ animationDelay: leaving ? `${titleExitDelay}ms` : '60ms' }}
          >
            {language}
          </span>
        </div>
        {/* Always 10 columns so the card keeps one row and the same height
            whatever the test count. */}
        <div className="mt-4 grid grid-cols-10 gap-1.5">
          {Array.from({ length: problem.tests }, (_, i) => (
            <span
              key={i}
              className="judge-cell aspect-square rounded-[5px] grid place-items-center text-[11px] font-semibold tabular-nums"
              style={{
                animationDelay: leaving
                  ? `${100 + (problem.tests - 1 - i) * EXIT_STAGGER_MS}ms`
                  : `${250 + i * cellDelay}ms`,
              }}
            >
              {i + 1}
            </span>
          ))}
        </div>
        <div className="mt-4 flex items-baseline justify-between gap-4">
          <span
            className="judge-verdict text-xl font-bold tracking-tight text-ok"
            style={{ animationDelay: leaving ? '0ms' : `${verdictDelay}ms` }}
          >
            Accepted
          </span>
          <span
            className="judge-verdict text-sm text-graphite tabular-nums"
            style={{ animationDelay: leaving ? '0ms' : `${verdictDelay}ms` }}
          >
            {problem.tests} of {problem.tests} tests, {runtimeFor(problem.title, language)} ms
          </span>
        </div>
      </div>
      <style>{`
        .judge-swap { animation: judge-swap 360ms cubic-bezier(.2,.7,.2,1) both; }
        @keyframes judge-swap { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: none; } }
        .judge-cell {
          background: var(--sunken);
          color: var(--faint);
          animation: judge-pass 260ms ease-out both;
        }
        @keyframes judge-pass {
          from { background: var(--sunken); color: var(--faint); transform: scale(.9); }
          to { background: color-mix(in oklab, var(--ok) 16%, transparent); color: var(--ok); transform: scale(1); }
        }
        .judge-verdict { animation: judge-in 320ms ease-out both; }
        @keyframes judge-in { from { opacity: 0; transform: translateY(4px); } to { opacity: 1; transform: none; } }

        .is-leaving .judge-verdict { animation: judge-fade-out 200ms ease-in both; }
        .is-leaving .judge-swap { animation: judge-fade-out 240ms ease-in both; }
        @keyframes judge-fade-out { from { opacity: 1; transform: none; } to { opacity: 0; transform: translateY(-4px); } }
        .is-leaving .judge-cell { animation: judge-clear ${EXIT_CELL_MS}ms ease-in both; }
        @keyframes judge-clear {
          from {
            background: color-mix(in oklab, var(--ok) 16%, transparent);
            color: var(--ok);
            opacity: 1;
            transform: none;
          }
          to {
            background: var(--sunken);
            color: var(--faint);
            opacity: 0;
            transform: translateX(-10px) scale(.8);
          }
        }
      `}</style>
    </div>
  );
};

const AuthLayout = ({ children }) => (
  <div className="grid gap-12 lg:gap-20 lg:grid-cols-[1.1fr_1fr] lg:items-center py-4 lg:py-14">
    {/* Pinned to the top of the row. The sign-up form is taller than the
        log-in form, so the row height changes between the two pages; if this
        column were centred like the form, it would shift down a few pixels
        on sign-up. */}
    <div className="space-y-6 max-w-xl lg:self-start">
      <h1 className="text-[34px] sm:text-[44px] leading-[1.05] font-extrabold tracking-[-0.025em] text-ink">
        Write a solution.
        <br />
        Get a verdict in seconds.
      </h1>
      <p className="text-[17px] leading-relaxed text-graphite max-w-[34rem]">
        Baku runs your Python or C++ against every test in an isolated sandbox and shows you
        which test failed and where your output went wrong. Add your own problems too, from
        scratch or from a screenshot.
      </p>
      <JudgeDemo />
    </div>

    <div className="w-full max-w-sm lg:justify-self-end">{children}</div>
  </div>
);

export default AuthLayout;