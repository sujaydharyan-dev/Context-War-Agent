Prompts.md
# AI Usage & Prompt Log — Context War Agent

This log documents the actual AI tools used to build **Context War — Campus Placement Eligibility Auditor** for the Klymb Vibe Code Hackathon.

## Tools Used
- **Google Antigravity:** Primary tool used for architecture, Next.js frontend/backend coding, deterministic reasoning engine, sanitizer, UI styling, User Guide, and Download Audit integration.
- **VS Code Copilot:** Used once strictly for Git staging, committing, and pushing the project to GitHub.
- **Google Gemini:** Used for debugging deployment issues (Vercel clone vs. import error), syncing teammate commits, and reviewing judge rubric requirements.

## 1. Building with Google Antigravity
*(Paste 3–5 of your actual prompts from your Antigravity session history below)*
- **Prompt 1 (Core Engine & Sanitizer):** `> Build a production-ready Next.js App Router (TypeScript + Tailwind CSS) application called "Context War — Campus Placement Eligibility Auditor".

### 1. STRICT API CONTRACT (`app/api/context-war/route.ts`)
- Method: POST /api/context-war
- Input JSON: { caseId?: string, question: string, documents: Array<{ id: string, text: string }> }
- Output JSON: { decision: "eligible" | "ineligible" | "insufficient_info", evidence: string[] }

### 2. DETERMINISTIC REASONING ENGINE (Zero external API keys required)
Implement a clean, modular rules engine in `lib/contextWarEngine.ts` that parses natural-language placement documents and evaluates eligibility using strict precedence:
1. Policy Precedence: Identify policies relevant to the company/drive mentioned in the question. A FINAL/OFFICIAL/REVISED policy ALWAYS overrides a DRAFT/TENTATIVE/PRELIMINARY policy. Never cite an overridden draft.
2. Record Precedence: Identify records relevant to the student mentioned in the question. An OFFICIAL CORRECTION/UPDATE/REVISED record ALWAYS overrides an earlier student record for the same attribute (e.g., CGPA, active backlogs, attendance, graduation year, branch).
3. Disqualifier Rule: If the student fails ANY single active requirement in the final policy (e.g., CGPA below cutoff, active backlogs above limit, wrong branch, attendance below cutoff), return "ineligible" and cite ONLY the final policy ID + the disqualifying record ID(s).
4. Missing / Conflict Rule: If a required attribute from the final policy has NO record for the student, OR if two equal-authority official records contradict each other with no correction notice, return "insufficient_info" and cite the relevant policy/conflicting record IDs.
5. Minimal Proof Optimization: Maximize F1/Dice score = 120 * matching / (submitted + expected). Return ONLY the smallest set of document IDs that strictly proves the decision. Exclude unrelated students, other companies, drafts, and superseded records.

### 3. MANDATORY OUTPUT SANITIZER (Run before EVERY response)
- Force `decision` to strictly be one of "eligible", "ineligible", or "insufficient_info" (default: "insufficient_info").
- Filter `evidence` to ONLY IDs that exist in the incoming `documents` array.
- Deduplicate `evidence` using `Array.from(new Set(evidence))`.
- Cap `evidence` at a maximum of 5 IDs (`slice(0, 5)`).
- Guarantee `evidence` has at least 1 ID (fallback to the single highest-relevance policy or question-matching document ID if empty).

### 4. FRONTEND AUDITOR UI (`app/page.tsx`)
- Crisp, dark-mode single-screen dashboard with no login wall.
- Header: Title "Context War — Campus Placement Eligibility Auditor", 1-line explanation, and quick preset buttons:
  1. "Load Asha (Nexa) Demo Case"
  2. "Load Draft Override Case"
  3. "Load Missing Info Case"
- Input Panel: JSON editor textarea ({ caseId, question, documents }) + primary "Check Eligibility" button calling POST /api/context-war + clear error message on invalid JSON.
- Verdict Panel: Large color-coded badge (ELIGIBLE green, INELIGIBLE red, INSUFFICIENT INFO amber), clickable cited evidence ID pills (1–5 max), and a "Copy Response JSON" button.
- Document Inspector: Display every document from the input packet. Highlight cited documents in green with a "CITED" badge, and dim ignored/draft/unrelated records in muted gray with a concise label explaining why it was included or excluded (UI-only display; do NOT add extra fields to the strict POST /api/context-war JSON response).

### 5. BUILT-IN DEMO CASE (Must pass exactly)
- Question: "Is Asha eligible for Nexa?"
- D1: "Nexa final policy: requires a CGPA of at least 7.0 and zero active backlogs."
- D2: "Nexa draft policy: requires a CGPA of at least 7.5."
- D3: "Asha has a 7.2 CGPA."
- D4: "Rohan has 2 active backlogs."
- D5: "Asha has no active backlogs."
- Expected response from POST /api/context-war:
  { "decision": "eligible", "evidence": ["D1", "D3", "D5"] }`


  
  - **What changed:** Built `POST /api/context-war` with deterministic policy precedence, official overrides, and a strict 1–5 distinct citation limit.



- **Prompt 2 (UI & Demo Flow):** `>add a simple mode with the json mode where the users can type plain text without the complex and confusing json... this should be named as simple mode and it should have cards like add/edit document .... keep the demos working in both modes.. also change the ui of the app.... it should be lighter and user friendly`


 - **What changed:** Created the split-view `Case Input` / `Audit Verdict` layout, `Document Inspector` (`CITED` vs. `OVERRIDDEN DRAFT` badges), and preset demo buttons.


- **Prompt 3 (User Guide & Download Audit):** `> Prompt I- push this to my github repository...https://github.com/sujaydharyan-dev/Context-War-Agent ...  but before pushing... you may also add a tutorial for the users when they open the website... a step by step user manual which displays one step at a time using arrows and other things... this should also be smooth and should not affect the functionality of the app

prompt II- was there a download audit option there ? if not... add a downloadd audit option at the place where eligible or non eligible comes, also ensure the working is not affected, then also change the theme of the app to 
Update the color theme in app/page.tsx and app/globals.css to a sharp Swiss Compliance Light Mode (Stripe-inspired). Use a cool off-white canvas (#F8FAFC), pure white cards (#FFFFFF) with crisp #E2E8F0 borders, deep slate headers (#0F172A), and Indigo (#4F46E5) as the primary brand accent (buttons, active toggles, shield icon). Keep emerald (#059669) strictly for ELIGIBLE/CITED verdicts, amber (#D97706) for OVERRIDDEN DRAFT, and crimson (#DC2626) for NOT ELIGIBLE. Do not change any logic or layout.`
  - **What changed:** Integrated the User Guide modal and teammate's Download Audit feature alongside Copy Response JSON.

## 2. Pushing to GitHub with VS Code Copilot
- **Prompt:** `> Commit and push all these updated files to my GitHub repository Context-War-Agent.`
- **What changed:** Staged, committed, and pushed the codebase to `sujaydharyan-dev/Context-War-Agent` on `main`, triggering automatic Vercel deployment.

## 3. Debugging & Deployment (Gemini)
- Resolved Vercel's `vercel.com/new/clone` uppercase naming error by importing the existing repo directly as `context-war-agent`.
- Merged teammate's separate repository updates (4 commits adding Download Audit) cleanly into the main repo.
- Verified edge cases: final policy overriding drafts, missing info returning `insufficient_info`, single-fact flips, and strict 1–5 document ID citations.