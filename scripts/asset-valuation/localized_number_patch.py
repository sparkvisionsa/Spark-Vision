"""قراءة الأرقام بأي لوحة مفاتيح + الكمية الكسرية — في صفحة «تقييم الأصول».

  - ‎num()‎ في المحرك تستخدم ‎HOST.parseNumber‎ (من ‎src/lib/normalize-arabic-search.ts‎: نفس جدول الأرقام
    العربية والفارسية): «12٫5» ← 12.5، «١٬٢٠٠» ← 1200، «۱۲» ← 12. بدون ‎HOST.parseNumber‎ تبقى القراءة القديمة.
  - الكمية تقبل حتى 3 منازل عشرية (كانت تُقرّب لعدد صحيح): عند القراءة من الخادم، وفي خانتي الكمية،
    وأزرار + / −. لوحة المفاتيح في الجوال تُظهر الفاصلة العشرية (‎inputmode="decimal"‎).
لا تغيير في الشكل؛ الأرقام اللاتينية والأعداد الصحيحة تُقرأ كما كانت حرفيًا.

يُستدعى من build-engine.py بعد save_toast_patch (والجزء الخاص بالواجهة من build-assets.py)، ويمكن تشغيله مباشرة:
    python scripts/asset-valuation/localized_number_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import json
import os
import re
import sys

MARKER = "/* localized_number_patch: الأرقام العربية والفارسية و«٫» + الكمية حتى 3 منازل عشرية */"

NUM_OLD = (
    'const num=v=>{const n=parseFloat(String(v??"").replace(/[,٬\\s]/g,"").replace(/[٠-٩]/g,d=>__L("٠١٢٣٤٥٦٧٨٩").indexOf(d)));'
    "return isFinite(n)?n:null};"
)
NUM_NEW = (
    MARKER
    + 'const num=v=>{if(typeof HOST.parseNumber==="function")return HOST.parseNumber(v);'
    + 'const n=parseFloat(String(v??"").replace(/[,٬\\s]/g,"").replace(/[٠-٩]/g,d=>__L("٠١٢٣٤٥٦٧٨٩").indexOf(d)));'
    + "return isFinite(n)?n:null};\n"
    + "function __avQty(v){const n=num(v);return n==null?0:Math.max(0,Math.round(n*1000)/1000)}"
)

FROM_HOST_OLD = "const q=num(o.qty);x.qty=q==null?(num(b.qty)??1):Math.max(0,Math.round(q));"
FROM_HOST_NEW = "const q=num(o.qty);x.qty=q==null?(num(b.qty)??1):Math.max(0,Math.round(q*1000)/1000);"

QTY_OLD = '$("qty").onchange=e=>{d().qty=Math.max(0,parseInt(e.target.value)||0);touch()};'
QTY_NEW = '$("qty").onchange=e=>{d().qty=__avQty(e.target.value);touch()};'

SPQTY_OLD = 'else if(e.target.id==="spQty"){e.stopImmediatePropagation();d().qty=Math.max(0,parseInt(e.target.value)||0);touch()}'
SPQTY_NEW = 'else if(e.target.id==="spQty"){e.stopImmediatePropagation();d().qty=__avQty(e.target.value);touch()}'

INC_OLD = '$("qInc").onclick=()=>{d().qty++;touch()};'
INC_NEW = '$("qInc").onclick=()=>{const x=d();x.qty=__avQty((x.qty??0)+1);touch()};'

DEC_OLD = '$("qDec").onclick=()=>{const x=d();x.qty=Math.max(0,x.qty-1);touch()};'
DEC_NEW = '$("qDec").onclick=()=>{const x=d();x.qty=__avQty(x.qty-1);touch()};'

QB_OLD = "const x=d();x.qty=Math.max(0,(x.qty||0)+(+q.dataset.q));touch();return}"
QB_NEW = "const x=d();x.qty=__avQty((x.qty||0)+(+q.dataset.q));touch();return}"

SPQTY_INPUT_OLD = '<input id="spQty" inputmode="numeric"'
SPQTY_INPUT_NEW = '<input id="spQty" inputmode="decimal"'

MARKUP_OLD = '<input id="qty" inputmode="numeric"'
MARKUP_NEW = '<input id="qty" inputmode="decimal"'


def _rep(s: str, old: str, new: str) -> str:
    variants = list(dict.fromkeys([old, old.replace("\n", "\r\n")]))
    hits = [v for v in variants if s.count(v) == 1]
    if len(hits) != 1:
        raise SystemExit(f"expected one {old[:60]!r}…")
    found = hits[0]
    return s.replace(found, new.replace("\n", "\r\n") if found != old else new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    crlf = "\r\n" in s
    for old, new in (
        (NUM_OLD, NUM_NEW),
        (FROM_HOST_OLD, FROM_HOST_NEW),
        (QTY_OLD, QTY_NEW),
        (SPQTY_OLD, SPQTY_NEW),
        (INC_OLD, INC_NEW),
        (DEC_OLD, DEC_NEW),
        (QB_OLD, QB_NEW),
        (SPQTY_INPUT_OLD, SPQTY_INPUT_NEW),
    ):
        s = _rep(s, old, new.replace("\n", "\r\n") if crlf else new)
    return s


def patch_markup(html: str) -> str:
    if MARKUP_NEW in html:
        return html
    return _rep(html, MARKUP_OLD, MARKUP_NEW)


def main(folder: str) -> None:
    path = os.path.join(folder, "asset-valuation-engine.js")
    src = io.open(path, encoding="utf-8", newline="").read()
    out = patch_engine(src)
    if out == src:
        print("engine already patched:", path)
    else:
        io.open(path, "w", encoding="utf-8", newline="").write(out)
        print("engine patched:", path)
    markup = os.path.join(folder, "asset-valuation-markup.ts")
    t = io.open(markup, encoding="utf-8", newline="").read()
    m = re.search(r'(export const ASSET_VALUATION_MARKUP = )(".*");', t, re.S)
    if not m:
        raise SystemExit("markup constant not found")
    html = json.loads(m.group(2))
    new_html = patch_markup(html)
    if new_html == html:
        print("markup already patched:", markup)
        return
    t = t[: m.start(2)] + json.dumps(new_html, ensure_ascii=False) + t[m.end(2):]
    io.open(markup, "w", encoding="utf-8", newline="").write(t)
    print("markup patched:", markup)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
