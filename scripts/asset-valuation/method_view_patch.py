"""تبويبا «أسلوب السوق» و«أسلوب التكلفة» للعرض فقط، والاعتماد بزر «اعتماد هذا الأسلوب» — صفحة «تقييم الأصول».

  - النقر على تبويب (أو الأسهم عليهما) يغيّر اللوحة الظاهرة ويحفظ ‎assetReview.vTab‎ فقط: لا يغيّر
    ‎x.val.method‎ ولا يعدّل الأصل ولا رسالة.
  - اللوحتان تظهران وتُعبّآن حتى بلا أسلوب معتمد أو مع اعتماد الأسلوب الآخر (paneSync / renderMC).
  - التبويب الظاهر يتبع الأسلوب المعتمد عند الانتقال إلى أصل آخر فقط؛ أصل بلا أسلوب يبقى على آخر تبويب.
  - زر بجوار التبويبين: الأسلوب الظاهر هو المعتمد ← «✓ الأسلوب المعتمد» (أخضر، لا يفعل شيئًا)، وإلا
    «اعتماد هذا الأسلوب» (أصفر) يفعل ما كان يفعله النقر على التبويب (‎setMethod‎): الأسلوب، تجهيز أعمدة التكلفة
    الموحّدة للتكلفة، ‎touch‎، والرسالة نفسها. أصل «مكتمل» صار أسلوبه الجديد بلا قيمة نهائية ← «غير مكتمل» مع رسالة.
  - تبويب التكلفة لأصل غير معتمد بالتكلفة: أعمدة التكلفة الموحّدة للمشروع (الخردة، التقادم الوظيفي والاقتصادي،
    تكاليف الفك) تُكتب في المسودة والنسخة المحفوظة معًا فلا يصبح الأصل «غير محفوظ» بمجرد العرض (كما يفعل
    ‎mInferAll‎ لأصول التكلفة عند التحميل)، وتُحفظ مع أول حفظ للأصل. «معامل التصفية» و«إزالة الكسر العشري» لا
    تُكتب عند العرض لأنهما يغيّران قيمة السوق؛ يطبَّقان عند الاعتماد كما كان.
  - «رأي القيمة» وتحذيرات الحساب تتبع الأسلوب المعتمد (كما كانت، حين كان التبويب هو المعتمد دائمًا).
  - ‎needPick‎: رسالة تشير إلى الزر ووميضه؛ شارة «حدد الأسلوب» كما هي.
الخادم و«قيمة» والإكسل وصور التقرير تقرأ ‎valuation.x.val.method‎ كما هي.

يُستدعى من build-engine.py بعد comp_cond_patch، ويمكن تشغيله مباشرة على الملف المولّد الحالي:
    python scripts/asset-valuation/method_view_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "/* method_view_patch: التبويبان للعرض فقط، والاعتماد بزر «اعتماد هذا الأسلوب» */"

CSS = (
    "#vAdopt{height:28.9px;padding:0 9px;margin-inline-start:6px;border-radius:7.65px;font:inherit;font-size:11.05px;"
    "font-weight:700;white-space:nowrap;cursor:pointer;border:1.5px solid #f59e0b;background:#fef3c7;color:#92400e}"
    "#vAdopt:hover{background:#fde68a}"
    "#vAdopt.on{border-color:var(--accent);background:var(--accent-soft);color:var(--accent-ink);cursor:default}"
    "#vAdopt:focus-visible{outline:2px solid #1d4ed8;outline-offset:1px}"
    "#vAdopt.flash{animation:arvpk .9s ease 2}"
)

HELPERS = MARKER + r'''
// الأصل الذي ضُبط له التبويب آخر مرة، وآخر (أصل، تبويب) ظهر
let __vtFor=null,__vtShA=null,__vtShT=null;
const __CVK=["cScrap","cFunc","cEcon","cDis"];
// تبويب للعرض فقط
function __vtShow(m){if(m!=="market"&&m!=="cost")return;vTab=m;try{localStorage.setItem("assetReview.vTab",m)}catch(e){}renderVal()}
// ظهور تبويب لأصل (انتقال إلى أصل أو إلى تبويب): ما يحتاجه العرض
function __vtShown(a,x){const k=a.id||a;if(__vtShA===k&&__vtShT===vTab)return;__vtShA=k;__vtShT=vTab;__vtOnShow(a,x)}
function __vtOnShow(a,x){if(vTab==="cost")__cstPrep(a,x)}
// أعمدة التكلفة الموحّدة لعرض تبويب التكلفة، في المسودة والمحفوظ معًا (لا «غير محفوظ»)؛ تعديل لم يُحفظ يبقى
function __cstPrep(a,x){if(!CST||!a||!x||!x.val||x.val.method==="cost")return;const s=a.saved&&a.saved.val;
  __CVK.forEach(k=>{if(!!x.val[k]===!!CST[k])return;if(s&&!!s[k]!==!!x.val[k])return;x.val[k]=CST[k];if(s)s[k]=CST[k]})}
// زر «اعتماد هذا الأسلوب» بعد التبويبين وشارة «حدد الأسلوب»
function __vaBtn(){let b=$("vAdopt");if(b)return b;const vt=SR.querySelector(".vtabs");if(!vt)return null;
  const st=document.createElement("style");st.textContent=`''' + CSS + r'''`;SR.appendChild(st);
  b=document.createElement("button");b.type="button";b.id="vAdopt";(SR.querySelector(".ux-mpick")||vt).after(b);
  b.addEventListener("click",e=>{e.stopPropagation();__vtAdopt()});return b}
function __vaSync(x){const b=__vaBtn();if(!b)return;const on=!!(x&&x.val&&x.val.method===vTab);b.classList.toggle("on",on);
  b.setAttribute("aria-pressed",on);b.textContent=on?__L("✓ الأسلوب المعتمد"):__L("اعتماد هذا الأسلوب")}
// اعتماد الأسلوب الظاهر (ما كان يفعله ‎setMethod‎)، ولا إلغاء للاعتماد
function __vtAdopt(){const a=A[cur];if(!a)return;const x=d();if(!x.val)x.val={price:"",count:"",factor:""};
  const m=vTab==="cost"?"cost":"market";if(x.val.method===m)return;
  x.val.method=m;if(m==="cost"){if(CST)cstApply(x);else{CST=cstOf(x.val);persist()}}
  let t=m==="cost"?__L("اعتُمد أسلوب التكلفة لتقييم هذا الأصل"):__L("اعتُمد أسلوب السوق لتقييم هذا الأصل");
  if(x.val.done&&__avFinal(x)==null){x.val.done=false;
    t=m==="cost"?__L("أُرجع التقييم «غير مكتمل» لأن أسلوب التكلفة ليس له قيمة بعد."):__L("أُرجع التقييم «غير مكتمل» لأن أسلوب السوق ليس له قيمة بعد.")}
  touch();renderVal();toast(t)}
'''

VTAB = 'let vTab="market";try{vTab=localStorage.getItem("assetReview.vTab")==="cost"?"cost":"market"}catch(e){}'

REPS = [
    (VTAB + "\n", VTAB + "\n" + HELPERS),
    # التبويب يتبع الأسلوب المعتمد عند الانتقال إلى أصل آخر فقط
    (
        'function renderVal(){const a=A[cur],x=d();if(!x.val)x.val={price:"",count:"",factor:""};if(mChosen(x))vTab=x.val.method;',
        'function renderVal(){const a=A[cur],x=d();if(!x.val)x.val={price:"",count:"",factor:""};'
        '{const __k=a.id||a;if(__vtFor!==__k){__vtFor=__k;if(mChosen(x))vTab=x.val.method}}__vtShown(a,x);',
    ),
    # «رأي القيمة» يتبع الأسلوب المعتمد لا التبويب الظاهر
    (
        "function updOpinion(x){x=x||d();const v=x.val||{},m=vTab,nom=!mChosen(x);",
        "function updOpinion(x){x=x||d();const v=x.val||{},m=mChosen(x)?methodOf(x):vTab,nom=!mChosen(x);",
    ),
    # جدول المقارنات يظهر في تبويب السوق دائمًا
    ('const box=$("mcBox");box.hidden=vTab!=="market"||!mChosen(d());', 'const box=$("mcBox");box.hidden=vTab!=="market";'),
    # النقر على التبويب والأسهم: عرض فقط
    (
        '.vtabs [data-vt]").forEach(b=>b.onclick=()=>setMethod(b.dataset.vt));',
        '.vtabs [data-vt]").forEach(b=>b.onclick=()=>__vtShow(b.dataset.vt));',
    ),
    (
        'e.stopPropagation();setMethod(vTab==="market"?"cost":"market");$(vTab==="market"?"tMkt":"tCst").focus()',
        'e.stopPropagation();__vtShow(vTab==="market"?"cost":"market");$(vTab==="market"?"tMkt":"tCst").focus()',
    ),
    # «اعتمد أسلوب التقييم أولًا» يشير إلى الزر ويومضه
    (
        'function needPick(){toast(__L("اختر أسلوب التقييم أولًا: السوق أو التكلفة"));[SR.querySelector(".vtabs"),$("vPick")]',
        'function needPick(){toast(__L("اعتمد أسلوب التقييم أولًا بزر «اعتماد هذا الأسلوب»."));[__vaBtn(),$("vPick")]',
    ),
    # اللوحة الظاهرة = التبويب الظاهر، مع أسلوب معتمد أو بدونه
    (
        '$("vMkt").hidden=!ch||vTab!=="market";$("vCst").hidden=!ch||vTab!=="cost";',
        '$("vMkt").hidden=vTab!=="market";$("vCst").hidden=vTab!=="cost";',
    ),
    ('  if(!ch){$("tMkt").setAttribute("aria-selected",false);$("tCst").setAttribute("aria-selected",false)}\n', ""),
    (
        '$("tMkt").title=__L("اعتماد أسلوب السوق لتقييم هذا الأصل");$("tCst").title=__L("اعتماد أسلوب التكلفة لتقييم هذا الأصل")}',
        '$("tMkt").title=__L("عرض أسلوب السوق");$("tCst").title=__L("عرض أسلوب التكلفة");__vaSync(x)}',
    ),
    # تحديث زميل استبدل الأصل الظاهر: يُجهَّز العرض من جديد
    ("if(curTouched){renderPhotos();renderData()}", "if(curTouched){__vtShA=null;renderPhotos();renderData()}"),
]


def _rep(s: str, old: str, new: str, crlf: bool) -> str:
    if crlf:
        old, new = old.replace("\n", "\r\n"), new.replace("\n", "\r\n")
    if s.count(old) != 1:
        raise SystemExit(f"method_view_patch: expected one {old[:70]!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    for name in ("function __vtShow(", "function __vtAdopt(", "function __cstPrep(", "__vtFor"):
        if name in s:
            raise SystemExit(f"method_view_patch: {name} already defined in engine")
    crlf = "\r\n" in s
    for old, new in REPS:
        s = _rep(s, old, new, crlf)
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
