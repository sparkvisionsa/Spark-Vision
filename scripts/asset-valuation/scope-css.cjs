// Re-roots the original asset-review stylesheet for a Shadow DOM mount and scales it down.
//   :root/html/body -> .arv-body wrapper; dark-mode variants dropped (the host app is light).
//   Every length >= 3px (and container-query widths) x SCALE, fonts never below MIN_FONT,
//   small paddings/margins/gaps x SPACE, so the page is a compact version of the original — without CSS zoom, which would
//   break the pointer maths of the resizers, popovers and lightbox.
// usage: node scope-css.cjs <styles.css> <out.css> <dir containing node_modules>
const fs = require("fs");
const path = require("path");
const postcss = require(path.resolve(process.argv[4], "node_modules/postcss"));
const [src, out] = [process.argv[2], process.argv[3]];
const SCALE = 0.85;
const MIN_FONT = 10;
// المساحات البيضاء (حشو/هوامش/فراغات صغيرة) تُضغط أكثر من النصوص والأزرار؛
// الحشوات الكبيرة (≥20px) غالبًا محجوزة لأيقونة داخل الحقل فتتبع مقياس العناصر نفسه.
const SPACE = 0.62;
const SPACE_PROP = /^(padding|margin|gap|row-gap|column-gap)(-|$)/;

const scalePx = (value, minimum = 0, space = false) =>
  value.replace(/(-?\d*\.?\d+)px/g, (m, n) => {
    const v = parseFloat(n);
    if (Math.abs(v) < 3) return m;
    const k = space && v > 0 && v < 20 ? SPACE : SCALE;
    let r = Math.round(v * k * 100) / 100;
    // نصوص 10px فما فوق لا تنزل تحت 10px؛ الرموز الأصغر أصلًا (مثل نقطة القفل 8px) تُصغَّر بنفس النسبة
    if (minimum && v >= minimum && r < minimum) r = minimum;
    return `${r}px`;
  });

const root = postcss.parse(fs.readFileSync(src, "utf8"));
root.walkAtRules("media", (at) => { if (/prefers-color-scheme:\s*dark/.test(at.params)) at.remove(); });
root.walkRules((rule) => {
  if (rule.parent && rule.parent.type === "atrule" && /keyframes/.test(rule.parent.name)) return;
  const sels = rule.selectors.flatMap((s) => {
    const t = s.trim();
    if (/^:root\[data-theme="dark"\]/.test(t)) return [];
    if (t === "html") return [];
    return [t.replace(/^:root(?=$|[\s.:\[{,>])/, ".arv-body").replace(/^body(?=$|[\s.:\[{,>])/, ".arv-body")];
  });
  const uniq = [...new Set(sels)];
  if (!uniq.length) rule.remove(); else rule.selectors = uniq;
});
root.walkDecls((decl) => {
  const isFont = decl.prop === "font-size" || decl.prop === "font";
  decl.value = scalePx(decl.value, isFont ? MIN_FONT : 0, SPACE_PROP.test(decl.prop));
});
root.walkAtRules("container", (at) => { at.params = scalePx(at.params); });
const css = root.toString();
fs.writeFileSync(out, css);
console.log("bytes", css.length);
