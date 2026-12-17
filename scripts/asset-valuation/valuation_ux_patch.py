"""تحسينات الاستخدام في صفحة «تقييم الأصول».

1) قائمة الأصول: زرّا «✎ تعديل» و«🗑 حذف» لكل أصل (يظهران عند المرور أو للأصل الحالي).
   - التعديل داخل القائمة نفسها: اسم الأصل والمجلد، «حفظ» أو Enter، و«إلغاء» أو Esc (نفس منطق قائمة «⋯» للأصل).
   - الحذف بضغطتين للتأكيد، وينقل الأصل إلى سلة المحذوفات كما في «⋯ ← حذف الأصل».
2) التنقل بين حقول الجداول (المواصفات، المقارنات، التكلفة، وأي جدول حقول في الصفحة) كما في الإكسل:
   - ↑ ↓ إلى الحقل نفسه في الصف السابق/التالي، و Enter / Shift+Enter إلى الصف التالي/السابق.
   - ← → إلى الحقل المجاور عندما يكون المؤشر عند طرف النص (أو النص محدد كله أو فارغ).
   - الحقل الجديد يُحدَّد نصه كاملًا فيُكتب فوقه مباشرة.
3) لون تحديد النص واضح (أزرق داكن بنص أبيض) وإطار ظاهر للحقل النشط داخل الجداول.
4) الصور: تُجهَّز صور الأصل الحالي والأصلين التاليين والسابق مسبقًا (التفاصيل + الصور) فتظهر فورًا عند التنقل،
   ويحتفظ بها المتصفح (ذاكرة الصفحة + ‎Cache-Control‎ الطويل لملفات الصور في ‎mv-nest-proxy‎).
5) اختيار أسلوب التقييم: بطاقة الاختيار الكبيرة لا تظهر؛ تبويبا «أسلوب السوق/التكلفة» أعلى قسم التقييم هما الاختيار،
   ومعهما شارة صغيرة «حدد الأسلوب» ما دام الأصل بلا أسلوب. «✓ التقييم مكتمل» يبقى مرفوضًا قبل اختيار الأسلوب (method_patch).
6) جدول المقارنات: لا يُعرض «متوسط القيم بعد التسويات» أسفل الجدول.
7) التصدير: ورقة «جداول التكلفة» صار اسمها «أسلوب التكلفة».

يُستدعى من build-engine.py بعد export_name_patch، ويمكن تشغيله مباشرة على الملفات المولّدة الحالية:
    python scripts/asset-valuation/valuation_ux_patch.py <asset-valuation dir>
الترقيع لا يتكرر إن طُبّق سابقًا.
"""
import io
import json
import os
import re
import sys

MARKER = "// ---- تحسينات الاستخدام: تعديل/حذف من القائمة، التنقل بين الحقول، التحديد، الصور، الأسلوب (valuation_ux_patch) ----"

