import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export const DEFAULT_API = "https://baseos.net/api/connect/v1";

/** Đọc cấu hình từ biến môi trường (ưu tiên) hoặc .baseos-connect.json cũ. */
export function loadConfig(cwd = process.cwd()) {
  const legacy = join(cwd, ".baseos-connect.json");
  const file = existsSync(legacy) ? JSON.parse(readFileSync(legacy, "utf8")) : {};
  const env = { ...readEnvFiles(cwd), ...process.env };
  return {
    apiBase: env.BASEOS_CONNECT_API || file.apiBase || DEFAULT_API,
    connectionId: env.BASEOS_CONNECTION_ID || file.connectionId || null,
    secret: env.BASEOS_CONNECT_SECRET || file.secret || null,
    protocol: env.BASEOS_CONNECT_PROTOCOL || file.protocol || "2.1",
    siteUrl: env.BASEOS_SITE_URL || env.NEXT_PUBLIC_SITE_URL || env.SITE_URL || file.siteUrl || null,
    receiverUrl: env.BASEOS_RECEIVER_URL || file.receiverUrl || null,
  };
}

function readEnvFiles(cwd) {
  const out = {};
  for (const name of [".env", ".env.local"]) {
    const p = join(cwd, name);
    if (!existsSync(p)) continue;
    for (const line of readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
      if (m) out[m[1]] = m[2].replace(/^["']|["']$/g, "");
    }
  }
  return out;
}

/** Ghi / cập nhật biến vào .env.local (Next.js) hoặc .env. Trả về tên file đã ghi. */
export function writeEnv(values, cwd = process.cwd()) {
  const target = existsSync(join(cwd, ".env.local")) || isNext(cwd) ? ".env.local" : ".env";
  const path = join(cwd, target);
  let content = existsSync(path) ? readFileSync(path, "utf8") : "";
  for (const [key, value] of Object.entries(values)) {
    const line = `${key}=${value}`;
    const re = new RegExp(`^${key}=.*$`, "m");
    content = re.test(content) ? content.replace(re, line) : `${content.replace(/\n*$/, "\n")}${line}\n`;
  }
  writeFileSync(path, content.replace(/^\n+/, ""));
  return target;
}

export function isNext(cwd = process.cwd()) {
  try {
    const pkg = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8"));
    return Boolean(pkg.dependencies?.next || pkg.devDependencies?.next);
  } catch {
    return false;
  }
}

/** Giữ API cũ (saveConfig) cho script đã dùng bản 0.1. */
export function saveConfig(config, path = join(process.cwd(), ".baseos-connect.json")) {
  writeFileSync(path, JSON.stringify(config, null, 2) + "\n");
}
