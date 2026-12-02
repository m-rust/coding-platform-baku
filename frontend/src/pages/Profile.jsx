import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../services/api.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import { DIFFICULTY, difficultyOf, languageLabel, percent, timeAgo, verdictLabel, verdictTone } from '../lib/judge.js';

const TABS = ['Solved', 'Submissions', 'Created'];

const BarRow = ({ label, value, max, barClass, labelClass = 'text-ink' }) => (
  <div className="grid grid-cols-[5.5rem_1fr_2.5rem] items-center gap-3">
    <span className={`text-sm font-medium ${labelClass}`}>{label}</span>
    <span className="h-2 rounded-full bg-sunken overflow-hidden">
      <span
        className={`block h-full rounded-full ${barClass}`}
        style={{ width: `${max ? Math.max((value / max) * 100, value ? 4 : 0) : 0}%` }}
      />
    </span>
    <span className="text-sm text-graphite tabular-nums text-right">{value}</span>
  </div>
);

const Profile = () => {
  const [activeTab, setActiveTab] = useState('Solved');
  const [solved, setSolved] = useState([]);
  const [submissions, setSubmissions] = useState([]);
  const [stats, setStats] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchStats = async () => {
      setIsLoading(true);
      setError('');
      try {
        const [statsRes, progressRes, submissionsRes] = await Promise.all([
          api.get('/users/me/stats'),
          api.get('/users/me/progress', { params: { status: 'solved' } }),
          api.get('/submissions', { params: { limit: 50 } }),
        ]);
        setStats(statsRes.data);
        setSolved(
          [...progressRes.data.progress].sort(
            (a, b) => new Date(b.solvedAt ?? b.lastAttemptedAt) - new Date(a.solvedAt ?? a.lastAttemptedAt)
          )
        );
        setSubmissions(submissionsRes.data.submissions);
      } catch (err) {
        const message =
          err.response?.data?.error ||
          err.message ||
          'Failed to load stats';
        setError(message);
      } finally {
        setIsLoading(false);
      }
    };

    fetchStats();
  }, []);

  if (isLoading) return <LoadingSpinner label="Loading profile" />;

  if (error) {
    return (
      <div className="panel px-5 py-8 text-center text-sm text-bad">
        Couldn&apos;t load your profile: {error}
      </div>
    );
  }

  if (!stats) {
    return null;
  }

  const { user, statistics, problemsByDifficulty = {}, languageStats = {}, createdProblems = [] } = stats;

  const rows = {
    Solved: solved.map((p) => ({
      key: p.problemId,
      problemId: p.problemId,
      title: p.problemTitle,
      when: p.solvedAt ?? p.lastAttemptedAt,
    })),
    Submissions: submissions.map((s) => ({
      key: s.id,
      problemId: s.problemId,
      title: s.problemTitle,
      when: s.submittedAt,
      extra: (
        <>
          <span className="hidden sm:inline text-xs text-graphite">{languageLabel(s.language)}</span>
          <span className={`text-sm font-medium ${verdictTone(s.status)}`}>{verdictLabel(s.status)}</span>
        </>
      ),
    })),
    Created: createdProblems.map((p) => {
      const d = difficultyOf(p.difficulty);
      return {
        key: p.id,
        problemId: p.id,
        title: p.title,
        when: p.createdAt,
        extra: <span className={`text-sm font-medium ${d.text}`}>{d.label}</span>,
      };
    }),
  };
  const counts = { Solved: solved.length, Submissions: submissions.length, Created: createdProblems.length };
  const list = rows[activeTab];

  const difficultyMax = Math.max(...Object.keys(DIFFICULTY).map((k) => problemsByDifficulty[k] ?? 0), 1);
  const languageEntries = Object.entries(languageStats);
  const languageMax = Math.max(...languageEntries.map(([, n]) => n), 1);

  const initial = (user.name || user.email || '?').trim().charAt(0).toUpperCase();

  const summary = [
    { label: 'Problems solved', value: statistics.problemsSolved },
    { label: 'Submissions', value: statistics.totalSubmissions },
    { label: 'Acceptance rate', value: percent(statistics.acceptanceRate) },
  ];

  const emptyCopy = {
    Solved: 'Problems you get accepted on will show up here.',
    Submissions: 'Every solution you submit is recorded here with its verdict.',
    Created: 'Problems you write will be listed here.',
  };

  return (
    <div className="space-y-8">
      <header className="flex items-center gap-4">
        <span className="h-14 w-14 rounded-full bg-ink text-paper grid place-items-center text-xl font-bold shrink-0">
          {initial}
        </span>
        <div className="min-w-0">
          <h1 className="text-[26px] leading-tight font-bold tracking-tight text-ink truncate">
            {user.name || user.email}
          </h1>
          <p className="text-sm text-graphite truncate">{user.email}</p>
        </div>
      </header>

      <section className="panel grid grid-cols-3 divide-x divide-rule">
        {summary.map((s) => (
          <div key={s.label} className="px-4 sm:px-6 py-5">
            <div className="text-[26px] font-bold tracking-tight text-ink tabular-nums">{s.value}</div>
            <div className="mt-0.5 text-sm text-graphite">{s.label}</div>
          </div>
        ))}
      </section>

      <section className="grid gap-4 md:grid-cols-2">
        <div className="panel p-5">
          <h2 className="text-[15px] font-semibold text-ink mb-4">Solved by difficulty</h2>
          <div className="space-y-3">
            {Object.entries(DIFFICULTY).map(([key, d]) => (
              <BarRow
                key={key}
                label={d.label}
                labelClass={d.text}
                value={problemsByDifficulty[key] ?? 0}
                max={difficultyMax}
                barClass={d.dot}
              />
            ))}
          </div>
        </div>
        <div className="panel p-5">
          <h2 className="text-[15px] font-semibold text-ink mb-4">Submissions by language</h2>
          {languageEntries.length === 0 ? (
            <p className="text-sm text-graphite">No submissions yet.</p>
          ) : (
            <div className="space-y-3">
              {languageEntries.map(([lang, n]) => (
                <BarRow key={lang} label={languageLabel(lang)} value={n} max={languageMax} barClass="bg-accent" />
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="panel overflow-hidden">
        <div className="flex gap-6 px-5 border-b border-rule" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab}
              type="button"
              role="tab"
              aria-selected={activeTab === tab}
              onClick={() => setActiveTab(tab)}
              className={`relative h-12 text-sm font-medium transition-colors ${
                activeTab === tab
                  ? 'text-ink after:absolute after:inset-x-0 after:bottom-[-1px] after:h-0.5 after:bg-accent'
                  : 'text-graphite hover:text-ink'
              }`}
            >
              {tab}
              <span className="ml-1.5 text-faint tabular-nums">{counts[tab]}</span>
            </button>
          ))}
        </div>

        {list.length === 0 ? (
          <div className="px-5 py-10 text-center">
            <p className="text-sm text-graphite">{emptyCopy[activeTab]}</p>
            <Link to={activeTab === 'Created' ? '/problems/new' : '/problems'} className="btn btn-secondary mt-4">
              {activeTab === 'Created' ? 'Write a problem' : 'Browse problems'}
            </Link>
          </div>
        ) : (
          <ul className="divide-y divide-rule">
            {list.map((row) => (
              <li key={row.key}>
                <Link
                  to={`/problems/${row.problemId}`}
                  className="flex items-center justify-between gap-4 px-5 py-3 hover:bg-sunken/70 transition-colors"
                >
                  <span className="text-[15px] text-ink truncate">{row.title}</span>
                  <span className="flex shrink-0 items-center gap-4">
                    {row.extra}
                    <span className="w-24 text-right text-sm text-faint">{timeAgo(row.when)}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
};

export default Profile;
