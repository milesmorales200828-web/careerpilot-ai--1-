import { Lightbulb, BookOpenCheck, Wrench, ArrowRight } from 'lucide-react';

interface BeginnerErrorExplainerProps {
  error: string;
  language: string;
  code: string;
}

function explainError(error: string, language: string, code: string) {
  const message = error || 'The program did not finish successfully.';
  const lower = message.toLowerCase();
  const python = language === 'python3';

  if (python && /nameerror:.*name ['"`]?([^'"`\s]+)['"`]? is not defined/i.test(message)) {
    const match = message.match(/nameerror:.*name ['"`]?([^'"`\s]+)['"`]? is not defined/i);
    const word = match?.[1] || 'that name';
    if (/^printf$/i.test(word) && /print\s*\(/i.test(code) === false) {
      return {
        what: `Python does not know the word "${word}".`,
        why: 'Python uses print() to show a message. The name Printf is not a built-in Python command, and Python also treats capital and small letters as different.',
        fix: 'Replace Printf with print (all lowercase).',
        code: code.replace(/\bPrintf\b/g, 'print').replace(/\bprintf\b/g, 'print'),
        output: 'Hello World',
      };
    }
    return {
      what: `Python cannot find a name called "${word}".`,
      why: 'This usually happens when a variable or function has a spelling mistake, uses different capital letters, or has not been created yet.',
      fix: `Check every spelling of "${word}" and make sure it is defined before you use it.`,
      code: code,
      output: 'The result depends on the value or function you define.',
    };
  }
  if (python && /syntaxerror/.test(lower)) return {
    what: 'Python found a line that is not written in the correct Python format.',
    why: 'A bracket, quote, colon, or other symbol may be missing or in the wrong place.',
    fix: 'Look at the line number in the error. Check that line and the line just above it. Make sure quotes and brackets are paired.',
    code,
    output: 'The program should run after the syntax is corrected.',
  };
  if (python && /indentationerror|taberror/.test(lower)) return {
    what: 'Some lines of your Python code are not lined up correctly.',
    why: 'Python uses spaces at the start of a line to understand which instructions belong together.',
    fix: 'Use 4 spaces for each indentation level. Avoid mixing tabs and spaces.',
    code,
    output: 'The program should continue once the lines are aligned.',
  };
  if (/typeerror/.test(lower)) return {
    what: 'The program tried to use a value in a way that does not fit its type.',
    why: 'For example, it may be trying to add text to a number or call something that is not a function.',
    fix: 'Check the values mentioned near the last line of the error. Convert them to the same type or use the correct operation.',
    code,
    output: 'The result depends on the values used.',
  };
  if (/zerodivisionerror|division by zero/.test(lower)) return {
    what: 'The program tried to divide a number by zero.',
    why: 'Division by zero is not allowed in Python.',
    fix: 'Check the number on the bottom of the division and make sure it is not zero before dividing.',
    code,
    output: 'The program should show the calculated answer when the divisor is not zero.',
  };
  if (/modulenotfounderror|no module named/.test(lower)) return {
    what: 'Python cannot find a library that your code is trying to use.',
    why: 'The library may not be installed, or its name may be typed incorrectly. Browser Python may also have a smaller set of available packages.',
    fix: 'Check the library name. If you are using the browser classroom, try code that uses Python’s built-in features or a package supported by Pyodide.',
    code,
    output: 'The program should start once the required library is available.',
  };
  if (/referenceerror/.test(lower)) return {
    what: 'JavaScript tried to use a variable that it cannot find.',
    why: 'The variable may be misspelled or may not have been created before it was used.',
    fix: 'Check the variable spelling and declare it with let, const, or var before using it.',
    code,
    output: 'The result depends on the variable value.',
  };
  if (/syntaxerror/.test(lower)) return {
    what: 'The code contains a writing or punctuation mistake.',
    why: 'A quote, bracket, comma, or other symbol may be missing or placed incorrectly.',
    fix: 'Start with the line number shown in the error. Check that line and the line above it for missing symbols.',
    code,
    output: 'The program should run after the syntax is corrected.',
  };
  if (/timeout|timed out/.test(lower)) return {
    what: 'The program took too long to finish.',
    why: 'It may be repeating the same steps forever or doing too much work.',
    fix: 'Check your loops and make sure each loop has a condition that eventually becomes false.',
    code,
    output: 'The program should finish within the time limit.',
  };
  return {
    what: 'Your code could not finish running.',
    why: 'The message above contains the technical details. The final line is often the most useful clue.',
    fix: 'Read the last line first, then check the line number and the code around it. Correct one issue and run the code again.',
    code,
    output: 'The expected result depends on what your program is designed to do.',
  };
}

export function BeginnerErrorExplainer({ error, language, code }: BeginnerErrorExplainerProps) {
  const explanation = explainError(error, language, code);
  return (
    <section className="mt-4 space-y-3 rounded-xl border border-amber-300/60 bg-amber-50 p-4 text-slate-800 dark:border-amber-500/30 dark:bg-amber-500/5 dark:text-slate-100" aria-live="polite">
      <div className="flex items-center gap-2 font-semibold"><Lightbulb className="h-5 w-5 text-amber-600" /> Let’s understand this error</div>
      <div><p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">1. What happened?</p><p className="text-sm leading-6">{explanation.what}</p></div>
      <div><p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">2. Why did it happen?</p><p className="text-sm leading-6">{explanation.why}</p></div>
      <div><p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">3. How to fix it</p><p className="text-sm leading-6">{explanation.fix}</p></div>
      {explanation.code !== code && <div><p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">Suggested corrected code</p><pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-xs leading-5 text-emerald-200">{explanation.code}</pre></div>}
      <div><p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">4. What to do now</p><p className="flex items-start gap-2 text-sm leading-6"><ArrowRight className="mt-1 h-4 w-4 shrink-0 text-amber-600" /> Make the suggested change in the editor, then press <strong>Run / Submit code</strong> again.</p></div>
      <div><p className="mb-1 text-xs font-bold uppercase tracking-wide text-slate-500">5. Expected result</p><pre className="overflow-x-auto rounded-lg bg-slate-950 p-3 font-mono text-xs text-emerald-200">{explanation.output}</pre></div>
      <p className="text-xs text-slate-500">Learning tip: Errors are clues. Fix one thing at a time and run your code again.</p>
    </section>
  );
}
