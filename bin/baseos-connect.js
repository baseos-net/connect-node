#!/usr/bin/env node
import { exec } from "node:child_process";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { isNext, loadConfig, writeEnv } from "../src/config.js";
import { deviceCode, doctor, pair, waitForApproval } from "../src/client.js";

const green = (s) => `\x1b[32m${s}\x1b[0m`;
const bold = (s) => `\x1b[1m${s}\x1b[0m`;

function usage() {
  console.log(`BaseOS Connect — kết nối website Node.js / Next.js với Base OS

  npx @baseos-net/connect-node connect --site https://ten-mien.com
      Mở link, bấm «Cho phép kết nối» → tự ghi .env và tạo route nhận bài (Next.js).

  npx @baseos-net/connect-node pair XXXX-XXXX --site https://ten-mien.com
      Dự phòng: ghép bằng mã tạo trên Base OS.

  npx @baseos-net/connect-node doctor     Kiểm tra kết nối
  npx @baseos-net/connect-node status     Xem cấu hình hiện tại

Tùy chọn: --api <url> (máy chủ Base OS khác), --path /baseos (đường nhận lệnh), --no-browser
`);
}

const argv = process.argv.slice(2);
const cmd = argv[0];
const opt = (name) => {
  const i = argv.indexOf(name);
  return i >= 0 ? argv[i + 1] : null;
};
const flag = (name) => argv.includes(name);

function siteAndReceiver(cfg) {
  const site = (opt("--site") || cfg.siteUrl || "").replace(/\/+$/, "");
  if (!site) throw new Error("Thiếu địa chỉ website: thêm --site https://ten-mien.com");
  const path = `/${(opt("--path") || "/baseos").replace(/^\/+|\/+$/g, "")}`;
  return { site, receiver: `${site}${path}`, path };
}

function openBrowser(url) {
  if (flag("--no-browser") || !process.stdout.isTTY) return;
  const bin = process.platform === "darwin" ? "open" : process.platform === "win32" ? 'start ""' : "xdg-open";
  exec(`${bin} "${url}"`, () => {});
}

/** Next.js App Router: tạo app/baseos/[...path]/route.(ts|js) nếu chưa có. */
function scaffoldNextRoute(path) {
  if (!isNext()) return null;
  const root = existsSync("src/app") ? "src/app" : existsSync("app") ? "app" : null;
  if (!root) return null;
  const ext = existsSync("tsconfig.json") ? "ts" : "js";
  const file = join(root, path.replace(/^\//, ""), "[...path]", `route.${ext}`);
  if (existsSync(file)) return null;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(
    file,
    `import { createReceiver } from "@baseos-net/connect-node";

// Base OS gửi bài đã duyệt tới đây (ký HMAC). Viết 3 hàm dưới để lưu vào CMS / database của bạn.
const receiver = createReceiver(
  {
    async upsert(data) {
      const post = data.content; // { content_id, title, slug, body_html, excerpt, seo, featured_media }
      // TODO: lưu bài — ví dụ: await db.post.upsert({ where: { slug: post.slug }, ... })
      return { remote_id: post.slug, url: \`/\${post.slug}\`, status: data.state === "published" ? "published" : "draft" };
    },
    async setState(remoteId, state) {
      return { remote_id: remoteId, status: state };
    },
    async fetch(remoteId) {
      return { remote_id: remoteId, status: "published", found: true };
    },
  },
  { flavor: "nextjs" },
);

export const dynamic = "force-dynamic";
export { receiver as GET, receiver as POST };
`,
  );
  return file;
}

async function main() {
  if (!cmd || cmd === "-h" || cmd === "--help") return usage();
  const cfg = loadConfig();
  const apiBase = opt("--api") || cfg.apiBase;

  if (cmd === "connect") {
    const { site, receiver, path } = siteAndReceiver(cfg);
    const flavor = isNext() ? "nextjs" : "node";
    const device = await deviceCode({ apiBase, siteUrl: site, receiverUrl: receiver, flavor });
    console.log(`\n  ${green(bold("BaseOS Connect"))}\n  Mở liên kết sau và bấm ${bold("Cho phép kết nối")}:\n\n  ${device.verification_uri_complete}\n\n  Mã xác nhận: ${bold(device.user_code)}\n`);
    openBrowser(device.verification_uri_complete);
    process.stdout.write("  Đang chờ bạn cho phép");
    const cred = await waitForApproval({ apiBase, device, receiverUrl: receiver, onTick: () => process.stdout.write(".") });
    const file = writeEnv({
      BASEOS_CONNECT_API: cred.api_url || apiBase,
      BASEOS_CONNECTION_ID: cred.connection_id,
      BASEOS_CONNECT_SECRET: cred.secret,
      BASEOS_SITE_URL: site,
    });
    const route = scaffoldNextRoute(path);
    console.log(`\n\n  ${green("✓")} Đã kết nối${cred.project?.name ? ` với dự án «${cred.project.name}»` : ""}. Đã ghi ${file}.`);
    if (route) console.log(`  ${green("✓")} Đã tạo ${route} — viết hàm upsert() để lưu bài rồi deploy.`);
    else console.log(`  Gắn bộ nhận lệnh tại ${path} (xem README: createReceiver).`);
    try {
      await doctor({ ...cfg, apiBase: cred.api_url || apiBase, connectionId: cred.connection_id, secret: cred.secret, siteUrl: site, receiverUrl: receiver, flavor });
    } catch (e) {
      console.log(`  Base OS chưa gọi được website (${e.message}) — deploy rồi chạy lại: doctor`);
    }
    return;
  }

  if (cmd === "pair") {
    const code = argv[1];
    if (!code || code.startsWith("--")) throw new Error("Thiếu mã ghép: pair XXXX-XXXX --site https://…");
    const { site, receiver } = siteAndReceiver(cfg);
    const result = await pair({ apiBase, code, siteUrl: site, receiverUrl: receiver });
    const file = writeEnv({
      BASEOS_CONNECT_API: apiBase,
      BASEOS_CONNECTION_ID: result.connection_id,
      BASEOS_CONNECT_SECRET: result.secret,
      BASEOS_SITE_URL: site,
    });
    console.log(`${green("✓")} Đã kết nối. Đã ghi ${file}.`);
    return;
  }

  if (cmd === "status") {
    console.log(JSON.stringify({ ...cfg, secret: cfg.secret ? "••••" : null }, null, 2));
    return;
  }

  if (cmd === "doctor") {
    const { site, receiver } = siteAndReceiver(cfg);
    const r = await doctor({ ...cfg, apiBase, siteUrl: site, receiverUrl: receiver });
    console.log(`${green("✓")} Kết nối hoạt động — trạng thái ${r.status || "healthy"}.`);
    return;
  }

  usage();
  process.exit(1);
}

main().catch((err) => {
  console.error(`\n  ✗ ${err.message || err}`);
  process.exit(1);
});
