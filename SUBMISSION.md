# BriefReady | Round 3 product report
Team QUANTIX | CodeCrafters India 2026

## Which part of the reply would you accept?
On the homepage, choose Remove to see the risk to finished work. Switch back to Keep, select Add and open Review my choices. Only the newsletter is selected. Nothing changes until you approve.

## Try it on the live site
Choose Try client approval on the homepage, then Review as client. Leave the workspace open. In the new tab, decline the payment removal and approve the newsletter.

## Return a client decision
Enter initials, confirm and choose Prepare response, then Return to workspace tab. Switch back, choose Check response and Apply client approvals. Payments stay on the checklist and newsletter signup is added. Refresh resets the demo.

## Review on two devices
Choose Review on another device, then Receive live. Copy the review link to the second device. After preparing decisions, select Send live. Check the reply on the first device before applying it.

## Try a message of your own
Paste a message on the homepage and select Build my brief. The message stays out of the URL. Save on this device to keep a copy.

## From Round 2 to Round 3
Round 2 built a brief from one message. Round 3 traces later changes to their source and requires approval before they change the agreed scope.

---
## The three product improvements
Advanced ScopeGuard compares a clarification with accepted requirements and flags conflicting inclusions, exclusions or constraints. Both original and reply evidence retain source text and offsets. A reviewer can check which message supports each side of a change.

Interactive Decision Leverage shows the dependencies behind open questions. Answer a deadline or budget question, preview the answer and approve it. The queue recomputes its priorities. Tentative or unrelated answers can leave a question open.

ScopeLedger separates additions, removals and modifications. Try "Replace online payments with a newsletter signup." Review each half separately. Clients can request edits with a comment. The owner can preview the comment as a new revision.

## When the client contradicts themselves
Start with "Include login." Preview "Remove login. Keep login." Both statements appear in one question. Save for clarification keeps login on the checklist. A later clear answer can resolve the dispute. Unrelated changes can proceed independently.

## Checking the impact before approval
Mark a task complete and preview its removal. The client draft asks how to handle finished work. Change the selection and the draft updates. Try "Login hata do aur search add karo" on a project with login to check a mixed-language request.

## Try the exact commitments
Analyze "Build a website. Include online payments." Preview "Move payments to phase 2." Compare both quotes and approve. The current checklist loses payments while the brief keeps the phase instruction. Answer the page-list question with "Home, About and Contact." Check the affected decisions before approval and in history afterward.

## Other shipped features
Paste a client request or load a sample. Inspect evidence, edit the brief and questions, track checklist completion, copy sections and export Markdown. Device-local profiles support encrypted project saves. A standalone HTML edition runs without a network connection.

---
## Architecture and implementation
The public GitHub Pages site runs locally in the browser. Codex assisted with implementation, tests and documentation. The Node edition exposes an analysis API. The TypeScript rules engine extracts requirements with stable identifiers and exact quotation ranges. The browser edition bundles that engine with esbuild. Both editions use the same JavaScript interface and revision logic.

The ledger derives current scope from approved revisions. Client links carry a readable snapshot in the URL fragment. Standard replies are unverified. Choose Require a review code before creating a link and send the code separately. HMAC-SHA-256 checks the proposal and decisions against the shared code. Either holder can reply. Names remain self-reported. Optional live return uses PeerJS signaling and a WebRTC data channel with AES-GCM. Both browsers must stay online. Use text or file return if the connection fails.

## Verified on December 13, 2026
All 62 API and engine tests passed, including 25 revision tests. Two Chrome processes exchanged standard and protected replies on one computer. Separate physical networks remain untested. Separate browser sessions tested wrong codes, altered votes, stale responses, private notes and review recovery. Twelve scenarios checked conflicts, replacements, tentative wording and invalid dates. The demo opened at the top across six viewport sizes.

Homepage tests covered invalid input, recovery after refresh and choices carried from the walkthrough. Profile tests covered both demo sign-in paths, wrong passwords, isolated encrypted saves and reopening. The offline suite matched the server brief with zero HTTP requests. Type checking, linting and production builds passed.

## Limitations and roadmap
Rules can miss unfamiliar paraphrases. Mixed-language support covers selected phrases with English feature names. Projects are device-local. Independent reviewer accuracy and live Groq performance remain unverified.

Next, collect independently labelled conversations and measure contradiction accuracy, top-three blocker coverage and revision classification. Use the missed cases to improve extraction. Next test across mobile networks and pilot persistent team workspaces.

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
Run node scripts/evaluate.mjs in a full clone. A separate blind review page contains 50 new requests and 20 revision events. The README describes how to score the returned files. Independent results are pending.
