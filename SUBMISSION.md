# BriefReady | Round 3 product report
Team QUANTIX | CodeCrafters India 2026

## A client changed their mind. What did the team agree to?
A freelancer receives "Build a bakery website. Include online payments." The client later writes "Exclude online payments." Both messages matter. BriefReady lets the reviewer inspect the conflict, choose whether to accept the change, and reopen the record of that decision.

## Try it as a judge
Open Start.html and enter the workspace as a guest. Analyze the bakery request above. Paste the second message as a clarification and preview its effect. Inspect the old and new quotations. Reject the change first and check the brief. Then propose a different clarification, such as "Launch by May 20." Approve it, refresh and inspect the revision history.

## From Round 2 to Round 3
Round 2 turned one request into an editable brief, checklist and ranked questions with source highlights. Round 3 extends that workflow through the next client conversation. Each proposed revision requires a reviewer decision before it changes accepted scope.

---
## The three commitments delivered
Advanced ScopeGuard compares a clarification with accepted requirements and flags conflicting inclusions, exclusions or constraints. Both original and reply evidence retain source text and offsets. A reviewer can check which message supports each side of a change.

Interactive Decision Leverage shows the dependencies behind open questions. Answer a deadline or budget question, preview the answer and approve it. The queue recomputes its priorities. Tentative or unrelated answers can leave a question open.

ScopeLedger proposes additions, removals and modifications and records approval or rejection. The original analysis stays available alongside accepted changes. Guest draft recovery and saved-project history allow the reviewer to resume after a refresh.

## One reply, two decisions
Choose Try a client scope change, Review a clarification, Use sample client reply and Preview changes. The client wants to drop payments and add a newsletter. Uncheck the payment removal. The confirmation draft now defers that request. Approve the signup and inspect the checklist. Both features remain, and the history records the deferred request.

## Other shipped features
Paste a client request or load a sample. Inspect evidence, edit the brief and questions, track checklist completion, copy sections and export Markdown. Device-local profiles support encrypted project saves. A standalone HTML edition runs without a network connection.

---
## Architecture and implementation
The Node edition exposes an analysis API. The TypeScript rules engine extracts requirements with stable identifiers and exact quotation ranges. The browser edition bundles that engine with esbuild. Both editions use the same JavaScript interface and revision logic.

The revision module starts with an original analysis and derives the current view from reviewer decisions. Preview keeps proposed changes separate from accepted scope. Duplicate actions are guarded, and each revision carries its source message. The browser persists the ledger alongside the workspace. A configured Node server can request optional Groq extraction with explicit user consent.

## Verified on December 12, 2026
All 45 API and engine tests passed, including nine dedicated revision regressions. Chrome completed the revision workflow over HTTP and from an offline file at 390px and 1440px. Checks covered selective approval, deferral, empty selections, rejection, approval, duplicate actions, question reprioritization, saved reload and mobile overflow.

The original browser journey passed at both widths. Profile tests covered registration, incorrect passwords, isolated encrypted saves and reopening on HTTP and file URLs. The offline suite matched the server brief and observed zero HTTP requests. Type checking, linting and production builds also passed.

## Limitations and roadmap
Rules can miss unfamiliar paraphrases. Human review remains essential. Projects are device-local and clearing browser data can remove them. Independent reviewer accuracy and live Groq performance have not been measured for this release.

Next, collect independently labelled conversations and measure contradiction accuracy, top-three blocker coverage and revision classification. Use the missed cases to improve extraction. Then pilot permission-based shared review and test recovery across devices before offering team sync.
