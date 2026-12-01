#!/usr/bin/env node
/**
 * Makes the generated «تقييم الأصول» engine translatable and direction-aware (step 4 of the build).
 *
 * usage: node i18n-engine.cjs <engine.js>            rewrite the engine in place
 *        node i18n-engine.cjs <engine.js> --report   print every Arabic literal piece as JSON (no rewrite)
 *
 * 1. Every Arabic text piece in a string / template literal is routed through `__L(...)`, which is
 *    `HOST.tr` (Arabic → English in the English interface, identity in Arabic). Comments, regular
 *    expressions, property names and arguments of text-matching methods (split, replace, includes …)
 *    are left untouched so the engine's parsing of user / OCR text keeps working.
 * 2. The few places that assume a right-to-left layout (dragging dividers and column edges, the
 *    custom horizontal scrollbar, arrow keys, drop sides, pop-up alignment) read `RTL` instead.
 *
 * The English dictionary lives in asset-valuation-i18n.ts (hand written, not generated).
 */
const fs = require("fs");
const path = require("path");
const ts = require(require.resolve("typescript", { paths: [path.join(__dirname, "../..")] }));

const [file, flag] = process.argv.slice(2);
if (!file) {
  console.error("usage: node i18n-engine.cjs <engine.js> [--report]");
  process.exit(1);
}
let src = fs.readFileSync(file, "utf8");
if (src.includes("const __L=")) {
  console.error("engine already processed");
  process.exit(1);
}

// ---- 1. direction-aware layout code (exact replacements, each must match the expected count) ----
function rep(oldText, newText, count = 1) {
  const n = src.split(oldText).length - 1;
  if (n !== count) throw new Error(`expected ${count} match(es), found ${n}: ${oldText.slice(0, 90)}`);
  src = src.split(oldText).join(newText);
}

