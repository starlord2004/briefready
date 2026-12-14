# BriefReady

[Open the live project](https://starlord2004.github.io/briefready/). Select **Try a client scope change** or paste your own request. GitHub Pages serves the browser edition from docs/. The optional Groq adapter is available when running the Node edition separately.

BriefReady helps freelancers and small teams turn a client message into an editable scope brief. Open the workspace, choose a sample or paste a request, and select **Analyze request**. Inspect the original quotation behind a finding, review exclusions and open decisions, edit the draft, and copy the brief, checklist or questions separately. Markdown export and opt-in browser history are available.

You can also paste a request into the homepage and choose **Build my brief**. The workspace uses a random reference to retrieve the text from tab storage. Keep that tab open or save the review on your device. The URL alone cannot reopen the message in another browser.

## Round 3 judge walkthrough

Try **Remove** on the bakery example. Switch to **Keep** and **Add**, then open **Review my choices**. The workspace carries both decisions forward and shows the original evidence. Changing a selection previews the impact. Approval is a separate step. To test an incomplete replacement, start with “Include login.” and preview “Remove login and replace it with something else.” Login stays in scope pending clarification.

### Price and export a change order

On the homepage, switch between Keep and Remove. The example updates the fee, hours and delivery delay immediately. **Review my choices** carries the selected work and estimate into the workspace. Select **Testing hours & delivery schedule** to adjust the shared testing allowance, daily capacity or original date. No changes selected means no testing charge.

Select **Try client approval** on the homepage. Open **Edit rates, hours & delivery date** to change the example assumptions. The individual prices and total remain visible while the editor is closed. With INR 7,000 remaining, click **Use this selection** to keep payments and quote signup for INR 6,000. **Restore previous selection** reverses this before sharing. The optional budget stays out of the client link and order. Switching currencies clears the limit. Open **Priorities, dependencies & time limit**. Mark payment removal High to compare the INR 5,000 alternative. Mark it Required and make it depend on signup to see why the INR 7,000 limit cannot cover both. Clear the dependency and restore Normal priority for the original walkthrough.

For up to 16 selected lines the planner compares every nonempty subset. It enforces the entered budget, maximum extra calendar days, required items and one prerequisite per line, including transitive prerequisites. Testing is charged once. It maximizes the number of High items, then the number of lines that avoid completed work, then total items. Lower cost and fewer hours break ties. The planner reports missing prerequisites and cycles. These settings guide recommendations only. Review the final scope before sharing. The client receives the priced selection without the private planning settings.

To compare both items, start again or restore the full selection. The sample assumes INR 1,000 per hour, 3 hours to remove payments, 4 for signup and 2 for shared testing. Declining removal changes the estimate from INR 9,000 to INR 6,000. These are illustrative inputs, not measured savings.

For your own project, preview a reply, select confirmed changes and choose **Estimate cost & delivery**. Enter a rate, hours per selected change, optional shared testing, capacity and optionally the original delivery date. Amounts round to cents or paise per line. Testing applies once when at least one change is accepted. The schedule adds whole calendar days rounded up at the given capacity, including weekends. No currency conversion, taxes or automatic deadline edits are applied.

**Request client approval** opens the sharing controls. Only the selected changes are priced and offered. The link contains readable quotes, existing deliverables, fees and schedule. Share privately. Rates and hours lock once a link is created. Replace the link before revising a price. A protected response covers the complete quote and votes. Review the returned total before applying and save the project. Local owner approval without a client reply is identified separately.

Use **Download change order** for a proposal or **Download recorded order** in revision history. Open the standalone HTML document and print or save as PDF. Run `node scripts/decision-matrix-test.mjs` to try all nine pairs of Approve, Decline and Request edits. A response with no approvals can be saved without changing scope. When a partial approval leaves out a required item or prerequisite, the owner must acknowledge the exception before applying it. History records the exception. The owner can instead keep the current scope.

Run node scripts/order-test.mjs to exercise the protected workflow. Set TEST_ORDER=1 when running scripts/inbox-test.mjs to verify an estimated order across a closed workspace.

### Collect a client reply while working at different times

1. In a real workspace, preview a change and choose **Get client approval → Require a review code**. Keep the code, create the protected link and choose **Save pending review** before closing. Save in an encrypted personal profile for private projects. Guest history is unencrypted. The demo resets on close.
2. Send the review link privately and the code through a separate trusted channel. On the client device, enter the code, confirm and prepare the response.
3. Choose **Send to inbox** for temporary delivery. This explicit click sends ciphertext to ntfy.sh. The service sees network metadata and a random-looking topic. Neither the code nor the proposal is sent in plaintext. Receipt confirms relay acceptance only.
4. On the original device reopen the saved project from history, expand the review, enter the code and choose **Check inbox** within 12 hours. This retrieves the latest valid reply from up to 50 recent messages. Choose **Check response**, then apply or record the decisions. Save the updated project before closing.
5. For a longer delay or if the relay fails, the client can **Download encrypted reply** and share the .brreply file privately. Enter the original code before importing it. **Save encrypted reply** stores a copy on the client's browser until deleted. Reopen the same review link and enter the code to restore it. Clearing storage removes local copies.

The optional relay uses AES-GCM with a random IV and a key derived from the separately shared random code and review ID. It authenticates the original offer as associated data. Availability and retention depend on [ntfy caching](https://docs.ntfy.sh/subscribe/api/#fetch-cached-messages). Packets larger than 4,000 characters use file transfer. No background polling, permanent server archive or automatic approval. A replaced link cannot recall sent copies.

Run node scripts/inbox-test.mjs for a simulated relay with a damaged entry. Set TEST_INBOX=1 to explicitly exercise ntfy.sh using synthetic encrypted test data. The test closes the owner tab before any response and checks the encrypted file and delayed reply match.

### Return a decision from another device

1. Open **Try client approval → Review on another device**. For your own project, preview a reply, expand **Get client approval** and create a review link. Use a separate code for protected reviews.
2. Click **Receive live**. Once listening, use **Copy review link** and send it privately. Leave the workspace open. Listening lasts 15 minutes.
3. Open the link on the second device, decide each item, confirm, then **Prepare response → Send live**. Wait for delivery confirmation.
4. On the original device, **Check response** before applying. Delivery alone cannot change the scope. If a connection fails, use text or file return. Do not close the workspace before checking.

Live return is optional on HTTPS or localhost. A locally bundled PeerJS client loads on demand. It uses public PeerJS signaling and WebRTC, which may expose network addresses to the connection services and the other browser. The address and AES-GCM key are derived separately from a random review identifier. Anyone holding the link can read the proposal and derive the transfer key. Use a separate review code to authenticate decisions. This is a one-response transfer, without persistent cloud storage or automatic project sync. Offline files use manual return.

For a network test with synthetic decisions, set TEST_LIVE=1 and run node scripts/client-test.mjs. Two independent Chromium processes test standard and protected replies. Set RELEASE_URL to the deployed base URL with a trailing slash to test Pages. Unset TEST_LIVE to test file return. The approval demo test also blocks live module loading to exercise fallback.

### Try a client decision in two tabs

1. Select **Try client approval** on the homepage and **Review as client**. Keep the workspace tab open.
2. For a separate device, use **Get client approval** in the change preview and share the full review link including the fragment.
3. Decline the payment removal and approve the newsletter. Enter initials, confirm, choose **Prepare response**, then **Return to workspace tab**. On another device, send live or copy or download the response. A request for edits requires a comment.
4. Switch back to the original tab. If the response did not transfer, paste it or load the file. Choose **Check response**, verify who sent it, then **Apply reviewed choices** in the guided demo or **Apply client approvals** in the regular review. Payments stay on the checklist. Revision history records the decisions, comments and time. Use **Review client comments** to start another proposed revision.

Only share with intended reviewers. The link is a readable snapshot with the project title, deliverable names, proposed items, prior values and completion flags. Unpriced reviews include unchecked items. Priced reviews include only selected lines. Quoted text may mention other work in the same sentence. Private notes, profile details and the full project ledger stay out. Anyone holding the link can read it. Standard responses are unverified. Replacing the link invalidates earlier responses for that project but cannot recall distributed copies. The owner checks every returned decision. A matching response binds choices to the proposal, but does not verify identity or constitute an electronic signature. No background sync or account is required. Use a saved personal project for longer reviews. Demo data resets on reload. On a fresh checkout run `npm ci`, `npm run build:offline`, `npx playwright install chromium`, then `node scripts/client-test.mjs` to exercise both sides in separate browser contexts.

### Require a code for client approvals

Before creating a link, select **Get client approval → Require a review code**. Save the generated code privately, choose **Create protected link**, then send the code separately through a trusted client contact. Keep the code out of the review URL. The client enters it before preparing a response. Enter the same code when checking the returned file or text. If lost, replace the link. Review links remain readable.

The browser generates 128 random bits. Only the SHA-256 digest travels in the offer. HMAC-SHA-256 covers the offer, name, time, comment and ordered decisions. A wrong code or changed vote blocks approval. Both parties know the secret, so either can generate a valid response. This verifies possession, not legal identity. Code verification needs Web Crypto on HTTPS, localhost or a supported local file.

### Recovery checks

Run `node scripts/browser-test.mjs` to exercise a damaged guest draft and an interrupted analysis followed by retry. Run `node scripts/client-test.mjs` to verify that changing a vote clears confirmation, an invalid or oversized file preserves the pasted response, and approving twice produces one history entry after reload. These checks cover recovery of a usable workspace. A damaged local record may still lose edits.

### Test the language rules

After **Build a website. Include login.**, try **Hey, let's ditch login and go with search.** or **Login hata do aur search add karo.** Check that both actions are proposed and the evidence preserves the original words. BriefReady recognizes selected English, Hindi, Hinglish and romanized Kannada expressions with known English feature names. It does not translate arbitrary messages. Review unfamiliar wording manually.

Try **Include login.** Then preview **Remove login. Keep login.** Save the clarification, refresh the guest workspace and check that login remains on the checklist. Answer the first priority question with **Remove login.** to settle it. A replacement such as **Replace online payments with a newsletter signup.** creates two choices. Verify these examples with `node scripts/scope-review-test.mjs` after building the offline edition. Unknown or qualified wording can still require human review.

[Open the sign-in page](https://starlord2004.github.io/briefready/BriefReady.html#login) and choose **Open demo workspace** or enter username `demo.review` and password `Bakery2026`. Start at the bakery project overview. Choose **Review 2 changes** to see how dropping completed payments affects the project. Uncheck the removal to keep payments and accept the newsletter alone. Demo projects live in memory and disappear on sign-out or refresh. Run `node scripts/navigation-test.mjs` after the offline build to test six viewport sizes.

[Open a pending bakery revision](https://starlord2004.github.io/briefready/BriefReady.html?sample=bakery&review=11). Check **Payments already built**, then open **Client confirmation draft**. The client wants to drop something you have finished. Uncheck **Remove online payments** and watch the warning and reply change together. Approve just the newsletter. The decision summary records what stayed in scope. **Revisit this change** brings the deferred source quote back for a fresh preview. Nothing changes until you approve it.

Select **Workflow** on the homepage. Highlight the original request, choose which changes to accept, then preview the client confirmation. **Review in workspace** opens the actual pending revision with your choices selected. Approval is always manual. The homepage animation can be paused and starts paused when reduced motion is enabled.

Open the workspace as a guest. Paste **Build a bakery website. Include online payments.** and analyze it. Enter **Exclude online payments.** as a clarification. Compare the two source quotations before approving. Check that payments moves outside scope, then refresh and inspect the revision history. Answer the deadline question with **2027-01-15** and inspect the remaining question order.

ScopeGuard compares incoming statements with accepted scope. Decision Leverage shows which decisions depend on each open question and recomputes priorities after resolution. ScopeLedger stores the original request, proposed changes and reviewer decisions in the browser. Rejecting a proposal preserves accepted scope. Ambiguous answers can leave a question open. The browser's local storage determines whether drafts survive closing the page.

Run the revision checks with Node 24.12 or newer:

    npm ci
    node --test tests/revision.test.ts
    npm run build:offline
    npx playwright install chromium
    node scripts/revision-test.mjs
    npm run test:workflow

The browser suite exercises the guest journey at 390 and 1440 pixels over HTTP and from the offline file. The deterministic regression cases are developer-authored. Independent accuracy measurements are pending.

## Open the submission

Extract the ZIP and open Start.html for the homepage, or BriefReady.html for the workspace. Both run locally. The offline workspace uses the same analysis engine and makes no provider calls. To rebuild and test it, run npm ci, npm run build:offline and npm run test:offline. For the Node edition, follow the instructions below.

## Run locally

Use Node.js 24.12 or newer. From this folder:

    npm start

Open http://127.0.0.1:3000. The application has no runtime package dependencies. Rules work immediately without an account or API key. For development checks:

    npm ci
    npm run typecheck
    npm run lint
    npm test
    npx playwright install chromium
    npm run test:browser
    npm run build

The browser test also accepts BROWSER_PATH pointing to an installed Chromium or Chrome executable. ESLint covers the browser and build/test scripts. TypeScript checks the backend and its unit/integration tests.

## Provider and privacy

For optional AI extraction copy .env.example to .env.local, set LLM_PROVIDER=groq, GROQ_API_KEY and GROQ_MODEL to a model available in your Groq account that supports JSON Object Mode, and restart. The checkbox in the workspace controls consent for each analysis. In the server edition, request text goes to the application server. With consent and configuration, it also goes to Groq. Remove confidential or personal information before submitting. The server does not persist requests or log their contents. Saving a project stores the source and edited draft in this browser profile. Local history supports opening, renaming and deleting individual saves. Shared browser profiles share access to saved projects.

A single provider call proposes quotations, with at most one retry on transient failure. Invalid responses, timeouts and unavailable providers fall back to a visibly labelled rule-based result unless fallback is disabled. Secrets stay on the server. The HTTP layer bounds request size, rejects invalid inputs, checks origin, limits requests per peer and returns generic upstream errors. Rate limiting is per running process. Multiple instances and trusted proxy deployments need host-level traffic controls.

## Architecture

    Original text → HTTP validation → optional Groq quote extraction
                  → deterministic extraction and evidence checks
                  → open decisions and conflicts → ranked questions
                  → readiness, checklist and draft → review in browser

- server.ts handles static assets and API routes. GET /api/config reports public capabilities. POST /api/analyze accepts originalRequest and a boolean consent.
- lib/provider.ts validates the provider response structure, bounds its size and applies timeout and retry limits.
- lib/engine.ts extracts conservative English patterns and builds the analysis. Evidence intersects the original JavaScript string using UTF-16 start-inclusive, end-exclusive offsets. Stable requirement IDs link questions and checklist items to their source. Uncertain and excluded features stay out of the checklist.
- Decision Leverage ranks questions with three times criticality plus twice bounded downstream impact plus uncertainty. The workspace presents up to five deduplicated questions. Readiness averages confirmed shares across applicable categories. It measures classification coverage and requires human interpretation.
- public/ contains the responsive browser workspace. User edits affect the brief separately from source evidence.
- tests/ contains engine and API/provider tests. scripts/browser-test.mjs exercises the workflow at desktop and mobile widths.

The implementation uses native TypeScript execution in Node, browser JavaScript and CSS. This departs from the proposed Next.js/React/Zod stack to keep the runnable package free of runtime npm installation. PeerJS is bundled for optional live return. Runtime input and provider validation are implemented directly. Development dependencies are TypeScript, Node types, ESLint, Playwright, esbuild and @noble/hashes (SHA-256 for the offline edition). Codex generated the implementation, tests and documentation from the supplied plans. Human contribution records have not been provided.

## Build and deployment

Run npm run build. It checks runtime syntax and copies only runtime assets and the example configuration into dist. Start the release with node dist/server.ts. For container hosting, use the included Dockerfile with Node 24 and expose port 3000. Alternatively use a Node host, set HOST=0.0.0.0 and the port supplied by the host, use npm run build as the build command and node dist/server.ts as the start command. Configure optional provider secrets in the host environment. Enable HTTPS.

To release via Git, create a repository for this folder, inspect staged files for private data, then push under the team's authorized account. Import it into a Node or Docker hosting service and apply the settings above. In a private browser window test /workspace with a fresh request, click source evidence, edit the draft and copy it. If AI is enabled, test once with consent and once without it. Public hosting and live Groq connectivity require separate verification.

## Reproduce the Round 3 checks

Use Node 24.12 or newer and a full Git clone with the Round 2 commit available.

    git clone https://github.com/starlord2004/briefready.git
    cd briefready
    npm ci
    node scripts/evaluate.mjs
    npm run build:offline
    npx playwright install chromium
    node scripts/revision-test.mjs
    npm run test:workflow
    npm start

Try **Build a website. Include online payments.** then **Move payments to phase 2.** Approve and check the brief, both citations and the checklist. Answer the page-list question with **Home, About and Contact.** Check the affected navigation, acceptance and content decisions and the new question order.

The comparison reads the Round 2 engine from commit b962ce7. The source ZIP runs the product but lacks Git history for this comparison. The 50 requests and 20 single-event replies in scripts/review-cases.json are developer-authored regression cases. We tuned rules after observing misses. See [the product report](SUBMISSION.md) for first-pass results, repeat results and independent evaluation gaps.

### Context-aware questions

Run these from a full clone. The first command loads the engine before this ranking change. The second tests the same 16 developer scenarios after tuning. The third checks 10 more examples written after tuning.

    node scripts/context-check.mjs --baseline
    node scripts/context-check.mjs --check
    node scripts/context-check.mjs --additional --check

These checks look for the expected question wording in the top three or verify that an excluded or settled topic stays out of the five suggestions. Scores were 4/16 before tuning, 16/16 after, and 10/10 on the additional set. The original category comparison moved from 34/37 to 37/37. These are internal regression tests. They do not measure general accuracy on unseen client conversations.

Questions now use the decisions they affect. Urgent wording raises the date question, subjective design raises the request for a visual reference, and a store raises payment integration unless excluded. Conflicts still take priority. To see approval behavior, ask for an online store, answer the provider question with “Use Razorpay”, then review and approve. Rejection keeps the question open.

For a fresh evaluation, run node scripts/evaluate.mjs path/to/labels.json using the same schema. Record provenance. Each request contains the original text, lower-case expected checklist titles and optionally a critical category. Precision and recall use exact title matching. Unsupported counts excess predictions. Span validity checks all citations on each confirmed record. The top-three metric checks categories, a proxy for independently identified blockers. Each event has an initial message, a reply and one expected operation. Missing or additional operations count as misses. Retention checks the serialized original and source offsets.

## Independent review protocol

For the review initiated on December 13, use commit e19598b for the primary score. In a separate full clone run git switch --detach e19598b before scoring. Report comparisons with later releases separately. Freeze the release commit before collecting responses. Give one outside reviewer the [full set](https://starlord2004.github.io/briefready/review.html), or give two different reviewers [group A](https://starlord2004.github.io/briefready/review.html?part=A) and [group B](https://starlord2004.github.io/briefready/review.html?part=B). Choose the arrangement before starting. Send only their assigned URL. Each case receives one label. This design does not measure agreement between reviewers.

The team prepared 50 fictional requests and 20 single-reply cases. Reviewers must have no involvement in development or tuning and work without predictions or the other reviewer's answers. Record their relevant experience, independence and delivery time privately. Codes and a checkbox alone cannot establish independence. Keep the original returned files unchanged outside the repository. The page saves answers locally and requires a manual download. No results have been collected through the site itself.

Run one command on the frozen release in a full Git clone with Node 24.12 or newer.

    node scripts/evaluate.mjs --blind full.json
    node scripts/evaluate.mjs --blind group-A.json group-B.json

The report includes input hashes, commit, denominators and misses. Score exact lower-case checklist nouns with micro precision and recall. Extra predictions count as unsupported. A confirmed record passes the source check only when every span reproduces its quote. This tests offsets, not semantic correctness. A top-three hit requires the primary decision title, with timeline and budget questions also matching deadline and budget respectively. “None” is excluded from the denominator. “Other” is a conservative miss. Report any judgment calls separately. An unclear proposal counts as unclear, and extra or missing operations count as misses. Report source retention separately. Compare raw fractions to the 90% targets before rounding. Publish the first run including misses. Further changes require a fresh holdout for new accuracy claims.

Run `node scripts/review-test.mjs` for synthetic interface checks only. The automated checks do not establish human accuracy.

## Historical Round 2 checks

The December 7 local release passed 36 automated engine/API tests, strict type checking, linting and the production build. Chromium tests passed at widths of 1440 and 390 pixels. A separate browser test opened the offline homepage with networking disabled, analyzed an unseen request, compared its brief to the server engine, protected question edits and reopened the saved review. It observed zero HTTP requests.

On the unchanged 30-request developer-labelled benchmark, 21 of 22 predicted titles exactly matched 23 expected titles. All 23 confirmed records had valid evidence spans. The only row with a mismatch was “Include newsletter signup.” The engine preserves this as one scoped deliverable while the original annotation expects two labels. Run node scripts/benchmark.mjs to inspect every mismatch. These checks do not measure human reviewer agreement.

The release uses ESLint 10.16.0 and TypeScript 7.0.2. Node types track the Node 24 server target. The dependency installation audit reported zero known advisories. Server-backed Groq tests use mocked responses. The public edition runs in the browser. Live Groq inference remains unverified.

## Optional local sign-in and profiles
Select **Sign in** on the homepage or workspace. Choose a device-local username, password and display name at registration. The profile shows the name as read-only. Personal saves encrypt the complete project list and profile details with AES-GCM and a password-derived PBKDF2-SHA256 key. The username and random salt are visible to the browser. The key lives in memory and reload or sign-out locks the profile. Guest saves use separate, unencrypted browser storage. Clearing browser data removes local profiles. There is no cloud identity service, cross-device sync or password recovery. Run npm run test:profiles to exercise demo access, registration, wrong-password handling, isolation and reopening in both editions.



## Preview a scope change

Choose **Try a client scope change**, then **Review a clarification** and **Use sample client reply**. Select **Preview changes** to compare the proposed checklist and question ranking with the current project. Mark payments complete before approval to see the warning for completed work. Rejecting leaves the checklist intact. Approval applies the same calculation used in the preview.

Open **Client confirmation draft** in the preview to copy a proposed change for client review. Completed work is called out explicitly. Only the five highest-priority questions appear in the queue. A previously open question moving into the top five is labelled separately from a new question.

For a mixed reply, uncheck any proposed changes to defer them. The confirmation draft updates immediately. Approve the selected items to retain the others in revision history as deferred. The guest workflow test covers recovering that selection after refresh in both editions.

Open **Revision history** to copy a summary of an earlier decision. Each new approval records the impact at that moment, including completed items taken out of scope. Reintroducing the same deliverable flags its earlier completion and leaves it unchecked until you verify the work. Edited questions follow their matching decisions into the revised brief. If you rewrote the brief itself, your wording stays intact. Use **Reset draft** only if you want to replace that wording with the latest generated scope.