BLOCK = MARKER + r'''
{const st=document.createElement("style");st.textContent=`
::selection{background:#1d4ed8;color:#fff}
input::selection,textarea::selection{background:#1d4ed8;color:#fff}
table td input:not([type=checkbox]):not([type=radio]):focus,table td textarea:focus{outline:2px solid #1d4ed8 !important;outline-offset:-2px;background:#eff6ff !important;border-radius:4px}
#vPick{display:none !important}
.ux-mpick{display:inline-flex;align-items:center;gap:4px;margin-inline-start:6px;font-size:10.5px;font-weight:700;color:#92400e;background:#fef3c7;border:1px solid #f59e0b;border-radius:999px;padding:1px 8px;white-space:nowrap;cursor:default}
.vtabs:not(.need)+.ux-mpick{display:none}
#assetList li{position:relative}
#assetList .ux-acts{position:absolute;top:50%;transform:translateY(-50%);inset-inline-end:40px;display:flex;gap:3px;opacity:0;pointer-events:none;transition:opacity .12s}
#assetList li:hover .ux-acts,#assetList li:focus-within .ux-acts,#assetList li.ux-cur .ux-acts{opacity:1;pointer-events:auto}
#assetList .ux-acts button{width:24px;height:24px;display:grid;place-items:center;border:1px solid var(--line);background:var(--surface);border-radius:6px;color:var(--muted);cursor:pointer;padding:0}
#assetList .ux-acts button:hover,#assetList .ux-acts button:focus-visible{color:var(--accent-ink);border-color:var(--accent);outline:0}
#assetList .ux-acts button.ux-d:hover,#assetList .ux-acts button.ux-d.armed{color:#fff;background:#dc2626;border-color:#dc2626}
#assetList .ux-ed{display:flex;flex-direction:column;gap:5px;padding:7px 8px;border:1.5px solid var(--accent);border-radius:10px;background:var(--surface)}
#assetList .ux-ed input,#assetList .ux-ed select{width:100%;font:inherit;font-size:12px;padding:4px 7px;border:1px solid var(--line);border-radius:6px;background:var(--surface);color:var(--fg)}
#assetList .ux-ed input:focus,#assetList .ux-ed select:focus{outline:2px solid #1d4ed8;outline-offset:-1px}
#assetList .ux-ed .ux-eb{display:flex;gap:5px}
#assetList .ux-ed .ux-eb button{flex:1;font:inherit;font-size:11.5px;font-weight:700;padding:4px 6px;border-radius:6px;border:1px solid var(--line);background:var(--surface);color:var(--fg);cursor:pointer}
#assetList .ux-ed .ux-eb button.ux-ok{background:var(--accent);border-color:var(--accent);color:var(--accent-fg)}`;SR.appendChild(st);
 const vt=SR.querySelector(".vtabs");if(vt&&!SR.querySelector(".ux-mpick")){const c=document.createElement("span");c.className="ux-mpick";c.textContent=__L("حدد الأسلوب");vt.after(c)}}
const UXI='<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">';
let uxEditId=null,uxEditFocus=false;
// حفظ اسم/مجلد أصل من القائمة (نفس منطق «⋯ ← حفظ» لكن لأي أصل)
function uxSaveAsset(a,v,f){v=(v||"").trim();if(!v)return false;const moved=f!==a.city,renamed=v!==a.name;uxEditId=null;
  if(!moved&&!renamed){renderList();return true}const old={name:a.name,city:a.city};
  a.name=v;a.city=f;if(moved&&cityF!=="all")cityF=f;renderList();if(A[cur]===a){renderPhotos();renderData()}
  toast(moved?`${__L("تم نقل")} ${v} ${__L("إلى")} ${f}`:__L("تم تحديث اسم الأصل"));
  HOST.updateAsset(a.id,{name:renamed?v:undefined,folder:moved?f:undefined}).catch(err=>{a.name=old.name;a.city=old.city;renderList();if(A[cur]===a){renderPhotos();renderData()}toast(__L("تعذّر تحديث الأصل")+errMsg(err))});return true}
// حذف أصل من القائمة (نفس منطق «⋯ ← حذف الأصل» لكن لأي أصل)
function uxDelAsset(a){if(A.length<2){toast(__L("لا يمكن حذف آخر أصل في المشروع"));return}
  const nm=a.name;if(A[cur]===a){if(rec)rec.stop();stopAudio()}if(uxEditId===a.id)uxEditId=null;
  HOST.deleteAsset(a.id).then(()=>{const at=A.indexOf(a);if(at<0)return;const was=A[cur]===a;A.splice(at,1);
    if(!was){if(at<cur)cur--;renderList()}else{cur=Math.min(at,A.length-1);let n=A.findIndex((b,i)=>i>=at&&inScope(b));if(n<0)n=A.findIndex(inScope);if(n<0)n=cur;select(n)}
    toast(__L("نُقل")+" "+nm+" "+__L("إلى سلة المحذوفات"))})
   .catch(err=>toast(__L("تعذّر حذف الأصل")+errMsg(err)))}
function uxListDecor(){const ul=$("assetList");if(!ul)return;
  ul.querySelectorAll("button.asset[data-i]").forEach(btn=>{const i=+btn.dataset.i,a=A[i],li=btn.parentElement;if(!a||!li)return;
    li.classList.toggle("ux-cur",i===cur);
    if(uxEditId&&a.id===uxEditId){li.innerHTML=`<div class="ux-ed" data-ux-i="${i}"><input class="ux-nm" aria-label="${__L("اسم الأصل")}" value="${esc(a.name)}"><select class="ux-fd" aria-label="${__L("المجلد")}">${CITIES.map(c=>`<option${c===a.city?" selected":""}>${esc(c)}</option>`).join("")}</select><div class="ux-eb"><button type="button" class="ux-ok">${__L("حفظ")}</button><button type="button" class="ux-no">${__L("إلغاء")}</button></div></div>`;
      if(uxEditFocus){uxEditFocus=false;const inp=li.querySelector(".ux-nm");requestAnimationFrame(()=>{inp.focus();inp.select()})}return}
    const box=document.createElement("span");box.className="ux-acts";
    box.innerHTML=`<button type="button" class="ux-e" data-ux-i="${i}" title="${__L("تعديل الأصل")}" aria-label="${__L("تعديل الأصل")}">${UXI}<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4z"/></svg></button><button type="button" class="ux-d" data-ux-i="${i}" title="${__L("حذف الأصل")}" aria-label="${__L("حذف الأصل")}">${UXI}<path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg></button>`;
    li.appendChild(box)})}
{const ul=$("assetList");
 ul.addEventListener("click",e=>{const t=e.target.closest("button");if(!t)return;
   if(t.classList.contains("ux-e")){e.stopPropagation();const a=A[+t.dataset.uxI];if(!a)return;uxEditId=a.id;uxEditFocus=true;renderList();return}
   if(t.classList.contains("ux-d")){e.stopPropagation();const a=A[+t.dataset.uxI];if(a)arm(t,()=>uxDelAsset(a));return}
   const ed=t.closest(".ux-ed");if(!ed)return;e.stopPropagation();const a=A[+ed.dataset.uxI];
   if(t.classList.contains("ux-no")||!a){uxEditId=null;renderList();return}
   if(t.classList.contains("ux-ok")&&!uxSaveAsset(a,ed.querySelector(".ux-nm").value,ed.querySelector(".ux-fd").value))ed.querySelector(".ux-nm").focus()});
 ul.addEventListener("keydown",e=>{const ed=e.target.closest&&e.target.closest(".ux-ed");if(!ed)return;
   if(e.key==="Escape"){e.preventDefault();e.stopPropagation();uxEditId=null;renderList();return}
   if(e.key==="Enter"&&e.target.tagName!=="BUTTON"){e.preventDefault();e.stopPropagation();ed.querySelector(".ux-ok").click()}})}
// التنقل بين حقول الجداول بالأسهم و Enter
const UXF='input:not([type=checkbox]):not([type=radio]):not([type=hidden]):not([type=file]):not([type=range]):not([type=button]):not([disabled]):not([readonly]),textarea:not([disabled]):not([readonly])';
function uxFields(tr){return [...tr.querySelectorAll(UXF)].filter(el=>el.closest("tr")===tr&&el.closest("td")&&el.getClientRects().length)}
function uxMid(el){const r=(el.closest("td")||el).getBoundingClientRect();return{l:r.left,r:r.right,c:(r.left+r.right)/2}}
function uxEdge(el,key){if(el.selectionStart==null)return true;const v=el.value||"",s=el.selectionStart,e=el.selectionEnd;
  if(!v.length||(s===0&&e===v.length))return true;if(s!==e)return false;
  if(key==="ArrowUp")return el.tagName!=="TEXTAREA"||s===0;if(key==="ArrowDown")return el.tagName!=="TEXTAREA"||s===v.length;
  const rtl=getComputedStyle(el).direction==="rtl",toStart=(key==="ArrowRight")===rtl;return toStart?s===0:s===v.length}
function uxTarget(el,key){const tr=el.closest("tr"),tb=el.closest("table");if(!tr||!tb||tr.closest("thead"))return null;const me=uxMid(el);
  if(key==="ArrowLeft"||key==="ArrowRight"){const fs=uxFields(tr).filter(f=>f!==el).map(f=>({f,m:uxMid(f)}));
    const c=key==="ArrowRight"?fs.filter(o=>o.m.c>me.c+1).sort((a,b)=>a.m.c-b.m.c):fs.filter(o=>o.m.c<me.c-1).sort((a,b)=>b.m.c-a.m.c);return c.length?c[0].f:null}
  const rows=[...tb.rows].filter(r=>!r.closest("thead")&&r.closest("table")===tb),k=rows.indexOf(tr),dir=key==="ArrowUp"?-1:1;
  for(let j=k+dir;j>=0&&j<rows.length;j+=dir){const fs=uxFields(rows[j]);if(!fs.length)continue;
    let best=null,bd=1e9;fs.forEach(f=>{const m=uxMid(f),ov=Math.min(m.r,me.r)-Math.max(m.l,me.l),dd=Math.abs(m.c-me.c);if(ov>0&&dd<bd){bd=dd;best=f}});if(best)return best}
  return null}
// قد يُعاد رسم الجدول عند مغادرة الحقل: نعيد إيجاد الهدف بموضعه (الجدول، الصف، ترتيب الحقل) ونركّز عليه.
function uxGo(t){const tb=t.closest("table"),host=tb.closest("[id]"),tr=t.closest("tr"),ri=[...tb.rows].indexOf(tr),fi=uxFields(tr).indexOf(t),ti=host?[...host.querySelectorAll("table")].indexOf(tb):-1;
  const find=()=>{if(t.isConnected)return t;if(!host||!host.isConnected||ti<0)return null;const tb2=host.querySelectorAll("table")[ti],tr2=tb2&&tb2.rows[ri];return tr2?uxFields(tr2)[fi]||null:null};
  const go=()=>{const f=find();if(!f)return;if(SR.activeElement!==f){f.focus({preventScroll:true});try{f.select()}catch(e){}}f.scrollIntoView({block:"nearest",inline:"nearest"})};
  go();requestAnimationFrame(go);setTimeout(go,80)}
on(SR,"keydown",e=>{if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.isComposing)return;const el=e.composedPath()[0];
  if(!el||!el.matches||!el.matches(UXF)||!el.closest("td"))return;
  let key=e.key;if(key==="Enter"){if(el.tagName==="TEXTAREA")return;key=e.shiftKey?"ArrowUp":"ArrowDown"}else if(e.shiftKey)return;
  if(!["ArrowUp","ArrowDown","ArrowLeft","ArrowRight"].includes(key))return;if(e.key!=="Enter"&&!uxEdge(el,key))return;
  const t=uxTarget(el,key);if(!t)return;e.preventDefault();e.stopPropagation();uxGo(t)});
// الصور: تجهيز صور الأصل الحالي وما حوله مسبقًا والاحتفاظ بها في ذاكرة الصفحة
const UXIMG=[];let uxPT=0;
function uxWarm(a){if(!a||!a.loaded||!a.photos||a.uxWarm)return;a.uxWarm=true;a.photos.slice(0,12).forEach(src=>{if(!src)return;const im=new Image();im.decoding="async";im.src=src;UXIMG.push(im)});if(UXIMG.length>160)UXIMG.splice(0,UXIMG.length-160)}
function uxPrefetch(){clearTimeout(uxPT);uxPT=setTimeout(()=>{if(__dead)return;const a=A[cur];if(!a)return;const vis=A.filter(inScope),k=vis.indexOf(a);
  [a,vis[k+1],vis[k+2],vis[k-1]].forEach(b=>{if(!b)return;if(b.loaded)uxWarm(b);else if(b.id&&!b.detailReq)loadDetail(b)})},500)}
{const _rl=renderList;renderList=function(){const o=_rl.apply(this,arguments);try{uxListDecor();A.forEach(a=>{if(a.loaded&&!a.uxWarm&&(a===A[cur]||a.detailReq===false))uxWarm(a)})}catch(e){}return o}}
// البحث كان مربوطًا بالدالة الأصلية مباشرة (‎oninput=renderList‎): يمر الآن بالنسخة الملفوفة
$("q").oninput=()=>renderList();
{const _se=select;select=function(i){if(A[i]&&uxEditId&&A[i].id!==uxEditId)uxEditId=null;const o=_se.apply(this,arguments);try{uxPrefetch()}catch(e){}return o}}
'''

