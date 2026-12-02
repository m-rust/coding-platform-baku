import { useState } from 'react';
import { ChevronDown, Lock } from 'lucide-react';
import OutputDiff from './OutputDiff.jsx';
import { verdictLabel, verdictTone } from '../../lib/judge.js';

const isHiddenResult = (tr) => tr.expectedOutput === '[Hidden]' || tr.userOutput === '[Hidden]';

const Block = ({ title, children }) => (
  <div className="min-w-0">
    <div className="text-xs font-medium text-graphite mb-1.5">{title}</div>
    <pre className="rounded-md border border-rule bg-sunken/60 px-3 py-2 font-mono text-[12.5px] leading-6 text-ink whitespace-pre-wrap break-words">
      {children}
    </pre>
  </div>
);

// One test's detail view under the strip.
const TestDetail = ({ tr, index }) => {
  if (isHiddenResult(tr)) {
    return (
      <p className="flex items-center gap-2 text-sm text-graphite">
        <Lock size={14} />
        Test {index + 1} is hidden, so its input and output aren&apos;t shown.
        {tr.error && <span className="text-warn">{tr.error}</span>}
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {tr.input != null && tr.input !== '' && <Block title="Input">{tr.input}</Block>}
      {tr.passed ? (
        <Block title="Output">{tr.userOutput || ' '}</Block>
      ) : (
        <OutputDiff expected={tr.expectedOutput} actual={tr.userOutput} />
      )}
      {tr.error && (
        <div>
          <div className="text-xs font-medium text-graphite mb-1.5">Error</div>
          <pre className="rounded-md border border-warn/30 bg-warn/8 px-3 py-2 font-mono text-[12.5px] leading-6 text-warn whitespace-pre-wrap break-words">
            {tr.error}
          </pre>
        </div>
      )}
    </div>
  );
};

/**
 * Bottom panel of the problem page. Shows nothing-yet guidance, a busy state,
 * or the judge's verdict with one square per test case.
 */
const TestResults = ({ submission, testResults = [], busy, mode, collapsed, onToggle }) => {
  const firstFail = testResults.findIndex((tr) => !tr.passed);
  const [picked, setPicked] = useState(null);
  const selected = picked ?? (firstFail >= 0 ? firstFail : 0);
  const tr = testResults[selected];

  const status = submission?.status;
  const headline = (() => {
    if (!submission) return null;
    if (status === 'accepted') return 'Accepted';
    if (firstFail >= 0 && status !== 'compilation_error') {
      return `${verdictLabel(status)} on test ${firstFail + 1}`;
    }
    return verdictLabel(status);
  })();

  return (
    <section
      className={`shrink-0 flex flex-col border-t border-rule bg-sheet ${collapsed ? '' : 'h-[clamp(14rem,38%,22rem)]'}`}
      aria-label="Results"
    >
      <button
        type="button"
        onClick={onToggle}
        className="h-10 shrink-0 flex items-center gap-3 px-4 text-left hover:bg-sunken/60"
        aria-expanded={!collapsed}
      >
        <span className="text-sm font-semibold text-ink">
          {mode === 'run' ? 'Sample run' : mode === 'submit' ? 'Submission' : 'Results'}
        </span>
        {submission && !busy && collapsed && (
          <span className={`text-sm font-medium ${verdictTone(status)}`}>{verdictLabel(status)}</span>
        )}
        <ChevronDown
          size={16}
          className={`ml-auto text-faint transition-transform ${collapsed ? 'rotate-180' : ''}`}
        />
      </button>

      {!collapsed && (
        <div className="flex-1 overflow-y-auto px-4 pb-4">
          {busy ? (
            <div className="h-full flex items-center gap-3 text-sm text-graphite">
              <span className="h-4 w-4 rounded-full border-2 border-rule border-t-accent animate-spin" />
              {busy === 'run' ? 'Running your code on the sample tests' : 'Judging against every test'}
            </div>
          ) : !submission ? (
            <div className="h-full flex flex-col justify-center gap-1 text-sm text-graphite max-w-prose">
              <p>
                <span className="font-medium text-ink">Run</span> checks your code against the sample
                tests. <span className="font-medium text-ink">Submit</span> judges it against every
                test, hidden ones included, and records the result.
              </p>
              <p className="text-faint">Ctrl + Enter runs, Ctrl + Shift + Enter submits.</p>
            </div>
          ) : (
            <div className="space-y-4 pt-1">
              <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1">
                <h2 className={`text-[22px] font-bold tracking-tight ${verdictTone(status)}`}>{headline}</h2>
                <span className="text-sm text-graphite tabular-nums">
                  {submission.passedTests} of {submission.totalTests} tests passed
                </span>
                {submission.runtime != null && (
                  <span className="text-sm text-graphite tabular-nums">{submission.runtime} ms</span>
                )}
              </div>

              {testResults.length > 0 && (
                <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Test cases">
                  {testResults.map((t, i) => (
                    <button
                      key={t.testCaseId ?? i}
                      type="button"
                      role="tab"
                      aria-selected={i === selected}
                      onClick={() => setPicked(i)}
                      title={`Test ${i + 1}: ${t.passed ? 'passed' : 'failed'}${t.runtime != null ? `, ${t.runtime} ms` : ''}`}
                      className={`h-8 min-w-8 px-2 rounded-md text-xs font-semibold tabular-nums transition-shadow ${
                        t.passed ? 'bg-ok/14 text-ok' : 'bg-bad/14 text-bad'
                      } ${i === selected ? 'ring-2 ring-offset-2 ring-offset-sheet ' + (t.passed ? 'ring-ok' : 'ring-bad') : ''}`}
                    >
                      {i + 1}
                    </button>
                  ))}
                </div>
              )}

              {tr && <TestDetail tr={tr} index={selected} />}
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default TestResults;
