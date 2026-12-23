"""حالات خاصة في الحساب مع تحذير ظاهر على الأصل — في صفحة «تقييم الأصول».

  - العمر الافتراضي فارغ (أسلوب التكلفة): الحساب كما هو، مع تحذير «العمر الافتراضي غير مُدخل».
  - سنة الصنع بعد سنة التقييم: العمر 0 (كان الفرق المطلق ‎Math.abs‎)، مع تحذير.
  - القيمة المحسوبة سالبة (قيمة وحدة التكلفة، أو المقارن المعتمد بعد التسويات): تُعتبر 0، مع تحذير.
التحذيرات سطر صغير تحت جدول المواصفات بأنماط موجودة (‎.cst-hid‎ و‎.dirty‎)، ويظهر فقط عند وجود تحذير.
نفس القواعد في حساب الخادم (‎taqeem-valuation.ts‎: costUnit وassetValue).

يُستدعى من build-engine.py بعد localized_number_patch، ويمكن تشغيله مباشرة على الملف المولّد الحالي:
    python scripts/asset-valuation/cost_warn_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "/* cost_warn_patch: عمر 0 لسنة صنع لاحقة، والقيمة السالبة 0، مع تحذير على الأصل */"

AGE_OLD = 'const age=pick("age",yr!=null&&yr>1800?Math.abs(vy-yr):num(v.age));'
AGE_NEW = (
    'const fut=yr!=null&&yr>1800&&yr>vy;'
    'const age=pick("age",yr!=null&&yr>1800?Math.max(0,vy-yr):num(v.age));'
)

RET_OLD = "return{r,c,age,life,auto,ov,phys,res,S,base,dep,dc,ar,fn,afterF,ec,afterE,disf,dis,afterD,unit:u,total:u*c,A}}"
RET_NEW = (
    "const neg=u<0;if(neg)u=0;"
    'return{r,c,age,life,auto,ov,phys,res,S,base,dep,dc,ar,fn,afterF,ec,afterE,disf,dis,afterD,unit:u,total:u*c,A,neg,future:fut&&ov_("age")==null}}'
)

OP_OLD = "function opinionFor(x,m){const b=opinionBase(x,m);if(b==null)return null;const v=x.val||{},f=v.useF?pct(v.factor):null;return b*(1-(f||0)/100)}"
OP_NEW = (
    MARKER
    + "function opinionFor(x,m){const b=opinionBase(x,m);if(b==null)return null;const v=x.val||{},f=v.useF?pct(v.factor):null;return Math.max(0,b*(1-(f||0)/100))}\n"
    + "function __avWarns(x,m){const v=x.val||{},W=[],NEG=__L(\"القيمة المحسوبة سالبة\")+\": \"+__L(\"اعتُبرت\")+\" 0\";"
    + "if(m===\"cost\"){const p=costParts(x);if(p){if(num(v.life)==null)W.push(__L(\"العمر الافتراضي غير مُدخل\"));"
    + "if(p.future)W.push(__L(\"سنة الصنع بعد سنة التقييم\")+\": \"+__L(\"اعتُبر العمر\")+\" 0\");if(p.neg)W.push(NEG)}}"
    + "else{const b=opinionBase(x,\"market\");if(b!=null&&b<0)W.push(NEG)}return W}\n"
    + "function __avWarnShow(x,m){const sp=$(\"specs\");if(!sp)return;let w=$(\"avWarn\");"
    + "if(!w){w=document.createElement(\"div\");w.id=\"avWarn\";w.className=\"cst-hid\";w.setAttribute(\"role\",\"status\");sp.insertAdjacentElement(\"afterend\",w)}"
    + "const W=__avWarns(x,m);w.style.display=W.length?\"\":\"none\";w.innerHTML=W.map(s=>`<span class=\"dirty\">⚠ ${esc(s)}</span>`).join(\" · \")}"
)

UPD_OLD = "function updOpinion(x){x=x||d();const v=x.val||{},m=vTab,nom=!mChosen(x);"
UPD_NEW = "function updOpinion(x){x=x||d();const v=x.val||{},m=vTab,nom=!mChosen(x);__avWarnShow(x,m);"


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
    for old, new in ((AGE_OLD, AGE_NEW), (RET_OLD, RET_NEW), (OP_OLD, OP_NEW), (UPD_OLD, UPD_NEW)):
        s = _rep(s, old, new.replace("\n", "\r\n") if crlf else new)
    return s


def main(folder: str) -> None:
    path = os.path.join(folder, "asset-valuation-engine.js")
    src = io.open(path, encoding="utf-8", newline="").read()
    out = patch_engine(src)
    if out == src:
        print("already patched:", path)
        return
    io.open(path, "w", encoding="utf-8", newline="").write(out)
    print("patched:", path)


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
