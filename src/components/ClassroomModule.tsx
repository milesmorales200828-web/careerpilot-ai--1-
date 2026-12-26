import { useEffect, useMemo, useState } from 'react';
import { BookOpen, CheckCircle2, ChevronLeft, ChevronRight, GraduationCap, Loader2, Pause, Play, RotateCcw, Sparkles, Volume2 } from 'lucide-react';
import { postJson } from '../lib/api';
import { auth } from '../lib/firebase';
import { saveClassroomProgress } from '../lib/firestoreService';
import type { UserProfile } from '../types/career';

type LessonSlide = { title: string; keyPoint: string; explanation: string; visualIdea: string };
type LessonQuestion = { question: string; options: string[]; answerIndex: number; explanation: string };
type Lesson = { title: string; summary: string; objectives: string[]; slides: LessonSlide[]; quiz: LessonQuestion[]; sources: { title: string; url: string }[] };
type Props = { profile: UserProfile };

const ROLE_SUGGESTIONS = ['Software Engineer', 'Data Analyst', 'AI / Machine Learning Engineer', 'Cybersecurity Analyst', 'Web Developer', 'Cloud Engineer'];
const LEVELS = ['Beginner', 'Intermediate', 'Advanced'];

export function ClassroomModule({ profile }: Props) {
  const [role, setRole] = useState(profile.careerPreferences || '');
  const [topic, setTopic] = useState('');
  const [level, setLevel] = useState('Beginner');
  const [lesson, setLesson] = useState<Lesson | null>(null);
  const [slideIndex, setSlideIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [speaking, setSpeaking] = useState(false);
  const [caption, setCaption] = useState('');
  const [autoPlay, setAutoPlay] = useState(false);
  const [progressId, setProgressId] = useState('');

  const currentSlide = lesson?.slides[slideIndex];
  const score = useMemo(() => lesson?.quiz.reduce((n, q, i) => n + (answers[i] === q.answerIndex ? 1 : 0), 0) ?? 0, [lesson, answers]);

  useEffect(() => {
    const userId = auth.currentUser?.uid;
    if (!lesson || !progressId || !userId) return;
    void saveClassroomProgress(userId, {
      id: progressId, userId, role, topic, lessonTitle: lesson.title,
      currentSlide: slideIndex, totalSlides: lesson.slides.length,
      completed: submitted, quizScore: submitted ? score : 0, quizTotal: lesson.quiz.length,
    }).catch(() => setError('Your lesson is available, but progress could not be synced. Check sign-in and Firestore rules.'));
  }, [lesson, progressId, role, topic, slideIndex, submitted, score]);

  const stopSpeech = () => {
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
    setSpeaking(false);
    setAutoPlay(false);
    setCaption('');
  };

  const generateLesson = async (event: React.FormEvent) => {
    event.preventDefault();
    if (role.trim().length < 2 || topic.trim().length < 2) {
      setError('Enter a career role and a lesson topic to continue.');
      return;
    }
    stopSpeech();
    setLoading(true);
    setError('');
    setLesson(null);
    try {
      const result = await postJson<{ lesson: Lesson; error?: string }>('/api/ai/classroom/lesson', {
        role: role.trim(), topic: topic.trim(), level, profile,
      });
      setProgressId('classroom-' + Date.now());
      setLesson(result.lesson);
      setSlideIndex(0);
      setAnswers({});
      setSubmitted(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to create this lesson right now.');
    } finally {
      setLoading(false);
    }
  };

  const speakSlideAt = (index: number, continueAfter: boolean) => {
    const slide = lesson?.slides[index];
    if (!slide || !('speechSynthesis' in window)) {
      setAutoPlay(false); setSpeaking(false);
      setError('Speech narration is not supported in this browser.'); return;
    }
    const narrationText = slide.title + '. ' + slide.keyPoint + '. ' + slide.explanation;
    const utterance = new SpeechSynthesisUtterance(narrationText);
    utterance.rate = 0.94;
    utterance.onboundary = event => {
      const from = Math.max(0, event.charIndex - 55);
      const to = Math.min(narrationText.length, event.charIndex + Math.max(event.charLength || 1, 85));
      setCaption(narrationText.slice(from, to).trim());
    };
    utterance.onend = () => {
      if (continueAfter && index < (lesson?.slides.length ?? 0) - 1) {
        const nextIndex = index + 1; setSlideIndex(nextIndex);
        speakSlideAt(nextIndex, true);
      } else { setSpeaking(false); setAutoPlay(false); setCaption(''); }
    };
    utterance.onerror = () => { setSpeaking(false); setAutoPlay(false); setCaption(''); };
    window.speechSynthesis.cancel(); window.speechSynthesis.speak(utterance); setSpeaking(true);
  };

  const speakLesson = () => {
    if (!currentSlide || !('speechSynthesis' in window)) { setError('Speech narration is not supported in this browser.'); return; }
    if (speaking) { stopSpeech(); return; }
    speakSlideAt(slideIndex, false);
  };

  const toggleAutoPlay = () => {
    if (autoPlay || speaking) { stopSpeech(); return; }
    setAutoPlay(true); speakSlideAt(slideIndex, true);
  };

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      <header className="relative overflow-hidden rounded-2xl border border-violet-300/30 bg-gradient-to-br from-violet-700 via-indigo-700 to-slate-900 p-6 text-white sm:p-8">
        <div className="relative z-10 max-w-2xl">
          <div className="mb-3 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1 text-xs"><GraduationCap className="h-4 w-4" /> AI-powered learning studio</div>
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">Your AI Classroom</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-violet-100">Choose a career path and topic. Your AI tutor researches the subject, builds a lesson, explains each slide and checks what you learned.</p>
        </div>
        <BookOpen className="absolute -bottom-8 -right-3 h-44 w-44 text-white/10" />
      </header>

      <form onSubmit={generateLesson} className="grid gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#0D1326] sm:p-6">
        <div><h2 className="text-lg font-semibold text-slate-900 dark:text-white">Build your lesson</h2><p className="mt-1 text-sm text-slate-500 dark:text-slate-400">Lessons are tailored to your selected career and learning level.</p></div>
        <label className="grid gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">Career role
          <input value={role} onChange={e => setRole(e.target.value)} maxLength={120} placeholder="e.g. Software Engineer" className="rounded-xl border border-slate-300 bg-transparent px-4 py-3 outline-none focus:border-violet-500 dark:border-slate-700" />
        </label>
        <div className="flex flex-wrap gap-2">{ROLE_SUGGESTIONS.map(item => <button key={item} type="button" onClick={() => setRole(item)} className="rounded-full border border-slate-200 px-3 py-1.5 text-xs text-slate-600 hover:border-violet-500 hover:text-violet-600 dark:border-slate-700 dark:text-slate-300">{item}</button>)}</div>
        <label className="grid gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">What do you want to learn?
          <input value={topic} onChange={e => setTopic(e.target.value)} maxLength={160} placeholder="e.g. JavaScript fundamentals, SQL joins, neural networks" className="rounded-xl border border-slate-300 bg-transparent px-4 py-3 outline-none focus:border-violet-500 dark:border-slate-700" />
        </label>
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="grid gap-2 text-sm font-medium text-slate-700 dark:text-slate-200">Learning level
            <select value={level} onChange={e => setLevel(e.target.value)} className="rounded-xl border border-slate-300 bg-transparent px-4 py-3 dark:border-slate-700">{LEVELS.map(x => <option key={x}>{x}</option>)}</select>
          </label>
<div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800 dark:border-violet-900 dark:bg-violet-950/30 dark:text-violet-200"><span className="font-semibold">AI Robot Tutor</span><p className="mt-1 text-xs opacity-80">One combined experience with animated explanations, a speaking robot, narration and captions.</p></div>
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
        <button disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{loading ? 'Researching and preparing your lesson…' : 'Generate AI lesson'}</button>
      </form>

      {loading && <div className="rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-800 dark:border-violet-900 dark:bg-violet-950/30 dark:text-violet-200">The AI is gathering reference material and structuring your lesson. This can take a little while.</div>}

      {lesson && currentSlide && <section className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-violet-600">Your generated lesson</p><h2 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{lesson.title}</h2><p className="mt-2 max-w-3xl text-sm text-slate-600 dark:text-slate-400">{lesson.summary}</p></div><span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">{level} level</span></div>
        <div className="grid gap-3 sm:grid-cols-3">{lesson.objectives.map((o,i) => <div key={i} className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-[#0D1326] dark:text-slate-300"><CheckCircle2 className="mb-2 h-4 w-4 text-emerald-500" />{o}</div>)}</div>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0D1326]">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800"><span className="text-sm font-semibold text-slate-700 dark:text-slate-200">AI Robot Tutor • Interactive lesson</span><span className="text-xs text-slate-500">Slide {slideIndex + 1} of {lesson.slides.length}</span></div>
          <div className="h-1.5 bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-r-full bg-violet-500 transition-all duration-500" style={{ width: `${((slideIndex + 1) / lesson.slides.length) * 100}%` }} /></div>
          <div className="bg-[#080d1c] p-4 text-white sm:p-7">
  <div className="mx-auto grid max-w-5xl gap-5 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
    <section className="relative flex min-h-[390px] flex-col items-center justify-between overflow-hidden rounded-3xl border border-cyan-300/20 bg-[radial-gradient(ellipse_at_50%_25%,#254b78_0%,#172a4b_42%,#0c1428_78%)] p-6 sm:p-8">
      <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full border border-cyan-100/10" />
      <div className="relative flex w-full items-center justify-between gap-3">
        <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/20 px-3 py-1.5 text-xs font-medium text-cyan-100"><span className={'h-2 w-2 rounded-full ' + (speaking ? 'animate-ping bg-emerald-300' : 'bg-cyan-300')} /> {speaking ? 'TUTOR SPEAKING' : 'AI TUTOR READY'}</span>
        <span className="text-xs text-cyan-100/70">{role}</span>
      </div>
      <div className="relative flex flex-1 flex-col items-center justify-center py-5 text-center">
        <style>{\`
          @keyframes pilotFloat { 0%,100% { transform: translateY(0) rotateY(-4deg); } 50% { transform: translateY(-8px) rotateY(4deg); } }
          @keyframes pilotHead { 0%,100% { transform: rotate(-2deg); } 50% { transform: rotate(2deg) translateY(-3px); } }
          @keyframes pilotArmL { 0%,100% { transform: rotate(12deg); } 50% { transform: rotate(-8deg); } }
          @keyframes pilotArmR { 0%,100% { transform: rotate(-12deg); } 50% { transform: rotate(9deg); } }
          @keyframes pilotMouth { 0%,100% { height: 5px; width: 22px; } 50% { height: 13px; width: 17px; } }
          .pilot-float { animation: pilotFloat 4s ease-in-out infinite; transform-style: preserve-3d; }
          .pilot-speaking .pilot-head { animation: pilotHead 1.8s ease-in-out infinite; transform-origin: center bottom; }
          .pilot-speaking .pilot-mouth { animation: pilotMouth .34s ease-in-out infinite; }
          .pilot-speaking .pilot-arm-left { animation: pilotArmL 2.1s ease-in-out infinite; transform-origin: top center; }
          .pilot-speaking .pilot-arm-right { animation: pilotArmR 2.1s ease-in-out infinite; transform-origin: top center; }
          @media (prefers-reduced-motion: reduce) { .pilot-float,.pilot-speaking .pilot-head,.pilot-speaking .pilot-mouth,.pilot-speaking .pilot-arm-left,.pilot-speaking .pilot-arm-right { animation: none !important; } }
        \`}</style>
        <div className={'pilot-float relative flex h-[270px] w-[280px] items-end justify-center ' + (speaking ? 'pilot-speaking' : '')} style={{ perspective: '900px' }}>
          <div className="absolute bottom-1 h-8 w-48 rounded-[50%] bg-cyan-400/20 blur-xl" />
          <div className="absolute bottom-3 h-5 w-44 rounded-[50%] border border-cyan-200/30 bg-slate-950/70 shadow-[0_0_28px_rgba(34,211,238,0.2)]" />
          <div className="absolute bottom-8 h-[112px] w-[122px] rounded-[34px] border border-slate-300/80 bg-gradient-to-br from-slate-100 via-slate-400 to-slate-700 shadow-[inset_8px_8px_16px_rgba(255,255,255,0.65),inset_-12px_-12px_20px_rgba(15,23,42,0.55),0_15px_24px_rgba(0,0,0,0.35)]">
            <div className="absolute left-1/2 top-3 h-8 w-8 -translate-x-1/2 rounded-full border border-cyan-300/80 bg-cyan-400/20 shadow-[0_0_18px_rgba(34,211,238,0.8)]" />
            <div className="absolute bottom-4 left-1/2 h-2 w-14 -translate-x-1/2 rounded-full bg-slate-700/80" />
            <div className="absolute bottom-2 left-1/2 h-1 w-7 -translate-x-1/2 rounded-full bg-cyan-300/80" />
          </div>
          <div className="pilot-arm-left absolute bottom-[94px] left-[25px] h-[94px] w-[30px] rounded-full border border-slate-300/70 bg-gradient-to-r from-slate-500 via-slate-200 to-slate-600 shadow-lg"><span className="absolute -bottom-3 left-0 h-7 w-7 rounded-xl border border-slate-300 bg-gradient-to-br from-slate-100 to-slate-500" /></div>
          <div className="pilot-arm-right absolute bottom-[94px] right-[25px] h-[94px] w-[30px] rounded-full border border-slate-300/70 bg-gradient-to-r from-slate-500 via-slate-200 to-slate-600 shadow-lg"><span className="absolute -bottom-3 right-0 h-7 w-7 rounded-xl border border-slate-300 bg-gradient-to-br from-slate-100 to-slate-500" /></div>
          <div className="pilot-head absolute bottom-[122px] z-10 h-[116px] w-[154px] rounded-[42%] border-2 border-slate-200 bg-gradient-to-br from-white via-slate-300 to-slate-600 shadow-[inset_9px_9px_18px_rgba(255,255,255,0.9),inset_-12px_-12px_20px_rgba(15,23,42,0.5),0_18px_28px_rgba(0,0,0,0.45)]">
            <div className="absolute -top-5 left-1/2 h-6 w-2 -translate-x-1/2 rounded-full bg-slate-300 shadow-[0_0_12px_rgba(34,211,238,0.9)]" />
            <div className="absolute inset-x-3 top-6 h-[55px] rounded-[35%] border border-slate-500/60 bg-gradient-to-br from-slate-950 via-slate-800 to-blue-950 shadow-[inset_0_2px_10px_rgba(0,0,0,0.9)]">
              <div className="absolute inset-x-4 top-3 flex justify-between"><span className="h-3 w-5 rounded-full bg-cyan-300 shadow-[0_0_14px_#22d3ee]" /><span className="h-3 w-5 rounded-full bg-cyan-300 shadow-[0_0_14px_#22d3ee]" /></div>
              <div className="pilot-mouth absolute bottom-2 left-1/2 h-[5px] w-[22px] -translate-x-1/2 rounded-full bg-cyan-200 shadow-[0_0_12px_#22d3ee]" />
            </div>
            <div className="absolute -left-4 top-10 h-9 w-4 rounded-l-xl border border-slate-300 bg-gradient-to-r from-slate-500 to-slate-200" />
            <div className="absolute -right-4 top-10 h-9 w-4 rounded-r-xl border border-slate-300 bg-gradient-to-l from-slate-500 to-slate-200" />
            <div className="absolute bottom-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-cyan-400/80" />
          </div>
        </div>
        <h3 className="mt-5 text-xl font-bold tracking-tight">PILOT-01</h3>
        <p className="mt-1 text-sm text-cyan-100/75">Your CareerPilot AI robot instructor</p>
        <div className="mt-5 flex h-7 items-center justify-center gap-1" aria-hidden="true">
          {[0,1,2,3,4,5,6,7,8,9,10,11].map((bar) => <span key={bar} className={'w-1 rounded-full bg-cyan-300/90 ' + (speaking ? 'motion-safe:animate-pulse' : '')} style={{ height: speaking ? (8 + ((bar * 9) % 19)) + 'px' : '5px', animationDelay: (bar * 65) + 'ms' }} />)}
        </div>
      </div>
      <div className="relative flex w-full items-center justify-between border-t border-white/10 pt-4 text-xs text-cyan-100/75">
        <span>Lesson {slideIndex + 1} / {lesson.slides.length}</span><span>{Math.round(((slideIndex + 1) / lesson.slides.length) * 100)}% complete</span>
      </div>
    </section>
    <section className="flex flex-col gap-4">
      <div className="rounded-3xl border border-white/10 bg-[#111a31] p-5 shadow-xl sm:p-6">
        <div className="mb-4 flex items-center justify-between gap-3"><span className="text-xs font-semibold uppercase tracking-[0.16em] text-cyan-300">Robot tutor explains</span><span className="rounded-full bg-cyan-400/10 px-3 py-1 text-xs text-cyan-200">Part {slideIndex + 1}</span></div>
        <h3 className="text-2xl font-bold leading-tight text-white sm:text-3xl">{currentSlide.title}</h3>
        <p className="mt-4 border-l-2 border-cyan-400 pl-4 text-base font-semibold leading-7 text-cyan-100">{currentSlide.keyPoint}</p>
        <p className="mt-4 text-sm leading-7 text-slate-300">{currentSlide.explanation}</p>
      </div>
      <div className="rounded-2xl border border-cyan-300/20 bg-cyan-400/[0.07] p-5">
        <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-cyan-200"><Sparkles className="h-4 w-4" /> Visual example</div>
        <p className="mt-3 text-sm leading-7 text-slate-200">{currentSlide.visualIdea}</p>
      </div>
    </section>
  </div>
</div>
          {caption && <div className="border-t border-violet-200 bg-violet-50 px-5 py-3 text-sm text-violet-950 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-100" aria-live="polite"><span className="mr-2 text-xs font-semibold uppercase tracking-wider">Live captions</span>{caption}</div>}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4"><button type="button" onClick={() => { stopSpeech(); setSlideIndex(i => Math.max(0,i-1)); }} disabled={slideIndex===0} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="h-4 w-4" />Previous</button><button type="button" onClick={speakLesson} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white"><Volume2 className="h-4 w-4" />{speaking ? 'Stop narration' : 'Read this slide'}</button><button type="button" onClick={toggleAutoPlay} className="inline-flex items-center gap-2 rounded-lg border border-violet-300 px-3 py-2 text-sm font-medium text-violet-700 dark:border-violet-800 dark:text-violet-200">{autoPlay ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{autoPlay ? 'Stop lesson' : 'Play all slides'}</button><button type="button" onClick={() => { stopSpeech(); setSlideIndex(i => Math.min(lesson.slides.length-1,i+1)); }} disabled={slideIndex===lesson.slides.length-1} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-40 dark:border-slate-700">Next<ChevronRight className="h-4 w-4" /></button></div>
        </div>
        {lesson.sources.length > 0 && <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1326]"><h3 className="font-semibold text-slate-900 dark:text-white">Research sources</h3><ul className="mt-2 space-y-2">{lesson.sources.map((s,i) => <li key={i}><a href={s.url} target="_blank" rel="noreferrer" className="text-sm text-violet-600 underline dark:text-violet-300">{s.title}</a></li>)}</ul></div>}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1326]"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-lg font-semibold text-slate-900 dark:text-white">Knowledge check</h3><p className="text-sm text-slate-500">Answer these questions to review the lesson.</p></div><span className="text-xs text-slate-500">{lesson.quiz.length} questions</span></div><div className="mt-4 space-y-5">{lesson.quiz.map((q,i) => <fieldset key={i} className="space-y-2"><legend className="text-sm font-semibold text-slate-800 dark:text-slate-200">{i+1}. {q.question}</legend>{q.options.map((option,j) => <label key={j} className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700"><input type="radio" name={`question-${i}`} checked={answers[i]===j} disabled={submitted} onChange={() => setAnswers(a => ({...a,[i]:j}))} />{option}</label>)}{submitted && <p className={`text-sm ${answers[i]===q.answerIndex ? 'text-emerald-600' : 'text-amber-600'}`}>{answers[i]===q.answerIndex ? 'Correct. ' : 'Review: '}{q.explanation}</p>}</fieldset>)}</div>{!submitted ? <button type="button" disabled={Object.keys(answers).length!==lesson.quiz.length} onClick={() => setSubmitted(true)} className="mt-5 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-40">Check my answers</button> : <div className="mt-5 flex items-center justify-between rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"><span>Your score: {score} / {lesson.quiz.length}</span><button type="button" onClick={() => {setAnswers({});setSubmitted(false);}} className="inline-flex items-center gap-2"><RotateCcw className="h-4 w-4" />Try again</button></div>}</div>
      </section>}
      <p className="text-xs leading-5 text-slate-500 dark:text-slate-400">The robot is an animated on-screen character that reacts to browser voice playback. It is not a photorealistic AI avatar or generated video.</p>
    </div>
  );
}
