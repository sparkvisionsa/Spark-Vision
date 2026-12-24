"""تحديث المقارنات من بيانات الأصل، مع شريط «تراجع» — صفحة «تقييم الأصول».

الخانات المشتركة = ما ينسخه «+ مقارن» (‎compSeed‎): أعمدة المقارنات عدا أعمدة المقارنات فقط و‎kind‎ ‎atype‎،
والحالة بالاسم. مع الأصل لقطة ‎x.val.compBase‎ (معرّف العمود ← القيمة) بقيمه فيها عند آخر تحديث للمقارنات.
القاعدة في ‎HOST.compSyncPlan‎ (‎mv-asset-comp-sync.ts‎):
  - خانة تغيّرت في الأصل عن اللقطة: كل مقارن قيمته فيها = اللقطة (بعد حذف المسافات الطرفية) يأخذ القيمة الجديدة،
    والمقارن المختلف عُدّل يدويًا ويبقى، ثم تتحدّث اللقطة (مثل ‎ocrPlan/ocrApply‎).
  - تغيّرت حالة الأصل: ‎__ccAsset‎ لكل المقارنات، والمقارن الذي تحدّثت حالته ‎__ccComp‎ (comp_cond_patch).
  - أصل بلا لقطة (مشاريع قديمة): لقطة من قيمه الحالية دون تغيير أي مقارن. اللقطة لا تُعدّ تغييرًا غير محفوظ
    (‎dirtySig‎)، فتُحفظ مع أول حفظ للأصل، وفتح الصفحة وحده لا يغيّر شيئًا.
متى: بعد أي تعديل في بيانات الأصل داخل الصفحة (‎touch‎)، وعند تحميل الأصل أو الانتقال إليه أو وصول بياناته من خارج
(تبويب الأصول، شاشة «قيمة»، أو زميل عبر ‎applyRemote‎) — وحينها لو تغيّر شيء يصبح الأصل معدّلًا غير محفوظ.
إعادة تسمية حالة (✎) تعيد تسمية اللقطة أيضًا فلا تُعدّ تغييرًا في حالة الأصل. المقارنات التلقائية (comp_auto_patch)
تتحدّث بالقاعدة نفسها وتبقى علامتها.
شريط أصفر فوق جدول المقارنات لكل أصل (في الذاكرة فقط) إن تغيّرت خانة في المقارنات بسبب تغيير في الأصل: «تم تحديث
بيانات المقارنات حسب تعديل بيانات الأصل (N خانة).» + «تراجع» + ×. الخانة = قيمة أخذت قيمة الأصل الجديدة، أو نسبة
حالة أعاد ‎__ccAsset‎ حسابها (مقارن حالته معدّلة يدويًا) — من داخل الصفحة أو من خارجها؛ الحالة ونسبتها في المقارن
نفسه خانة واحدة. «تراجع» يعيد كل خانة غيّرها آخر تحديث وبقيت كما وضعها إلى ما كانت عليه قبله (القيمة و/أو نسبة
الحالة)، ولا يعيد اللقطة فتُعدّ تلك الخانات معدّلة يدويًا بعدها. يختفي بـ«تراجع» أو × أو تحديث جديد، ويظهر في تبويب السوق.

يحتاج comp_cond_patch و method_view_patch. يُستدعى من build-engine.py بعد comp_auto_patch، ويمكن تشغيله مباشرة على
الملف المولّد الحالي:
    python scripts/asset-valuation/comp_sync_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "/* comp_sync_patch: تحديث المقارنات من بيانات الأصل */"

CSS = (
    ".cs-bar{align-items:center;gap:8px;margin:0 0 6px;padding:6px 10px;border:1px solid #f59e0b;border-radius:8px;"
    "background:#fef3c7;color:#92400e;font-size:11.5px;font-weight:600}"
    ".cs-bar:not([hidden]){display:flex}"
    ".cs-bar span{flex:1}"
    ".cs-bar button{font:inherit;font-size:11px;font-weight:700;cursor:pointer;border-radius:6px;padding:2px 10px;"
    "border:1px solid #f59e0b;background:#fff;color:#92400e}"
    ".cs-bar button:hover{background:#fde68a}"
    ".cs-bar .cs-x{padding:0 7px;border-color:transparent;background:transparent;font-size:14px;line-height:1}"
    ".cs-bar button:focus-visible{outline:2px solid #1d4ed8;outline-offset:1px}"
)

HELPERS = MARKER + r'''
// الخانات المشتركة = ما ينسخه «+ مقارن» (compSeed)، وقيم الأصل فيها (الحالة بالاسم)
function __csCols(x){return colsOf(x).filter(c=>!(c.mco||c.kind==="atype"))}
function __csCur(x){const o={};__csCols(x).forEach(c=>{o[c.id]=c.kind==="cond"?__ccName(x.cond):String((x.specs||{})[c.id]??"").trim()});return o}
// آخر تحديث لكل أصل للتراجع (في الذاكرة فقط)، والأصل الذي طُبّقت له القاعدة عند تحميله
const __csLast=new Map();let __csFor=null;
function __csKey(a){return a.id||a}
// نسب الحالة التي أعاد ‎__ccAsset‎ حسابها (تغيّر حالة الأصل) قبل ‎__csRun‎ أو داخله، بالنسبة قبل التغيير
let __csPK=null;
function __csNoteK(x,r,c,pk){if(!__csPK||__csPK.x!==x)__csPK={x,l:[]};if(!r.id)r.id=uid();__csPK.l.push({r,f:c.id,pk})}
function __csTakeK(x){const l=__csPK&&__csPK.x===x?__csPK.l:[];__csPK=null;return l}
// القاعدة على الأصل؛ تُرجع عدد خانات المقارنات التي تغيّرت (قيمة أو نسبة حالة؛ الحالة ونسبتها خانة واحدة)
function __csRun(a,x){const K=__csTakeK(x);if(!a||!x||typeof HOST.compSyncPlan!=="function")return 0;if(!x.val)x.val={price:"",count:"",factor:""};
  const cols=__csCols(x),rows=Array.isArray(x.val.comps)?x.val.comps:[],B=x.val.compBase,base=B&&typeof B==="object"&&!Array.isArray(B)?B:null;
  let P;try{P=HOST.compSyncPlan(base,__csCur(x),rows.map((r,i)=>({id:String(i),values:Object.fromEntries(cols.map(c=>[c.id,(((r&&r.f)||{})[c.id]||{}).v]))})))}catch(e){return 0}
  if(!P||!P.base||typeof P.base!=="object")return 0;
  const cc=cols.find(c=>c.kind==="cond"),M=new Map();
  // خانة واحدة لكل مقارن وعمود، بقيمتها ونسبتها قبل التغيير
  const cell=(r,fid,n)=>{const key=r.id+"|"+fid;let e=M.get(key);if(!e){const o=(r.f||{})[fid]||{};e={r,q:{id:r.id,f:fid,pv:o.v,pk:n?n.pk:o.k}};M.set(key,e)}return e};
  const note=l=>l.forEach(n=>{if(rows.includes(n.r))cell(n.r,n.f,n)});
  note(K);
  if(cc&&base&&(P.fields||[]).includes(cc.id)){__ccAsset(x,String(base[cc.id]??"").trim());note(__csTakeK(x))}
  (P.changes||[]).forEach(ch=>{const r=rows[+ch.row];if(!r)return;if(!r.id)r.id=uid();const f=r.f||(r.f={}),o=f[ch.field]||(f[ch.field]={}),e=cell(r,ch.field);
    e.q.pv=o.v;e.q.hv=1;e.q.v=ch.to;o.v=ch.to;if(cc&&ch.field===cc.id)__ccComp(x,r)});
  const R=[];M.forEach(({r,q})=>{const o=(r.f||{})[q.f]||{};q.k=o.k;if(String(q.pk??"")!==String(q.k??""))q.hk=1;if(q.hv||q.hk)R.push(q)});
  x.val.compBase=P.base;
  // لقطة أول مرة: في النسخة المحفوظة أيضًا (في الذاكرة) فلا تضيع إن أُسقطت مسودة بلا تغيير عند «حفظ»
  if(!base&&a.saved&&a.saved!==x){const sv=a.saved.val||(a.saved.val={price:"",count:"",factor:""});if(!sv.compBase||typeof sv.compBase!=="object")sv.compBase=structuredClone(P.base)}
  if(R.length){__csLast.set(__csKey(a),R);if($("mcBox").innerHTML)renderMC(true)}
  return R.length}
// بعد أي تعديل في الصفحة
function __csTouch(){const a=A[cur];if(a)__csRun(a,d())}
// إعادة تسمية حالة (✎) أو حذفها: اللقطة تتبعها فلا تُعدّ تغييرًا في حالة الأصل
function __csRename(x,o,n){const B=x&&x.val&&x.val.compBase;if(!B||typeof B!=="object")return;typeOf(x).cols.forEach(c=>{if(c.kind==="cond"&&B[c.id]===o)B[c.id]=n})}
// الشريط فوق جدول المقارنات
function __csBarEl(){let el=$("csBar");if(el)return el;const mb=$("mcBox");if(!mb)return null;
  const st=document.createElement("style");st.textContent=`''' + CSS + r'''`;SR.appendChild(st);
  el=document.createElement("div");el.id="csBar";el.className="cs-bar";el.setAttribute("role","status");el.hidden=true;
  el.innerHTML=`<span></span><button type="button" class="cs-u">${__L("تراجع")}</button><button type="button" class="cs-x" title="${__L("إغلاق")}" aria-label="${__L("إغلاق")}">×</button>`;
  mb.before(el);el.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;e.stopPropagation();
    if(b.classList.contains("cs-u"))__csUndo();else{const a=A[cur];if(a)__csLast.delete(__csKey(a));__csBarSync()}});return el}
function __csBarSync(){const el=__csBarEl();if(!el)return;const a=A[cur],R=a&&__csLast.get(__csKey(a)),on=!!R&&vTab==="market";el.hidden=!on;
  if(on)el.firstElementChild.textContent=__L("تم تحديث بيانات المقارنات حسب تعديل بيانات الأصل")+" ("+R.length+" "+__L("خانة")+")."}
// «تراجع»: الخانات (القيمة و/أو نسبة الحالة) التي غيّرها آخر تحديث، إن بقيت كما وضعها (اللقطة لا تُعاد)
function __csUndo(){const a=A[cur];if(!a)return;const R=__csLast.get(__csKey(a));__csLast.delete(__csKey(a));if(!R){__csBarSync();return}
  const x=d(),rows=(x.val&&x.val.comps)||[];
  R.forEach(q=>{const r=rows.find(z=>z&&z.id===q.id),o=r&&r.f&&r.f[q.f];if(!o||(q.hv&&String(o.v??"").trim()!==q.v))return;
    if(q.hv){if(q.pv===undefined)delete o.v;else o.v=q.pv}
    if(q.hk&&String(o.k??"")===String(q.k??"")){if(q.pk===undefined)delete o.k;else o.k=q.pk}
    if(!Object.keys(o).length)delete r.f[q.f]});
  renderMC(true);touch()}
'''

REPS = [
    ("function renderData(){", HELPERS + "function renderData(){"),
    # نسب الحالة التي يعيد ‎__ccAsset‎ (comp_cond_patch) حسابها عند تغيّر حالة الأصل تدخل الشريط و«تراجع»
    (
        "((x.val||{}).comps||[]).forEach(r=>{if(__ccSet(x,r,c))n++});",
        "((x.val||{}).comps||[]).forEach(r=>{const __pk=((r.f||{})[c.id]||{}).k;if(__ccSet(x,r,c)){n++;__csNoteK(x,r,c,__pk)}});",
    ),
    # تحميل الأصل أو الانتقال إليه
    (
        'function renderData(){\n  const a=A[cur],x=d();if(!$("pVal").hidden)renderVal();',
        'function renderData(){\n  const a=A[cur],x=d();if(__csFor!==__csKey(a)){__csFor=__csKey(a);if(__csRun(a,x))renderList()}if(!$("pVal").hidden)renderVal();',
    ),
    # بعد أي تعديل في بيانات الأصل داخل الصفحة
    ("function touch(){cstSync();renderData();renderList()}", "function touch(){__csTouch();cstSync();renderData();renderList()}"),
    # تحديث زميل (أو بيانات من خارج الصفحة) للأصل الظاهر
    ("if(curTouched){", "if(curTouched){__csFor=null;"),
    # اللقطة لا تُعدّ تغييرًا غير محفوظ
    (
        'const dirtySig=x=>JSON.stringify(x,(k,v)=>(k==="comps"',
        'const dirtySig=x=>JSON.stringify(x,(k,v)=>k==="compBase"||(k==="comps"',
    ),
    # الشريط في تبويب السوق
    ("renderCost(x);renderMC();updOpinion(x);", "renderCost(x);renderMC();__csBarSync();updOpinion(x);"),
    # إعادة تسمية حالة أو حذفها
    (
        "const compCondRename=(o,n)=>allData().forEach(x=>((x.val||{}).comps||[]).forEach(r=>{const c=(r.f||{}).cond;if(c&&c.v===o)c.v=n}));",
        "const compCondRename=(o,n)=>allData().forEach(x=>{((x.val||{}).comps||[]).forEach(r=>{const c=(r.f||{}).cond;if(c&&c.v===o)c.v=n});__csRename(x,o,n)});",
    ),
]


def _rep(s: str, old: str, new: str, crlf: bool) -> str:
    if crlf:
        old, new = old.replace("\n", "\r\n"), new.replace("\n", "\r\n")
    if s.count(old) != 1:
        raise SystemExit(f"comp_sync_patch: expected one {old[:70]!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    for need in ("/* comp_cond_patch:", "/* method_view_patch:"):
        if need not in s:
            raise SystemExit(f"comp_sync_patch: needs {need}")
    for name in ("function __csRun(", "function __csUndo(", "function __csBarSync(", "__csLast", "__csFor", "__csPK", "__csNoteK", "__csTakeK"):
        if name in s:
            raise SystemExit(f"comp_sync_patch: {name} already defined in engine")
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
