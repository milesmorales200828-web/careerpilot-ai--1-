# CareerPilot AI

CareerPilot AI is an intelligent career guidance platform that collects user profile and skill data, runs transparent weighted job match calculations, compares skill gaps, generates personalized learning roadmaps with verified links, and includes a context-aware AI Career Chatbox.

## Running in VS Code (Local Setup)

### Prerequisites
- **Node.js 20+** (Node.js 22+ recommended if running `npm start`)
- **VS Code**
- A **Gemini API key** from [Google AI Studio](https://aistudio.google.com/apikey)

### Step-by-Step Setup

1. **Open the project folder** in VS Code (`File > Open Folder...`).
2. **Create your `.env` file** in the root directory by copying `.env.example`:
   ```bash
   cp .env.example .env
   ```
   (On Windows PowerShell: `Copy-Item .env.example .env`)
3. **Add your Gemini API key** inside `.env`:
   ```env
   GEMINI_API_KEY="your_actual_gemini_api_key_here"
   ```
4. **Install dependencies** in the VS Code terminal (`Ctrl+\`` / `Cmd+\``):
   ```bash
   npm install
   ```
   *(If Windows PowerShell blocks `npm.ps1`, open a **Command Prompt** terminal in VS Code, run `npm.cmd install` and `npm.cmd run dev`, or allow scripts once in PowerShell with `Set-ExecutionPolicy -Scope CurrentUser -ExecutionPolicy RemoteSigned`.)*
5. **Start the app**:
   - Either press **`F5`** in VS Code (uses `.vscode/launch.json` and opens the browser automatically), **or**
   - Run in the VS Code terminal:
     ```bash
     npm run dev
     ```
6. Open **`http://localhost:3000`** in your browser.

> **Note:** Both the React frontend and the Express `/api/*` backend run together on `http://localhost:3000`. Do not use the VS Code "Live Server" extension on `index.html`, because the `/api/ai/*` endpoints require `npm run dev` (`tsx server.ts`).
>
> **Google Sign-In locally:** If clicking **Sign In with Google** shows `auth/unauthorized-domain`, make sure you are opening `http://localhost:3000` (not `127.0.0.1`), and add `localhost` under **Firebase Console → Authentication → Settings → Authorized domains**. All AI features also work locally without signing in.

### Other Useful Commands

```bash
# TypeScript type-check
npm run lint

# Build production bundle
npm run build

# Run production build (Node.js 22+)
npm start
```

## Key Modules

1. **First-Time Onboarding & User Profile**: Collects personal details, location, education, work experience, interests, skills slot, and career preferences up front (editable anytime).
2. **Overview Dashboard**: Includes a prominent home search bar to analyze job roles or ask AI directly, plus KPI cards, saved jobs, and roadmap tracking.
3. **Skill Assessment**: Unlimited technical and soft skill inventory with Beginner, Intermediate, and Advanced proficiency levels.
4. **AI Job Eligibility Analysis**: Multi-industry career guidance sorted by a transparent weighted scoring model (`55%` Technical Skills, `15%` Soft Skills, `15%` Education Alignment, `15%` Experience Alignment).
5. **Job Search**: Role-specific diagnostics for any profession (Software Developer, Data Analyst, Cybersecurity Analyst, Accountant, Mechanical Engineer, Digital Marketer, HR Executive, Government Jobs, etc.).
6. **Skill Gap Analysis**: Color-coded comparison dashboard (Available, Needs Assessment, Missing) with charts and actionable recommendations.
7. **RESOURCES & Roadmap**: Personalized beginner-to-advanced learning sequence with verified free and optional paid links and milestone progress tracking.
8. **AI Career Chatbox**: Docked floating chatbox available on every view plus a full-screen Career Assistant view.

