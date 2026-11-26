import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";

export function sign(payload, secret, id = null, timestamp = null) {
  const wid = id || `req_${randomBytes(8).toString("hex")}`;
  const ts = timestamp ?? Math.floor(Date.now() / 1000);
  const sig = createHmac("sha256", secret)
    .update(`${wid}.${ts}.${payload}`)
    .digest("base64");
  return { id: wid, timestamp: ts, signature: `v1,${sig}` };
}

export function verify(payload, secret, id, timestamp, signatureHeader, tolerance = 300) {
  const ts = Number(timestamp);
  if (Math.abs(Math.floor(Date.now() / 1000) - ts) > tolerance) return false;
  const expected = createHmac("sha256", secret)
    .update(`${id}.${ts}.${payload}`)
    .digest("base64");
  for (const part of String(signatureHeader).trim().split(/\s+/)) {
    if (!part.startsWith("v1,")) continue;
    const got = part.slice(3);
    const a = Buffer.from(expected);
    const b = Buffer.from(got);
    if (a.length === b.length && timingSafeEqual(a, b)) return true;
  }
  return false;
}
