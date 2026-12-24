import assert from "node:assert/strict";
import { createServer, type IncomingHttpHeaders, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";
import { NextRequest } from "next/server";
import { proxyMvPathToNest } from "../src/lib/mv-nest-proxy";

/** خادم محلي مكان Nest: يسجّل ما يصله من الوكيل. */
let server: Server;
const seen: { method?: string; url?: string; headers: IncomingHttpHeaders; body: Buffer }[] = [];

before(async () => {
  server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (chunk: Buffer) => chunks.push(chunk));
    req.on("end", () => {
      seen.push({ method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks) });
      res.writeHead(200, { "content-type": "application/json" });
      res.end(JSON.stringify({ ok: true }));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  process.env.MV_INTERNAL_API_ORIGIN = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  server.closeAllConnections();
  await new Promise<void>((resolve) => server.close(() => resolve()));
});

test("a report-PDF upload part reaches Nest with its offset, length and raw bytes", async () => {
  // بدون رأسي الموضع والطول يرفض Nest الجزء (‎taqeem-report-pdf-uploads.service.ts‎)، وكل ‎/api/mv/*‎ يمر من هذا الوكيل
  const bytes = Buffer.from("%PDF part bytes");
  const path = ["projects", "p1", "taqeem", "report-pdf", "uploads", "8f0c2a5e-1b2c-4d3e-9f40-123456789abc"];
  const request = new NextRequest(`http://localhost:3000/api/mv/${path.join("/")}`, {
    method: "PATCH",
    headers: {
      host: "localhost:3000",
      origin: "http://localhost:3000",
      cookie: "session=s1",
      "content-type": "application/octet-stream",
      "x-upload-offset": "3145728",
      "x-upload-length": String(bytes.length),
    },
    body: bytes,
  });
  const response = await proxyMvPathToNest(request, path);
  assert.equal(response.status, 200);
  const got = seen.at(-1)!;
  assert.equal(got.method, "PATCH");
  assert.equal(got.url, `/api/mv/${path.join("/")}`);
  assert.equal(got.headers["x-upload-offset"], "3145728");
  assert.equal(got.headers["x-upload-length"], String(bytes.length));
  assert.equal(got.headers["content-type"], "application/octet-stream");
  assert.equal(got.headers.cookie, "session=s1");
  assert.ok(got.body.equals(bytes));
});
