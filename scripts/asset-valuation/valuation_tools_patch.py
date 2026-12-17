"""أدوات إضافية لصفحة «تقييم الأصول» دون تغيير منطقها أو شكلها.

1) بحث ذكي في قائمة الأصول: يتجاهل الهمزات والتشكيل والتاء المربوطة/الهاء والألف المقصورة، ويقبل الأرقام العربية،
   ويبحث في اسم الأصل والمجلد والفئة ونوع الأصل وكل قيم المواصفات (الموديل، العلامة، الرقم التسلسلي…)،
   وكل كلمة في البحث يجب أن تُوجد (بأي ترتيب).
2) التنقل بين الأصول من لوحة المفاتيح: Alt+↓ الأصل التالي و Alt+↑ السابق بترتيب القائمة الظاهرة (حتى أثناء الكتابة في حقل).
3) Ctrl+D داخل جداول الحقول: ينسخ قيمة الحقل نفسه من الصف السابق (تعبئة للأسفل كالإكسل).
4) تلميح عند المرور على أصل في القائمة: أسلوب التقييم ورأي قيمة الوحدة ورأي القيمة النهائية.
5) سطر التقدّم أعلى الصفحة يضيف «قُيّم X من Y» (الأصول المعلَّمة «✓ التقييم مكتمل» في المجلد الحالي).

يعتمد على valuation_ux_patch (‏UXF و uxTarget و uxGo). يُستدعى من build-engine.py بعده، ويمكن تشغيله مباشرة:
    python scripts/asset-valuation/valuation_tools_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import re
import sys

MARKER = "// ---- أدوات إضافية: بحث ذكي، Alt+↑↓ بين الأصول، Ctrl+D، تلميح القيمة، عدد المقيَّم (valuation_tools_patch) ----"

BLOCK = MARKER + r'''
// نص موحّد للبحث: بلا تشكيل/تطويل، همزات الألف = ا، ة = ه، ى/ئ = ي، ؤ = و، والأرقام العربية = لاتينية
const uxN=s=>String(s??"").normalize("NFKC").replace(/[ً-ٰٟـ]/g,"").replace(/[أإآٱ]/g,"ا").replace(/ة/g,"ه").replace(/[ىئ]/g,"ي").replace(/ؤ/g,"و")
  .replace(/[٠-٩]/g,c=>String(c.charCodeAt(0)-1632)).replace(/[۰-۹]/g,c=>String(c.charCodeAt(0)-1776)).toLowerCase().replace(/\s+/g," ").trim();
function uxFind(a,q){const words=uxN(q).split(" ").filter(Boolean);if(!words.length)return true;const x=stOf(a);
  let hay=[a.name,a.city].join(" ");try{const T=typeOf(x);hay+=" "+(T&&T.name||"")}catch(e){}
  try{hay+=" "+Object.values(x.specs||{}).map(v=>v==null?"":String(v)).join(" ")}catch(e){}
  try{if(x.cond!=null&&CONDS[x.cond])hay+=" "+CONDS[x.cond][0]}catch(e){}
  hay=uxN(hay);return words.every(w=>hay.includes(w))}
// الأصل التالي/السابق بترتيب القائمة الظاهرة
function uxAssetStep(dir){const ids=[...SR.querySelectorAll("#assetList button.asset[data-i]")].map(b=>+b.dataset.i);if(!ids.length)return;
  const k=ids.indexOf(cur),n=k<0?(dir>0?ids[0]:ids[ids.length-1]):ids[k+dir];if(n==null||n===cur)return;
  const ae=SR.activeElement;if(ae&&ae.blur)ae.blur();select(n);const b=SR.querySelector(`#assetList button.asset[data-i="${n}"]`);if(b)b.scrollIntoView({block:"nearest"})}
// تلميح القيمة (يُحسب عند المرور فقط)
function uxTip(a){const x=stOf(a);if(!mChosen(x))return a.name+" · "+__L("أسلوب التقييم")+": "+__L("غير محدد");
  const m=methodOf(x),v=x.val||{},o=opinionFor(x,m),q=num(x.qty)??1,u=o==null?null:v.rnd!==false?Math.trunc(o+1e-9):r2(o);
  return [a.name,__L("أسلوب التقييم")+": "+mName(x),__L("رأي قيمة الوحدة")+": "+money(u),__L("رأي القيمة النهائية")+": "+money(u==null?null:r2(u*q))].join("\n")}
function uxValCount(){const el=$("progText");if(!el)return;const sc=A.filter(inScope);if(!sc.length)return;
  const n=sc.filter(a=>{const v=stOf(a).val;return !!(v&&v.done)}).length;el.textContent+=` · ${__L("قُيّم")} ${n} ${__L("من")} ${sc.length}`}
{const ul=$("assetList");ul.addEventListener("mouseover",e=>{const b=e.target.closest&&e.target.closest("button.asset[data-i]");if(!b||b.dataset.uxTip==="1")return;
   const a=A[+b.dataset.i];if(!a)return;try{b.title=uxTip(a);b.dataset.uxTip="1"}catch(err){}})}
{const _rl=renderList;renderList=function(){const o=_rl.apply(this,arguments);try{uxValCount()}catch(e){}return o}}
// على مستوى المستند (المرحلة الأولى) حتى يعمل الاختصار والتركيز خارج حقول الصفحة أيضًا
on(document,"keydown",e=>{if(__dead||!SR.host||!SR.host.isConnected||e.defaultPrevented||e.isComposing)return;if(typeof lbOpen==="function"&&lbOpen())return;
  if(e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&(e.key==="ArrowDown"||e.key==="ArrowUp")){if(SR.querySelector(".ux-ed"))return;e.preventDefault();e.stopPropagation();uxAssetStep(e.key==="ArrowDown"?1:-1);return}
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(e.key==="d"||e.key==="D"||e.code==="KeyD")){const el=e.composedPath()[0];
    if(!el||!el.matches||!el.matches(UXF)||!el.closest("td"))return;const src=uxTarget(el,"ArrowUp");if(!src||src.value===el.value)return;
    e.preventDefault();e.stopPropagation();el.value=src.value;el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));uxGo(el)}},true);
'''

REPS = [
    ("if(q&&!a.name.includes(q))return;", "if(q&&!uxFind(a,q))return;"),
]

BLOCK_ANCHOR = "function destroy(){if(__dead)return;__dead=true;"


def _rep(s: str, old: str, new: str) -> str:
    if s.count(old) != 1:
        raise SystemExit(f"expected one {old!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    if "function uxTarget(" not in s:
        raise SystemExit("valuation_ux_patch must run first")
    for name in ("uxN", "uxFind", "uxAssetStep", "uxTip", "uxValCount"):
        if re.search(r"\b" + name + r"\b", s):
            raise SystemExit(f"{name} already defined in engine")
    for old, new in REPS:
        s = _rep(s, old, new)
    return _rep(s, BLOCK_ANCHOR, BLOCK + BLOCK_ANCHOR)


def main(folder: str) -> None:
    engine = os.path.join(folder, "asset-valuation-engine.js")
    src = io.open(engine, encoding="utf-8").read()
    out = patch_engine(src)
    if out != src:
        io.open(engine, "w", encoding="utf-8", newline="").write(out)
        print("engine patched")
    else:
        print("engine already patched")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
