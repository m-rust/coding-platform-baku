import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { ArrowLeft, ImageUp, Plus, Sparkles, Trash2, X } from 'lucide-react';
import api from '../services/api.js';
import { DIFFICULTY } from '../lib/judge.js';

const DIFFICULTIES = ['easy', 'medium', 'hard'];

const PARAM_TYPES = [
  { value: 'integer', label: 'Integer', placeholder: '5' },
  { value: 'string',  label: 'String',  placeholder: 'bab' },
  { value: 'float',   label: 'Float',   placeholder: '3.14' },
  { value: 'array',   label: 'Array',   placeholder: '1 2 3 4 5' },
  { value: 'boolean', label: 'Boolean', placeholder: 'true' },
];

// Screenshot import limits. Keep in step with ImageConversion.js on the API.
const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
const MAX_IMAGES = 5;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024;
const MAX_TOTAL_BYTES = 7 * 1024 * 1024;
const toMB = (bytes) => `${Math.round(bytes / (1024 * 1024))} MB`;

let nextImageId = 0;

const fileToBase64 = (file) =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload  = () => resolve(String(reader.result).split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });

const emptyParam = () => ({ type: 'integer', value: '' });
const emptyTestCase = () => ({ parameters: [emptyParam()], expectedOutput: '', isHidden: false });

const detectType = (val) => {
  const v = val.trim();
  if (/^-?\d+$/.test(v)) return 'integer';
  if (/^-?\d+\.\d+$/.test(v)) return 'float';
  if (/^(true|false)$/i.test(v)) return 'boolean';
  if (/^(\[.*\]|-?\d+(\s+-?\d+)+)$/.test(v)) return 'array';
  return 'string';
};

const stripSurroundingQuotes = (str) => {
  if ((str.startsWith('"') && str.endsWith('"')) ||
      (str.startsWith("'") && str.endsWith("'"))) {
    return str.slice(1, -1);
  }
  return str;
};

const inputToParameters = (input) => {
  const lines = (input || '').split('\n').map(l => l.trim()).filter(Boolean);
  if (lines.length === 0) return [emptyParam()];
  return lines.map(line => {
    const clean = stripSurroundingQuotes(line);
    return { type: detectType(clean), value: clean };
  });
};

const parametersToInput = (params) =>
  params.map(p => p.value.trim()).join('\n');

