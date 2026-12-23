import assert from "node:assert/strict";
import { test } from "node:test";
import { foreignOriginResponse, isForeignOriginWrite } from "../src/lib/mv-origin-guard";

const base = { url: "http://localhost:3000/api/mv/projects/1", host: "localhost:3000" };

test("writes from another site are refused; same site, no Origin and reads pass", () => {
  // نفس الموقع
  assert.equal(isForeignOriginWrite({ ...base, method: "PATCH", origin: "http://localhost:3000" }), false);
  // بلا ‎Origin‎ (ValueTech من Node، السكربتات)
  assert.equal(isForeignOriginWrite({ ...base, method: "POST", origin: null }), false);
  assert.equal(isForeignOriginWrite({ ...base, method: "DELETE", origin: "" }), false);
  // قراءة من أي مكان
  assert.equal(isForeignOriginWrite({ ...base, method: "GET", origin: "https://evil.example" }), false);
  assert.equal(isForeignOriginWrite({ ...base, method: "HEAD", origin: "https://evil.example" }), false);
  // كتابة من موقع آخر
  for (const method of ["POST", "PUT", "PATCH", "DELETE"]) {
    assert.equal(isForeignOriginWrite({ ...base, method, origin: "https://evil.example" }), true, method);
  }
  assert.equal(isForeignOriginWrite({ ...base, method: "POST", origin: "http://localhost:3001" }), true);
  assert.equal(isForeignOriginWrite({ ...base, method: "POST", origin: "not a url" }), true);
});

test("only the host is compared, not the protocol", () => {
  // ‎https‎ في المتصفح و‎http‎ داخليًا (بروكسي يفك TLS)
  assert.equal(isForeignOriginWrite({ ...base, method: "POST", origin: "https://localhost:3000" }), false);
  assert.equal(isForeignOriginWrite({ ...base, method: "POST", origin: "HTTPS://LOCALHOST:3000" }), false);
  // المنفذ جزء من الـ host
  assert.equal(isForeignOriginWrite({ ...base, method: "POST", origin: "https://localhost" }), true);
});

test("behind a proxy without X-Forwarded-Proto the public host still matches", () => {
  // nginx يفك TLS ويمرر ‎Host‎ بلا ‎X-Forwarded-Proto‎
  const nginx = { url: "http://site.example.sa/api/company/branding", host: "site.example.sa" };
  assert.equal(isForeignOriginWrite({ ...nginx, method: "PATCH", origin: "https://site.example.sa" }), false);
  assert.equal(isForeignOriginWrite({ ...nginx, method: "PATCH", origin: "https://evil.example" }), true);
  // ‎X-Forwarded-Host‎ (Vercel وغيره)
  const proxied = { url: "http://127.0.0.1:3000/api/mv/upload", host: "127.0.0.1:3000", forwardedHost: "app.example.com" };
  assert.equal(isForeignOriginWrite({ ...proxied, method: "POST", origin: "https://app.example.com" }), false);
  assert.equal(isForeignOriginWrite({ ...proxied, method: "POST", origin: "https://APP.example.com" }), false);
  assert.equal(isForeignOriginWrite({ ...proxied, method: "POST", origin: "https://other.example.com" }), true);
});

test("Sec-Fetch-Site same-origin passes; Origin null is refused", () => {
  // host لا يطابق (بروكسي لا يمرر الـ host) لكن المتصفح يقول إن الطلب من نفس الموقع
  const hidden = { url: "http://10.0.0.5:3000/api/mv/upload", host: "10.0.0.5:3000" };
  assert.equal(isForeignOriginWrite({ ...hidden, method: "POST", origin: "https://app.example.sa", secFetchSite: "same-origin" }), false);
  assert.equal(isForeignOriginWrite({ ...hidden, method: "POST", origin: "https://app.example.sa", secFetchSite: "cross-site" }), true);
  assert.equal(isForeignOriginWrite({ ...hidden, method: "POST", origin: "https://app.example.sa", secFetchSite: "same-site" }), true);
  // ‎Origin: null‎ يُرفض حتى مع ‎Sec-Fetch-Site‎
  assert.equal(isForeignOriginWrite({ ...base, method: "POST", origin: "null" }), true);
  assert.equal(isForeignOriginWrite({ ...base, method: "POST", origin: "null", secFetchSite: "same-origin" }), true);
});

test("the guard answers 403 with a JSON reason", async () => {
  const foreign = new Request("http://localhost:3000/api/company/branding", {
    method: "PATCH", headers: { origin: "https://evil.example", host: "localhost:3000" },
  });
  const res = foreignOriginResponse(foreign);
  assert.equal(res?.status, 403);
  assert.equal((await res!.json()).error, "forbidden_origin");
  const own = new Request("http://localhost:3000/api/company/branding", {
    method: "PATCH", headers: { origin: "http://localhost:3000" },
  });
  assert.equal(foreignOriginResponse(own), null);
  const noOrigin = new Request("http://localhost:3000/api/mv/projects/1", { method: "PATCH" });
  assert.equal(foreignOriginResponse(noOrigin), null);
});
