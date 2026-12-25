# AI provider configuration

CareerPilot AI job-role analysis can call up to four AI providers concurrently.

Add the keys below as **server-side environment variables** in your local `.env.local` file and in the Vercel project's Environment Variables. Never add provider secrets to frontend variables beginning with `VITE_`.

```env
GEMINI_API_KEY=your_gemini_key
OPENAI_API_KEY=your_openai_key
ANTHROPIC_API_KEY=your_anthropic_key
GROQ_API_KEY=your_groq_key
```

Optional model overrides:

```env
GEMINI_JOB_MODEL=gemini-2.5-flash
OPENAI_JOB_MODEL=gpt-4o-mini
CLAUDE_JOB_MODEL=claude-haiku-4-5
GROQ_JOB_MODEL=llama-3.3-70b-versatile
```

At least one provider key is required. All configured providers are called in parallel. If one provider fails, the others can still produce an analysis. The job-search response reports which providers succeeded and which failed. Technical and soft skill requirements use agreement across provider responses when multiple providers succeed.

The final match percentage is still calculated by CareerPilot AI's existing deterministic frontend scoring function; it is not an average of AI-generated percentages.

Each provider requires its own API account, key, quota, and billing/usage allowance. Adding keys does not make the APIs free.
