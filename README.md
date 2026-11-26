# @baseos-net/connect-node

Kết nối website Node.js / Next.js với **Base OS** — bài duyệt xong tự đăng lên website.

## Một lệnh

```bash
npx @baseos-net/connect-node connect --site https://ten-mien-cua-ban.com
```

Lệnh in một liên kết (tự mở trình duyệt nếu có). Bấm **Cho phép kết nối** trên Base OS:

- Khóa được ghi vào `.env.local` (Next.js) hoặc `.env` — không chép tay.
- Dự án Next.js App Router: tự tạo `app/baseos/[...path]/route.ts` — chỉ cần viết hàm `upsert()` lưu bài.

## Bộ nhận lệnh

```js
import { createReceiver } from "@baseos-net/connect-node";

const receiver = createReceiver({
  async upsert(data) {
    const post = data.content; // content_id, title, slug, body_html, excerpt, seo, featured_media
    await db.posts.upsert(post);
    return { remote_id: post.slug, url: `/blog/${post.slug}`, status: "published" };
  },
  async setState(remoteId, state) { /* … */ return { remote_id: remoteId, status: state }; },
  async fetch(remoteId) { /* … */ return { remote_id: remoteId, status: "published" }; },
});

// Next.js: export { receiver as GET, receiver as POST };
// Express: app.use("/baseos", toNodeHandler(receiver));
```

Base OS gọi `GET /baseos/health` và `POST /baseos/commands` (ký Standard Webhooks HMAC).

## Lệnh khác

| Lệnh | Việc |
|------|------|
| `pair XXXX-XXXX --site …` | Dự phòng: ghép bằng mã tạo trên Base OS |
| `doctor` | Kiểm tra kết nối |
| `status` | Xem cấu hình |

`--api <url>` để dùng máy chủ Base OS khác `https://baseos.net/api/connect/v1`.
