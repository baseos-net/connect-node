import { sign } from "./signer.js";

export const VERSION = "1.0.0";

const trim = (u) => String(u || "").replace(/\/+$/, "");

async function call(url, body) {
  const res = await fetch(url, {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  return { res, json };
}

function fail(json, res) {
  return new Error(json?.error?.message || json?.message || `HTTP ${res.status}`);
}

/** Device flow bước 1 — nhận link + mã để người dùng bấm «Cho phép». */
export async function deviceCode({ apiBase, siteUrl, receiverUrl, flavor = "node" }) {
  const { res, json } = await call(`${trim(apiBase)}/device/code`, {
    site_url: siteUrl,
    receiver_url: receiverUrl,
    flavor,
  });
  if (res.status !== 201) throw fail(json, res);
  return json;
}

/** Device flow bước 2 — hỏi đến khi được cho phép. */
export async function waitForApproval({ apiBase, device, receiverUrl, onTick } = {}) {
  let interval = Math.max(2, Number(device.interval) || 3);
  const deadline = Date.now() + (Number(device.expires_in) || 900) * 1000;
  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, interval * 1000));
    const { res, json } = await call(`${trim(apiBase)}/device/token`, {
      device_code: device.device_code,
      receiver_url: receiverUrl,
      receiver_version: VERSION,
      protocol_supported: ["2.1", "2.0"],
    });
    if (res.ok) return json;
    const code = json?.error?.code;
    if (code === "authorization_pending") {
      onTick?.();
      continue;
    }
    if (code === "slow_down") {
      interval += 2;
      continue;
    }
    throw fail(json, res);
  }
  throw new Error("Hết thời gian chờ — chạy lại lệnh kết nối.");
}

export async function pair({ apiBase, code, siteUrl, receiverUrl, flavor = "node" }) {
  const { res, json } = await call(`${trim(apiBase)}/pair`, {
    pair_code: code,
    site_url: siteUrl,
    receiver_url: receiverUrl,
    flavor,
    receiver_version: VERSION,
    protocol_supported: ["2.1", "2.0"],
  });
  if (!res.ok) throw fail(json, res);
  return json;
}

export async function hello(config) {
  const body = JSON.stringify({
    flavor: config.flavor || "node",
    receiver_version: VERSION,
    protocol_supported: ["2.1", "2.0"],
    features: ["post.upsert", "post.set_state", "post.fetch"],
    cms: { name: config.flavor || "node", version: process.version },
    site_url: config.siteUrl,
    receiver_url: config.receiverUrl,
    server_time: new Date().toISOString(),
  });
  const signed = sign(body, config.secret);
  const res = await fetch(`${trim(config.apiBase)}/hello`, {
    method: "POST",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      "webhook-id": signed.id,
      "webhook-timestamp": String(signed.timestamp),
      "webhook-signature": signed.signature,
      "baseos-connection": config.connectionId,
      "baseos-protocol": config.protocol || "2.1",
    },
    body,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw fail(json, res);
  return json;
}

export async function doctor(config) {
  if (!config.connectionId || !config.secret) {
    throw new Error("Chưa kết nối — chạy: npx @baseos-net/connect-node connect");
  }
  return hello(config);
}
