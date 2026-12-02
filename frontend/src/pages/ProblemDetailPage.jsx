import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import toast from 'react-hot-toast';
import { ArrowLeft, Copy, Pencil, Play, Plus, RotateCcw, Send, Trash2 } from 'lucide-react';
import TestResults from '../components/editor/TestResults.jsx';
import api from '../services/api.js';
import { useAuthStore } from '../store/authStore.js';
import { useThemeStore } from '../store/themeStore.js';
import LoadingSpinner from '../components/common/LoadingSpinner.jsx';
import { difficultyOf, languageLabel, percent, timeAgo, verdictLabel, verdictTone } from '../lib/judge.js';

const DIFFICULTIES = ['easy', 'medium', 'hard'];

const POLL_INTERVAL_MS = 500;
const POLL_TIMEOUT_MS = 120000;

const FALLBACK_LANGUAGES = [
  { id: 'python', label: 'Python' },
  { id: 'cpp', label: 'C++' },
];

const defaultStarterCode = {
  python: '# Write your solution here\n\n',
  javascript: 'const lines = require("fs").readFileSync(0, "utf8").split("\\n");\n\n',
  cpp: '#include <bits/stdc++.h>\nusing namespace std;\n\nint main() {\n    ios::sync_with_stdio(false);\n    cin.tie(nullptr);\n\n    \n    return 0;\n}\n',
};

const TABS = [
  { id: 'Description', label: 'Problem' },
  { id: 'Submissions', label: 'My submissions' },
];

// Monaco themes that sit on the same surface colours as the rest of the app.
const defineEditorThemes = (monaco) => {
  monaco.editor.defineTheme('baku-light', {
    base: 'vs',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#ffffff',
      'editor.lineHighlightBackground': '#f4f5f7',
      'editorLineNumber.foreground': '#a9afbb',
      'editorLineNumber.activeForeground': '#161b26',
      'editor.selectionBackground': '#2f45c42e',
      'editorCursor.foreground': '#2f45c4',
    },
  });
  monaco.editor.defineTheme('baku-dark', {
    base: 'vs-dark',
    inherit: true,
    rules: [],
    colors: {
      'editor.background': '#161b26',
      'editor.lineHighlightBackground': '#1d2330',
      'editorLineNumber.foreground': '#4e5567',
      'editorLineNumber.activeForeground': '#e7e9ee',
      'editor.selectionBackground': '#8798ff40',
      'editorCursor.foreground': '#8798ff',
    },
  });
};

const CopyButton = ({ text }) => (
  <button
    type="button"
    onClick={() =>
      navigator.clipboard
        ?.writeText(text)
        .then(() => toast.success('Copied'))
        .catch(() => toast.error('Copy failed'))
    }
    className="inline-flex items-center gap-1 text-xs text-graphite hover:text-accent"
    title="Copy to clipboard"
  >
    <Copy size={12} />
    Copy
  </button>
);