REPS = [
    # ورقة التصدير: «أسلوب التكلفة» بدل «جداول التكلفة»
    ('let nm=__L("جداول التكلفة");', 'let nm=__L("أسلوب التكلفة");'),
    ('print:__L("جداول التكلفة")}', 'print:__L("أسلوب التكلفة")}'),
]

BLOCK_ANCHOR = "function destroy(){if(__dead)return;__dead=true;"

# «متوسط القيم بعد التسويات» أسفل جدول المقارنات: لا يُعرض (يبقى زر «استخدام كقيمة سوقية»)
AVG_RE = re.compile(r'<span class="mc-avg">.*?<b id="mcAvg">—</b></span>')

MARKUP_REPS = [
    ("المقارنات تحت أصول السوق · جداول التكلفة في ورقة مستقلة", "المقارنات تحت أصول السوق · أسلوب التكلفة في ورقة مستقلة"),
    ("المقارنات في أوراق مستقلة · جداول التكلفة في ورقة مستقلة", "المقارنات في أوراق مستقلة · أسلوب التكلفة في ورقة مستقلة"),
]


def _rep(s: str, old: str, new: str) -> str:
    if s.count(old) != 1:
        raise SystemExit(f"expected one {old!r}, found {s.count(old)}")
    return s.replace(old, new)


def patch_engine(s: str) -> str:
    if MARKER in s:
        return s
    for name in ("uxSaveAsset", "uxDelAsset", "uxListDecor", "uxFields", "uxMid", "uxEdge", "uxTarget", "uxGo", "uxWarm", "uxPrefetch", "UXIMG", "UXF", "UXI"):
        if re.search(r"\b" + name + r"\b", s):
            raise SystemExit(f"{name} already defined in engine")
    for old, new in REPS:
        s = _rep(s, old, new)
    s, n = AVG_RE.subn("", s)
    if n != 1:
        raise SystemExit(f"expected one mc-avg readout, found {n}")
    return _rep(s, BLOCK_ANCHOR, BLOCK + BLOCK_ANCHOR)


def patch_markup(html: str) -> str:
    for old, new in MARKUP_REPS:
        if new not in html:
            html = _rep(html, old, new)
    return html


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
