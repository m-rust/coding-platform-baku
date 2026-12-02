const splitLines = (value) => String(value ?? '').replace(/\r\n/g, '\n').split('\n');

const OutputDiff = ({ expected, actual }) => {
  const expectedLines = splitLines(expected);
  const actualLines = splitLines(actual);
  const lineCount = Math.max(expectedLines.length, actualLines.length);

  const normalize = (line) => String(line ?? '').trim().replace(/\s+/g, ' ');

  let firstDiff = -1;
  for (let i = 0; i < lineCount; i++) {
    if (normalize(expectedLines[i]) !== normalize(actualLines[i])) {
      firstDiff = i;
      break;
    }
  }

  const column = (title, lines, tone) => (
    <div className="min-w-0">
      <div className="text-xs font-medium text-graphite mb-1.5">{title}</div>
      <div className="rounded-md border border-rule bg-sunken/60 overflow-x-auto py-1">
        {lines.length === 0 || (lines.length === 1 && lines[0] === '') ? (
          <div className="px-3 py-1 text-xs text-faint italic">No output</div>
        ) : (
          lines.map((line, i) => {
            const isDiff = i === firstDiff;
            return (
              <div
                key={i}
                className={`flex gap-3 px-3 font-mono text-[12.5px] leading-6 whitespace-pre ${
                  isDiff ? tone : 'text-ink'
                }`}
              >
                <span className="select-none text-faint w-5 shrink-0 text-right tabular-nums">{i + 1}</span>
                <span>{line === '' ? ' ' : line}</span>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="space-y-2">
      <div className="grid sm:grid-cols-2 gap-3">
        {column('Expected output', expectedLines, 'bg-ok/12 text-ok font-medium')}
        {column('Your output', actualLines, 'bg-bad/12 text-bad font-medium')}
      </div>
      {firstDiff >= 0 && (
        <p className="text-xs text-warn">
          Outputs first differ on line {firstDiff + 1}.
          {expectedLines.length !== actualLines.length &&
            ` Expected ${expectedLines.length} line${expectedLines.length === 1 ? '' : 's'}, got ${actualLines.length}.`}
        </p>
      )}
    </div>
  );
};

export default OutputDiff;
