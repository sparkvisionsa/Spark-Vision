"""التراجع عن تطبيق بيانات لوحة البيانات — في صفحة «تقييم الأصول».

بجانب «تطبيق الكل» و«تطبيق» لكل قيمة مقروءة من صورة اللوحة:
  - «↶ تراجع» بجانب كل قيمة مطبّقة: يعيد قيمة ذلك العمود إلى ما كانت عليه قبل التطبيق.
  - «↶ تراجع عن الكل» في رأس البطاقة: يعيد كل القيم المطبّقة من اللوحة دفعة واحدة.
  - كل تطبيق يحفظ القيمة السابقة للعمود في بيانات الأصل (‎x.ocrUndo‎، تُحفظ مع الأصل فيبقى التراجع متاحًا بعد الحفظ
    وإعادة فتح الصفحة، مثل البيانات المقروءة نفسها المحفوظة في ‎media.ocr‎). تطبيقات متتالية على العمود نفسه تبقي القيمة
    الأصلية قبل أول تطبيق، والتراجع لا يظهر إن عدّل المستخدم القيمة يدويًا بعد التطبيق.
  - إن كان التطبيق قد أضاف عمودًا أو أظهر عمودًا مخفيًا، يُعاد العمود كما كان عند التراجع — فقط إن صار فارغًا
    ولا يستخدمه أي أصل آخر من النوع نفسه.
  - «✓ مطبّق» يتعرّف على سنة الصنع بعد تنظيفها (‎yClean‎) فلا يعود زر «تطبيق» لقيمة مطبّقة.
سؤال قبل الاستبدال («تطبيق الكل» أو «تطبيق» لقيمة واحدة):
  - إن كان التطبيق سيستبدل قيمة موجودة في جدول الأصل يظهر سؤال «تطبيق بيانات اللوحة» بالقيم القديمة ← الجديدة.
    إن كان الأصل فارغًا في تلك الحقول يُطبَّق مباشرة بلا سؤال.
  - إن كان في جدول المقارنات خلايا تحمل قيمة الأصل القديمة نفسها (منسوخة من الأصل، comp_seed_patch.py) يعرض السؤال
    عددها ويخيّر: «الأصل والمقارنات» · «الأصل فقط» · «المقارنات فقط» · «تراجع». بدونها: «تطبيق واستبدال» · «تراجع».
  - تعديل المقارنات يُحفظ في سجل التراجع نفسه (‎comps:[{id,prev,v}]‎) فيُرجعه «↶ تراجع» و«↶ تراجع عن الكل» أيضًا.

يُستدعى من build-engine.py بعد voice_plate_patch، ويمكن تشغيله مباشرة على الملف المولّد الحالي:
    python scripts/asset-valuation/ocr_undo_patch.py <asset-valuation dir>
النصوص العربية مكتوبة عبر ‎__L(...)‎ مباشرة (ترجمتها في asset-valuation-i18n-en.ts). الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import os
import sys

MARKER = "// ---- التراجع عن تطبيق بيانات اللوحة (ocr_undo_patch) ----"

# نهاية renderOcr: من السطر الذي يحوي زر «تطبيق الكل» حتى بداية runOcr (مراسٍ برمجية فقط، تصلح قبل الترجمة وبعدها)
RENDER_ANCHOR = 'data-ocr="all"'
RENDER_END = "function runOcr(force){"

CLICK_START = '$("ocr").onclick=e=>{'
CLICK_END = "touch()};"

NEW_RENDER_TAIL = r'''  const U=ocrU(a,x),uN=Object.keys(U).length,applied=o=>{const cv=String(x.specs[o[1]]??"");return cv===o[0]||cv===(o[1]==="year"?yClean(o[0]):o[0])};
  box.innerHTML=`<div class="ocr-h"><span>${__L("البيانات المقروءة من اللوحة")}</span><span class="ocr-hb">${uN?`<button type="button" class="mini ocr-undo" data-ocr="uall" title="${__L("إرجاع كل القيم المطبّقة من اللوحة إلى ما كانت عليه")}">${__L("↶ تراجع عن الكل")}</button>`:""}<button type="button" class="mini" data-ocr="all">${__L("تطبيق الكل")}</button></span></div>`+
   L.map((o,i)=>{const done=applied(o),u=U[o[1]];return `<div class="ocr-r"><span class="v">${esc(o[0])}</span><span class="k">← ${esc(specLabel(o[1]))}</span>${u?`<button type="button" class="ap undo" data-ocr="u${i}" title="${u.asset===false?__L("إرجاع القيم السابقة في المقارنات"):__L("إرجاع القيمة السابقة")+": "+esc(String(u.prev).trim()||__L("فارغة"))}">${__L("↶ تراجع")}</button>`:""}<button type="button" class="ap ${done?"done":""}" data-ocr="${i}" ${done?"disabled":""}>${done?__L("✓ مطبّق"):__L("تطبيق")}</button></div>`}).join("")+
   extra+txt+`<div class="ocr-f"><p class="ocr-n">${srcL} ${__L("· راجعها قبل التطبيق.")}</p>${re}</div>`}
''' + MARKER + r'''
{const st=document.createElement("style");st.textContent=`
.ocr-h .ocr-hb{display:inline-flex;align-items:center;gap:4px;flex-wrap:wrap;justify-content:flex-end}
.ocr-h .mini.ocr-undo{background:transparent;color:var(--muted)}
.ocr-h .mini.ocr-undo:hover{color:var(--c6);border-color:var(--c6)}
.ap.undo{background:transparent;border:1px solid var(--line);color:var(--muted);cursor:pointer}
.ap.undo:hover{color:var(--c6);border-color:var(--c6)}
.ocr-dlg{border:0;padding:0;border-radius:12px;background:var(--surface);color:var(--fg);box-shadow:0 20px 50px -12px rgba(16,24,32,.4);width:min(460px,calc(100vw - 32px));max-height:calc(100vh - 48px);overflow:auto;font:inherit}
.ocr-dlg::backdrop{background:rgba(16,24,32,.38)}
.ocr-dlg form{padding:14px 16px;display:flex;flex-direction:column;gap:8px}
.ocr-dlg h3{margin:0;font-size:14px}
.ocr-dlg .od-s{margin:2px 0 0;font-size:11.5px;font-weight:700;display:flex;align-items:center;gap:6px}
.ocr-dlg em{font-style:normal;font-size:10px;font-weight:700;color:var(--accent-ink);background:var(--accent-soft);border-radius:999px;padding:1px 7px;white-space:nowrap}
.ocr-dlg ul{margin:0;padding:0;list-style:none;border:1px solid var(--line);border-radius:8px}
.ocr-dlg li{display:flex;align-items:center;gap:8px;padding:6px 10px;font-size:11.5px}
.ocr-dlg li+li{border-top:1px solid var(--line)}
.ocr-dlg li b{min-width:96px;font-weight:600;color:var(--muted)}
.ocr-dlg li span{flex:1;min-width:0;overflow-wrap:anywhere}
.ocr-dlg bdi.o{text-decoration:line-through;color:var(--muted)}
.ocr-dlg bdi.n{font-weight:700;color:var(--accent-ink)}
.ocr-dlg .od-f{margin:0;font-size:10.5px;color:var(--muted)}
.ocr-dlg .od-q{margin:4px 0 0;font-size:12.5px;font-weight:700}
.ocr-dlg .od-b{display:flex;flex-wrap:wrap;gap:6px}
.ocr-dlg .od-b button{height:32px;padding:0 12px;border-radius:8px;border:1px solid var(--line);background:var(--surface);color:var(--fg);font:inherit;font-size:11.5px;font-weight:600;cursor:pointer}
.ocr-dlg .od-b button:hover,.ocr-dlg .od-b button:focus-visible{border-color:var(--accent);outline:0}
.ocr-dlg .od-b button.pri{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}
.ocr-dlg .od-b button.cx{margin-inline-start:auto;color:var(--muted)}`;SR.appendChild(st)}
// القيم السابقة لكل عمود طُبّق من اللوحة (‎x.ocrUndo[k]={prev,applied,col,t}‎، محفوظة مع الأصل)؛ الصالح منها ما زالت قيمته الحالية هي المطبّقة
function ocrU(a,x){const U=x.ocrUndo||{},o={};Object.keys(U).forEach(k=>{const u=U[k];if((u.asset!==false&&String(x.specs[k]??"")===u.applied)||ocrUc(x,u,k).length)o[k]=u});return o}
// خلايا المقارنات التي غيّرها التطبيق وما زالت على القيمة المطبّقة
function ocrUc(x,u,k){const CR=(x.val&&x.val.comps)||[];return(u.comps||[]).filter(c=>{const r=CR.find(q=>q.id===c.id);return r&&String(((r.f||{})[k]||{}).v??"")===c.v})}
// ما سيتغيّر: لكل قيمة مقروءة تختلف عن الأصل — القيمة الحالية والجديدة وعدد المقارنات التي تحمل قيمة الأصل الحالية
function ocrPlan(x,rows){const CR=(x.val&&x.val.comps)||[],P=[];
  rows.forEach(o=>{if(!o||/^\s*\[[^\]]*\]\s*$/.test(String(o[0])))return;const k=o[1],nv=k==="year"?yClean(o[0]):o[0],pv=String(x.specs[k]??"");if(pv===nv)return;
    const n=pv.trim()?CR.filter(r=>String(((r.f||{})[k]||{}).v??"").trim()===pv.trim()).length:0;P.push({k,nv,pv,n})});return P}
// تطبيق القيم المقروءة: ‎mode‎ = "asset" | "comps" | "both"؛ يحفظ القيم السابقة للتراجع
function ocrApply(x,T,rows,mode){const U=x.ocrUndo||(x.ocrUndo={}),CR=(x.val&&x.val.comps)||[];let cols=false,cc=0;
  rows.forEach(o=>{if(!o||/^\s*\[[^\]]*\]\s*$/.test(String(o[0])))return;const k=o[1],nv=k==="year"?yClean(o[0]):o[0],pv=String(x.specs[k]??"");
    let e=U[k]?Object.assign({},U[k],{comps:(U[k].comps||[]).slice()}):null;
    if(mode!=="comps"){const c=T.cols.find(q=>q.id===k),col=!c?"added":c.hidden?"unhid":null;
      if(pv!==nv){if(e&&e.asset!==false&&e.applied===pv){e.applied=nv;e.col=e.col||col}else e={prev:pv,applied:nv,col,t:T.id,comps:e?e.comps:[]};x.specs[k]=nv}
      if(!c){T.cols.push(mkCol(k));cols=true}else if(c.hidden){c.hidden=false;cols=true}}
    if(mode!=="asset"&&pv.trim()&&pv!==nv){const hs=CR.filter(r=>String(((r.f||{})[k]||{}).v??"").trim()===pv.trim());
      if(hs.length){if(!e)e={prev:pv,applied:pv,asset:false,col:null,t:T.id,comps:[]};
        hs.forEach(r=>{const f=r.f||(r.f={}),cl=f[k]||(f[k]={}),q=e.comps.find(z=>z.id===r.id);if(q)q.v=nv;else e.comps.push({id:r.id,prev:cl.v??"",v:nv});cl.v=nv;cc++})}}
    if(e)U[k]=e});
  if(!Object.keys(U).length)delete x.ocrUndo;return{cols,comps:cc}}
// سؤال قبل استبدال قيم موجودة (في الأصل و/أو المقارنات)؛ بلا قيم تُستبدل يُطبَّق على الأصل مباشرة
let ocrDlgEl=null;
function ocrAsk(rows,go){const x=d(),P=ocrPlan(x,rows),ov=P.filter(p=>p.pv.trim());if(!ov.length){go("asset");return}
  const cm=ov.filter(p=>p.n),fill=P.filter(p=>!p.pv.trim()),ar=RTL?"←":"→",ids=new Set();
  ((x.val&&x.val.comps)||[]).forEach(r=>{if(cm.some(p=>String(((r.f||{})[p.k]||{}).v??"").trim()===p.pv.trim()))ids.add(r.id)});
  if(!ocrDlgEl||!ocrDlgEl.isConnected){ocrDlgEl=document.createElement("dialog");ocrDlgEl.className="ocr-dlg";$("toast").before(ocrDlgEl);
    ocrDlgEl.addEventListener("keydown",e=>{if(e.key!=="Tab")e.stopPropagation()})}
  const dl=ocrDlgEl,ln=(p,ex)=>`<li><b>${esc(specLabel(p.k))}</b><span><bdi class="o">${esc(p.pv)}</bdi> ${ar} <bdi class="n">${esc(p.nv)}</bdi></span>${ex||""}</li>`;
  dl.innerHTML=`<form method="dialog"><h3>${__L("تطبيق بيانات اللوحة")}</h3>`+
    `<p class="od-s">${__L("قيم موجودة في جدول الأصل ستُستبدل")}</p><ul>${ov.map(p=>ln(p)).join("")}</ul>`+
    (fill.length?`<p class="od-f">${__L("وتُملأ حقول فارغة:")} ${fill.map(p=>esc(specLabel(p.k))).join(RTL?"، ":", ")}</p>`:"")+
    (cm.length?`<p class="od-s">${__L("مقارنات تحمل قيم الأصل الحالية")} <em>${ids.size} ${__L("مقارن")}</em></p><ul>${cm.map(p=>ln(p,`<em>${p.n} ${__L("مقارن")}</em>`)).join("")}</ul>`:"")+
    `<p class="od-q">${cm.length?__L("أين تريد تطبيق البيانات الجديدة؟"):__L("هل تريد تطبيق البيانات واستبدال القيم الموجودة؟")}</p><div class="od-b">`+
    (cm.length?`<button value="both" class="pri">${__L("الأصل والمقارنات")}</button><button value="asset">${__L("الأصل فقط")}</button><button value="comps">${__L("المقارنات فقط")}</button>`
      :`<button value="asset" class="pri">${__L("تطبيق واستبدال")}</button>`)+
    `<button value="" class="cx">${__L("تراجع")}</button></div></form>`;
  dl.returnValue="";dl.onclose=()=>{dl.onclose=null;const m=dl.returnValue;if(m)go(m)};dl.showModal();const f=dl.querySelector(".pri");if(f)f.focus()}
// عمود فيه قيمة لأي أصل من النوع نفسه (المحفوظ أو المسودة) لا يُخفى ولا يُحذف عند التراجع
function ocrColUsed(T,k){return A.some(q=>[q.saved,q.draft].some(y=>y&&typeOf(y).id===T.id&&String((y.specs||{})[k]??"").trim()))}
'''

NEW_CLICK = r'''$("ocr").onclick=e=>{const b=e.target.closest("[data-ocr]");if(!b)return;const a=A[cur],v=b.dataset.ocr;
  if(v==="close"){a.ocr=null;renderOcr();return}
  if(v==="retry"){runOcr(true);return}
  if(!Array.isArray(a.ocr))return;const x=d(),T=typeOf(x);let cols=false;
  if(v[0]==="u"){const U=ocrU(a,x),row=v==="uall"?null:a.ocr[+v.slice(1)],ks=row?[row[1]]:Object.keys(U);let n=0,cc=0;
    ks.forEach(k=>{const u=U[k];if(!u)return;n++;
      ocrUc(x,u,k).forEach(c=>{const r=x.val.comps.find(q=>q.id===c.id);r.f[k].v=c.prev;cc++});
      if(u.asset!==false&&String(x.specs[k]??"")===u.applied){x.specs[k]=u.prev;
        if(u.col&&u.t===T.id&&!String(u.prev).trim()&&!ocrColUsed(T,k)){const i=T.cols.findIndex(q=>q.id===k);
          if(i>=0){if(u.col==="added")T.cols.splice(i,1);else T.cols[i].hidden=true;cols=true}}}
      delete x.ocrUndo[k]});
    if(!n)return;if(!Object.keys(x.ocrUndo).length)delete x.ocrUndo;
    if(cols){persist();$("specs").dataset.sig=""}if(cols||cc)renderMC(true);touch();
    if(!row)toast(__L("↶ أُرجعت القيم السابقة لبيانات اللوحة"));return}
  const rows=v==="all"?a.ocr:[a.ocr[+v]];
  ocrAsk(rows,m=>{if(__dead||A[cur]!==a)return;const x=d(),r=ocrApply(x,typeOf(x),rows,m);
    if(r.cols){persist();$("specs").dataset.sig=""}if(r.cols||r.comps)renderMC(true);touch();
    if(m==="both")toast(__L("طُبّقت بيانات اللوحة على الأصل والمقارنات"));else if(m==="comps")toast(__L("طُبّقت بيانات اللوحة على المقارنات"))})};'''


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    if s.count(RENDER_ANCHOR) != 1:
        raise SystemExit(f"expected one {RENDER_ANCHOR!r}, found {s.count(RENDER_ANCHOR)}")
    a = s.index(RENDER_ANCHOR)
    i = s.rindex("\n", 0, a) + 1
    j = s.index(RENDER_END, a)
    s = s[:i] + NEW_RENDER_TAIL + s[j:]
    if s.count(CLICK_START) != 1:
        raise SystemExit(f"expected one {CLICK_START!r}, found {s.count(CLICK_START)}")
    i = s.index(CLICK_START)
    j = s.index(CLICK_END, i) + len(CLICK_END)
    s = s[:i] + NEW_CLICK + s[j:]
    return s


def main(folder: str) -> None:
    path = os.path.join(folder, "asset-valuation-engine.js")
    src = io.open(path, encoding="utf-8").read()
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