const MOUNT = "export function mountAssetValuation(SR, HOST){\n";
rep(
  MOUNT,
  MOUNT +
    "const __L=typeof HOST.tr===\"function\"?HOST.tr:(s=>s);\n" +
    "/* اتجاه الصفحة: كل حسابات السحب والأسهم كُتبت للعربية (من اليمين لليسار) وتنعكس في الإنجليزية */\n" +
    "const RTL=HOST.dir!==\"ltr\",__S=RTL?1:-1,__after=(x,r)=>RTL?x<r.left+r.width/2:x>r.left+r.width/2,__fwd=k=>k===(RTL?\"ArrowLeft\":\"ArrowRight\"),__back=k=>k===(RTL?\"ArrowRight\":\"ArrowLeft\");\n",
);
// column resize handles sit on the inline-end edge of each header cell
rep("w0+(x0-ev.clientX)", "w0+(x0-ev.clientX)*__S");
// custom horizontal scrollbar (thumb measured from the inline-start edge; RTL scrollLeft is negative)
rep('th.style.right=(pos*(bw-tw))+"px"', 'th.style[RTL?"right":"left"]=(pos*(bw-tw))+"px"');
rep("s0+(x0-ev.clientX)*max/Math.max(1,bw-tw)", "s0+(x0-ev.clientX)*__S*max/Math.max(1,bw-tw)");
rep("sc.scrollLeft=-ns", "sc.scrollLeft=RTL?-ns:ns");
rep("pos=(r.right-e.clientX)/r.width", "pos=(RTL?r.right-e.clientX:e.clientX-r.left)/r.width");
rep("sc.scrollTo({left:-Math.max(0,pos*sc.scrollWidth-sc.clientWidth/2)", "sc.scrollTo({left:__S*-Math.max(0,pos*sc.scrollWidth-sc.clientWidth/2)");
// drag & drop of columns: the «after» half of the target header
rep("e.clientX<r.left+r.width/2", "__after(e.clientX,r)", 3);
// pop-ups open aligned with the inline-start edge of their button
rep(
  'p.style.left=Math.max(8,r.right-p.offsetWidth)+"px"',
  'p.style.left=(RTL?Math.max(8,r.right-p.offsetWidth):Math.max(8,Math.min(innerWidth-p.offsetWidth-8,r.left)))+"px"',
  2,
);
// photo viewer: it sits outside .app and is always laid out left-to-right (strip on the left, handle on
// its right edge) in both languages, so dragging / arrowing the handle to the right widens the strip.
// (The source subtracted the drag, which shrank the strip when pulling the handle outwards.)
rep("sw=s.w+(s.x-e.clientX)", "sw=s.w+(e.clientX-s.x)");
rep('if(k==="ArrowLeft")d=16;if(k==="ArrowRight")d=-16', 'if(k==="ArrowRight")d=16;if(k==="ArrowLeft")d=-16');
rep(":-e.deltaX;", ":-e.deltaX*__S;");
rep(
  'else if(e.key==="ArrowLeft"||e.key==="ArrowDown")lbStep(1);else if(e.key==="ArrowRight"||e.key==="ArrowUp")lbStep(-1);',
  'else if(__fwd(e.key)||e.key==="ArrowDown")lbStep(1);else if(__back(e.key)||e.key==="ArrowUp")lbStep(-1);',
);
rep('else if(view==="review"&&e.key==="ArrowLeft")step(1);', 'else if(view==="review"&&__fwd(e.key))step(1);');
rep('else if(view==="review"&&e.key==="ArrowRight")step(-1);', 'else if(view==="review"&&__back(e.key))step(-1);');
// layout dividers between the asset list, the photos and the data panel
rep(
  'drag("g1",e=>set("w1",nav.getBoundingClientRect().right-e.clientX-6));',
  'drag("g1",e=>set("w1",(RTL?nav.getBoundingClientRect().right-e.clientX:e.clientX-nav.getBoundingClientRect().left)-6));',
);
rep(
  'drag("g2",e=>set("w2",pho.getBoundingClientRect().right-e.clientX-6));',
  'drag("g2",e=>set("w2",(RTL?pho.getBoundingClientRect().right-e.clientX:e.clientX-pho.getBoundingClientRect().left)-6));',
);
rep(
  "L[k]=el.getBoundingClientRect().right-ev.clientX-6;",
  "L[k]=(RTL?el.getBoundingClientRect().right-ev.clientX:ev.clientX-el.getBoundingClientRect().left)-6;",
);
rep('const d=e.key==="ArrowLeft"?16:e.key==="ArrowRight"?-16:0;', "const d=__fwd(e.key)?16:__back(e.key)?-16:0;", 2);
// dates in the «إعدادات التقييم» menu follow the interface language
rep('new Intl.DateTimeFormat("ar",', 'new Intl.DateTimeFormat(RTL?"ar":"en",');

// ---- 2. translatable text ----
const AR = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿«»]/;
/** Methods whose string arguments match against user / OCR text — never translated. */
const MATCH_METHODS = new Set([
  "split", "replace", "replaceAll", "includes", "indexOf", "lastIndexOf", "startsWith", "endsWith",
  "match", "matchAll", "search", "test", "localeCompare", "trimStart", "trimEnd",
]);

const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);

// ---- 3. stored vocabulary: default labels that end up in saved settings / asset data ----
// They stay Arabic in the database; the page maps them to English on load and back on save.
const VOCAB_DECLS = new Set(["CONDS", "SPECS", "CATALOG", "TEMPLATES", "ATL_DEF", "CCOL_DEF", "CGRP", "XCOL"]);
/** Fallback names the engine stores when a label is cleared or a type / column is created. */
const VOCAB_EXTRA = ["نوع", "عمود", "عمود جديد", "مواصفة"];
const vocab = new Set(VOCAB_EXTRA);
function collectVocab(node) {
  if (ts.isStringLiteral(node) && AR.test(node.text)) vocab.add(node.text);
  ts.forEachChild(node, collectVocab);
}
const vocabFound = new Set();
(function findVocab(node) {
  if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && VOCAB_DECLS.has(node.name.text) && node.initializer) {
    vocabFound.add(node.name.text);
    collectVocab(node.initializer);
  }
  ts.forEachChild(node, findVocab);
})(sf);
for (const name of VOCAB_DECLS) {
  if (!vocabFound.has(name)) throw new Error(`vocabulary declaration not found: ${name}`);
}

