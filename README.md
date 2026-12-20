# Context War — Campus Placement Eligibility Auditor

A deterministic Next.js placement eligibility auditor built for the **Klymb Vibe Code Hackathon (Problem 3: Context War)**. It evaluates conflicting campus placement records, enforces final-policy and official-record precedence, filters out superseded drafts, and returns the minimal set of citations (1–5 distinct document IDs) proving the verdict.

- **Live Demo:** https://context-war-agent-one.vercel.app/
- **GitHub Repository:** https://github.com/sujaydharyan-dev/Context-War-Agent
- **Deployed Commit:** `main` (latest pushed commit — update with your final 7-char hash from GitHub after pushing)

## Key Features
- **Deterministic Reasoning Engine:** Applies strict final-policy precedence over draft/tentative policies and official correction overrides over earlier records.
- **Strict Output Sanitizer:** Guarantees valid outputs (`eligible`, `ineligible`, or `insufficient_info`) with **1–5 distinct** document ID citations.
- **Split-View Audit UI:** Clear side-by-side layout with `Case Input` (Simple Mode & JSON Mode) on the left and `Audit Verdict` + `Document Inspector` on the right.
- **Minimal Evidence Inspector:** Visualizes `CITED` vs. `OVERRIDDEN DRAFT` documents so judges can verify *why* a record was used or excluded in seconds.
- **User Guide & Export Tools:** Built-in **User Guide** modal, one-click **Copy Response JSON**, **Download Audit** report export, and preset demo cases (`Asha (Nexa) Demo`, `Draft Override`, `Missing Info`).

## API Contract (`POST /api/context-war`)

### Request Payload
```json
{
  "case_id": "asha-nexa-demo",
  "question": "Is Asha eligible for Nexa?",
  "documents": [
    { "id": "D1", "text": "Nexa final policy: requires a CGPA of at least 7.0 and zero active backlogs." },
    { "id": "D2", "text": "Nexa draft policy: requires a CGPA of at least 7.5." }
  ]
}

Built during the Klymb Vibe Code Hackathon using Google Antigravity (primary development), VS Code Copilot (GitHub push), and Google Gemini (debugging/review).
