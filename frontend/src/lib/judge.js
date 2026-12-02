// Display helpers shared by the problem list, problem page and profile.

export const DIFFICULTY = {
  easy: { label: 'Easy', text: 'text-ok', dot: 'bg-ok' },
  medium: { label: 'Medium', text: 'text-warn', dot: 'bg-warn' },
  hard: { label: 'Hard', text: 'text-bad', dot: 'bg-bad' },
};

export const difficultyOf = (value) =>
  DIFFICULTY[String(value || 'easy').toLowerCase()] || DIFFICULTY.easy;

const VERDICT_LABELS = {
  accepted: 'Accepted',
  wrong_answer: 'Wrong answer',
  time_limit_exceeded: 'Time limit exceeded',
  memory_limit_exceeded: 'Memory limit exceeded',
  compilation_error: 'Compilation error',
  runtime_error: 'Runtime error',
  pending: 'Judging',
};

export const verdictLabel = (status) =>
  VERDICT_LABELS[status] ||
  String(status || '')
    .replace(/_/g, ' ')
    .replace(/^\w/, (c) => c.toUpperCase());

export const verdictTone = (status) => {
  if (status === 'accepted') return 'text-ok';
  if (status === 'pending') return 'text-graphite';
  if (status === 'time_limit_exceeded' || status === 'memory_limit_exceeded') return 'text-warn';
  return 'text-bad';
};

export const percent = (value) => {
  const n = Number(value ?? 0);
  return `${Number.isFinite(n) ? n.toFixed(1) : '0.0'}%`;
};

const LANGUAGE_LABELS = { python: 'Python', cpp: 'C++', javascript: 'JavaScript' };
export const languageLabel = (id) => LANGUAGE_LABELS[id] || id;

const rtf = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const UNITS = [['year', 31536000], ['month', 2592000], ['day', 86400], ['hour', 3600], ['minute', 60]];

export const timeAgo = (date) => {
  const secs = (new Date(date) - Date.now()) / 1000;
  const [unit, size] = UNITS.find(([, n]) => Math.abs(secs) >= n) || ['second', 1];
  return rtf.format(Math.round(secs / size), unit);
};
