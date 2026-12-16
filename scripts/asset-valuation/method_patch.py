"""أسلوب التقييم الإجباري لكل أصل + أعمدة تكلفة موحّدة للمشروع + «تصدير الأصول وأسلوب التقييم» — صفحة «تقييم الأصول».

1) أسلوب التقييم إجباري لكل أصل (‎val.method‎ = "market" | "cost"):
   - تبويبا «أسلوب السوق» و«أسلوب التكلفة» أعلى قسم التقييم صارا اختيار أسلوب الأصل (لا مجرد عرض)، ويُحفظ مع الأصل.
   - قبل الاختيار: التبويبان بإطار منقّط، وبطاقة «اختر أسلوب تقييم هذا الأصل (إجباري)» بزرّين بدل جداول التقييم،
     ورأي القيمة في جدول المواصفات «—»، ولا يمكن تحديد «✓ التقييم مكتمل» (رسالة وإبراز للاختيار).
   - كل أصل بلا أسلوب محفوظ (ومنها الأصول السابقة) يظهر له السؤال حتى يختاره المستخدم بنفسه؛ لا يُعتمد أسلوب تلقائيًا.
     إن كانت بيانات الأصل تشير لأسلوب واضح (مقارن معتمد بلا تكلفة إحلال ← السوق؛ تكلفة إحلال بلا مقارن معتمد ← التكلفة)
     يُبرز زره في البطاقة بشارة «مقترح حسب بيانات الأصل».
2) أعمدة جدول التكلفة موحّدة على مستوى المشروع (‎CST‎ في إعدادات المشروع):
   - مفاتيح الخردة، التقادم الوظيفي، التقادم الاقتصادي، تكاليف الفك، التصفية، إزالة الكسر العشري تؤخذ من أول أصل
     يُقيَّم بالتكلفة، وأي تغيير لها في أصل تكلفة يُطبَّق على كل أصول التكلفة في المشروع ويُحفظ لها فورًا.
   - النسب والقيم تبقى لكل أصل على حدة.
3) «تصدير الأصول وأسلوب التقييم» (ثالث خيار في «تصدير إكسل»):
   - ورقة لكل فئة: الأصول (مثل «تصدير الأصول مع القيمة النهائية») مع عمود «أسلوب التقييم»، ثم لكل أصل بأسلوب السوق
     صف «مقارنات رقم الأصل <رقم> · <الاسم>» وجدول مقارناته تحته في نفس الورقة.
   - ورقة «جداول التكلفة»: جدول التكلفة لكل أصل بأسلوب التكلفة (نفس أعمدة الصفحة الظاهرة) مع رقم الأصل.
   - الأصل بلا أسلوب: «غير محدد» وأعمدة القيمة فارغة (وكذلك في «تصدير الأصول مع القيمة النهائية»).

يُستدعى من build-engine.py وbuild-assets.py بعد export_value_patch، ويمكن تشغيله مباشرة على الملفات المولّدة الحالية:
    python scripts/asset-valuation/method_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import json
import os
import re
import sys

MARKER = "// ---- أسلوب التقييم الإجباري + أعمدة التكلفة الموحّدة + تصدير الأسلوب (method_patch) ----"

BLOCK = MARKER + r'''
{const st=document.createElement("style");st.textContent=`
.vtabs.need{outline:2px dashed var(--accent);outline-offset:2px}
.vtabs.need button{color:var(--accent-ink)}
.vtabs.flash,.vpick.flash{animation:arvpk .9s ease 2}
@keyframes arvpk{50%{box-shadow:0 0 0 4px var(--accent-soft)}}
.vpick{border:1.5px dashed var(--accent);background:var(--accent-soft);border-radius:10px;padding:10px 12px;display:flex;flex-direction:column;gap:6px}
.vpick .vpk-h{font-weight:700;font-size:12.5px;color:var(--accent-ink);display:flex;align-items:center;gap:6px}
.vpick .vpk-h b{font-size:10px;background:var(--accent);color:var(--accent-fg);border-radius:999px;padding:1px 7px}
.vpick .vpk-n{margin:0;font-size:10.5px;color:var(--muted)}
.vpick .vpk-b{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.vpick .vpk-o{display:flex;flex-direction:column;align-items:flex-start;gap:2px;border:1px solid var(--line);background:var(--surface);border-radius:8px;padding:9px 10px;cursor:pointer;font:inherit;color:var(--fg);text-align:start}
.vpick .vpk-o:hover,.vpick .vpk-o:focus-visible{border-color:var(--accent);box-shadow:var(--shadow);outline:0}
.vpick .vpk-o b{font-size:12.5px}
.vpick .vpk-o small{font-size:10px;color:var(--muted)}
.vpick .vpk-o{position:relative}
.vpick .vpk-o.sug{border-color:var(--accent);border-width:1.5px}
.vpick .vpk-o.sug::after{content:attr(data-sug);position:absolute;top:8px;inset-inline-end:8px;font-size:9.5px;font-weight:700;color:var(--accent-ink);background:var(--accent-soft);border-radius:999px;padding:1px 7px}
.cst-bar .cst-sync{font-size:10px;color:var(--accent-ink);background:var(--accent-soft);border-radius:999px;padding:1px 8px;white-space:nowrap}`;SR.appendChild(st);
 const mp=$("vMkt");if(mp&&!$("vPick")){const el=document.createElement("div");el.className="sec vpick";el.id="vPick";el.hidden=true;
  el.innerHTML=`<div class="vpk-h">${__L("اختر أسلوب تقييم هذا الأصل")}<b>${__L("إجباري")}</b></div><p class="vpk-n">${__L("يتم تقييم الأصل بأسلوب واحد يعتمد عليه رأي القيمة والتصدير، ويمكن تغييره لاحقًا من التبويبين أعلاه.")}</p><div class="vpk-b"><button type="button" class="vpk-o" data-vpick="market"><b>${__L("أسلوب السوق")}</b><small>${__L("مقارنات من السوق وتسوياتها")}</small></button><button type="button" class="vpk-o" data-vpick="cost"><b>${__L("أسلوب التكلفة")}</b><small>${__L("تكلفة الإحلال والإهلاك والتقادم")}</small></button></div>`;
  el.querySelectorAll("[data-vpick]").forEach(b=>b.dataset.sug=__L("مقترح حسب بيانات الأصل"));
  mp.before(el);el.addEventListener("click",e=>{const b=e.target.closest("[data-vpick]");if(b)setMethod(b.dataset.vpick)})}}
function mChosen(x){const m=x&&x.val&&x.val.method;return m==="market"||m==="cost"}
function mName(x){const m=x&&x.val&&x.val.method;return m==="cost"?__L("التكلفة"):m==="market"?__L("السوق"):__L("غير محدد")}
// أصل بلا أسلوب: اقتراح من بياناته الحالية فقط (يُبرز في بطاقة الاختيار، ولا يُعتمد إلا باختيار المستخدم)
function mSuggest(x){if(!x||!x.val||mChosen(x))return null;const v=x.val,mk=!!adoptedRow(x),cs=num(v.rcn)!=null;return mk&&!cs?"market":cs&&!mk?"cost":null}
function cstOf(v){v=v||{};return{cScrap:!!v.cScrap,cFunc:!!v.cFunc,cEcon:!!v.cEcon,cDis:!!v.cDis,useF:!!v.useF,rnd:v.rnd!==false}}
function cstApply(x){if(!CST||!x||!x.val)return false;const cur_=cstOf(x.val);let ch=false;CSTK.forEach(k=>{if(cur_[k]!==CST[k]){x.val[k]=CST[k];ch=true}});return ch}
// عند التحميل: توحيد أعمدة التكلفة (من إعدادات المشروع أو من أول أصل اختير له أسلوب التكلفة)
function mInferAll(){
  if(!CST){const f=A.map(a=>stOf(a)).find(x=>x&&x.val&&x.val.method==="cost");if(f)CST=cstOf(f.val)}
  if(CST)A.forEach(a=>[a.saved,a.draft].forEach(x=>{if(x&&x.val&&x.val.method==="cost")cstApply(x)}))}
// تغيّرت أعمدة التكلفة في أصل تكلفة: تصبح إعداد المشروع وتُطبَّق على كل أصول التكلفة الأخرى وتُحفظ لها
function cstSync(){const a=A[cur],x=a&&a.draft;if(!x||!x.val||x.val.method!=="cost")return;const now=cstOf(x.val);
  if(CST&&CSTK.every(k=>CST[k]===now[k]))return;const first=!CST;CST=now;persist();if(first)return;let n=0;
  A.forEach(b=>{if(b===a)return;let sv=false,hit=false;[b.saved,b.draft].forEach((y,i)=>{if(y&&y.val&&y.val.method==="cost"&&cstApply(y)){hit=true;if(i===0)sv=true}});if(hit)n++;
    if(sv&&b.id&&b.saved)HOST.saveAsset(b.id,{valuation:toHost(b.saved,b).valuation}).then(()=>{writeLocal()}).catch(err=>{if(!__dead)toast(__L("تعذّر حفظ أعمدة التكلفة لأصل")+errMsg(err))})});
  if(n)toast(__L("طُبّقت أعمدة التكلفة على")+" "+n+" "+__L("أصل بأسلوب التكلفة"))}
function setMethod(m){const a=A[cur];if(!a||(m!=="market"&&m!=="cost"))return;const x=d();if(!x.val)x.val={price:"",count:"",factor:""};
  vTab=m;try{localStorage.setItem("assetReview.vTab",m)}catch(e){}
  if(x.val.method===m){renderVal();return}
  x.val.method=m;if(m==="cost"){if(CST)cstApply(x);else{CST=cstOf(x.val);persist()}}
  touch();renderVal();toast(m==="cost"?__L("اعتُمد أسلوب التكلفة لتقييم هذا الأصل"):__L("اعتُمد أسلوب السوق لتقييم هذا الأصل"))}
function needPick(){toast(__L("اختر أسلوب التقييم أولًا: السوق أو التكلفة"));[SR.querySelector(".vtabs"),$("vPick")].forEach(el=>{if(!el)return;el.classList.remove("flash");void el.offsetWidth;el.classList.add("flash")});
  const pk=$("vPick");if(pk&&!pk.hidden)pk.scrollIntoView({block:"nearest",behavior:"smooth"})}
function paneSync(x){const ch=mChosen(x),pk=$("vPick"),vt=SR.querySelector(".vtabs");
  $("vMkt").hidden=!ch||vTab!=="market";$("vCst").hidden=!ch||vTab!=="cost";if(pk)pk.hidden=ch;if(vt)vt.classList.toggle("need",!ch);
  if(!ch){$("tMkt").setAttribute("aria-selected",false);$("tCst").setAttribute("aria-selected",false)}
  if(pk){const sg=mSuggest(x);pk.querySelectorAll("[data-vpick]").forEach(b=>b.classList.toggle("sug",b.dataset.vpick===sg))}
  $("tMkt").title=__L("اعتماد أسلوب السوق لتقييم هذا الأصل");$("tCst").title=__L("اعتماد أسلوب التكلفة لتقييم هذا الأصل")}
// تصدير الأسلوب: جدول مقارنات أصل بأسلوب السوق (نفس أعمدة تصدير المقارنات)
function compBlock(a){const x=stOf(a),v=x.val||{};if(v.method!=="market")return null;const cl=colsOf(x),rows=v.comps||[];if(!rows.length)return null;
  const cc=[[hlv("mc:n","#"),9,6],[hlv("mc:adopt",__L("معتمد")),9,8],[hlv("mc:desc",__L("الوصف")),8,26],[hlv("mc:price",__L("السعر المطلوب")),11,14],[hlv("mc:bid",__L("السوم")),11,14],[__L("الأساس"),9,12],
    ...cl.flatMap(f=>f.nok?[[f.label,9,14]]:[[f.label,9,14],[f.label+" %",12,9]]),[HL["mc:sum"]?hlv("mc:sum","")+" %":__L("مجموع المعاملات %"),12,12],[hlv("mc:after",__L("القيمة بعد التسويات")),11,16],[hlv("mc:src",__L("المصدر")),8,14],[hlv("mc:url",__L("الرابط")),8,24]];
  // رقم فقط إن كانت القيمة كلها رقمية (‎num("8FBE30")‎ = 8 فيبقى الموديل نصًا)
  const n=q=>{const t=String(q??"").trim();return !t?null:/^[-+]?[\d٠-٩][\d٠-٩,٬.\s]*$/.test(t)?num(t):t};
  const out=[cc.map(c=>({v:c[0],s:1}))];
  rows.forEach((r,i)=>out.push([i+1,r.id&&r.id===v.adoptId?"✓":"",r.desc||"",num(r.price),num(r.bid),effBasis(r)==="bid"?__L("السوم"):__L("السعر المطلوب"),...cl.flatMap(f=>{const o=(r.f||{})[f.id]||{};return f.nok?[n(o.v)]:[n(o.v),num(o.k)]}),csum(r,cl),cadj(r,cl),r.src||"",r.url||""].map((q,ci)=>({v:q===""?null:q,s:cc[ci][1]}))));
  const t=cc.map(()=>({v:null,s:4}));t[2].v=__L("متوسط القيم بعد التسويات");t[cc.length-3]={v:cavg(x),s:5};out.push(t);out.w=cc.map(c=>c[2]);return out}
// قيمة خلية من جدول التكلفة كما تعرضها الصفحة
function ccVal(x,c){const v=x.val||{},p=costParts(x),has=k=>String(v[k]??"").trim()!=="",o=()=>opinionFor(x,"cost");switch(c.t){
  case"in":if(c.k==="dis")return has("dis")?num(v.dis):(p&&p.A&&p.A.dis!=null?r2(p.A.dis):null);return num(v[c.k]);
  case"year":return num((x.specs||{}).year);
  case"vyear":return num(v.vyear)??new Date().getFullYear();
  case"cond":return x.cond!=null&&CONDS[x.cond]?CONDS[x.cond][0]:null;
  case"pin":if(c.k==="phys")return has("phys")?num(v.phys):(p&&p.auto!=null?r2(p.auto):null);return num(v[c.k]);
  case"calc":return p&&p[c.k]!=null?r2(p[c.k]):null;
  case"liq":return v.useF?pct(v.factor):null;
  case"op":{const q=o();return q==null?null:r2(q)}
  case"opr":{const q=o();return q==null?null:(v.rnd!==false?Math.trunc(q+1e-9):r2(q))}
  default:{const q=(v.cx||{})[c.id];return q==null||String(q).trim()===""?null:String(q)}}}
const ccStyle=c=>c.t==="year"||c.t==="vyear"?10:c.t==="pin"||c.t==="liq"||c.k==="life"||c.k==="age"?12:c.t==="cond"||c.t==="txt"||c.custom?9:11;
function methodSheets(){const out=dataRows(true,true),list=A.filter(inScope).filter(a=>((stOf(a).val||{}).method)==="cost");if(!list.length)return out;
  const pad=Math.max(2,String(A.length).length),no=a=>String(A.indexOf(a)+1).padStart(pad,"0");
  const cs=CCOLS.filter(c=>list.some(a=>ccVis(stOf(a)).includes(c)));
  const cols=[[__L("رقم الأصل"),8,9],[__L("المجلد"),16,8],[__L("اسم الأصل"),24,8],[__L("الفئة"),14,8],...cs.map(c=>[c.label,Math.max(11,Math.min(18,Math.ceil(c.label.length*0.9))),ccStyle(c)])];
  const rows=[cols.map(c=>({v:c[0],s:1}))];
  list.forEach(a=>{const x=stOf(a);rows.push([no(a),a.city,a.name,typeOf(x).name,...cs.map(c=>ccVal(x,c))].map((q,i)=>({v:q===""?null:q,s:cols[i][2]})))});
  let nm=__L("جداول التكلفة");if(out.some(s=>s.name===nm))nm=nm.slice(0,27)+" (2)";
  out.push({name:nm,rows,widths:cols.map(c=>c[1]),print:__L("جداول التكلفة")});return out}
'''

ENGINE_REPS = [
    # إعداد المشروع لأعمدة التكلفة الموحّدة
    (
        "const setObj=()=>({v:1,T2:1,TV:2,CCV:5,CCOLS,CONDS,TYPES,MCO,CATS,HL,XH});",
        'let CST=null;const CSTK=["cScrap","cFunc","cEcon","cDis","useF","rnd"];\nconst setObj=()=>({v:1,T2:1,TV:2,CCV:5,CCOLS,CONDS,TYPES,MCO,CATS,HL,XH,CST});',
    ),
    (
        "if(Array.isArray(s.CONDS)&&s.CONDS.length)CONDS.splice(0,CONDS.length,...s.CONDS);",
        'if(Array.isArray(s.CONDS)&&s.CONDS.length)CONDS.splice(0,CONDS.length,...s.CONDS);if(s.CST&&typeof s.CST==="object")CST=cstOf(s.CST);',
    ),
    ("lastSet=JSON.stringify(setObj())}\nfunction arm(b,fn){", "mInferAll();lastSet=JSON.stringify(setObj())}\nfunction arm(b,fn){"),
    ("function touch(){renderData();renderList()}", "function touch(){cstSync();renderData();renderList()}"),
    # التبويبان = اختيار أسلوب الأصل
    (
        'function renderVal(){const a=A[cur],x=d();if(!x.val)x.val={price:"",count:"",factor:""};',
        'function renderVal(){const a=A[cur],x=d();if(!x.val)x.val={price:"",count:"",factor:""};if(mChosen(x))vTab=x.val.method;',
    ),
    ('$("vMkt").hidden=vTab!=="market";$("vCst").hidden=vTab!=="cost";', "paneSync(x);"),
    ('const box=$("mcBox");box.hidden=vTab!=="market";', 'const box=$("mcBox");box.hidden=vTab!=="market"||!mChosen(d());'),
    ("function updOpinion(x){x=x||d();const v=x.val||{},m=vTab;", "function updOpinion(x){x=x||d();const v=x.val||{},m=vTab,nom=!mChosen(x);"),
    (
        'SR.querySelectorAll(".vtabs [data-vt]").forEach(b=>b.onclick=()=>{vTab=b.dataset.vt;try{localStorage.setItem("assetReview.vTab",vTab)}catch(e){}renderVal()});',
        'SR.querySelectorAll(".vtabs [data-vt]").forEach(b=>b.onclick=()=>setMethod(b.dataset.vt));',
    ),
    ('vTab=vTab==="market"?"cost":"market";renderVal();$(vTab==="market"?"tMkt":"tCst").focus()', 'setMethod(vTab==="market"?"cost":"market");$(vTab==="market"?"tMkt":"tCst").focus()'),
    (
        '$("vDone").onclick=e=>{e.stopPropagation();const x=d();if(!x.val)x.val={price:"",count:"",factor:""};',
        '$("vDone").onclick=e=>{e.stopPropagation();const x=d();if(!x.val)x.val={price:"",count:"",factor:""};if(!x.val.done&&!mChosen(x)){needPick();return}',
    ),
    (
        '<span class="cst-sp"></span>',
        '${CST&&(x.val||{}).method==="cost"?`<span class="cst-sync" title="${__L("أي تغيير هنا يُطبَّق على كل الأصول المقيّمة بأسلوب التكلفة في المشروع")}">${__L("⇆ موحّدة لكل أصول التكلفة")}</span>`:""}<span class="cst-sp"></span>',
    ),
    (
        "rows,widths:cols.map(c=>c[1]),print:(withVal?",
        "rows,widths:cols.map(c=>c[1]).map((w,i)=>Math.max(w,CWX[i]||0)).concat(CWX.slice(cols.length)),print:(withVal?",
    ),
    ("const sig=JSON.stringify([agO,", 'const sig=JSON.stringify([agO,!!CST,(x.val||{}).method,'),
    # التصدير
    (
        'function exportRows(mode){if(mode==="data"||mode==="dataval")',
        'function exportRows(mode){if(mode==="method")return methodSheets();if(mode==="data"||mode==="dataval")',
    ),
    ("function dataRows(withVal){", "function dataRows(withVal,meth){"),
    ('...(withVal?[[hlv("sp:f"', '...(meth?[[__L("أسلوب التقييم"),12,9]]:[]),...(withVal?[[hlv("sp:f"'),
    ('x.notes||"",...(withVal?valCols(x):[])]', 'x.notes||"",...(meth?[mName(x)]:[]),...(withVal?valCols(x):[])]'),
    (
        "t[cols.length-1]={v:r2(tv),s:5};rows.push(t)}",
        "t[cols.length-1]={v:r2(tv),s:5};rows.push(t)}\n"
        '    const CWX=[];if(meth)list.forEach(a=>{const b=compBlock(a);if(!b)return;rows.push([]);rows.push([{v:__L("مقارنات رقم الأصل")+" "+no(a)+" · "+a.name,s:4}]);b.forEach(r=>rows.push(r));b.w.forEach((w,i)=>{CWX[i]=Math.max(CWX[i]||0,w)})});',
    ),
    (
        'print:(withVal?__L("الأصول والقيمة النهائية - "):',
        'print:(meth?__L("الأصول وأسلوب التقييم - "):withVal?__L("الأصول والقيمة النهائية - "):',
    ),
    ("function valCols(x){const v=x.val||{},o=opinionFor(x,methodOf(x)),", "function valCols(x){const v=x.val||{},o=mChosen(x)?opinionFor(x,methodOf(x)):null,"),
    ('m==="dataval"?__L(" مع القيمة النهائية"):', 'm==="dataval"?__L(" مع القيمة النهائية"):m==="method"?__L(" مع أسلوب التقييم"):'),
]

BLOCK_ANCHOR = "// ---- تصدير بيانات الأصول فقط (export_data_patch) ----"

MARKUP_ANCHOR = '<button type="button" class="exp-it" data-xm="assets" role="menuitem">'
MARKUP_ITEM = (
    '<button type="button" class="exp-it" data-xm="method" role="menuitem"><b>تصدير الأصول وأسلوب التقييم</b>'
    "<small>المقارنات تحت أصول السوق · جداول التكلفة في ورقة مستقلة</small></button>\n            "
)


def _rep(s: str, old: str, new: str) -> str:
    if s.count(old) != 1:
        raise SystemExit(f"expected one {old!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    if "function valCols(" not in s:
        raise SystemExit("export_data_patch and export_value_patch must run first")
    for old, new in ENGINE_REPS:
        s = _rep(s, old, new)
    # رأي القيمة في جدول المواصفات «—» قبل اختيار الأسلوب
    if s.count("const o=opinionFor(x,m)") != 4:
        raise SystemExit(f"expected 4 'const o=opinionFor(x,m)' in updOpinion, found {s.count('const o=opinionFor(x,m)')}")
    s = s.replace("const o=opinionFor(x,m)", "const o=nom?null:opinionFor(x,m)")
    return _rep(s, BLOCK_ANCHOR, BLOCK + BLOCK_ANCHOR)


def patch_markup(html: str) -> str:
    if 'data-xm="method"' in html:
        return html
    return _rep(html, MARKUP_ANCHOR, MARKUP_ITEM + MARKUP_ANCHOR)


def main(folder: str) -> None:
    engine = os.path.join(folder, "asset-valuation-engine.js")
    src = io.open(engine, encoding="utf-8").read()
    out = patch_engine(src)
    if out != src:
        io.open(engine, "w", encoding="utf-8", newline="").write(out)
        print("engine patched")
    else:
        print("engine already patched")
    markup = os.path.join(folder, "asset-valuation-markup.ts")
    t = io.open(markup, encoding="utf-8").read()
    m = re.search(r'(export const ASSET_VALUATION_MARKUP = )(".*");', t, re.S)
    if not m:
        raise SystemExit("markup constant not found")
    html = json.loads(m.group(2))
    new_html = patch_markup(html)
    if new_html != html:
        t = t[: m.start(2)] + json.dumps(new_html, ensure_ascii=False) + t[m.end(2):]
        io.open(markup, "w", encoding="utf-8", newline="\n").write(t)
        print("markup patched")
    else:
        print("markup already patched")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit(__doc__)
    main(sys.argv[1])
