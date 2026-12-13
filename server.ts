import { createServer, type IncomingMessage, type ServerResponse } from "node:http";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { analyze } from "./lib/engine.ts";
import { boundedInteger, extractCandidates, providerConfig, ProviderFailure, type Candidate } from "./lib/provider.ts";

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function json(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(value));
}

async function readInput(req: IncomingMessage, maxLength: number) {
  if (req.headers["content-type"]?.split(";")[0].trim().toLowerCase() !== "application/json")
    throw new HttpError(415, "Send the request as JSON.");
  const limit = 6 * maxLength + 512;
  if (Number(req.headers["content-length"]) > limit) throw new HttpError(413, "The request body is too large.");
  let bytes = 0;
  const chunks: Buffer[] = [];
  for await (const chunk of req.iterator({ destroyOnReturn: false })) {
    bytes += chunk.length;
    if (bytes > limit) throw new HttpError(413, "The request body is too large.");
    chunks.push(chunk);
  }
  let body;
  try {
    const decoded = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(chunks));
    body = JSON.parse(decoded);
  } catch {
    throw new HttpError(400, "The request must contain valid UTF-8 JSON.");
  }
  if (typeof body?.originalRequest !== "string" || !body.originalRequest.trim())
    throw new HttpError(400, "Paste a project request before analyzing.");
  if (body.originalRequest.length > maxLength)
    throw new HttpError(413, "Keep the project request within " + maxLength + " characters.");
  if (body.consent !== undefined && typeof body.consent !== "boolean")
    throw new HttpError(400, "The provider consent setting must be true or false.");
  return { source: body.originalRequest as string, consent: body.consent === true };
}

const failureMessages = {
  timeout: "Groq timed out.", busy: "Groq is rate limited.",
  configuration: "The configured Groq service could not process this request.",
  invalid: "Groq returned an unusable response.", unavailable: "Groq is currently unavailable.",
};

const assets = new Map([
  ["/home.js", ["home.js", "text/javascript"]],
  ["/brand.css", ["brand.css", "text/css"]],
  ["/fonts/dm-sans.woff2", ["fonts/dm-sans.woff2", "font/woff2"]],
  ["/fonts/fraunces.woff2", ["fonts/fraunces.woff2", "font/woff2"]],
  ["/fonts/caveat.woff2", ["fonts/caveat.woff2", "font/woff2"]],
  ["/fonts/italic.woff2", ["fonts/italic.woff2", "font/woff2"]],
  ["/", ["home.html", "text/html"]], ["/home.css", ["home.css", "text/css"]], ["/workspace", ["index.html", "text/html"]],
  ["/index.html", ["index.html", "text/html"]], ["/app.js", ["app.js", "text/javascript"]], ["/revision.js", ["revision.js", "text/javascript"]],
  ["/style.css", ["style.css", "text/css"]],
  ["/client.html", ["client.html", "text/html"]], ["/client.js", ["client.js", "text/javascript"]],
  ["/handoff.js", ["handoff.js", "text/javascript"]],
  ["/order.js", ["order.js", "text/javascript"]],
  ["/vendor/peer.js", ["vendor/peer.js", "text/javascript"]],
]);

export function createHandler(env: NodeJS.ProcessEnv = process.env, transport: typeof fetch = fetch) {
  const config = providerConfig(env);
  const maxLength = boundedInteger(env.MAX_REQUEST_LENGTH, 12000, 1, 12000);
  const allowFallback = env.ENABLE_RULE_BASED_FALLBACK !== "false";
  const windows = new Map<string, { count: number; expires: number }>();
  function checkRate(address: string) {
    const now = Date.now();
    for (const [key, window] of windows) {
      if (window.expires > now) break;
      windows.delete(key);
    }
    const current = windows.get(address);
    if (current) {
      if (++current.count > 30) throw new HttpError(429, "Too many analyses. Try again in one minute.");
    } else {
      if (windows.size >= 10000) throw new HttpError(429, "The service is busy. Try again in one minute.");
      windows.set(address, { count: 1, expires: now + 60000 });
    }
  }
  return async (req: IncomingMessage, res: ServerResponse) => {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Content-Security-Policy", "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self' https://0.peerjs.com wss://0.peerjs.com https://ntfy.sh; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    try {
      const path = req.url?.split("?")[0] || "/";
      if (req.method === "GET" && path === "/api/config") {
        return json(res, 200, { providerAvailable: config.enabled, maxLength, providerName: "Groq" });
      }
      if (path === "/api/analyze") {
        if (req.method !== "POST") { res.setHeader("Allow", "POST"); throw new HttpError(405, "Use POST for analysis."); }
        const origin = req.headers.origin;
        if (req.headers["sec-fetch-site"] === "cross-site" ||
            (origin && !["http://" + req.headers.host, "https://" + req.headers.host].includes(origin))) {
          throw new HttpError(403, "Open BriefReady and analyze the request from this workspace.");
        }
        checkRate(req.socket.remoteAddress ?? "local");
        const { source, consent } = await readInput(req, maxLength);
        const start = performance.now();
        let candidates: Candidate[] | undefined;
        let modeReason = "Rule-based analysis ran on the application server.";
        if (consent && config.enabled) {
          try {
            candidates = await extractCandidates(source, config, transport);
            modeReason = "Groq proposed source quotations for ScopeGuard review.";
          } catch (error) {
            const reason = failureMessages[error instanceof ProviderFailure ? error.kind : "unavailable"];
            if (!allowFallback) throw new HttpError(503, reason + " Try again or turn off AI assistance.");
            modeReason = reason + " Rule-based analysis was used.";
          }
        } else if (consent) {
          if (!allowFallback) throw new HttpError(503, "AI assistance is unavailable. Turn it off to run rule-based analysis.");
          modeReason = "Groq is unconfigured. Rule-based analysis was used.";
        }
        const result = analyze(source, candidates);
        return json(res, 200, { ...result, analysisMode: candidates ? "AI_ASSISTED" : "RULE_BASED",
          modeReason, elapsedMs: Math.round(performance.now() - start) });
      }
      const asset = assets.get(path);
      if (!asset) throw new HttpError(404, "This page could not be found.");
      if (req.method !== "GET" && req.method !== "HEAD") { res.setHeader("Allow", "GET, HEAD"); throw new HttpError(405, "Use GET for this page."); }
      const data = await readFile(new URL("./public/" + asset[0], import.meta.url));
      res.writeHead(200, { "Content-Type": asset[1] + "; charset=utf-8", "Content-Length": data.length });
      res.end(req.method === "HEAD" ? undefined : data);
    } catch (error) {
      if (res.destroyed) return;
      const status = error instanceof HttpError ? error.status : 500;
      if (status === 429) res.setHeader("Retry-After", "60");
      if (!req.complete) res.setHeader("Connection", "close");
      json(res, status, error instanceof HttpError ? { error: error.message } : { error: "Analysis could not finish. Please try again." });
    }
  };
}

export function createApp(env: NodeJS.ProcessEnv = process.env, transport: typeof fetch = fetch) {
  return createServer({ headersTimeout: 10000, requestTimeout: 30000 }, createHandler(env, transport));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const port = boundedInteger(process.env.PORT, 3000, 1, 65535);
  const host = process.env.HOST || "127.0.0.1";
  const server = createApp().listen(port, host, () => console.log("BriefReady listening on http://" + host + ":" + port));
  // Give already accepted analyses the opportunity to finish during a host rollout.
  process.once("SIGTERM", () => server.close());
}

