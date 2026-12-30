import { useEffect, useState } from 'react';
import { ArrowDown, ArrowRight, Compass, GraduationCap, MapPinned, Play, Rocket, Sparkles, Target, Zap } from 'lucide-react';

type LandingExperienceProps = { onLaunch: () => void };

export function LandingExperience({ onLaunch }: LandingExperienceProps) {
  const [progress, setProgress] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const update = () => {
      const max = Math.max(1, document.documentElement.scrollHeight - window.innerHeight);
      setProgress(Math.min(1, Math.max(0, window.scrollY / max)));
    };
    update();
    window.addEventListener('scroll', update, { passive: true });
    window.addEventListener('resize', update);
    return () => {
      window.removeEventListener('scroll', update);
      window.removeEventListener('resize', update);
    };
  }, []);

  const jumpTo = (id: string) => {
    setMenuOpen(false);
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="cp-landing min-h-screen overflow-hidden bg-[#07101c] text-white">
      <style>{`
        .cp-landing { --cyan:#35d9f4; --blue:#438bff; font-family:Inter,ui-sans-serif,system-ui,sans-serif; }
        .cp-nav { background:rgba(6,17,33,.62); border:1px solid rgba(255,255,255,.15); backdrop-filter:blur(18px); }
        .cp-hero { min-height:100svh; position:relative; isolation:isolate; background:radial-gradient(ellipse at 72% 34%,rgba(255,190,115,.46),transparent 25%),linear-gradient(115deg,#081322 0%,#142d4b 42%,#f19b6b 100%); }
        .cp-sky { position:absolute; inset:0; z-index:-4; background:linear-gradient(180deg,rgba(5,13,25,.15),rgba(5,13,25,.08) 48%,#07101c 100%),radial-gradient(ellipse at 72% 38%,#ffe0a7 0%,#e9a37d 13%,#45698d 42%,#0b1b30 75%); }
        .cp-mountain { position:absolute; z-index:-3; bottom:28%; width:75%; height:48%; left:-8%; background:linear-gradient(135deg,#1c3449,#071323 72%); clip-path:polygon(0 100%,13% 47%,24% 70%,42% 8%,56% 58%,70% 24%,100% 100%); filter:drop-shadow(0 0 24px #0b1828); }
        .cp-city { position:absolute; z-index:-2; right:2%; bottom:31%; width:44%; height:36%; opacity:.8; background:repeating-linear-gradient(90deg,transparent 0 4%,rgba(12,28,48,.9) 4.2% 7%,transparent 7.2% 10%),linear-gradient(0deg,#0b192b,transparent); clip-path:polygon(0 100%,0 45%,7% 45%,7% 18%,13% 18%,13% 52%,21% 52%,21% 5%,27% 5%,27% 42%,35% 42%,35% 26%,42% 26%,42% 48%,51% 48%,51% 0,58% 0,58% 55%,66% 55%,66% 19%,73% 19%,73% 44%,82% 44%,82% 10%,88% 10%,88% 55%,100% 55%,100% 100%); }
        .cp-road { position:absolute; z-index:-1; bottom:-15%; left:50%; width:min(1100px,120vw); height:62%; transform:translateX(-50%) perspective(420px) rotateX(58deg); transform-origin:bottom; border-radius:50% 50% 0 0; background:linear-gradient(90deg,#101b2b 0%,#29384a 48%,#101b2b 100%); box-shadow:0 -12px 60px rgba(53,217,244,.22),inset 0 12px 0 rgba(255,255,255,.12); border-top:3px solid rgba(90,204,255,.8); }
        .cp-road:before,.cp-road:after { content:'';position:absolute;top:0;bottom:0;width:3px;background:linear-gradient(transparent,#54e8ff,transparent);box-shadow:0 0 18px #35d9f4; }
        .cp-road:before{left:18%}.cp-road:after{right:18%}
        .cp-roadline { position:absolute; z-index:0; left:50%; bottom:0; width:5px; height:48%; transform:translateX(-50%); background:repeating-linear-gradient(180deg,#d7f8ff 0 32px,transparent 32px 72px); opacity:.85; animation:cp-drive 1.4s linear infinite; mask-image:linear-gradient(transparent,#000); }
        .cp-car { position:absolute; z-index:1; bottom:5%; left:57%; width:clamp(120px,18vw,240px); height:76px; transform:translateX(-50%); border-radius:48% 48% 18% 18%; background:linear-gradient(160deg,#8da8bf,#172c43 52%,#050b13); border:1px solid rgba(130,222,255,.8); box-shadow:0 0 28px rgba(49,201,255,.35),0 24px 38px #02060b; }
        .cp-car:before{content:'';position:absolute;left:19%;right:19%;top:-22px;height:38px;border-radius:55% 55% 10% 10%;background:linear-gradient(135deg,#203b55,#0a1420);border:1px solid #7bb4d2}
        .cp-car:after{content:'';position:absolute;left:9%;right:9%;bottom:12px;height:5px;background:#ff5368;box-shadow:0 0 16px #ff5368;border-radius:8px}
        .cp-gate { border:1px solid rgba(85,225,255,.7);background:rgba(5,25,44,.52);box-shadow:0 0 28px rgba(43,199,255,.25),inset 0 0 24px rgba(43,199,255,.1);backdrop-filter:blur(10px); }
        .cp-float { animation:cp-float 5s ease-in-out infinite; }
        .cp-float-delay { animation:cp-float 5.8s ease-in-out 1s infinite; }
        .cp-reveal { opacity:0; transform:translateY(24px); animation:cp-rise .8s .12s ease forwards; }
        @keyframes cp-drive{to{background-position:0 72px}}
        @keyframes cp-float{0%,100%{transform:translateY(0)}50%{transform:translateY(-12px)}}
        @keyframes cp-rise{to{opacity:1;transform:translateY(0)}}
        .cp-progress { transform-origin:left; transform:scaleX(var(--cp-progress)); }
        @media(prefers-reduced-motion:reduce){.cp-roadline,.cp-float,.cp-float-delay{animation:none!important}.cp-reveal{opacity:1;transform:none;animation:none}}
        @media(max-width:700px){.cp-city{width:80%;right:-15%;height:25%;bottom:28%}.cp-mountain{width:110%;height:35%;bottom:28%}.cp-road{height:42%;width:150vw}.cp-car{left:58%;bottom:4%;height:52px}.cp-gate{font-size:11px}}
      `}</style>
      <div className="fixed top-0 left-0 right-0 z-50 h-1 bg-white/10"><div className="cp-progress h-full bg-cyan-300" style={{ '--cp-progress': progress } as React.CSSProperties} /></div>
      <section id="home" className="cp-hero flex min-h-screen flex-col">
        <div className="cp-sky"/><div className="cp-mountain"/><div className="cp-city"/><div className="cp-road"/><div className="cp-roadline"/><div className="cp-car"/>
        <header className="relative z-20 mx-auto flex w-full max-w-7xl items-center justify-between px-5 py-5 md:px-8">
          <a href="#home" className="flex items-center gap-3 text-xl font-black tracking-tight"><span className="grid h-11 w-11 place-items-center rounded-full border border-cyan-300/60 bg-slate-950/50 text-cyan-300"><Compass size={27}/></span><span>CareerPilot <b className="text-cyan-300">AI</b></span></a>
          <nav className="cp-nav hidden items-center gap-7 rounded-full px-7 py-3 text-sm text-slate-100 md:flex"><button onClick={()=>jumpTo('home')}>Home</button><button onClick={()=>jumpTo('journey')}>Features</button><button onClick={()=>jumpTo('about')}>About</button></nav>
          <button onClick={onLaunch} className="rounded-full bg-cyan-300 px-5 py-3 text-sm font-extrabold text-slate-950 shadow-[0_0_28px_#35d9f477] transition hover:scale-105">Launch App <ArrowRight className="ml-2 inline" size={16}/></button>
          <button aria-label="Open menu" className="ml-2 rounded-lg border border-white/20 p-2 md:hidden" onClick={()=>setMenuOpen(!menuOpen)}>☰</button>
        </header>
        {menuOpen && <div className="cp-nav absolute right-5 top-20 z-30 grid gap-3 rounded-xl p-4 md:hidden"><button onClick={()=>jumpTo('journey')}>Features</button><button onClick={()=>jumpTo('about')}>About</button></div>}
        <div className="relative z-10 mx-auto grid w-full max-w-7xl flex-1 items-center gap-8 px-5 pb-28 pt-8 md:grid-cols-[1.08fr_.92fr] md:px-8 md:pb-32">
          <div className="cp-reveal max-w-2xl">
            <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-cyan-300/40 bg-slate-950/45 px-4 py-2 text-xs font-bold text-cyan-200 backdrop-blur"><Sparkles size={15}/> YOUR AI CAREER COMPANION <span className="text-white/50">· Learn · Analyze · Achieve</span></div>
            <h1 className="text-5xl font-black leading-[1.02] tracking-tight sm:text-6xl lg:text-7xl">Chart the path to your <span className="bg-gradient-to-r from-cyan-200 to-sky-400 bg-clip-text text-transparent">next role.</span></h1>
            <p className="mt-6 max-w-xl text-base leading-7 text-slate-200 md:text-lg">Understand your skills, discover what to improve, and follow a clear learning roadmap toward your career goals.</p>
            <div className="mt-8 flex flex-wrap gap-3"><button onClick={onLaunch} className="rounded-full bg-gradient-to-r from-cyan-300 to-sky-400 px-7 py-4 font-extrabold text-slate-950 shadow-[0_0_36px_#35d9f455] transition hover:-translate-y-1"><Rocket className="mr-2 inline" size={18}/> Launch CareerPilot <ArrowRight className="ml-2 inline" size={17}/></button><button onClick={()=>jumpTo('journey')} className="rounded-full border border-white/30 bg-slate-950/35 px-7 py-4 font-bold backdrop-blur transition hover:bg-white/10"><Play className="mr-2 inline" size={16}/> Explore features</button></div>
            <div className="mt-9 flex flex-wrap gap-3 text-xs text-slate-200"><span className="rounded-full border border-white/15 bg-slate-950/35 px-4 py-2">● System online</span><span className="rounded-full border border-white/15 bg-slate-950/35 px-4 py-2"><Zap className="mr-1 inline text-cyan-300" size={13}/> AI-powered career guidance</span></div>
          </div>
          <div className="relative hidden h-[430px] md:block">
            <div className="cp-gate cp-float absolute left-0 top-[48%] rounded-2xl p-5 text-center"><GraduationCap className="mx-auto mb-2 text-cyan-300" size={30}/><b>Skill assessment</b><p className="mt-1 text-xs text-slate-200">Know your strengths</p></div>
            <div className="cp-gate cp-float-delay absolute right-0 top-[27%] rounded-2xl p-5 text-center"><Target className="mx-auto mb-2 text-violet-300" size={30}/><b>Gap diagnostics</b><p className="mt-1 text-xs text-slate-200">See what to improve</p></div>
            <div className="cp-gate cp-float absolute right-[8%] bottom-[5%] rounded-2xl p-5 text-center"><MapPinned className="mx-auto mb-2 text-emerald-300" size={30}/><b>Learning roadmap</b><p className="mt-1 text-xs text-slate-200">Move toward your goal</p></div>
          </div>
        </div>
        <button onClick={()=>jumpTo('journey')} className="absolute bottom-5 left-1/2 z-10 -translate-x-1/2 text-center text-xs text-white/75"><span className="block mb-1"><ArrowDown className="mx-auto animate-bounce"/></span>Scroll to explore</button>
      </section>
      <section id="journey" className="relative bg-gradient-to-b from-[#07101c] via-[#0c1c30] to-[#081321] px-5 py-24 md:px-8">
        <div className="mx-auto max-w-7xl"><div className="max-w-2xl"><p className="text-xs font-bold uppercase tracking-[.25em] text-cyan-300">Your journey, made clearer</p><h2 className="mt-4 text-4xl font-black md:text-5xl">Three steps. One direction: <span className="text-cyan-300">forward.</span></h2><p className="mt-5 text-slate-300">A practical set of tools to help you understand where you are and plan what comes next.</p></div>
          <div className="mt-12 grid gap-5 md:grid-cols-3">
            <article className="cp-gate rounded-3xl p-7 transition duration-300 hover:-translate-y-2"><GraduationCap className="mb-5 text-cyan-300" size={34}/><h3 className="text-xl font-bold">Skill assessment</h3><p className="mt-3 leading-7 text-slate-300">Organise your skills and understand the strengths you can build on.</p></article>
            <article className="cp-gate rounded-3xl p-7 transition duration-300 hover:-translate-y-2"><Target className="mb-5 text-violet-300" size={34}/><h3 className="text-xl font-bold">Gap diagnostics</h3><p className="mt-3 leading-7 text-slate-300">Compare your current skills with your target role and identify learning priorities.</p></article>
            <article className="cp-gate rounded-3xl p-7 transition duration-300 hover:-translate-y-2"><MapPinned className="mb-5 text-emerald-300" size={34}/><h3 className="text-xl font-bold">Learning roadmap</h3><p className="mt-3 leading-7 text-slate-300">Turn your priorities into a step-by-step plan with useful resources.</p></article>
          </div>
          <div className="mt-14 flex flex-col items-center justify-between gap-6 rounded-3xl border border-cyan-300/20 bg-cyan-300/5 p-8 text-center md:flex-row md:text-left"><div><h3 className="text-2xl font-black">Ready to take the next step?</h3><p className="mt-2 text-slate-300">Open your workspace and start building your career plan.</p></div><button onClick={onLaunch} className="shrink-0 rounded-full bg-cyan-300 px-7 py-4 font-extrabold text-slate-950">Launch CareerPilot <ArrowRight className="ml-2 inline" size={17}/></button></div>
        </div>
      </section>
      <footer id="about" className="border-t border-white/10 bg-[#050c15] px-5 py-8 text-center text-sm text-slate-400"><span className="font-bold text-white">CareerPilot <span className="text-cyan-300">AI</span></span><p className="mt-2">A clearer route from learning to your next opportunity.</p></footer>
    </div>
  );
}