const Section = ({ title, hint, action, children }) => (
  <section className="panel p-5 sm:p-6">
    <div className="flex items-start justify-between gap-4 mb-5">
      <div>
        <h2 className="text-[15px] font-semibold text-ink">{title}</h2>
        {hint && <p className="mt-0.5 text-sm text-graphite">{hint}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
);

const CreateProblemPage = () => {
  const navigate = useNavigate();
  const fileInputRef = useRef(null);

  const [title, setTitle]             = useState('');
  const [description, setDescription] = useState('');
  const [difficulty, setDifficulty]   = useState('easy');
  const [tagsInput, setTagsInput]     = useState('');
  const [testCases, setTestCases]     = useState([emptyTestCase()]);
  const [isSubmitting, setIsSubmitting]           = useState(false);
  // Screenshots to import, in reading order: [{ id, file, url }].
  const [images, setImages]                       = useState([]);
  const [isImageSubmitting, setIsImageSubmitting] = useState(false);
  const [isDragging, setIsDragging]               = useState(false);
  const [showPreview, setShowPreview]             = useState(false);

  const tags = tagsInput.split(',').map((t) => t.trim()).filter(Boolean);

  // Free the preview URLs when the page goes away.
  const imagesRef = useRef(images);
  useEffect(() => { imagesRef.current = images; }, [images]);
  useEffect(() => () => imagesRef.current.forEach((img) => URL.revokeObjectURL(img.url)), []);

  // Adds files to the end of the list. Anything that breaks a limit is
  // skipped and reported; the rest still go in.
  const addImageFiles = useCallback((fileList) => {
    const files = Array.from(fileList || []);
    if (files.length === 0) return;

    const problems = [];
    const accepted = [];
    let total = images.reduce((sum, img) => sum + img.file.size, 0);

    for (const file of files) {
      const name = file.name || 'Pasted image';
      if (!IMAGE_TYPES.includes(file.type)) {
        problems.push(`${name} isn't a PNG, JPG, WEBP or GIF`);
        continue;
      }
      if (images.length + accepted.length >= MAX_IMAGES) {
        problems.push(`Up to ${MAX_IMAGES} screenshots at a time`);
        break;
      }
      if (file.size > MAX_IMAGE_BYTES) {
        problems.push(`${name} is over ${toMB(MAX_IMAGE_BYTES)}`);
        continue;
      }
      if (total + file.size > MAX_TOTAL_BYTES) {
        problems.push(`Screenshots can be ${toMB(MAX_TOTAL_BYTES)} in total`);
        break;
      }
      total += file.size;
      accepted.push({ id: ++nextImageId, file, url: URL.createObjectURL(file) });
    }

    if (accepted.length) setImages((prev) => [...prev, ...accepted]);
    if (problems.length) {
      toast.error(problems.length > 1 ? `${problems[0]} (and ${problems.length - 1} more)` : problems[0]);
    }
  }, [images]);

  // Ctrl+V / Cmd+V anywhere on the page adds pasted screenshots. Plain text
  // pastes (into the statement, say) are left alone.
  useEffect(() => {
    const onPaste = (e) => {
      const files = Array.from(e.clipboardData?.files || []).filter((f) => f.type.startsWith('image/'));
      if (files.length === 0) return;
      e.preventDefault();
      addImageFiles(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [addImageFiles]);

  const openImagePicker = () => fileInputRef.current?.click();

  const handleImageChange = (e) => {
    addImageFiles(e.target.files);
    // Reset so choosing the same file again still fires onChange.
    e.target.value = '';
  };
  const handleDragOver  = (e) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave = () => setIsDragging(false);
  const handleDrop      = (e) => { e.preventDefault(); setIsDragging(false); addImageFiles(e.dataTransfer.files); };

  const removeImage = (id) => {
    const img = images.find((i) => i.id === id);
    if (img) URL.revokeObjectURL(img.url);
    setImages((prev) => prev.filter((i) => i.id !== id));
  };

  const clearImages = () => {
    images.forEach((img) => URL.revokeObjectURL(img.url));
    setImages([]);
  };

  const handleImageSubmit = async () => {
    if (images.length === 0 || isImageSubmitting) return;
    setIsImageSubmitting(true);
    try {
      const payload = await Promise.all(
        images.map(async ({ file }) => ({ base64: await fileToBase64(file), mimeType: file.type }))
      );

      const { data } = await api.post('/problems/extract-from-image', { images: payload });

      if (data.title) setTitle(data.title);
      if (data.description) setDescription(data.description);
      if (data.difficulty && DIFFICULTIES.includes(data.difficulty)) setDifficulty(data.difficulty);
      if (Array.isArray(data.tags) && data.tags.length > 0) setTagsInput(data.tags.join(', '));
      if (Array.isArray(data.testCases) && data.testCases.length > 0) {
        setTestCases(data.testCases.map(tc => ({
          parameters: inputToParameters(tc.input ?? ''),
          expectedOutput: stripSurroundingQuotes((tc.expectedOutput ?? '').trim()),
          isHidden: Boolean(tc.isHidden),
        })));
      }

      toast.success(
        `Form filled from ${images.length === 1 ? 'the screenshot' : `${images.length} screenshots`}. Check it before creating.`
      );
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Failed to extract problem from the screenshots');
    } finally {
      setIsImageSubmitting(false);
    }
  };

  const addTestCase    = () => setTestCases(prev => [...prev, emptyTestCase()]);
  const removeTestCase = (i) => { if (testCases.length > 1) setTestCases(prev => prev.filter((_, idx) => idx !== i)); };

  const updateTestCase = (i, field, value) =>
    setTestCases(prev => prev.map((tc, idx) => idx === i ? { ...tc, [field]: value } : tc));

  const addParameter = (tcIndex) =>
    setTestCases(prev => prev.map((tc, i) =>
      i === tcIndex ? { ...tc, parameters: [...tc.parameters, emptyParam()] } : tc
    ));

  const removeParameter = (tcIndex, pIndex) =>
    setTestCases(prev => prev.map((tc, i) =>
      i === tcIndex ? { ...tc, parameters: tc.parameters.filter((_, pi) => pi !== pIndex) } : tc
    ));

  const updateParameter = (tcIndex, pIndex, field, value) =>
    setTestCases(prev => prev.map((tc, i) =>
      i === tcIndex
        ? { ...tc, parameters: tc.parameters.map((p, pi) => pi === pIndex ? { ...p, [field]: value } : p) }
        : tc
    ));

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (isSubmitting) return;
    if (tags.length === 0) { toast.error('Add at least one tag'); return; }

    const payload = {
      title: title.trim(),
      description: description.trim(),
      difficulty: difficulty.toLowerCase(),
      tags,
      testCases: testCases.map(tc => ({
        input: parametersToInput(tc.parameters),
        expectedOutput: tc.expectedOutput.trim(),
        isHidden: Boolean(tc.isHidden),
      })),
    };

    setIsSubmitting(true);
    try {
      const res = await api.post('/problems', payload);
      toast.success('Problem created');
      navigate(`/problems/${res.data.problem.id}`, { replace: true });
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Failed to create problem');
    } finally {
      setIsSubmitting(false);
    }
  };

  const hiddenCount = testCases.filter(tc => tc.isHidden).length;

  return (
    <div className="space-y-6">
      <div>
        <Link to="/problems" className="inline-flex items-center gap-1.5 text-sm text-graphite hover:text-ink">
          <ArrowLeft size={15} />
          Problems
        </Link>
        <h1 className="mt-3 text-[28px] leading-tight font-bold tracking-tight text-ink">New problem</h1>
        <p className="mt-1 text-sm text-graphite">
          Write a statement and the tests the judge checks solutions against.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-[1fr_19rem] lg:items-start">
        <form id="create-problem" onSubmit={handleSubmit} className="space-y-6 min-w-0">
          <Section title="Details">
            <div className="space-y-4">
              <div>
                <label htmlFor="cp-title" className="field-label">Title</label>
                <input id="cp-title" type="text" value={title} onChange={e => setTitle(e.target.value)}
                  required minLength={3} maxLength={200} className="field" placeholder="Two Sum" />
              </div>

              <div>
                <span className="field-label">Difficulty</span>
                <div className="inline-flex h-9 p-0.5 rounded-md bg-sunken border border-rule" role="radiogroup" aria-label="Difficulty">
                  {DIFFICULTIES.map(d => (
                    <button
                      key={d}
                      type="button"
                      role="radio"
                      aria-checked={difficulty === d}
                      onClick={() => setDifficulty(d)}
                      className={`flex items-center gap-1.5 px-3.5 rounded text-sm font-medium transition-colors ${
                        difficulty === d ? 'bg-sheet text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]' : 'text-graphite hover:text-ink'
                      }`}
                    >
                      <span className={`h-1.5 w-1.5 rounded-full ${DIFFICULTY[d].dot}`} />
                      {DIFFICULTY[d].label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="cp-tags" className="field-label">Tags</label>
                <input id="cp-tags" type="text" value={tagsInput} onChange={e => setTagsInput(e.target.value)}
                  className="field" placeholder="array, hash-table, two-pointers" />
                {tags.length > 0 ? (
                  <div className="mt-2 flex flex-wrap gap-1.5">
                    {tags.map(t => <span key={t} className="chip">{t}</span>)}
                  </div>
                ) : (
                  <p className="field-hint mt-1">Separate tags with commas. At least one is required.</p>
                )}
              </div>
            </div>
          </Section>

          <Section
            title="Statement"
            hint="Markdown works: headings, lists, code blocks and tables."
            action={
              <div className="inline-flex h-8 p-0.5 rounded-md bg-sunken shrink-0" role="tablist">
                {['Write', 'Preview'].map(mode => {
                  const on = (mode === 'Preview') === showPreview;
                  return (
                    <button key={mode} type="button" role="tab" aria-selected={on}
                      onClick={() => setShowPreview(mode === 'Preview')}
                      className={`px-3 rounded text-[13px] font-medium ${on ? 'bg-sheet text-ink shadow-[0_1px_2px_rgb(0_0_0/0.08)]' : 'text-graphite hover:text-ink'}`}>
                      {mode}
                    </button>
                  );
                })}
              </div>
            }
          >
            {showPreview ? (
              <div className="statement min-h-[14rem] rounded-md border border-rule px-4 py-3">
                {description.trim()
                  ? <ReactMarkdown remarkPlugins={[remarkGfm]}>{description}</ReactMarkdown>
                  : <p className="text-faint">Nothing to preview yet.</p>}
              </div>
            ) : (
              <textarea value={description} onChange={e => setDescription(e.target.value)}
                required minLength={10} rows={11} aria-label="Statement"
                className="field font-mono text-[13px] leading-relaxed"
                placeholder={'Given an array of integers, return...\n\n## Input\n...\n\n## Output\n...\n\n## Constraints\n...'} />
            )}
          </Section>

          <Section
            title="Test cases"
            hint={`${testCases.length} ${testCases.length === 1 ? 'test' : 'tests'}, ${hiddenCount} hidden. Each input parameter goes on its own line of stdin.`}
            action={
              <button type="button" onClick={addTestCase} className="btn btn-secondary btn-sm shrink-0">
                <Plus size={14} />
                Add test
              </button>
            }
          >
            <div className="space-y-3">
              {testCases.map((tc, tcIdx) => (
                <div key={tcIdx} className="rounded-md border border-rule">
                  <div className="h-10 px-4 flex items-center justify-between border-b border-rule bg-sunken/50">
                    <span className="text-[13px] font-semibold text-ink">Test {tcIdx + 1}</span>
                    <div className="flex items-center gap-4">
                      <label className="flex items-center gap-2 text-[13px] text-graphite">
                        <input type="checkbox" checked={tc.isHidden}
                          onChange={e => updateTestCase(tcIdx, 'isHidden', e.target.checked)}
                          className="accent-(--accent)" />
                        Hidden
                      </label>
                      {testCases.length > 1 && (
                        <button type="button" onClick={() => removeTestCase(tcIdx)}
                          className="text-graphite hover:text-bad" title={`Remove test ${tcIdx + 1}`} aria-label={`Remove test ${tcIdx + 1}`}>
                          <Trash2 size={15} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="p-4 grid gap-4 md:grid-cols-[1fr_12rem]">
                    <div className="space-y-2 min-w-0">
                      <span className="text-xs font-medium text-graphite">Input</span>
                      {tc.parameters.map((param, pIdx) => (
                        <div key={pIdx} className="flex items-center gap-2">
                          <select
                            value={param.type}
                            onChange={e => updateParameter(tcIdx, pIdx, 'type', e.target.value)}
                            aria-label={`Parameter ${pIdx + 1} type`}
                            className="field w-28 shrink-0 h-9 py-0 text-[13px]"
                          >
                            {PARAM_TYPES.map(t => <option key={t.value} value={t.value}>{t.label}</option>)}
                          </select>

                          <input
                            type="text"
                            value={param.value}
                            onChange={e => updateParameter(tcIdx, pIdx, 'value', e.target.value)}
                            required
                            aria-label={`Parameter ${pIdx + 1} value`}
                            placeholder={PARAM_TYPES.find(t => t.value === param.type)?.placeholder ?? ''}
                            className="field h-9 font-mono text-[13px]"
                          />

                          {tc.parameters.length > 1 && (
                            <button type="button" onClick={() => removeParameter(tcIdx, pIdx)}
                              className="btn btn-icon btn-sm shrink-0 hover:text-bad" aria-label={`Remove parameter ${pIdx + 1}`}>
                              <X size={15} />
                            </button>
                          )}
                        </div>
                      ))}

                      <button type="button" onClick={() => addParameter(tcIdx)}
                        className="inline-flex items-center gap-1 text-[13px] text-graphite hover:text-accent">
                        <Plus size={13} />
                        Add parameter
                      </button>
                    </div>

                    <div>
                      <label htmlFor={`cp-out-${tcIdx}`} className="text-xs font-medium text-graphite">Expected output</label>
                      <input
                        id={`cp-out-${tcIdx}`}
                        type="text"
                        value={tc.expectedOutput}
                        onChange={e => updateTestCase(tcIdx, 'expectedOutput', e.target.value)}
                        required
                        placeholder="3"
                        className="field mt-2 h-9 font-mono text-[13px]"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </Section>

          <div className="flex items-center gap-2">
            <button type="submit" disabled={isSubmitting} className="btn btn-primary h-10 px-5">
              {isSubmitting ? 'Creating…' : 'Create problem'}
            </button>
            <Link to="/problems" className="btn btn-ghost h-10">Cancel</Link>
          </div>
        </form>

        <aside className="panel p-5 lg:sticky lg:top-0 order-first lg:order-none">
          <h2 className="flex items-center gap-2 text-[15px] font-semibold text-ink">
            <Sparkles size={16} className="text-accent" />
            Import from screenshots
          </h2>
          <p className="mt-1 text-sm text-graphite">
            Add one or more screenshots of a problem, in reading order, and Baku fills in the form
            for you to review.
          </p>

          <input
            ref={fileInputRef}
            type="file"
            accept={IMAGE_TYPES.join(',')}
            multiple
            className="sr-only"
            tabIndex={-1}
            onChange={handleImageChange}
          />

          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            className={`mt-4 rounded-md border-2 border-dashed transition-colors ${
              isDragging ? 'border-accent bg-accent/5' : 'border-rule'
            }`}
          >
            {images.length === 0 ? (
              <button
                type="button"
                onClick={openImagePicker}
                className="w-full flex flex-col items-center gap-2 py-8 px-4 text-center rounded hover:bg-sunken/40 transition-colors"
              >
                <ImageUp size={22} className="text-faint" />
                <span className="text-sm text-ink">
                  Drop images or <span className="text-accent font-medium">browse</span>
                </span>
                <span className="text-xs text-faint">
                  Or paste with Ctrl+V. Up to {MAX_IMAGES}, PNG, JPG or WEBP.
                </span>
              </button>
            ) : (
              <ul className="p-2 grid grid-cols-2 gap-2">
                {images.map((img, i) => (
                  <li key={img.id} className="relative aspect-[4/3] rounded overflow-hidden bg-sunken border border-rule">
                    <img
                      src={img.url}
                      alt={`Screenshot ${i + 1}`}
                      title={img.file.name}
                      className="h-full w-full object-cover object-top"
                    />
                    <span className="absolute top-1.5 left-1.5 h-5 min-w-5 px-1 rounded-full bg-ink/80 text-paper text-[11px] font-semibold grid place-items-center tabular-nums">
                      {i + 1}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeImage(img.id)}
                      disabled={isImageSubmitting}
                      className="absolute top-1 right-1 h-6 w-6 rounded-full bg-sheet border border-rule text-graphite hover:text-ink grid place-items-center disabled:opacity-50"
                      aria-label={`Remove screenshot ${i + 1}`}
                    >
                      <X size={13} />
                    </button>
                  </li>
                ))}
                {images.length < MAX_IMAGES && (
                  <li>
                    <button
                      type="button"
                      onClick={openImagePicker}
                      disabled={isImageSubmitting}
                      className="aspect-[4/3] w-full rounded border border-dashed border-rule text-graphite hover:text-accent hover:border-accent/60 flex flex-col items-center justify-center gap-1 text-xs font-medium transition-colors disabled:opacity-50"
                    >
                      <Plus size={16} />
                      Add more
                    </button>
                  </li>
                )}
              </ul>
            )}
          </div>

          {images.length > 0 && (
            <div className="mt-2 flex items-center justify-between gap-2 px-0.5 text-xs text-graphite">
              <span>{images.length} of {MAX_IMAGES}, read in this order</span>
              <button
                type="button"
                onClick={clearImages}
                disabled={isImageSubmitting}
                className="font-medium hover:text-ink disabled:opacity-50"
              >
                Clear all
              </button>
            </div>
          )}

          <button type="button" onClick={handleImageSubmit} disabled={images.length === 0 || isImageSubmitting}
            className="btn btn-secondary w-full mt-3">
            {isImageSubmitting
              ? <><span className="h-3.5 w-3.5 rounded-full border-2 border-rule border-t-ink animate-spin" />
                  {images.length > 1 ? `Reading ${images.length} screenshots` : 'Reading screenshot'}</>
              : 'Fill the form'}
          </button>
        </aside>
      </div>
    </div>
  );
};

export default CreateProblemPage;