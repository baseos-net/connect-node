import { createHmac } from "node:crypto";
import { verify } from "./signer.js";
import { VERSION } from "./client.js";

export class ReceiverError extends Error {
  constructor(code, message, retryable = false) {
    super(message);
    this.code = code;
    this.retryable = retryable;
  }
}

const json = (body, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

/**
 * Bộ nhận lệnh BaseOS Connect theo chuẩn Web Request/Response.
 *
 * Next.js (App Router) — app/baseos/[...path]/route.js:
 *   const receiver = createReceiver({ upsert, setState, fetch });
 *   export { receiver as GET, receiver as POST };
 *
 * handlers.upsert(data) → { remote_id, url, status } ; setState(remoteId, state) ; fetch(remoteId)
 */
export function createReceiver(handlers = {}, options = {}) {
  const secret = () => options.secret ?? process.env.BASEOS_CONNECT_SECRET ?? "";
  const connectionId = () => options.connectionId ?? process.env.BASEOS_CONNECTION_ID ?? "";
  const flavor = options.flavor ?? "node";
  const seen = new Map();

  const health = () => ({
    ok: Boolean(connectionId()),
    connected: Boolean(connectionId()),
    flavor,
    receiver_version: VERSION,
    protocol_supported: ["2.1", "2.0"],
    features: ["post.upsert", "post.set_state", "post.fetch"],
    time: new Date().toISOString(),
  });

  return async function receiver(request) {
    const path = new URL(request.url).pathname.replace(/\/+$/, "");

    if (request.method === "GET" && path.endsWith("/health")) return json(health());
    if (request.method !== "POST" || !path.endsWith("/commands")) return json({ error: "not_found" }, 404);

    const raw = await request.text();
    const s = secret();
    const header = request.headers.get("baseos-connection") || "";
    const valid =
      s &&
      verify(
        raw,
        s,
        request.headers.get("webhook-id") || "",
        request.headers.get("webhook-timestamp") || "0",
        request.headers.get("webhook-signature") || "",
      ) &&
      (!header || !connectionId() || header === connectionId());
    if (!valid) {
      return json({ ok: false, error: { code: "auth.signature_invalid", message: "Chữ ký không hợp lệ.", retryable: false } }, 401);
    }

    const envelope = JSON.parse(raw || "{}");
    const { id = "", type = "", data = {}, idempotency_key: idem } = envelope;
    if (idem && seen.has(idem)) return json(seen.get(idem));

    let response;
    try {
      let result;
      switch (type) {
        case "site.health":
          result = health();
          break;
        case "site.verify":
          result = { challenge_signature: createHmac("sha256", s).update(String(data.challenge || "")).digest("hex") };
          break;
        case "post.upsert":
          result = await need(handlers.upsert, "upsert")(data);
          break;
        case "post.set_state":
          result = await need(handlers.setState, "setState")(String(data.remote_id || ""), String(data.state || "draft"));
          break;
        case "post.fetch":
          result = await need(handlers.fetch, "fetch")(String(data.remote_id || ""));
          break;
        default:
          throw new ReceiverError("protocol.unsupported_command", `Lệnh không hỗ trợ: ${type}`);
      }
      response = { id, ok: true, result };
    } catch (e) {
      response = {
        id,
        ok: false,
        error: {
          code: e instanceof ReceiverError ? e.code : "receiver.error",
          message: String(e?.message || e).slice(0, 300),
          retryable: e instanceof ReceiverError ? e.retryable : true,
        },
      };
    }
    if (idem && response.ok) {
      seen.set(idem, response);
      if (seen.size > 500) seen.delete(seen.keys().next().value);
    }
    return json(response);
  };
}

function need(fn, name) {
  if (typeof fn !== "function") {
    throw new ReceiverError(
      "receiver.not_configured",
      `Website chưa viết hàm ${name}() để lưu bài — xem route BaseOS Connect trong mã nguồn.`,
    );
  }
  return fn;
}

/** Express / http.createServer: app.use("/baseos", toNodeHandler(receiver)). */
export function toNodeHandler(receiver) {
  return async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const proto = req.headers["x-forwarded-proto"] || "http";
    const url = `${proto}://${req.headers.host}${req.originalUrl || req.url}`;
    const response = await receiver(
      new Request(url, {
        method: req.method,
        headers: req.headers,
        body: ["GET", "HEAD"].includes(req.method) ? undefined : Buffer.concat(chunks),
      }),
    );
    res.statusCode = response.status;
    response.headers.forEach((v, k) => res.setHeader(k, v));
    res.end(await response.text());
  };
}
