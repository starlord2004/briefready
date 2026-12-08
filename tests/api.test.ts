import test, { type TestContext } from "node:test";
import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { createApp } from "../server.ts";
import { extractCandidates, providerConfig } from "../lib/provider.ts";

const configured = { LLM_PROVIDER: "groq", GROQ_API_KEY: "test-only", GROQ_MODEL: "test-model", LLM_MAX_RETRIES: "0" };
const source = "Build a five-page website with a contact form. Maybe add online payments. No user accounts.";

async function fixture(t: TestContext, env = {} as NodeJS.ProcessEnv, transport?: typeof fetch) {
  const server = createApp(env, transport);
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const base = "http://127.0.0.1:" + (server.address() as AddressInfo).port;
  const post = (body: unknown, headers: Record<string, string> = {}) => fetch(base + "/api/analyze", {
    method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body),
  });
  return { base, post };
}

test("rule-based analysis preserves the request and returns evidence, brief and questions", async t => {
  const { post } = await fixture(t);
  const response = await post({ originalRequest: source });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.originalRequest, source);
  assert.equal(data.analysisMode, "RULE_BASED");
  assert.ok(data.generatedBrief.length > 0);
  assert.ok(data.questions.length > 0);
  assert.ok(data.requirements.some((r: { status: string }) => r.status === "CONFIRMED"));
});

test("a configured provider receives data only with explicit boolean consent", async t => {
  let calls = 0;
  const { post, base } = await fixture(t, configured, async (_url, options) => {
    calls++;
    assert.equal(JSON.parse(String(options?.body)).model, configured.GROQ_MODEL);
    return Response.json({ choices: [{ finish_reason: "stop", message: { content: '{"candidates":[{"quote":"contact form"}]}' } }] });
  });
  const config = await (await fetch(base + "/api/config")).json();
  assert.deepEqual(config, { providerName: "Groq", providerAvailable: true, maxLength: 12000 });
  for (const consent of [undefined, false]) assert.equal((await (await post({ originalRequest: source, consent })).json()).analysisMode, "RULE_BASED");
  assert.equal((await post({ originalRequest: source, consent: "true" })).status, 400);
  assert.equal(calls, 0);
  assert.equal((await (await post({ originalRequest: source, consent: true })).json()).analysisMode, "AI_ASSISTED");
  assert.equal(calls, 1);
});

test("validation rejects invalid, oversized and cross-origin requests", async t => {
  const { post, base } = await fixture(t, { MAX_REQUEST_LENGTH: "64" });
  for (const originalRequest of [" \n", 4, null]) assert.equal((await post({ originalRequest })).status, 400);
  assert.equal((await post({ originalRequest: "x".repeat(65) })).status, 413);
  assert.equal((await post({ originalRequest: "x".repeat(4096) })).status, 413);
  assert.equal((await post({}, { "Content-Type": "text/plain" })).status, 415);
  assert.equal((await post({}, { Origin: "https://elsewhere.example" })).status, 403);
  assert.equal((await fetch(base + "/api/analyze")).status, 405);
  assert.equal((await fetch(base + "/.env.local")).status, 404);
});

test("upstream rate limit produces transparent fallback and suppresses private errors", async t => {
  const { post } = await fixture(t, configured, async () => new Response("sensitive upstream text", { status: 429 }));
  const result = await (await post({ originalRequest: source, consent: true })).json();
  assert.equal(result.analysisMode, "RULE_BASED");
  assert.match(result.modeReason, /rate limited/i);
  assert.doesNotMatch(JSON.stringify(result), /sensitive upstream text/);
});

test("invalid UTF-8 is rejected before any provider call or source normalization", async t => {
  let calls = 0;
  const { base } = await fixture(t, configured, async () => { calls++; return Response.error(); });
  const body = Buffer.concat([Buffer.from('{"originalRequest":"Build a '), Buffer.from([0xff]), Buffer.from('","consent":true}')]);
  const response = await fetch(base + "/api/analyze", { method: "POST", headers: { "Content-Type": "application/json" }, body });
  assert.equal(response.status, 400);
  assert.equal(calls, 0);
});

test("disabled fallback returns a recoverable service error", async t => {
  const { post } = await fixture(t, { ...configured, ENABLE_RULE_BASED_FALLBACK: "false" }, async () => new Response("no JSON"));
  assert.equal((await post({ originalRequest: source, consent: true })).status, 503);
  assert.equal((await post({ originalRequest: source, consent: false })).status, 200);
});

test("request limit applies per connection address independently of supplied forwarding headers", async t => {
  const { post } = await fixture(t);
  for (let i = 0; i < 30; i++) await post({});
  const res = await post({ originalRequest: source }, { "X-Forwarded-For": "192.0.2.2" });
  assert.equal(res.status, 429);
  assert.equal(res.headers.get("retry-after"), "60");
});

test("provider rejects oversized, invalid and incomplete JSON responses", async () => {
  const config = providerConfig(configured);
  const choices = (content: string, finish_reason = "stop") => JSON.stringify({ choices: [{ finish_reason, message: { content } }] });
  for (const body of ["x".repeat(98305), choices("{}"), choices('{"candidates":[42]}'), choices('{"candidates":[]}', "length")]) {
    await assert.rejects(extractCandidates(source, config, async () => new Response(body)), { kind: "invalid" });
  }
});

test("provider timeout covers the entire call", async () => {
  const config = providerConfig({ ...configured, LLM_TIMEOUT_MS: "100" });
  await assert.rejects(extractCandidates(source, config, (_url, options) => new Promise<Response>((_resolve, reject) => {
    const timer = setTimeout(() => reject(Error("provider never responded")), 2000);
    options?.signal?.addEventListener("abort", () => { clearTimeout(timer); reject(Error("aborted")); });
  })), { kind: "timeout" });
});

test("transient errors are retried at most once", async () => {
  let calls = 0;
  await assert.rejects(extractCandidates(source, providerConfig({ ...configured, LLM_MAX_RETRIES: "1" }), async () => {
    calls++;
    return new Response(null, { status: 503 });
  }), { kind: "unavailable" });
  assert.equal(calls, 2);
});