const edits = [];
const report = [];
const lineOf = (pos) => sf.getLineAndCharacterOfPosition(pos).line + 1;

function skipReason(node) {
  const p = node.parent;
  if (!p) return null;
  if ((ts.isPropertyAssignment(p) || ts.isMethodDeclaration(p) || ts.isPropertyAccessExpression(p)) && p.name === node) return "property-name";
  if (ts.isCallExpression(p) && p.arguments.includes(node)) {
    const callee = p.expression;
    const name = ts.isPropertyAccessExpression(callee) ? callee.name.text : ts.isIdentifier(callee) ? callee.text : "";
    if (MATCH_METHODS.has(name) || name === "RegExp") return "match-arg:" + name;
    // mcAvg(): ix("السعر المطلوب") looks the column up in its own Arabic-keyed map MK
    if (name === "ix") return "lookup-key:ix";
  }
  if (ts.isNewExpression(p) && ts.isIdentifier(p.expression) && p.expression.text === "RegExp") return "regexp";
  if (ts.isTaggedTemplateExpression(p)) return "tagged";
  return null;
}

/** Template text pieces: wrap each run of text (between markup / quotes) that contains Arabic. */
const TEXT_RUN = /[^<>"'=`{}$\\\n]+/g;
function wrapTemplatePiece(raw) {
  return raw.replace(TEXT_RUN, (chunk) => {
    if (!AR.test(chunk)) return chunk;
    const lead = chunk.match(/^\s*/)[0];
    const trail = chunk.match(/\s*$/)[0];
    const core = chunk.slice(lead.length, chunk.length - trail.length);
    return lead + "${__L(" + JSON.stringify(core) + ")}" + trail;
  });
}

function visit(node) {
  if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
    if (AR.test(node.text)) {
      const why = skipReason(node);
      const start = node.getStart(sf);
      report.push({ line: lineOf(start), kind: "string", text: node.text, skip: why, ctx: src.slice(Math.max(0, start - 70), start).replace(/\n/g, " ") });
      if (!why) edits.push([start, node.end, "__L(" + node.getText(sf) + ")"]);
    }
  } else if (ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
    const start = node.getStart(sf);
    const full = node.getText(sf);
    const open = ts.isTemplateHead(node) ? 1 : 1; // leading ` or }
    const close = ts.isTemplateTail(node) ? 1 : 2; // trailing ` or ${
    const inner = full.slice(open, full.length - close);
    if (AR.test(inner)) {
      const why = skipReason(node.parent && ts.isTemplateExpression(node.parent) ? node.parent : node);
      report.push({ line: lineOf(start), kind: "template", text: inner, skip: why, ctx: "" });
      if (!why) edits.push([start + open, start + open + inner.length, wrapTemplatePiece(inner)]);
    }
  }
  ts.forEachChild(node, visit);
}
visit(sf);

if (flag === "--report") {
  process.stdout.write(JSON.stringify(report, null, 1));
  process.exit(0);
}

edits.sort((a, b) => b[0] - a[0]);
for (const [s, e, text] of edits) src = src.slice(0, s) + text + src.slice(e);
fs.writeFileSync(file, src);

const vocabFile = path.join(path.dirname(file), "asset-valuation-vocab.ts");
fs.writeFileSync(
  vocabFile,
  "// Generated from asset-review-source — do not edit by hand (scripts/asset-valuation/i18n-engine.cjs).\n" +
    "/** القيم الافتراضية التي تُحفظ في الإعدادات وبيانات الأصول (الحالات، الأعمدة، الفئات، أنواع الأصول…): تبقى عربية في قاعدة البيانات وتُعرض مترجمة. */\n" +
    "export const AV_VOCAB: readonly string[] = " +
    JSON.stringify([...vocab].sort(), null, 2) +
    ";\n",
);
console.log(`i18n: ${edits.length} literal pieces routed through __L; ${report.filter((r) => r.skip).length} left as data; ${vocab.size} vocabulary entries`);
