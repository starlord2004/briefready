# BriefReady | Round 3 product report
Team QUANTIX | CodeCrafters India 2026

## Which part of the reply would you accept?
A freelancer has already built checkout for a bakery website. The owner asks to drop payments and add a newsletter. Agreeing to both would undo finished work. BriefReady lets the freelancer accept the signup and flag the payment change for a conversation about work already done.

## Try it on the live site
Select Workflow and highlight the client's original words. Under Changes, select only the newsletter. Preview the reply and choose Review in workspace. Inspect both quotations, approve the selection and refresh. The checklist retains payments and adds the signup. The history shows what was deferred.

## Try a message of your own
Paste a request on the homepage and select Build my brief. The browser retrieves the text from tab storage using a random reference. The client message stays out of the URL. Save on this device to keep a copy after closing the tab.

## From Round 2 to Round 3
Round 2 turned one request into an editable brief, checklist and ranked questions with source highlights. Round 3 extends that workflow through the next client conversation. Each proposed revision requires a reviewer decision before it changes accepted scope.

---
## The three product improvements
Advanced ScopeGuard compares a clarification with accepted requirements and flags conflicting inclusions, exclusions or constraints. Both original and reply evidence retain source text and offsets. A reviewer can check which message supports each side of a change.

Interactive Decision Leverage shows the dependencies behind open questions. Answer a deadline or budget question, preview the answer and approve it. The queue recomputes its priorities. Tentative or unrelated answers can leave a question open.

ScopeLedger proposes additions, removals and modifications and records approval or rejection. The original analysis stays available alongside accepted changes. Guest draft recovery and saved-project history allow the reviewer to resume after a refresh.

## Checking the impact before approval
In the bakery sample, mark online payments complete before previewing the client reply. A warning shows which finished work the client wants to remove. The confirmation draft asks how to handle that work. Change the selection and the draft updates before you copy it.

## Try the exact commitments
Analyze "Build a website. Include online payments." Preview "Move payments to phase 2." Compare both quotes and approve. The current checklist loses payments while the brief keeps the phase instruction. Answer the page-list question with "Home, About and Contact." Check the affected decisions before approval and in history afterward.

## Other shipped features
Paste a client request or load a sample. Inspect evidence, edit the brief and questions, track checklist completion, copy sections and export Markdown. Device-local profiles support encrypted project saves. A standalone HTML edition runs without a network connection.

---
## Architecture and implementation
The public GitHub Pages site runs locally in the browser. Codex assisted with implementation, tests and documentation. The Node edition exposes an analysis API. The TypeScript rules engine extracts requirements with stable identifiers and exact quotation ranges. The browser edition bundles that engine with esbuild. Both editions use the same JavaScript interface and revision logic.

The revision module starts with an original analysis and derives the current view from reviewer decisions. Preview keeps proposed changes separate from accepted scope. Duplicate actions are guarded, and each revision carries its source message. The browser persists the ledger alongside the workspace. A configured Node server can request optional Groq extraction with explicit user consent.

## Verified on December 12, 2026
All 48 API and engine tests passed, including eleven dedicated revision regressions. Chrome completed the revision workflow over HTTP and from an offline file at 390px and 1440px. Checks covered selective approval, deferral, empty selections, rejection, approval, duplicate actions, question reprioritization, saved reload and mobile overflow.

The homepage tests covered empty and oversized messages, recovery of edits on refresh and the transfer of choices from the walkthrough. A regression test checks that an explicitly requested booking form survives extraction while optional payments stay open. Profile tests covered registration, incorrect passwords, isolated encrypted saves and reopening on HTTP and file URLs. The offline suite matched the server brief and observed zero HTTP requests. Type checking, linting and production builds also passed.

## Limitations and roadmap
Rules can miss unfamiliar paraphrases. Human review remains essential. Projects are device-local and clearing browser data can remove them. Independent reviewer accuracy and live Groq performance have not been measured for this release.

Next, collect independently labelled conversations and measure contradiction accuracy, top-three blocker coverage and revision classification. Use the missed cases to improve extraction. Then pilot permission-based shared review and test recovery across devices before offering team sync.

---
## Verification against Round 2
We promised 50 independently annotated requests. No independent labels were available by this review. The comparison below uses developer-authored examples, including earlier regression cases. The team changed rules after inspecting failures. These figures describe this suite only.

## Advanced ScopeGuard
We compared the same 50 requests against Round 2 commit b962ce7. Unsupported means an extra checklist title relative to the expected set. All 46 Round 2 and 51 final confirmed records had exact source spans. Four later-phase items incorrectly entered the Round 2 checklist. The first Round 3 run missed three titles. We extended site and reservation wording and repeated the test.

## Interactive Decision Leverage
Our target was 90% coverage of reviewer-labelled blockers in the first three questions. Both versions covered the developer-selected category in 34 of 37 cases (91.9%). The misses involved budget, payment provider and design. Category matching is a proxy. Independent blocker coverage remains unverified.

## ScopeLedger
The target was 90% revision classification accuracy. The first run correctly classified 19 of 20 developer-labelled replies. We added support for removing an item with "take it off the list" wording. The repeat run classified all 20 and preserved the original record after every approval and reload simulation.

## Reproduce the results
Run node scripts/evaluate.mjs in a full clone. The next evaluation needs fresh examples labelled by reviewers before they see predictions. Freeze the labels and report the misses alongside each score.
