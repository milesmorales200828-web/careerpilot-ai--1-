import { useEffect, useMemo, useState } from 'react';
import { BookOpen, Code2, FileText, Link2, Loader2, Play, Youtube, Volume2, Pause, Square } from 'lucide-react';
import type { UserProfile } from '../types/career';
import { BeginnerErrorExplainer } from './BeginnerErrorExplainer';

type SourceKind = 'youtube' | 'website' | 'pdf' | 'text';
type Runtime = { language: string; version: string; aliases?: string[]; supported?: boolean };


async function readApiJson(response: Response): Promise<any> {
  const body = await response.text();
  try {
    return body ? JSON.parse(body) : {};
  } catch {
    const preview = body.replace(/\s+/g, ' ').slice(0, 180);
    throw new Error(
      `API returned a non-JSON response (HTTP ${response.status}). ${preview || 'The response body was empty.'}`,
    );
  }
}

function toPlainLesson(raw: string): string {
  return raw.replace(/\r\n/g, '\n')
    .replace(/^\s*[-*_]{3,}\s*$/gm, '')
    .replace(/^\s{0,3}#{1,6}\s*/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+[.)]\s+/gm, '')
    .replace(/\*\*(.*?)\*\*/gs, '$1')
    .replace(/\*(.*?)\*/gs, '$1')
    .replace(/__(.*?)__/gs, '$1')
    .replace(/_(.*?)_/gs, '$1')
    .replace(/`{3}[^\n]*\n?/g, '')
    .replace(/`/g, '')
    .replace(/\[(.*?)\]\((https?:\/\/[^)]+)\)/g, '$1 ($2)')
    .replace(/^\s*\|[-:| ]+\|\s*$/gm, '')
    .replace(/^\s*\|/gm, '')
    .replace(/\|\s*$/gm, '')
    .replace(/\s*\|\s*/g, '    ')
    .replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}


async function runCodeInBrowser(language: string, code: string, stdin: string) {
  if (language === 'html' || language === 'css') {
    const preview = language === 'html'
      ? code
      : `<!doctype html><html><head><meta charset="utf-8"><style>${code}</style></head><body><h1>CSS Preview</h1><p>Edit your CSS to style this page.</p><button>Sample button</button></body></html>`;
    return { stdout: 'Live preview generated below.', stderr: '', code: 0, preview };
  }
  const workerSource = `
    self.onmessage = async (event) => {
      const { language, code, stdin } = event.data;
      let stdout = '';
      let stderr = '';
      const inputLines = String(stdin || '').split(/\\r?\\n/);
      const write = (...values) => { stdout += values.map(value => typeof value === 'string' ? value : JSON.stringify(value)).join(' ') + '\\n'; };
      const safeConsole = {
        log: write,
        info: write,
        warn: (...values) => { stderr += values.join(' ') + '\\n'; },
        error: (...values) => { stderr += values.join(' ') + '\\n'; },
      };
      try {
        if (language === 'python3') {
          importScripts('https://cdn.jsdelivr.net/pyodide/v0.27.7/full/pyodide.js');
          const pyodide = await loadPyodide({ indexURL: 'https://cdn.jsdelivr.net/pyodide/v0.27.7/full/' });
          pyodide.setStdout({ batched: (value) => { stdout += value + '\\n'; } });
          pyodide.setStderr({ batched: (value) => { stderr += value + '\\n'; } });
          pyodide.setStdin({ stdin: () => inputLines.length ? inputLines.shift() : null });
          await pyodide.runPythonAsync(code);
        } else if (language === 'sql') {
          importScripts('https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/sql-wasm.js');
          const SQL = await initSqlJs({ locateFile: (file) => 'https://cdnjs.cloudflare.com/ajax/libs/sql.js/1.10.3/' + file });
          const db = new SQL.Database();
          const results = db.exec(code);
          stdout = results.length
            ? results.map((result) => [result.columns.join(' | '), ...result.values.map((row) => row.map((value) => value === null ? 'NULL' : String(value)).join(' | '))].join('\\n')).join('\\n\\n')
            : 'SQL executed successfully. No rows returned.';
          db.close();
        } else {
          let executableCode = code;
          if (language === 'typescript') {
            importScripts('https://cdnjs.cloudflare.com/ajax/libs/typescript/5.7.3/typescript.min.js');
            executableCode = ts.transpile(code, { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.None });
          }
          const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
          await new AsyncFunction('console', 'prompt', 'input', executableCode)(safeConsole, () => inputLines.shift() ?? '', () => inputLines.shift() ?? '');
        }
        self.postMessage({ stdout, stderr, code: 0 });
      } catch (error) {
        self.postMessage({ stdout, stderr: stderr + (error && error.stack ? error.stack : String(error)), code: 1 });
      }
    };
  `;
  const workerUrl = URL.createObjectURL(new Blob([workerSource], { type: 'text/javascript' }));
  const worker = new Worker(workerUrl);
  try {
    return await new Promise<{ stdout: string; stderr: string; code: number }>((resolve, reject) => {
      const timer = window.setTimeout(() => {
        worker.terminate();
        reject(new Error('Code execution timed out. Please check for an infinite loop and try again.'));
      }, language === 'python3' ? 60000 : 10000);
      worker.onmessage = (event: MessageEvent) => {
        window.clearTimeout(timer);
        resolve({
          stdout: event.data?.stdout || '',
          stderr: event.data?.stderr || '',
          code: Number(event.data?.code) || 0,
        });
      };
      worker.onerror = (event) => {
        window.clearTimeout(timer);
        reject(new Error(event.message || 'The browser code runner failed to start.'));
      };
      worker.postMessage({ language, code, stdin });
    });
  } finally {
    worker.terminate();
    URL.revokeObjectURL(workerUrl);
  }
}

