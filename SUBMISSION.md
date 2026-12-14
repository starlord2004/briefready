# BriefReady | Round 3 product report
Team QUANTIX | CodeCrafters India 2026

## Which change fits the remaining INR 7,000?
Choose Try client approval. Removing a finished checkout takes three hours, signup takes four and shared testing takes two. At INR 1,000 per hour, the sample order exceeds the budget by INR 2,000.

## Keep checkout and quote signup
Choose Use this selection. The estimate leaves INR 1,000. Choose Review as client and approve signup. The 60-second walkthrough is a suggested pace.

## Return a client decision
Enter initials, confirm and choose Prepare response, then Return to workspace tab. Switch back, choose Check response and Apply reviewed choices. Payments stay on the checklist and newsletter signup is added. Refresh resets the demo.

## Review on two devices
Choose Review on another device, then Receive live. Copy the review link to the second device. After preparing decisions, select Send live. Check the reply on the first device before applying it.

## Test a different priority
Before sharing, open Priorities, dependencies & time limit. Set removal to High to see the INR 5,000 alternative. For up to 16 items, the planner checks every subset against required work, prerequisites, cost and extra days.

## Keep a record
In revision history, download the recorded order. Print or save it as PDF. Estimates use whole calendar days and do not change the agreed deadline.

---
## The three product improvements
Advanced ScopeGuard compares a clarification with accepted requirements and flags conflicting inclusions, exclusions or constraints. Both original and reply evidence retain source text and offsets. A reviewer can check which message supports each side of a change.

Interactive Decision Leverage shows the dependencies behind open questions. Answer a deadline or budget question, preview the answer and approve it. The queue recomputes its priorities. Tentative or unrelated answers can leave a question open.

ScopeLedger separates additions, removals and modifications. Try "Replace online payments with a newsletter signup." Review each half separately. Clients can request edits with a comment. The owner can preview the comment as a new revision.

## When the client contradicts themselves
Start with "Include login." Preview "Drop login. Actually, I meant only social login." BriefReady keeps login and asks which part should change. Try "Remove login. How much would that cost?" The request stays open for review.

## Checking the impact before approval
Preview removal of a completed task. The draft asks how to handle finished work. Try “Login hata do aur search add karo” as a mixed-language request.

## Try the exact commitments
Analyze "Build a website. Include online payments." Preview "Move payments to phase 2." Compare both quotes and approve. The current checklist loses payments while the brief keeps the phase instruction. Answer the page-list question with "Home, About and Contact." Check the affected decisions before approval and in history afterward.

## Collect a reply after closing the workspace
Create a protected link and save the pending review. The client can select Send to inbox. Reopen the saved project, enter the code and choose Check inbox within 12 hours. For longer delays, use the encrypted file.

## Other shipped features
Edit questions, export Markdown and save encrypted projects locally. The standalone edition works offline.

---
## Architecture and implementation
The public GitHub Pages site runs locally in the browser. Codex assisted with implementation, tests and documentation. The Node edition exposes an analysis API. The TypeScript rules engine extracts requirements with stable identifiers and exact quotation ranges. The site shares fonts across pages and prefetches the demo. Minified scripts and separate fonts cut workspace HTML from 486 KB to 160 KB. Slow network responses can still delay startup.

The ledger derives current scope from approved revisions. Client links carry a readable snapshot in the URL fragment. Standard replies are unverified. Choose Require a review code before creating a link and send the code separately. HMAC-SHA-256 checks the proposal and decisions against the shared code. Either holder can reply. Names remain self-reported. Optional live return uses PeerJS signaling and a WebRTC data channel with AES-GCM. Live return needs both browsers online. The optional ntfy.sh inbox temporarily stores encrypted replies and sees network metadata.

## Verified on December 14, 2026
All 76 automated tests passed, including 33 revision tests. Browser tests covered all nine vote pairs on a two-item quote. Zero approvals preserve scope. Missing prerequisites require owner acknowledgment. Two Chrome processes exchanged live replies. A separate test recovered an encrypted reply with the owner closed. Separate physical networks remain untested. Tests covered altered prices, leap days, invalid codes, shared testing, undo and conditional pauses. The demo opened at the top across six viewport sizes.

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
Top-three category matches rose from 34/37 to 37/37 after tuning for single-page budgets, checkout and design. Separate wording and exclusion checks rose from 4/16 to 16/16. Ten further examples passed. These developer tests cannot establish the 90% independent blocker target.

## ScopeLedger
The target was 90% revision classification accuracy. The first run correctly classified 19 of 20 developer-labelled replies. We added support for removing an item with "take it off the list" wording. The repeat run classified all 20 and preserved the original record after every approval and reload simulation.

## Reproduce the results
Run node scripts/evaluate.mjs and node scripts/context-check.mjs --check in a full clone. See the README for the baseline, additional examples and blind review protocol.