const ProblemDetailPage = () => {
  const { id } = useParams();

  const [problem, setProblem]       = useState(null);
  const [isLoading, setIsLoading]   = useState(true);
  const [error, setError]           = useState('');
  const [activeTab, setActiveTab]   = useState('Description');

  const [language, setLanguage]         = useState('python');
  const [codeByLanguage, setCodeByLanguage] = useState(defaultStarterCode);
  const code = codeByLanguage[language] ?? '';
  const setCode = (value) =>
    setCodeByLanguage((prev) => ({ ...prev, [language]: value }));
  // 'run' | 'submit' | null — which action is in flight
  const [busy, setBusy] = useState(null);
  // Which action produced the results currently shown.
  const [lastAction, setLastAction] = useState(null);
  const [resultVersion, setResultVersion] = useState(0);
  const [submission, setSubmission]     = useState(null);
  const [testResults, setTestResults]   = useState([]);
  const [resultsCollapsed, setResultsCollapsed] = useState(false);

  const navigate = useNavigate();
  const currentUser = useAuthStore((state) => state.user);
  const isDark = useThemeStore((state) => state.isDark);

  const [languages, setLanguages] = useState(FALLBACK_LANGUAGES);

  const [isEditing, setIsEditing] = useState(false);
  const [editForm, setEditForm]   = useState(null);
  const [isSaving, setIsSaving]   = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Width of the statement pane as a percentage of the page (desktop only).
  const [leftPct, setLeftPct] = useState(() => {
    try { return Number(localStorage.getItem('problemPaneWidth')) || 42; } catch { return 42; }
  });
  const splitRef = useRef(null);

  const startResize = (e) => {
    e.preventDefault();
    const host = splitRef.current;
    if (!host) return;
    const rect = host.getBoundingClientRect();
    let last = leftPct;
    const onMove = (ev) => {
      last = Math.min(65, Math.max(26, ((ev.clientX - rect.left) / rect.width) * 100));
      setLeftPct(last);
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      try { localStorage.setItem('problemPaneWidth', String(Math.round(last))); } catch { /* storage blocked */ }
    };
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  };

  const isOwner = Boolean(currentUser && problem?.createdBy?.id === currentUser.id);

  const startEditing = () => {
    setEditForm({
      title: problem.title,
      description: problem.description,
      difficulty: (problem.difficulty || 'easy').toLowerCase(),
      tagsInput: (problem.tags || []).join(', '),
      testCases: (problem.testCases || []).map(tc => ({
        id: tc.id,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        isHidden: Boolean(tc.isHidden),
      })),
    });
    setIsEditing(true);
  };

  const updateTC = (i, patch) =>
    setEditForm(prev => ({
      ...prev,
      testCases: prev.testCases.map((tc, j) => (j === i ? { ...tc, ...patch } : tc)),
    }));

  const addTC = () =>
    setEditForm(prev => ({
      ...prev,
      testCases: [...prev.testCases, { input: '', expectedOutput: '', isHidden: false }],
    }));

  const removeTC = (i) =>
    setEditForm(prev => ({
      ...prev,
      testCases: prev.testCases.filter((_, j) => j !== i),
    }));

  const handleSave = async (e) => {
    e.preventDefault();
    if (isSaving) return;

    setIsSaving(true);
    try {
      await api.patch(`/problems/${id}`, {
        title: editForm.title.trim(),
        description: editForm.description.trim(),
        difficulty: editForm.difficulty,
        tags: editForm.tagsInput.split(',').map((t) => t.trim()).filter(Boolean),
      });

      const original = problem.testCases || [];
      const kept = editForm.testCases.filter(tc => tc.id).map(tc => tc.id);

      // ponytail: one request per changed test case. A bulk endpoint only pays
      // off if problems grow past a handful of them.
      for (const tc of original.filter(tc => !kept.includes(tc.id))) {
        await api.delete(`/problems/${id}/testcases/${tc.id}`);
      }

      for (const tc of editForm.testCases) {
        const body = {
          input: tc.input.trim(),
          expectedOutput: tc.expectedOutput.trim(),
          isHidden: tc.isHidden,
        };
        if (!tc.id) {
          await api.post(`/problems/${id}/testcases`, body);
          continue;
        }
        const before = original.find(o => o.id === tc.id);
        const unchanged = before
          && before.input === body.input
          && before.expectedOutput === body.expectedOutput
          && Boolean(before.isHidden) === body.isHidden;
        if (!unchanged) await api.patch(`/problems/${id}/testcases/${tc.id}`, body);
      }

      const fresh = await api.get(`/problems/${id}`);
      setProblem(fresh.data.problem);
      setIsEditing(false);
      toast.success('Problem saved');
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Update failed');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async () => {
    if (isDeleting) return;
    if (!window.confirm(`Delete "${problem.title}"? This also removes its test cases and every submission to it.`)) {
      return;
    }

    setIsDeleting(true);
    try {
      await api.delete(`/problems/${id}`);
      toast.success('Problem deleted');
      navigate('/problems', { replace: true });
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Delete failed');
      setIsDeleting(false);
    }
  };

  useEffect(() => {
    let ignore = false;
    const fetchProblem = async () => {
      setIsLoading(true);
      setError('');
      try {
        const res = await api.get(`/problems/${id}`);
        if(ignore)  return;
        setProblem(res.data.problem);
      } catch (err) {
        if(ignore)  return;
        setError(err.response?.data?.error || err.message || 'Failed to load problem');
      } finally {
        if(!ignore) setIsLoading(false);
      }
    };
    fetchProblem();

    return () => {ignore = true};
  }, [id]);

  const [history, setHistory] = useState(null);
  const [historyVersion, setHistoryVersion] = useState(0);

  // Refetches when the tab opens and after each judged submission.
  useEffect(() => {
    if (activeTab !== 'Submissions') return;
    let ignore = false;
    // ponytail: one big page, add pagination if a user racks up >1000 submissions on one problem
    api
      .get('/submissions', { params: { problemId: id, limit: 1000 } })
      .then((res) => { if (!ignore) setHistory(res.data.submissions); })
      .catch(() => { if (!ignore) setHistory([]); });
    return () => { ignore = true; };
  }, [activeTab, id, historyVersion]);

  const loadSubmission = async (subId) => {
    try {
      const res = await api.get(`/submissions/${subId}`);
      const { code: oldCode, language: oldLang } = res.data.submission;
      setCodeByLanguage((prev) => ({ ...prev, [oldLang]: oldCode }));
      setLanguage(oldLang);
      toast.success('Loaded submission into the editor');
    } catch (err) {
      toast.error(err.response?.data?.error || 'Failed to load submission');
    }
  };

  useEffect(() => {
    api
      .get('/languages')
      .then((res) => {
        if (res.data.languages?.length) setLanguages(res.data.languages);
      })
      .catch(() => {});
  }, []);

  const showResult = (action, sub, results) => {
    setSubmission(sub);
    setTestResults(results || []);
    setLastAction(action);
    setResultVersion((v) => v + 1);
    setResultsCollapsed(false);
  };

  // Runs only the visible test cases; the server stores nothing.
  const handleRun = async () => {
    if (busy) return;

    setBusy('run');
    setLastAction('run');
    setResultsCollapsed(false);
    setSubmission(null);
    setTestResults([]);

    try {
      const res = await api.post('/submissions/run', { problemId: Number(id), code, language });
      showResult('run', res.data.submission, res.data.testResults);
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Run failed');
    } finally {
      setBusy(null);
    }
  };

  const handleSubmit = async () => {
    if (busy) return;

    setBusy('submit');
    setLastAction('submit');
    setResultsCollapsed(false);
    setSubmission(null);
    setTestResults([]);

    try {
      const res = await api.post('/submissions', { problemId: Number(id), code, language });
      const submissionId = res.data.submission.id;

      const deadline = Date.now() + POLL_TIMEOUT_MS;

      for (;;) {
        if (Date.now() > deadline) {
          throw new Error('Timed out waiting for the judge');
        }

        await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));

        const poll = await api.get(`/submissions/${submissionId}`);

        if (poll.data.submission.status !== 'pending') {
          showResult('submit', poll.data.submission, poll.data.testResults);
          setHistoryVersion((v) => v + 1);

          const { status } = poll.data.submission;
          const verdict = `${problem.title}: ${verdictLabel(status)}`;
          if (status === 'accepted') toast.success(verdict);
          else toast.error(verdict);
          return;
        }
      }
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Submission failed');
    } finally {
      setBusy(null);
    }
  };

  // Keyboard shortcuts inside the editor always call the latest handlers.
  const actionsRef = useRef({});
  useEffect(() => {
    actionsRef.current = { run: handleRun, submit: handleSubmit };
  });

  const handleEditorMount = (editor, monaco) => {
    editor.addCommand(monaco.KeyMod.CtrlCmd | monaco.KeyCode.Enter, () => actionsRef.current.run?.());
    editor.addCommand(
      monaco.KeyMod.CtrlCmd | monaco.KeyMod.Shift | monaco.KeyCode.Enter,
      () => actionsRef.current.submit?.()
    );
    // Monaco measures glyphs at mount; re-measure once the web font has loaded.
    document.fonts?.ready.then(() => monaco.editor.remeasureFonts());
  };

  if (isLoading) return (
    <div className="flex-1 flex items-center justify-center">
      <LoadingSpinner label="Loading problem" />
    </div>
  );

  if (error || !problem) return (
    <div className="flex-1 flex flex-col items-center justify-center gap-4 text-center px-4">
      <p className="text-[15px] text-ink">{error || 'This problem doesn\u2019t exist.'}</p>
      <Link to="/problems" className="btn btn-secondary">
        <ArrowLeft size={16} />
        Back to problems
      </Link>
    </div>
  );

  const diff        = difficultyOf(problem.difficulty);
  const visibleTCs  = (problem.testCases || []).filter(tc => !tc.isHidden);
  const descHasExamples = /(^|\n)\s*#{0,6}\s*\**example\b/i.test(problem.description || '');

  return (
    <div ref={splitRef} className="flex-1 flex flex-col lg:flex-row overflow-hidden">

      {/* Statement pane */}
      <div
        className="lg:w-(--left) max-h-[45vh] lg:max-h-none shrink-0 flex flex-col overflow-hidden bg-sheet border-b lg:border-b-0 border-rule"
        style={{ '--left': `${leftPct}%` }}
      >
        <div className="h-11 shrink-0 flex items-end gap-5 px-5 border-b border-rule" role="tablist">
          {TABS.map(tab => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              onClick={() => setActiveTab(tab.id)}
              className={`relative h-full text-sm font-medium transition-colors ${
                activeTab === tab.id
                  ? 'text-ink after:absolute after:inset-x-0 after:bottom-[-1px] after:h-0.5 after:bg-accent'
                  : 'text-graphite hover:text-ink'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto">
          <div className="px-6 py-6 max-w-[46rem]">

          {activeTab === 'Description' && (
            <>
              {isEditing ? (

                <form onSubmit={handleSave} className="space-y-5">
                  <div className="flex items-center justify-between">
                    <h1 className="text-lg font-semibold text-ink">Edit problem</h1>
                    <span className="text-xs text-faint">Problem {problem.id}</span>
                  </div>

                  <div>
                    <label htmlFor="edit-title" className="field-label">Title</label>
                    <input
                      id="edit-title"
                      type="text"
                      value={editForm.title}
                      onChange={e => setEditForm({ ...editForm, title: e.target.value })}
                      required
                      minLength={3}
                      maxLength={200}
                      className="field"
                    />
                  </div>

                  <div className="grid sm:grid-cols-[10rem_1fr] gap-4">
                    <div>
                      <label htmlFor="edit-difficulty" className="field-label">Difficulty</label>
                      <select
                        id="edit-difficulty"
                        value={editForm.difficulty}
                        onChange={e => setEditForm({ ...editForm, difficulty: e.target.value })}
                        className="field"
                      >
                        {DIFFICULTIES.map(d => (
                          <option key={d} value={d}>{d.charAt(0).toUpperCase() + d.slice(1)}</option>
                        ))}
                      </select>
                    </div>

                    <div>
                      <label htmlFor="edit-tags" className="field-label">Tags</label>
                      <input
                        id="edit-tags"
                        type="text"
                        value={editForm.tagsInput}
                        onChange={e => setEditForm({ ...editForm, tagsInput: e.target.value })}
                        placeholder="array, hash-table"
                        className="field"
                      />
                    </div>
                  </div>

                  <div>
                    <label htmlFor="edit-description" className="field-label">Statement</label>
                    <textarea
                      id="edit-description"
                      value={editForm.description}
                      onChange={e => setEditForm({ ...editForm, description: e.target.value })}
                      required
                      minLength={10}
                      rows={12}
                      className="field font-mono text-[13px] leading-relaxed"
                    />
                    <p className="field-hint mt-1">Markdown is supported.</p>
                  </div>

                  <div>
                    <div className="flex items-center justify-between mb-2">
                      <span className="field-label mb-0">Test cases</span>
                      <button type="button" onClick={addTC} className="btn btn-ghost btn-sm">
                        <Plus size={14} />
                        Add test case
                      </button>
                    </div>

                    <div className="space-y-3">
                      {editForm.testCases.length === 0 && (
                        <p className="text-sm text-warn">Add at least one test case, or submissions can&apos;t be judged.</p>
                      )}

                      {editForm.testCases.map((tc, i) => (
                        <div key={tc.id ?? `new-${i}`} className="rounded-md border border-rule p-3 space-y-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[13px] font-medium text-ink">Test {i + 1}</span>
                            <button
                              type="button"
                              onClick={() => removeTC(i)}
                              className="text-xs text-graphite hover:text-bad"
                            >
                              Remove
                            </button>
                          </div>

                          <div className="grid sm:grid-cols-2 gap-2.5">
                            <textarea
                              value={tc.input}
                              onChange={e => updateTC(i, { input: e.target.value })}
                              required
                              rows={3}
                              placeholder="Input"
                              aria-label={`Test ${i + 1} input`}
                              className="field font-mono text-[13px]"
                            />
                            <textarea
                              value={tc.expectedOutput}
                              onChange={e => updateTC(i, { expectedOutput: e.target.value })}
                              required
                              rows={3}
                              placeholder="Expected output"
                              aria-label={`Test ${i + 1} expected output`}
                              className="field font-mono text-[13px]"
                            />
                          </div>

                          <label className="flex items-center gap-2 text-[13px] text-graphite">
                            <input
                              type="checkbox"
                              checked={tc.isHidden}
                              onChange={e => updateTC(i, { isHidden: e.target.checked })}
                              className="accent-(--accent)"
                            />
                            Hidden from solvers
                          </label>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="flex gap-2 pt-1">
                    <button type="submit" disabled={isSaving} className="btn btn-primary">
                      {isSaving ? 'Saving…' : 'Save changes'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setIsEditing(false)}
                      disabled={isSaving}
                      className="btn btn-secondary"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              ) : (
                <>
                  <div className="flex items-start justify-between gap-4">
                    <h1 className="text-[24px] font-bold tracking-tight leading-tight text-ink">
                      <span className="text-faint font-medium mr-2 tabular-nums">{problem.id}.</span>
                      {problem.title}
                    </h1>

                    {isOwner && (
                      <div className="flex shrink-0 items-center gap-1">
                        <button type="button" onClick={startEditing} className="btn btn-ghost btn-sm">
                          <Pencil size={14} />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={handleDelete}
                          disabled={isDeleting}
                          className="btn btn-icon btn-sm hover:text-bad"
                          title="Delete problem"
                          aria-label="Delete problem"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 text-sm">
                    <span className={`flex items-center gap-1.5 font-medium ${diff.text}`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${diff.dot}`} />
                      {diff.label}
                    </span>
                    <span className="text-graphite tabular-nums">{percent(problem.acceptanceRate)} accepted</span>
                    <span className="text-graphite tabular-nums">{problem.totalSubmissions ?? 0} submissions</span>
                    {problem.createdBy?.name && (
                      <span className="text-graphite">by {problem.createdBy.name}</span>
                    )}
                  </div>

                  {(problem.tags || []).length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {problem.tags.map(tag => (
                        <span key={tag} className="chip">{tag}</span>
                      ))}
                    </div>
                  )}

                  <div className="statement mt-6">
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {problem.description}
                    </ReactMarkdown>
                  </div>
                </>
              )}

              {!isEditing && visibleTCs.length > 0 && !descHasExamples && (
                <div className="mt-8 space-y-4">
                  <h2 className="text-[15px] font-semibold text-ink">Examples</h2>
                  {visibleTCs.slice(0, 2).map((tc, i) => (
                    <div key={tc.id ?? i} className="rounded-md border border-rule overflow-hidden">
                      <div className="grid sm:grid-cols-2 sm:divide-x divide-rule">
                        <div className="min-w-0">
                          <div className="h-8 px-3 flex items-center justify-between bg-sunken/70 border-b border-rule">
                            <span className="text-xs font-medium text-graphite">Input {visibleTCs.length > 1 ? i + 1 : ''}</span>
                            <CopyButton text={tc.input} />
                          </div>
                          <pre className="px-3 py-2.5 font-mono text-[13px] leading-6 text-ink whitespace-pre-wrap break-words">{tc.input}</pre>
                        </div>
                        <div className="min-w-0 border-t sm:border-t-0 border-rule">
                          <div className="h-8 px-3 flex items-center justify-between bg-sunken/70 border-b border-rule">
                            <span className="text-xs font-medium text-graphite">Output {visibleTCs.length > 1 ? i + 1 : ''}</span>
                            <CopyButton text={tc.expectedOutput} />
                          </div>
                          <pre className="px-3 py-2.5 font-mono text-[13px] leading-6 text-ink whitespace-pre-wrap break-words">{tc.expectedOutput}</pre>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </>
          )}

          {activeTab === 'Submissions' && (
            <div>
              {history === null ? (
                <LoadingSpinner label="Loading submissions" />
              ) : history.length === 0 ? (
                <div className="py-10 text-center">
                  <p className="text-[15px] font-medium text-ink">No submissions yet</p>
                  <p className="mt-1 text-sm text-graphite">Submit a solution and it will be listed here.</p>
                </div>
              ) : (
                <>
                  <p className="text-sm text-graphite mb-3">Select a submission to load its code into the editor.</p>
                  <ul className="rounded-md border border-rule divide-y divide-rule overflow-hidden">
                    {history.map((s) => (
                      <li key={s.id}>
                        <button
                          type="button"
                          onClick={() => loadSubmission(s.id)}
                          className="w-full grid grid-cols-[1fr_auto] gap-x-4 gap-y-0.5 px-4 py-3 text-left hover:bg-sunken/70 transition-colors"
                        >
                          <span className={`text-sm font-semibold ${verdictTone(s.status)}`}>
                            {verdictLabel(s.status)}
                          </span>
                          <span className="text-xs text-faint text-right" title={new Date(s.submittedAt).toLocaleString()}>
                            {timeAgo(s.submittedAt)}
                          </span>
                          <span className="text-xs text-graphite">{languageLabel(s.language)}</span>
                          <span className="text-xs text-graphite text-right tabular-nums">
                            {s.passedTests}/{s.totalTests} tests
                            {s.runtime != null && <span className="ml-3">{s.runtime} ms</span>}
                          </span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </div>
          )}

          </div>
        </div>
      </div>

      {/* Drag handle between the panes */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize panes"
        onPointerDown={startResize}
        className="hidden lg:block w-1.5 shrink-0 cursor-col-resize bg-rule/60 hover:bg-accent/50 active:bg-accent transition-colors"
      />

      {/* Editor pane */}
      <div className="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden bg-sheet">

        <div className="h-11 shrink-0 flex items-center gap-2 px-3 border-b border-rule">
          <div className="inline-flex h-8 p-0.5 rounded-md bg-sunken" role="radiogroup" aria-label="Language">
            {languages.map(({ id: lang, label }) => (
              <button
                key={lang}
                type="button"
                role="radio"
                aria-checked={language === lang}
                onClick={() => setLanguage(lang)}
                className={`px-3 rounded text-[13px] font-medium transition-colors ${
                  language === lang
                    ? 'bg-sheet text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]'
                    : 'text-graphite hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => {
              if (window.confirm('Reset your code to the starter template? Your current code will be lost.')) {
                setCode(defaultStarterCode[language] ?? '');
              }
            }}
            title="Reset to starter code"
            aria-label="Reset to starter code"
            className="btn btn-icon btn-sm"
          >
            <RotateCcw size={15} />
          </button>

          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={handleRun}
              disabled={Boolean(busy)}
              title="Run on the sample tests (Ctrl + Enter)"
              className="btn btn-secondary btn-sm"
            >
              {busy === 'run'
                ? <span className="h-3.5 w-3.5 rounded-full border-2 border-rule border-t-ink animate-spin" />
                : <Play size={14} />}
              {busy === 'run' ? 'Running' : 'Run'}
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={Boolean(busy)}
              title="Judge against every test (Ctrl + Shift + Enter)"
              className="btn btn-primary btn-sm"
            >
              {busy === 'submit'
                ? <span className="h-3.5 w-3.5 rounded-full border-2 border-accent-ink/30 border-t-accent-ink animate-spin" />
                : <Send size={14} />}
              {busy === 'submit' ? 'Judging' : 'Submit'}
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-[12rem] overflow-hidden">
          <Editor
            height="100%"
            language={language}
            value={code}
            theme={isDark ? 'baku-dark' : 'baku-light'}
            beforeMount={defineEditorThemes}
            onMount={handleEditorMount}
            onChange={(val) => setCode(val ?? '')}
            loading={<LoadingSpinner label="Loading editor" />}
            options={{
              minimap: { enabled: false },
              fontSize: 14,
              fontFamily: '"JetBrains Mono Variable", ui-monospace, monospace',
              fontLigatures: true,
              scrollBeyondLastLine: false,
              padding: { top: 14, bottom: 14 },
              lineDecorationsWidth: 6,
              renderLineHighlight: 'line',
              smoothScrolling: true,
            }}
          />
        </div>

        <TestResults
          key={resultVersion}
          submission={submission}
          testResults={testResults}
          busy={busy}
          mode={lastAction}
          collapsed={resultsCollapsed}
          onToggle={() => setResultsCollapsed((c) => !c)}
        />
      </div>
    </div>
  );
};

export default ProblemDetailPage;
