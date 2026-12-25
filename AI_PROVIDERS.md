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

At least one provider key is required. All configured providers are started in parallel, and CareerPilot AI returns the first valid response instead of waiting for every provider. Other in-flight requests are cancelled where possible. Each provider request has an 18-second timeout. The job-search response reports which provider supplied the analysis. This fast-first approach prioritizes response time; it does not combine or cross-check every provider's answer.

The final match percentage is still calculated by CareerPilot AI's existing deterministic frontend scoring function; it is not an average of AI-generated percentages.

Each provider requires its own API account, key, quota, and billing/usage allowance. Adding keys does not make the APIs free.
