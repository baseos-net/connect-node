# @baseos-net/connect-node

<p align="center">
  <strong>BaseOS Connect for Node.js / Next.js</strong><br/>
  <em>One CLI. Approved BaseOS content lands on your site.</em>
</p>

<p align="center">
  <a href="https://baseos.net/connect">Docs</a> ·
  <a href="https://github.com/baseos-net/connect-node">GitHub</a> ·
  <a href="https://github.com/baseos-net/connect-spec">Protocol 2.1</a>
</p>

---

### English

Wire a Node or Next.js site to **[BaseOS](https://baseos.net)**. Device flow writes secrets to `.env` / `.env.local`; your `upsert` handler saves posts.

#### Quick start

```bash
npx @baseos-net/connect-node connect --site https://your-domain.com
```

On Next.js App Router the CLI can scaffold `app/baseos/[...path]/route.ts` — implement `upsert()` and you are live.

#### Receiver

```js
import { createReceiver } from "@baseos-net/connect-node";

const receiver = createReceiver({
  async upsert(data) {
    const post = data.content; // title, slug, body_html, seo, options…
    await db.posts.upsert(post);
    return { remote_id: String(post.id), url: `/blog/${post.slug}`, status: "published" };
  },
  async setState(remoteId, state) {
    return { remote_id: remoteId, status: state };
  },
  async fetch(remoteId) {
    return { remote_id: remoteId, status: "published", found: true };
  },
  // Optional 2.1: find, resolveUrl, rotate
});

// Next.js: export { receiver as GET, receiver as POST };
// Express: app.use("/baseos", toNodeHandler(receiver));
```

BaseOS calls `GET /baseos/health` and `POST /baseos/commands` (Standard Webhooks HMAC).

| Command | Purpose |
|---------|---------|
| `connect --site …` | One-click connect |
| `pair XXXX-XXXX --site …` | Manual code |
| `doctor` / `status` | Diagnose |

`--api <url>` for a non-default BaseOS host (default `https://baseos.net/api/connect/v1`).

---

### Tiếng Việt

Kết nối website Node / Next.js với **[BaseOS](https://baseos.net)**. Một lệnh — khóa ghi `.env` / `.env.local`; bạn chỉ viết `upsert()` lưu bài.

#### Bắt đầu nhanh

```bash
npx @baseos-net/connect-node connect --site https://ten-mien-cua-ban.com
```

Next.js App Router: CLI có thể tạo `app/baseos/[...path]/route.ts`.

#### Bộ nhận lệnh

```js
import { createReceiver } from "@baseos-net/connect-node";

const receiver = createReceiver({
  async upsert(data) {
    const post = data.content;
    await db.posts.upsert(post);
    return { remote_id: String(post.id), url: `/blog/${post.slug}`, status: "published" };
  },
  async setState(remoteId, state) {
    return { remote_id: remoteId, status: state };
  },
  async fetch(remoteId) {
    return { remote_id: remoteId, status: "published", found: true };
  },
});
```

BaseOS gọi `GET /baseos/health` và `POST /baseos/commands` (ký HMAC).

| Lệnh | Việc |
|------|------|
| `connect --site …` | Kết nối một chạm |
| `pair XXXX-XXXX --site …` | Ghép mã |
| `doctor` / `status` | Kiểm tra |

`--api <url>` khi dùng máy chủ BaseOS khác.

---

### Links

| | |
|--|--|
| npm | `@baseos-net/connect-node` |
| Source | https://github.com/baseos-net/connect-node |
| Org | https://github.com/baseos-net |
| Protocol | https://github.com/baseos-net/connect-spec |
