import { useState, useRef } from 'react';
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
  const [imageFile, setImageFile]                 = useState(null);
  const [imagePreview, setImagePreview]           = useState(null);
  const [isImageSubmitting, setIsImageSubmitting] = useState(false);
  const [isDragging, setIsDragging]               = useState(false);
  const [showPreview, setShowPreview]             = useState(false);

  const tags = tagsInput.split(',').map((t) => t.trim()).filter(Boolean);

  const applyImageFile = (file) => {
    if (!file || !file.type.startsWith('image/')) {
      toast.error('Choose an image file (PNG, JPG or WEBP)');
      return;
    }
    setImageFile(file);
    setImagePreview((previous) => {
      if (previous) URL.revokeObjectURL(previous);
      return URL.createObjectURL(file);
    });
  };

  const handleImageChange  = (e) => { const f = e.target.files?.[0]; if (f) applyImageFile(f); };
  const handleDragOver     = (e) => { e.preventDefault(); setIsDragging(true); };
  const handleDragLeave    = () => setIsDragging(false);
  const handleDrop         = (e) => { e.preventDefault(); setIsDragging(false); const f = e.dataTransfer.files?.[0]; if (f) applyImageFile(f); };

  const clearImage = () => {
    setImageFile(null);
    setImagePreview(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleImageSubmit = async () => {
    if (!imageFile || isImageSubmitting) return;
    setIsImageSubmitting(true);
    try {
      const base64 = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload  = () => resolve(reader.result.split(',')[1]);
        reader.onerror = reject;
        reader.readAsDataURL(imageFile);
      });

      const { data } = await api.post('/problems/extract-from-image', { base64, mimeType: imageFile.type });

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

      toast.success('Form filled from the screenshot. Check it before creating.');
    } catch (err) {
      toast.error(err.response?.data?.error || err.message || 'Failed to extract problem from image');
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
    // Checked here too: the textarea's minLength is skipped while Preview is open.
    if (description.trim().length < 10) { toast.error('The statement needs at least 10 characters'); return; }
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
            Import from a screenshot
          </h2>
          <p className="mt-1 text-sm text-graphite">
            Drop in a screenshot of a problem and Baku fills in the form for you to review.
          </p>

          <div
            onClick={() => !imageFile && fileInputRef.current?.click()}
            onKeyDown={(e) => { if (!imageFile && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); fileInputRef.current?.click(); } }}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            role={imageFile ? undefined : 'button'}
            tabIndex={imageFile ? undefined : 0}
            aria-label={imageFile ? undefined : 'Choose a screenshot'}
            className={`mt-4 rounded-md border-2 border-dashed transition-colors ${
              isDragging ? 'border-accent bg-accent/5'
                : imageFile ? 'border-rule'
                : 'border-rule hover:border-accent/60 cursor-pointer'
            }`}
          >
            <input ref={fileInputRef} type="file" accept="image/*" className="sr-only" onChange={handleImageChange} />

            {imagePreview ? (
              <div className="p-2">
                <div className="relative rounded overflow-hidden bg-sunken">
                  <img src={imagePreview} alt="Selected screenshot" className="w-full max-h-56 object-contain" />
                  <button type="button" onClick={clearImage}
                    className="absolute top-1.5 right-1.5 h-7 w-7 rounded-full bg-sheet border border-rule text-graphite hover:text-ink grid place-items-center"
                    aria-label="Remove screenshot">
                    <X size={14} />
                  </button>
                </div>
                <p className="mt-2 text-xs text-graphite truncate px-1">{imageFile.name}</p>
              </div>
            ) : (
              <div className="flex flex-col items-center gap-2 py-8 px-4 text-center select-none">
                <ImageUp size={22} className="text-faint" />
                <p className="text-sm text-ink">Drop an image or <span className="text-accent font-medium">browse</span></p>
                <p className="text-xs text-faint">PNG, JPG or WEBP</p>
              </div>
            )}
          </div>

          <button type="button" onClick={handleImageSubmit} disabled={!imageFile || isImageSubmitting}
            className="btn btn-secondary w-full mt-3">
            {isImageSubmitting
              ? <><span className="h-3.5 w-3.5 rounded-full border-2 border-rule border-t-ink animate-spin" />Reading screenshot</>
              : 'Fill the form'}
          </button>
        </aside>
      </div>
    </div>
  );
};

export default CreateProblemPage;