interface ClassroomModuleProps {
  profile: UserProfile;
}

const SOURCE_OPTIONS: { id: SourceKind; label: string; icon: typeof Link2; placeholder: string }[] = [
  { id: 'youtube', label: 'YouTube', icon: Youtube, placeholder: 'Paste a public YouTube video URL...' },
  { id: 'website', label: 'Website', icon: Link2, placeholder: 'Paste a public article or documentation URL...' },
  { id: 'pdf', label: 'PDF link', icon: FileText, placeholder: 'Paste a direct, publicly accessible PDF URL...' },
  { id: 'text', label: 'Paste text', icon: FileText, placeholder: 'Paste your lesson material, notes, or course content here...' },
];

export function ClassroomModule({ profile }: ClassroomModuleProps) {
  const [sourceKind, setSourceKind] = useState<SourceKind>('youtube');
  const [source, setSource] = useState('');
  const [lesson, setLesson] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [loadingLesson, setLoadingLesson] = useState(false);
  const [lessonError, setLessonError] = useState('');
  const [runtimes, setRuntimes] = useState<Runtime[]>([]);
  const [language, setLanguage] = useState('');
  const [languageSearch, setLanguageSearch] = useState('');
  const [code, setCode] = useState('');
  const [stdin, setStdin] = useState('');
  const [expectedOutput, setExpectedOutput] = useState('');
  const [execution, setExecution] = useState<{ output: string; error: string; status: string; preview?: string } | null>(null);
  const [running, setRunning] = useState(false);
  const [speechStatus, setSpeechStatus] = useState<'idle' | 'speaking' | 'paused'>('idle');
  const plainLesson = useMemo(() => toPlainLesson(lesson), [lesson]);

  useEffect(() => {
    // Only Python and JavaScript currently have working in-browser execution.
    // Keep the wider catalogue searchable, but clearly mark languages without a runner.
    const browserRuntimes: Runtime[] = [
      { language: 'python3', version: '3.12 (Pyodide)', aliases: ['python'], supported: true },
      { language: 'javascript', version: 'Browser JavaScript', aliases: ['js', 'ecmascript'], supported: true },
      { language: 'typescript', version: 'TypeScript 5.7 (Web Worker)', aliases: ['ts'], supported: true },
      { language: 'java', version: 'Runner coming soon', aliases: ['jdk'] },
      { language: 'c', version: 'Runner coming soon', aliases: ['clang', 'gcc'] },
      { language: 'c++', version: 'Runner coming soon', aliases: ['cpp', 'cplusplus'] },
      { language: 'c#', version: 'Runner coming soon', aliases: ['csharp', 'dotnet'] },
      { language: 'go', version: 'Runner coming soon', aliases: ['golang'] },
      { language: 'rust', version: 'Runner coming soon', aliases: ['rs'] },
      { language: 'php', version: 'Runner coming soon' },
      { language: 'ruby', version: 'Runner coming soon', aliases: ['rb'] },
      { language: 'kotlin', version: 'Runner coming soon', aliases: ['kt'] },
      { language: 'swift', version: 'Runner coming soon' },
      { language: 'r', version: 'Runner coming soon', aliases: ['rlang'] },
      { language: 'scala', version: 'Runner coming soon' },
      { language: 'dart', version: 'Runner coming soon' },
      { language: 'perl', version: 'Runner coming soon', aliases: ['pl'] },
      { language: 'lua', version: 'Runner coming soon' },
      { language: 'haskell', version: 'Runner coming soon', aliases: ['hs'] },
      { language: 'elixir', version: 'Runner coming soon' },
      { language: 'sql', version: 'SQLite (sql.js)', aliases: ['sqlite'], supported: true },
      { language: 'bash', version: 'Runner coming soon', aliases: ['shell', 'sh'] },
      { language: 'html', version: 'Browser live preview', supported: true },
      { language: 'css', version: 'Browser live preview', supported: true },
      { language: 'assembly', version: 'Runner coming soon', aliases: ['asm'] },
    ];
    setRuntimes(browserRuntimes);
    setLanguage('python3');
  }, []);

  const selectedRuntime = useMemo(() => runtimes.find((item) => item.language === language), [runtimes, language]);
  const filteredRuntimes = useMemo(() => runtimes.filter((item) => `${item.language} ${item.version} ${(item.aliases || []).join(' ')}`.toLowerCase().includes(languageSearch.trim().toLowerCase())), [runtimes, languageSearch]);
  const activeSource = SOURCE_OPTIONS.find((item) => item.id === sourceKind)!;

  const stopVoice = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeechStatus('idle');
  };

  const speakLesson = () => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setLessonError('Voice explanation is not supported in this browser. Try the latest Chrome or Edge.');
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(plainLesson);
    utterance.lang = 'en-IN';
    utterance.rate = 0.95;
    utterance.onstart = () => setSpeechStatus('speaking');
    utterance.onend = () => setSpeechStatus('idle');
    utterance.onerror = () => setSpeechStatus('idle');
    window.speechSynthesis.speak(utterance);
  };

  const pauseVoice = () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      if (speechStatus === 'paused') { window.speechSynthesis.resume(); setSpeechStatus('speaking'); }
      else { window.speechSynthesis.pause(); setSpeechStatus('paused'); }
    }
  };

  useEffect(() => () => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
  }, []);
  const createLesson = async () => {
    if (!source.trim()) {
      setLessonError(sourceKind === 'text' ? 'Paste your learning material first.' : 'Enter a source link first.');
      return;
    }
    setLoadingLesson(true);
    setLessonError('');
    stopVoice();
    setLesson('');
    setExecution(null);
    try {
      const response = await fetch('/api/ai/classroom/teach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          sourceType: sourceKind,
          source: source.trim(),
          targetRole: profile.careerPreferences || profile.interests[0] || 'General programming',
          skills: profile.skills.map((skill) => skill.name).slice(0, 25),
        }),
      });
      const data = await readApiJson(response);
      if (!response.ok) throw new Error(data.error || 'Unable to prepare this lesson.');
      setLesson(data.lesson || '');
      setLessonTitle(data.title || 'Your AI Classroom lesson');
    } catch (error) {
      setLessonError(error instanceof Error ? error.message : 'Unable to prepare this lesson.');
    } finally {
      setLoadingLesson(false);
    }
  };

  const runCode = async () => {
    if (!language || !selectedRuntime) {
      setExecution({ output: '', error: 'Choose a language from the list.', status: 'Not run' });
      return;
    }
    if (!selectedRuntime.supported) {
      setExecution({ output: '', error: `${selectedRuntime.language} is in the language catalogue, but its browser runner is not connected yet. Python and JavaScript are ready to run.`, status: 'Runner unavailable' });
      return;
    }
    if (!code.trim()) {
      setExecution({ output: '', error: 'Write your solution in the editor before submitting.', status: 'Not run' });
      return;
    }
    setRunning(true);
    setExecution(null);
    try {
      const result = await runCodeInBrowser(language, code, stdin);
      const actualOutput = result.stdout.trim();
      const hasExpectedOutput = expectedOutput.trim().length > 0;
      const outputMatches = hasExpectedOutput && actualOutput === expectedOutput.trim();
      setExecution({
        output: result.stdout || (result.preview ? 'Preview is ready below.' : '(Program finished with no output.)'),
        error: result.stderr,
        preview: result.preview,
        status: result.code !== 0 ? 'Check errors' : result.preview ? 'Preview ready' : hasExpectedOutput ? (outputMatches ? 'Test passed' : 'Test failed') : 'Completed',
      });
    } catch (error) {
      setExecution({ output: '', error: error instanceof Error ? error.message : 'Code execution failed.', status: 'Failed' });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl space-y-6">
      <section className="rounded-2xl border border-violet-500/20 bg-gradient-to-br from-violet-600/10 via-blue-500/5 to-transparent p-6 sm:p-8">
        <div className="flex items-center gap-3">
          <div className="rounded-xl bg-violet-600 p-3 text-white"><BookOpen className="h-6 w-6" /></div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-violet-500">CareerPilot learning studio</p>
            <h2 className="text-2xl font-bold text-slate-900 dark:text-white">AI Classroom</h2>
          </div>
        </div>
        <p className="mt-3 max-w-3xl text-sm leading-6 text-slate-600 dark:text-slate-300">
          Bring a learning resource. Your AI professor will organise it into a structured lesson, explain concepts step by step, and create coding practice when the topic involves programming.
        </p>
      </section>

      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0D1428]">
        <div className="mb-4 flex items-center gap-2"><Link2 className="h-5 w-5 text-violet-500" /><h3 className="font-semibold">1. Choose your learning source</h3></div>
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
          {SOURCE_OPTIONS.map((option) => {
            const Icon = option.icon;
            return <button key={option.id} type="button" onClick={() => { setSourceKind(option.id); setSource(''); setLessonError(''); }} className={`flex items-center justify-center gap-2 rounded-xl border px-3 py-3 text-sm font-medium transition-colors ${sourceKind === option.id ? 'border-violet-500 bg-violet-500/10 text-violet-600 dark:text-violet-300' : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'}`}>
              <Icon className="h-4 w-4" />{option.label}
            </button>;
          })}
        </div>
        <textarea value={source} onChange={(event) => setSource(event.target.value)} rows={sourceKind === 'text' ? 8 : 3} placeholder={activeSource.placeholder} className="mt-4 w-full rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-900 outline-none transition focus:border-violet-500 focus:ring-2 focus:ring-violet-500/20 dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100" />
        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-slate-500">Use public links you have permission to access. Some protected videos or files may not be readable.</p>
          <button type="button" onClick={() => void createLesson()} disabled={loadingLesson || !source.trim()} className="inline-flex items-center gap-2 rounded-xl bg-violet-600 px-5 py-2.5 text-sm font-semibold text-white transition hover:bg-violet-500 disabled:cursor-not-allowed disabled:opacity-50">
            {loadingLesson ? <Loader2 className="h-4 w-4 animate-spin" /> : <BookOpen className="h-4 w-4" />}{loadingLesson ? 'Preparing lesson...' : 'Teach me this resource'}
          </button>
        </div>
        {lessonError && <p className="mt-3 text-sm text-rose-500">{lessonError}</p>}
      </section>

      {lesson && <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0D1428]">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2"><BookOpen className="h-5 w-5 text-violet-500" /><h3 className="text-lg font-semibold">{lessonTitle}</h3></div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" onClick={speakLesson} disabled={speechStatus === "speaking"} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-3 py-2 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-50"><Volume2 className="h-4 w-4" />Explain with voice</button>
            <button type="button" onClick={pauseVoice} disabled={speechStatus === "idle"} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 disabled:opacity-40"><Pause className="h-4 w-4" />{speechStatus === "paused" ? "Resume" : "Pause"}</button>
            <button type="button" onClick={stopVoice} disabled={speechStatus === "idle"} className="inline-flex items-center gap-2 rounded-lg border border-slate-300 px-3 py-2 text-sm dark:border-slate-700 disabled:opacity-40"><Square className="h-4 w-4" />Stop</button>
          </div>
        </div>
        <div className="whitespace-pre-wrap break-words text-sm leading-7 text-slate-700 dark:text-slate-200">{plainLesson}</div>
        <p className="mt-5 border-t border-slate-200 pt-3 text-xs text-slate-500 dark:border-slate-800">Coverage note: AI explains the content it can access. Check the lesson outline against the original source, especially if a link is restricted or incomplete.</p>
      </section>}

      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#0D1428]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 p-5 dark:border-slate-800">
          <div className="flex items-center gap-2"><Code2 className="h-5 w-5 text-emerald-500" /><div><h3 className="font-semibold">2. Coding practice lab</h3><p className="text-xs text-slate-500">Write your solution, run it, and inspect the output.</p></div></div>
          <div className="flex flex-col gap-2 sm:min-w-[250px]">
            <label htmlFor="classroom-language-search" className="text-xs text-slate-500">Search languages</label>
            <input
              id="classroom-language-search"
              type="search"
              value={languageSearch}
              onChange={(event) => setLanguageSearch(event.target.value)}
              placeholder="Search 25+ languages..."
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-violet-500 dark:border-slate-700 dark:bg-slate-950"
              disabled={!runtimes.length}
            />
            <select
              id="classroom-language"
              aria-label="Select programming language"
              value={language}
              onChange={(event) => setLanguage(event.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-950"
              disabled={!filteredRuntimes.length}
            >
              {filteredRuntimes.length
                ? filteredRuntimes.map((runtime) => <option key={runtime.language} value={runtime.language} disabled={!runtime.supported}>{runtime.language} — {runtime.supported ? runtime.version : 'coming soon'}</option>)
                : <option value="">No matching language</option>}
            </select>
            <p className="text-[11px] text-slate-500">{filteredRuntimes.length} of {runtimes.length} languages found · Python and JavaScript can run now</p>
          </div>
        </div>
        <div className="grid gap-0 lg:grid-cols-[minmax(0,1.4fr)_minmax(260px,0.8fr)]">
          <div className="min-w-0 border-b border-slate-200 dark:border-slate-800 lg:border-b-0 lg:border-r">
            <div className="flex items-center justify-between bg-slate-50 px-4 py-2 text-xs text-slate-500 dark:bg-slate-950"><span>solution.{language || 'code'}</span><span>Editable code editor</span></div>
            <textarea spellCheck={false} value={code} onChange={(event) => setCode(event.target.value)} placeholder={language === 'javascript' ? '// Write JavaScript here...\nconsole.log("Hello, world!");' : '# Write Python here...\nprint("Hello, world!")'} className="min-h-[320px] w-full resize-y bg-slate-950 p-4 font-mono text-sm leading-6 text-emerald-100 outline-none placeholder:text-slate-600" />
            <div className="border-t border-slate-800 bg-slate-950 p-4">
              <label htmlFor="classroom-stdin" className="mb-2 block text-xs text-slate-400">Custom input (stdin), if required</label>
              <textarea id="classroom-stdin" value={stdin} onChange={(event) => setStdin(event.target.value)} rows={2} placeholder="Enter test input here..." className="w-full rounded-lg border border-slate-700 bg-slate-900 p-3 font-mono text-xs text-slate-100 outline-none focus:border-violet-500" />
              <label htmlFor="classroom-expected" className="mb-2 mt-3 block text-xs text-slate-400">Expected output (optional, for checking a test)</label>
              <textarea id="classroom-expected" value={expectedOutput} onChange={(event) => setExpectedOutput(event.target.value)} rows={2} placeholder="Paste the expected output to compare..." className="w-full rounded-lg border border-slate-700 bg-slate-900 p-3 font-mono text-xs text-slate-100 outline-none focus:border-violet-500" />
            </div>
          </div>
          <div className="min-w-0 p-4">
            <div className="mb-3 flex items-center justify-between"><h4 className="font-semibold">Run result</h4><button type="button" onClick={() => { setCode(''); setStdin(''); setExpectedOutput(''); setExecution(null); }} className="text-xs text-slate-500 hover:text-violet-500">Clear editor</button></div>
            <button type="button" onClick={() => void runCode()} disabled={running || !language} className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-emerald-500 disabled:opacity-50"><Play className="h-4 w-4" />{running ? 'Running safely...' : 'Run / Submit code'}</button>
            {execution ? <div className="mt-4 space-y-3">
              <div className="flex items-center justify-between"><span className="text-xs text-slate-500">Execution status</span><span className={`rounded-full px-2 py-1 text-xs font-semibold ${execution.status === 'Completed' || execution.status === 'Test passed' ? 'bg-emerald-500/10 text-emerald-500' : execution.status === 'Test failed' ? 'bg-rose-500/10 text-rose-500' : 'bg-amber-500/10 text-amber-500'}`}>{execution.status}</span></div>
              {execution.output && <div><p className="mb-1 text-xs font-semibold text-slate-500">Output</p><pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-slate-950 p-3 font-mono text-xs text-emerald-200">{execution.output}</pre></div>}
              {execution.preview && <div><p className="mb-1 text-xs font-semibold text-slate-500">Live preview</p><iframe title="Classroom code preview" sandbox="allow-scripts" srcDoc={execution.preview} className="h-64 w-full rounded-lg border border-slate-300 bg-white dark:border-slate-700" /></div>}
              {execution.error && <div><p className="mb-1 text-xs font-semibold text-rose-500">Errors / feedback</p><pre className="max-h-48 overflow-auto whitespace-pre-wrap rounded-lg bg-rose-950/30 p-3 font-mono text-xs text-rose-300">{execution.error}</pre></div>}
              {execution.error && <BeginnerErrorExplainer error={execution.error} language={language} code={code} />}
            </div> : <p className="mt-4 text-xs leading-5 text-slate-500">Python, JavaScript, TypeScript, SQL, HTML and CSS are runnable in the browser. Other listed languages are searchable but still need a compiler runner. Never paste passwords, API keys, or private data into code examples.</p>}
          </div>
        </div>
      </section>
    </div>
  );
}
