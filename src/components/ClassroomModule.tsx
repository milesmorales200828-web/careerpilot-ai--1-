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
  const [visualImage, setVisualImage] = useState('');
  const [visualLoading, setVisualLoading] = useState(false);

  const currentSlide = lesson?.slides[slideIndex];
  const score = useMemo(() => lesson?.quiz.reduce((n, q, i) => n + (answers[i] === q.answerIndex ? 1 : 0), 0) ?? 0, [lesson, answers]);

  useEffect(() => {
    if (!currentSlide) { setVisualImage(''); return; }
    let cancelled = false;
    setVisualImage('');
    setVisualLoading(true);
    void postJson<{ imageDataUrl: string }>('/api/ai/classroom/visual', {
      role, topic, level, title: currentSlide.title,
      keyPoint: currentSlide.keyPoint, explanation: currentSlide.explanation,
      visualIdea: currentSlide.visualIdea,
    }).then(result => {
      if (!cancelled) setVisualImage(result.imageDataUrl);
    }).catch(err => {
      if (!cancelled) setError(err instanceof Error ? err.message : 'Could not generate this lesson visual.');
    }).finally(() => { if (!cancelled) setVisualLoading(false); });
    return () => { cancelled = true; };
  }, [currentSlide, role, topic, level]);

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
<div className="rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800 dark:border-violet-900 dark:bg-violet-950/30 dark:text-violet-200"><span className="font-semibold">AI Visual Lessons</span><p className="mt-1 text-xs opacity-80">Each slide gets its own topic-matched AI illustration, explanation, narration and captions.</p></div>
        </div>
        {error && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700 dark:bg-red-950/30 dark:text-red-300">{error}</p>}
        <button disabled={loading} className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white hover:bg-violet-500 disabled:opacity-60">{loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{loading ? 'Researching and preparing your lesson…' : 'Generate AI lesson'}</button>
      </form>

      {loading && <div className="rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-800 dark:border-violet-900 dark:bg-violet-950/30 dark:text-violet-200">The AI is gathering reference material and structuring your lesson. This can take a little while.</div>}

      {lesson && currentSlide && <section className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-wider text-violet-600">Your generated lesson</p><h2 className="mt-1 text-2xl font-bold text-slate-900 dark:text-white">{lesson.title}</h2><p className="mt-2 max-w-3xl text-sm text-slate-600 dark:text-slate-400">{lesson.summary}</p></div><span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">{level} level</span></div>
        <div className="grid gap-3 sm:grid-cols-3">{lesson.objectives.map((o,i) => <div key={i} className="rounded-xl border border-slate-200 bg-white p-3 text-sm text-slate-700 dark:border-slate-800 dark:bg-[#0D1326] dark:text-slate-300"><CheckCircle2 className="mb-2 h-4 w-4 text-emerald-500" />{o}</div>)}</div>
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#0D1326]">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3 dark:border-slate-800"><span className="text-sm font-semibold text-slate-700 dark:text-slate-200">AI Visual Lesson</span><span className="text-xs text-slate-500">Slide {slideIndex + 1} of {lesson.slides.length}</span></div>
          <div className="h-1.5 bg-slate-100 dark:bg-slate-800"><div className="h-full rounded-r-full bg-violet-500 transition-all duration-500" style={{ width: `${((slideIndex + 1) / lesson.slides.length) * 100}%` }} /></div>
          <div className="grid gap-5 bg-slate-950 p-4 text-white sm:p-6 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)]">
            <div className="flex min-h-[300px] items-center justify-center overflow-hidden rounded-2xl border border-white/10 bg-slate-900">
              {visualLoading ? <div className="flex flex-col items-center gap-3 p-8 text-center text-slate-300"><Loader2 className="h-8 w-8 animate-spin text-violet-300" /><p className="text-sm">Creating an illustration for this lesson…</p></div> : visualImage ? <img src={visualImage} alt={`AI-generated educational illustration for ${currentSlide.title}`} className="h-full max-h-[520px] w-full object-contain" /> : <div className="p-8 text-center text-sm text-slate-300">Visual unavailable. Read the explanation and use the narration controls.</div>}
            </div>
            <div className="flex flex-col justify-center rounded-2xl border border-white/10 bg-[#111a31] p-5 sm:p-6">
              <div className="mb-4 flex items-center justify-between gap-3"><span className="text-xs font-semibold uppercase tracking-[0.16em] text-violet-300">Visual explanation</span><span className="rounded-full bg-violet-400/10 px-3 py-1 text-xs text-violet-200">Part {slideIndex + 1}</span></div>
              <h3 className="text-2xl font-bold leading-tight text-white sm:text-3xl">{currentSlide.title}</h3>
              <p className="mt-4 border-l-2 border-violet-400 pl-4 text-base font-semibold leading-7 text-violet-100">{currentSlide.keyPoint}</p>
              <p className="mt-4 text-sm leading-7 text-slate-300">{currentSlide.explanation}</p>
              <div className="mt-4 rounded-xl border border-white/10 bg-white/5 p-3"><p className="text-xs font-semibold uppercase tracking-wider text-violet-200">What the picture shows</p><p className="mt-2 text-sm leading-6 text-slate-300">{currentSlide.visualIdea}</p></div>
              <div className="mt-4 flex items-center gap-2 text-xs text-slate-400"><span className={'h-2 w-2 rounded-full ' + (speaking ? 'animate-pulse bg-emerald-400' : 'bg-violet-300')} />{speaking ? 'Narration in progress' : 'Ready for narration'}</div>
            </div>
          </div>
          {caption && <div className="border-t border-violet-200 bg-violet-50 px-5 py-3 text-sm text-violet-950 dark:border-violet-900 dark:bg-violet-950/40 dark:text-violet-100" aria-live="polite"><span className="mr-2 text-xs font-semibold uppercase tracking-wider">Live captions</span>{caption}</div>}
          <div className="flex flex-wrap items-center justify-between gap-3 p-4"><button type="button" onClick={() => { stopSpeech(); setSlideIndex(i => Math.max(0,i-1)); }} disabled={slideIndex===0} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-40 dark:border-slate-700"><ChevronLeft className="h-4 w-4" />Previous</button><button type="button" onClick={speakLesson} className="inline-flex items-center gap-2 rounded-lg bg-violet-600 px-4 py-2 text-sm font-medium text-white"><Volume2 className="h-4 w-4" />{speaking ? 'Stop narration' : 'Read this slide'}</button><button type="button" onClick={toggleAutoPlay} className="inline-flex items-center gap-2 rounded-lg border border-violet-300 px-3 py-2 text-sm font-medium text-violet-700 dark:border-violet-800 dark:text-violet-200">{autoPlay ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{autoPlay ? 'Stop lesson' : 'Play all slides'}</button><button type="button" onClick={() => { stopSpeech(); setSlideIndex(i => Math.min(lesson.slides.length-1,i+1)); }} disabled={slideIndex===lesson.slides.length-1} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-3 py-2 text-sm disabled:opacity-40 dark:border-slate-700">Next<ChevronRight className="h-4 w-4" /></button></div>
        </div>
        {lesson.sources.length > 0 && <div className="rounded-xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#0D1326]"><h3 className="font-semibold text-slate-900 dark:text-white">Research sources</h3><ul className="mt-2 space-y-2">{lesson.sources.map((s,i) => <li key={i}><a href={s.url} target="_blank" rel="noreferrer" className="text-sm text-violet-600 underline dark:text-violet-300">{s.title}</a></li>)}</ul></div>}
        <div className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#0D1326]"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-lg font-semibold text-slate-900 dark:text-white">Knowledge check</h3><p className="text-sm text-slate-500">Answer these questions to review the lesson.</p></div><span className="text-xs text-slate-500">{lesson.quiz.length} questions</span></div><div className="mt-4 space-y-5">{lesson.quiz.map((q,i) => <fieldset key={i} className="space-y-2"><legend className="text-sm font-semibold text-slate-800 dark:text-slate-200">{i+1}. {q.question}</legend>{q.options.map((option,j) => <label key={j} className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-3 text-sm dark:border-slate-700"><input type="radio" name={`question-${i}`} checked={answers[i]===j} disabled={submitted} onChange={() => setAnswers(a => ({...a,[i]:j}))} />{option}</label>)}{submitted && <p className={`text-sm ${answers[i]===q.answerIndex ? 'text-emerald-600' : 'text-amber-600'}`}>{answers[i]===q.answerIndex ? 'Correct. ' : 'Review: '}{q.explanation}</p>}</fieldset>)}</div>{!submitted ? <button type="button" disabled={Object.keys(answers).length!==lesson.quiz.length} onClick={() => setSubmitted(true)} className="mt-5 rounded-xl bg-violet-600 px-5 py-3 text-sm font-semibold text-white disabled:opacity-40">Check my answers</button> : <div className="mt-5 flex items-center justify-between rounded-xl bg-emerald-50 p-4 text-sm text-emerald-800 dark:bg-emerald-950/30 dark:text-emerald-200"><span>Your score: {score} / {lesson.quiz.length}</span><button type="button" onClick={() => {setAnswers({});setSubmitted(false);}} className="inline-flex items-center gap-2"><RotateCcw className="h-4 w-4" />Try again</button></div>}</div>
      </section>}
    </div>
  );
}
