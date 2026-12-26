"""Builds the «تقييم الأصول» engine from the original asset-review-source/app.js.

usage: build-engine.py <app.js> <out engine.js>

The original logic is kept verbatim; only these adaptations are applied:
  * mounted inside a Shadow DOM (document.* lookups/listeners -> the shadow root)
  * data comes from the project's assets and saves back to them (no localStorage DB):
      - asset fields shared with the Assets tab live on the asset document
      - the rest of the valuation state lives in asset.valuation ({v, x, media})
      - project-wide settings (conditions, types/columns, cost columns) in project.assetValuationSettings
  * photos come from the Assets tab: report selection, main image, nameplate image, delete, upload
  * the nameplate card reads the designated nameplate image (server OCR / vision model)
  * folder / asset create, rename, move, delete go through the Assets tab APIs
  * the photo download button and the lightbox URL hash are removed
  * a fixed rail: «تمديد الصفحة» (full screen) + حفظ + حفظ والتالي
  * every global listener is removed again on unmount
"""
import re, sys

src, out = sys.argv[1], sys.argv[2]
s = open(src, encoding="utf-8").read().replace("\r\n", "\n")


def rep(old, new, count=1):
    global s
    n = s.count(old)
    if n != count:
        raise SystemExit(f"expected {count} match(es), found {n}: {old[:90]!r}")
    s = s.replace(old, new)


def cut(start, end_marker, insert=""):
    """Replace text from `start` up to (not including) `end_marker` with `insert`."""
    global s
    i = s.index(start)
    j = s.index(end_marker, i)
    s = s[:i] + insert + s[j:]


lines = s.split("\n")
# Original restore(): settings normalisation (lines 44-58) and post-processing (66-68), kept verbatim.
SETTINGS_BLOCK = "\n".join(lines[43:58])
POST_BLOCK = "\n".join(lines[65:68])
assert SETTINGS_BLOCK.lstrip().startswith("if(Array.isArray(s.CONDS)"), SETTINGS_BLOCK[:60]
assert POST_BLOCK.lstrip().startswith("A.forEach(a=>[a.saved,a.draft].forEach(x=>{if(!x||!x.specs)return;const v="), POST_BLOCK[:80]

# ---- القيم الافتراضية لإعدادات التقييم + تطبيعها (لصفحة «إعدادات التقييم» وللمشاريع الجديدة) ----
# تُنسخ حرفيًا من المصدر: الحالات، كتالوج الأعمدة، قوالب الفئات وأنواع الأصول، أعمدة التكلفة، وكتلة تطبيع الإعدادات في restore().
def _slice(start, last_line_start):
    i = s.index(start)
    j = s.index(last_line_start, i)
    j = s.index("\n", j)
    return s[i:j]
KIT_CONDS = _slice("const CONDS=[[", "const CONDS=[[")
KIT_CAT = _slice("const CATALOG=[[", "const atl=T=>")
KIT_CC = _slice("const CCOL_DEF=[[", "  CCOL_DEF.forEach((df,i)=>{if(!out.find(")
for need in ["let CATS=", "const mkCol=", "function defCols(", "const TPL_CAT=", "const ATL_DEF=", "function fromTemplate(", "let TYPES="]:
    assert need in KIT_CAT, need
assert "function ccMerge(" in KIT_CC and "const CGRP=" in KIT_CC
assert 'const MCO={hp:false,hb:false,hd:true,hs:true,hu:true};' in s
DEFAULTS_JS = """// Generated from asset-review-source — do not edit by hand (scripts/asset-valuation/build-engine.py).
/**
 * القيم الافتراضية لإعدادات «تقييم الأصول» (القوائم والجداول والأعمدة) وتطبيع أي إعدادات محفوظة،
 * منسوخة من المصدر نفسه الذي يعمل به المحرّك — لتبقى صفحة «إعدادات التقييم» والمحرّك على تعريف واحد.
 */
function kit(){
const CITIES=[];let extra=[];
""" + KIT_CONDS + """
const MCO={hp:false,hb:false,hd:true,hs:true,hu:true};
""" + KIT_CAT + "\n" + KIT_CC + """
let HL={},XH={};
const XCOL=["opr","tot"];
function normalize(s){
  if(s&&typeof s==="object"&&s.v===1){
  if(s.HL&&typeof s.HL==="object"&&!Array.isArray(s.HL))HL=Object.fromEntries(Object.entries(s.HL).filter(([k,v])=>typeof v==="string"&&v.trim()));
  if(s.XH&&typeof s.XH==="object")XCOL.forEach(k=>{if(s.XH[k])XH[k]=true});
""" + SETTINGS_BLOCK + """
  }
  if(!TYPES.length)TYPES=[fromTemplate("general")];
  TYPES.forEach(t=>{atl(t);if(!t.tpl)t.tpl=BUILTIN.includes(t.id)?t.id:"general";if(!Array.isArray(t.cat))t.cat=tplCat(t.tpl);if(!t.trash)t.trash=[]});
  return structuredClone({v:1,T2:1,TV:2,CCV:5,CCOLS,CONDS,TYPES,MCO,CATS,HL,XH})}
return {normalize,
  newType:(tpl,id,name)=>{const t=fromTemplate(tpl,id,name);atl(t);if(!BUILTIN.includes(t.id))t.alist=(ATL_DEF[t.tpl]||[]).slice();return structuredClone(t)},
  catalog:()=>CATALOG.map(c=>({id:c[0],label:c[1],kind:c[2]||null})),
  templates:()=>Object.entries(TEMPLATES).map(([id,t])=>({id,name:t.name})),
  costDefaults:()=>structuredClone(CCOL_DEF),
  costGroups:()=>CGRP.map(([id,label])=>({id,label}))}
}
/** إعدادات النظام الافتراضية (بدون أي تخصيص). */
export function valuationDefaults(){return kit().normalize(null)}
/** يطبّع إعدادات محفوظة (من مشروع أو من إعدادات المستخدم) إلى الشكل الكامل الحالي. */
export function normalizeValuationSettings(settings){return kit().normalize(settings)}
/** فئة جديدة من أحد القوالب المدمجة (عام، سيارات، مكائن ومعدات…). */
export function newValuationType(template,id,name){return kit().newType(template,id,name)}
export function valuationCatalog(){return kit().catalog()}
export function valuationTemplates(){return kit().templates()}
export function valuationCostDefaults(){return kit().costDefaults()}
export function valuationCostGroups(){return kit().costGroups()}
"""

# ---- 1. module wrapper -------------------------------------------------------
rep("(function(){\nconst IMG=window.__IMG;\n", """// @ts-nocheck
/* eslint-disable */
/**
 * محرّك صفحة «تقييم الأصول» — منقول من asset-review-source/app.js كما هو،
 * مع ربط البيانات والصور بأصول المشروع وتركيبه داخل Shadow DOM.
 * لا تعدّل هذا الملف يدويًا: يُولَّد بالسكربت scripts/asset-valuation/build-engine.py
 */
export function mountAssetValuation(SR, HOST){
const IMG=[];
const __offs=[];const on=(t,ev,fn,opt)=>{t.addEventListener(ev,fn,opt);__offs.push(()=>t.removeEventListener(ev,fn,opt))};
const BODY=SR.querySelector(".arv-body");
let __dead=false,layoutSet=()=>{},togglePanel=()=>{},EXP=!!HOST.expanded;
const errMsg=e=>e&&e.message?" · "+String(e.message).slice(0,90):"";
""")
rep("restore();\nselect(cur);\nif(location.hash===\"#photo\")openLb(0);\n})();", r"""// ---- الشريط الثابت: تمديد الصفحة + حفظ + حفظ والتالي ----
{const rb=$("railExpand");const setE=on_=>{EXP=on_;BODY.classList.toggle("expanded",on_);rb.setAttribute("aria-pressed",on_);
   const t=on_?"الرجوع للوضع الافتراضي":"تمديد الصفحة";rb.setAttribute("aria-label",t);rb.title=t;
   try{HOST.setExpanded(on_)}catch(e){}requestAnimationFrame(()=>{["spHBar","mcHBar"].forEach(id=>{const b=$(id);if(b&&b.upd)b.upd()});["sp","mc","cs"].forEach(k=>{try{refitSoon(k)}catch(e){}})})};
 rb.onclick=()=>setE(!EXP);setE(EXP);
 $("railSave").onclick=()=>$("save").click();$("railNext").onclick=()=>$("saveNext").click()}
function destroy(){if(__dead)return;__dead=true;
  try{flushPersist();writeLocal()}catch(e){}
  try{const st=JSON.stringify(setObj());clearTimeout(setT);if(st!==lastSet)HOST.saveSettings(JSON.parse(st)).catch(()=>{})}catch(e){}
  try{A.forEach(a=>{if(a.selT){clearTimeout(a.selT);a.selT=null;flushSel(a)}})}catch(e){}
  try{stopAudio();audio.removeAttribute("src")}catch(e){}try{if(rec)rec.stop()}catch(e){}
  __offs.splice(0).forEach(f=>{try{f()}catch(e){}})}
restore();
select(cur);
return destroy;
}""")

# ---- 2. sample data -> project assets ----------------------------------------
cut("const A=[\n  mk(", "const CITIES=")
# placeholders so the original top-level renders have an asset; restore() replaces them with full data
s = s.replace("const CITIES=", "const A=HOST.assets.map(o=>mk(o.name,o.n|0,null,-1,null,o.city));\nconst CITIES=", 1)
rep("let cur=3,", "let cur=0,")
rep("const $=id=>document.getElementById(id);", "const $=id=>SR.getElementById(id);")

# ---- 3. persistence -> project (settings) + asset documents (data) ----------
cut('const LS="assetReview.v1";', "\nfunction arm(")
NEW_PERSIST = r'''// ---- ربط البيانات بالمشروع: إعدادات التقييم على مستوى المشروع، وبيانات كل أصل في وثيقة الأصل نفسها ----
let persistT=null,noPersist=false,setT=null,lastSet=null;
const DK=HOST.draftKey;
const setObj=()=>({v:1,T2:1,TV:2,CCV:5,CCOLS,CONDS,TYPES,MCO,CATS});
function writeLocal(){if(noPersist)return;try{const dr={};A.forEach(a=>{if(a.id&&isDirty(a))dr[a.id]=a.draft});localStorage.setItem(DK,JSON.stringify({cur:A[cur]&&A[cur].id,cityF,drafts:dr}))}catch(e){}}
function pushSettings(){if(noPersist)return;const st=JSON.stringify(setObj());if(st===lastSet)return;clearTimeout(setT);
  setT=setTimeout(()=>{const now=JSON.stringify(setObj());HOST.saveSettings(JSON.parse(now)).then(()=>{lastSet=now}).catch(()=>{toast("تعذّر حفظ إعدادات التقييم في المشروع")})},900)}
function flushPersist(){if(noPersist||!persistT)return;clearTimeout(persistT);persistT=null;writeLocal()}
function persist(){if(noPersist)return;clearTimeout(persistT);persistT=setTimeout(()=>{persistT=null;writeLocal()},250);pushSettings();syncMedia()}
on(window,"pagehide",flushPersist);on(document,"visibilitychange",()=>{if(document.visibilityState==="hidden")flushPersist()});
const CONDS_IDX=v=>{v=String(v??"").trim();if(!v)return null;let i=CONDS.findIndex(c=>c[0]===v);if(i<0){CONDS.push([v,"--c8"]);i=CONDS.length-1}return i};
const TYPE_BY_ASSET={vehicles:"car",machinery:"machine",electronics:"computer",furniture:"furniture"};
const mediaOf=o=>{const m=o&&o.valuation&&o.valuation.media;return{main:m&&typeof m.main==="string"?m.main:null,plate:m&&typeof m.plate==="string"?m.plate:null,ocr:m&&m.ocr&&typeof m.ocr==="object"?m.ocr:null}};
// الحقول المشتركة مع تبويب الأصول تُقرأ من وثيقة الأصل؛ بقية بيانات التقييم من ‎valuation.x‎
function fromHost(o){const b=o.valuation&&o.valuation.x&&typeof o.valuation.x==="object"?structuredClone(o.valuation.x):{};
  const x=Object.assign(blank(),b);x.specs=Object.assign({},b.specs||{});x.val=Object.assign({price:"",count:"",factor:""},b.val||{});
  x.desc=o.desc||"";x.notes=o.notes||"";const q=num(o.qty);x.qty=q==null?(num(b.qty)??1):Math.max(0,Math.round(q));
  x.cond=CONDS_IDX(o.cond);
  [["maker","brand"],["model","model"],["year","year"],["odo","km"]].forEach(([k,h])=>{const v=o[h];x.specs[k]=v==null?"":String(v)});
  if(x.specs.year)x.specs.year=yClean(x.specs.year);
  if(!String(x.specs.loc||"").trim()&&o.loc)x.specs.loc=o.loc;
  if(!x.val.ctype){const t=TYPE_BY_ASSET[o.assetType];if(t&&TYPES.find(q=>q.id===t))x.val.ctype=t}
  x.clipTexts=Object.assign({},b.clipTexts||{});
  x.clips=(o.voice||[]).map((v,i)=>({name:"مقطع "+(i+1),src:v.src,dur:0,text:x.clipTexts[v.key]||"",key:v.key}));
  return x}
function toHost(x,a){const sp=x.specs||{},c=x.cond!=null&&CONDS[x.cond]?CONDS[x.cond][0]:null,t=v=>{v=String(v??"").trim();return v||null};
  const ct=Object.assign({},x.clipTexts||{});(x.clips||[]).forEach(q=>{if(q.key)ct[q.key]=q.text||""});
  const b=structuredClone(x);delete b.clips;delete b.desc;delete b.notes;delete b.cond;b.clipTexts=ct;
  const m=a&&a.media?{main:a.media.main||null,plate:a.media.plate||null,ocr:a.media.ocr||null}:undefined;
  return{writtenDescription:x.desc||"",condition:c,quantity:x.qty??null,notes:x.notes||"",brand:t(sp.maker),model:t(sp.model),manufactureYear:t(sp.year),kilometersDriven:t(sp.odo),valuation:{v:1,x:b,media:m}}}
function pushSave(a,prev,nx){const P=toHost(prev,a),N=toHost(nx,a),body={};Object.keys(N).forEach(k=>{if(k==="valuation"||JSON.stringify(P[k])!==JSON.stringify(N[k]))body[k]=N[k]});
  return HOST.saveAsset(a.id,body).then(()=>{writeLocal()}).catch(err=>{if(__dead)return;if(!a.draft||!isDirty(a))a.draft=nx;a.saved=prev;
    toast("تعذّر حفظ "+a.name+errMsg(err));renderList();if(A[cur]===a)renderData()})}
// إعدادات صور الأصل (الرئيسية، اللوحة، نتيجة قراءة اللوحة) تُحفظ فورًا مع آخر نسخة محفوظة من التقييم
function saveMedia(a){if(!a.id)return Promise.resolve();a.mediaPending=(a.mediaPending||0)+1;
  return HOST.saveAsset(a.id,{valuation:toHost(a.saved,a).valuation}).catch(err=>{if(!__dead)toast("تعذّر حفظ إعدادات صور "+a.name+errMsg(err))})
    .finally(()=>{a.mediaPending--;if(!__dead&&!a.mediaPending&&A[cur]===a&&a.ocr==="loading")runOcr()})}
// تحديد صور التقرير يتزامن مع تبويب الأصول (نفس الحقل includeInReport)
function selDiff(a){const ch=[];(a.keys||[]).forEach((k,i)=>{const w=a.sel.has(i);if(w!==a.serverSel.has(k))ch.push({key:k,include:w})});return ch}
function flushSel(a){const now=selDiff(a);if(!now.length||!a.id)return;now.forEach(c=>c.include?a.serverSel.add(c.key):a.serverSel.delete(c.key));
  HOST.saveSelection(a.id,now).catch(err=>{now.forEach(c=>c.include?a.serverSel.delete(c.key):a.serverSel.add(c.key));if(!__dead)toast("تعذّر حفظ تحديد صور التقرير"+errMsg(err))})}
function syncMedia(){A.forEach(a=>{if(!a.loaded||!a.id)return;
  if(!a.selT&&selDiff(a).length)a.selT=setTimeout(()=>{a.selT=null;flushSel(a)},600);
  const mk_=a.keys[a.main]||null,pk=a.plate>=0?a.keys[a.plate]||null:null;
  if(mk_!==a.media.main||pk!==a.media.plate){const pc=pk!==a.media.plate;a.media.main=mk_;a.media.plate=pk;if(pc&&(!a.media.ocr||a.media.ocr.key!==pk))a.media.ocr=null;saveMedia(a)}})}
// صور الأصل وملاحظاته الصوتية تأتي من تبويب الأصول (تُجلب عند اختيار الأصل)
function loadDetail(a,force){if(!a||!a.id||(!force&&(a.loaded||a.detailReq)))return;a.detailReq=true;
  HOST.loadDetail(a.id).then(dt=>{a.detailReq=false;if(__dead||!dt)return;
    if(a.selT){clearTimeout(a.selT);a.selT=null;flushSel(a)}
    const imgs=dt.images||[];a.keys=imgs.map(i=>i.key);a.photos=imgs.map(i=>i.src);a.names=imgs.map(i=>i.name||null);a.n=imgs.length;
    a.serverSel=new Set(imgs.filter(i=>i.report).map(i=>i.key));a.sel=new Set(imgs.map((i,k)=>i.report?k:-1).filter(k=>k>=0));
    const ix=k=>k?a.keys.indexOf(k):-1,sm=ix(dt.mainKey);a.cap=sm>=0?sm:0;const mm=ix(a.media.main);a.main=mm>=0?mm:a.cap;a.media.main=a.keys[a.main]||null;
    const pp=ix(a.media.plate);a.plate=pp;if(pp<0&&a.media.plate){a.media.plate=null;a.media.ocr=null}
    a.ocr=null;a.ocrFor=undefined;a.loaded=true;
    const list=dt.voice||[];if(list.length||(a.saved.clips||[]).length){
      const mkC=x=>{const ct=Object.assign({},x.clipTexts||{});(x.clips||[]).forEach(c=>{if(c.key)ct[c.key]=c.text||""});return list.map((v,i)=>({name:"مقطع "+(i+1),src:v.src,dur:0,text:ct[v.key]||"",key:v.key}))};
      const dirty=isDirty(a);a.saved.clips=mkC(a.saved);if(a.draft)a.draft.clips=dirty?mkC(a.draft):structuredClone(a.saved.clips);
      list.forEach(v=>{const au=new Audio();au.preload="metadata";au.onloadedmetadata=()=>{if(!isFinite(au.duration))return;const du=Math.max(1,Math.round(au.duration));
        [a.saved,a.draft].forEach(x=>x&&(x.clips||[]).forEach(q=>{if(q.key===v.key)q.dur=du}));if(A[cur]===a)updPlayer()};au.src=v.src})}
    if(A[cur]===a){stopAudio();clipIdx=0;pos=0;img=Math.min(img,Math.max(0,a.n-1));renderPhotos();renderData();if(!$("lb").hidden){lbI=Math.min(lbI,Math.max(0,a.n-1));if(a.n)lbRender();else closeLb()}}
    renderList()
  }).catch(err=>{a.detailReq=false;if(!__dead&&A[cur]===a)toast("تعذّر تحميل صور الأصل"+errMsg(err))})}
function initHostAsset(a,o){a.id=o.id;a.media=mediaOf(o);a.keys=[];a.photos=null;a.serverSel=new Set();a.loaded=false;a.sel=new Set([...Array(Math.min(o.n|0,o.sel|0)).keys()]);a.saved=fromHost(o);return a}
function addHostAsset(o){const a=initHostAsset(mk(o.name,o.n|0,null,-1,null,o.city),o);a.loaded=!(o.n>0);A.push(a);return a}
function restore(){const s=HOST.settings&&HOST.settings.v===1?HOST.settings:null;let L={};try{L=JSON.parse(localStorage.getItem(DK)||"{}")||{}}catch(e){}
  if(s){
__SETTINGS__
  }
  if(!TYPES.length)TYPES=[fromTemplate("general")];
  CF=colsOf(null);
  CITIES.splice(0,CITIES.length,...(HOST.folders||[]));
  A.splice(0,A.length,...HOST.assets.map(o=>{const a=initHostAsset(mk(o.name,o.n|0,null,-1,null,o.city),o);
    const dr=L.drafts&&L.drafts[o.id];if(dr&&typeof dr==="object"){a.draft=Object.assign(blank(),dr);if(!isDirty(a))a.draft=null}return a}));
__POST__
  cityF=L.cityF&&(L.cityF==="all"||CITIES.includes(L.cityF))?L.cityF:"all";
  const ci=A.findIndex(a=>a.id===L.cur);cur=ci>=0?ci:Math.max(0,A.findIndex(inScope));
  lastSet=JSON.stringify(setObj())}'''
NEW_PERSIST = NEW_PERSIST.replace("__SETTINGS__", SETTINGS_BLOCK).replace("__POST__", POST_BLOCK)
s = s.replace("\nfunction arm(", "\n" + NEW_PERSIST + "\nfunction arm(", 1)

# «غير محفوظ» لا يظهر لمجرد فتح الأصل: جدول المقارنات ينشئ ‎comps: []‎ و‎subj: {}‎ فارغين في المسودة
rep("const isDirty=a=>a.draft&&JSON.stringify(a.draft)!==JSON.stringify(a.saved);",
    'const dirtySig=x=>JSON.stringify(x,(k,v)=>(k==="comps"&&Array.isArray(v)&&!v.length)||(k==="subj"&&v&&typeof v==="object"&&!Array.isArray(v)&&!Object.keys(v).length)?undefined:v);\nconst isDirty=a=>!!a.draft&&dirtySig(a.draft)!==dirtySig(a.saved);')

# ---- 4. save / select ----------------------------------------------------------
rep('function save(){const a=A[cur];if(a.draft){a.saved=structuredClone(a.draft);a.draft=null}toast("تم حفظ بيانات "+a.name);renderList();renderData()}',
    'function save(){const a=A[cur];if(a.draft){const prev=a.saved;if(isDirty(a)){a.saved=structuredClone(a.draft);a.draft=null;pushSave(a,prev,a.saved)}else a.draft=null}toast("تم حفظ بيانات "+a.name);renderList();renderData()}')
rep("cur=i;img=0;renderList();renderPhotos();renderData();", "cur=i;img=0;renderList();renderPhotos();renderData();loadDetail(A[i]);")
# حالة «غير محفوظ» على زر الحفظ الثابت
rep('''$("footNote").innerHTML=isDirty(a)?''', '''BODY.classList.toggle("is-dirty",isDirty(a));$("footNote").innerHTML=isDirty(a)?''')

# ---- 5. photos from the Assets tab -------------------------------------------------
rep('''<div class="ph"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/></svg>صورة تجريبية</div>''',
    '''<div class="ph"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/></svg>جارٍ تحميل الصورة</div>''')
rep('<img src="${a.photos[i]}" alt="${esc(name(i))}">', '<img src="${a.photos[i]}" alt="${esc(name(i))}" loading="lazy" decoding="async">')
rep('<img src="${a.photos[i]}" alt="">', '<img src="${a.photos[i]}" alt="" loading="lazy" decoding="async">', count=2)
# حذف صورة: من الأصل نفسه في تبويب الأصول (إلى سلة المحذوفات)
rep("function delPhoto(i){const a=A[cur];if(i<0||i>=a.n)return;",
    'function delPhoto(i){const a=A[cur];if(i<0||i>=a.n)return;if(!a.loaded||!a.keys[i]){toast("الصور ما زالت قيد التحميل");return}'
    'const dk=a.keys[i];if(a.selT){clearTimeout(a.selT);a.selT=null;flushSel(a)}HOST.deleteImage(a.id,dk).then(()=>{a.serverSel.delete(dk)}).catch(err=>{toast("تعذّر حذف الصورة"+errMsg(err));loadDetail(a,true)});')
rep("[a.photos,a.names,a.pkeys].forEach(arr=>{if(arr&&arr.length>i)arr.splice(i,1)});", "[a.photos,a.names,a.pkeys,a.keys].forEach(arr=>{if(arr&&arr.length>i)arr.splice(i,1)});")
# رفع الصور: إلى الأصل نفسه عبر طابور الرفع في تبويب الأصول
cut("function addFiles(ai,files){", '$("upBtn").onclick=', r'''function addFiles(ai,files){const imgs=[...files].filter(f=>f.type.startsWith("image/"));if(!imgs.length){toast("الملفات المختارة ليست صورًا");return}
  const a=A[ai];if(!a||!a.id){toast("تعذّر تحديد الأصل");return}
  toast(`جارٍ رفع ${imgs.length} صورة إلى ${a.name}…`);a.uploading=(a.uploading||0)+imgs.length;if(ai===cur)renderPhotos();
  HOST.uploadImages(a.id,imgs).then(()=>{a.uploading=Math.max(0,a.uploading-imgs.length);if(__dead)return;toast(`تمت إضافة ${imgs.length} صورة إلى ${a.name}`);loadDetail(a,true)})
    .catch(err=>{a.uploading=Math.max(0,a.uploading-imgs.length);if(__dead)return;toast("تعذّر رفع الصور"+errMsg(err));if(A[cur]===a)renderPhotos()})}
''')
# العارض: بدون تعديل رابط الصفحة (#photo)
rep('\n  if(location.hash!=="#photo"){try{history.pushState(null,"","#photo")}catch(e){location.hash="photo"}}}', "}")
rep('function closeLb(){if(location.hash==="#photo")history.back();hideLb()}', "function closeLb(){hideLb()}")
# العارض في الطبقة العليا للمتصفح (فوق شريط النظام وأي عنصر ثابت)، والتنبيه ينتقل داخله ليبقى ظاهرًا أثناء العرض
rep('$("lb").hidden=false;document.querySelector(".app").hidden=true;', '$("lb").hidden=false;lbLayer(true);document.querySelector(".app").hidden=true;')
rep('function hideLb(){if($("lb").hidden)return;$("lb").hidden=true;', 'function hideLb(){if($("lb").hidden)return;lbLayer(false);$("lb").hidden=true;')
rep("function closeLb(){hideLb()}", '''function closeLb(){hideLb()}
const lbToastHome=$("toast").parentNode;
function lbLayer(on){const lb=$("lb"),t=$("toast");
  if(on){if(t.parentNode!==lb)lb.appendChild(t)}else if(t.parentNode!==lbToastHome)lbToastHome.appendChild(t);
  if(typeof lb.showPopover!=="function")return;
  try{const open=lb.matches(":popover-open");if(on&&!open)lb.showPopover();else if(!on&&open)lb.hidePopover()}catch(e){}}''')
rep("if(lastFocus&&document.contains(lastFocus))lastFocus.focus()","if(lastFocus&&lastFocus.isConnected)lastFocus.focus()")
rep('addEventListener("popstate",()=>{if(location.hash!=="#photo")hideLb()});\n', "")
rep('addEventListener("hashchange",()=>{if(location.hash!=="#photo")hideLb()});\n', "")

# أدوات الصور لا تعمل قبل وصول صور الأصل من تبويب الأصول (حتى لا يُستبدل التحديد بعد التحميل)
rep('function setCount(n){const a=A[cur];if(!a.n)return;', 'const photosBusy=()=>{const a=A[cur];if(a&&a.id&&!a.loaded&&a.n){toast("جارٍ تحميل صور الأصل…");return true}return false};\nfunction setCount(n){const a=A[cur];if(!a.n||photosBusy())return;')
rep('$("photos").addEventListener("click",e=>{', '$("photos").addEventListener("click",e=>{if(photosBusy())return;')
for _id in ("selMain", "selAll", "selNone"):
    rep(f'$("{_id}").onclick=()=>{{', f'$("{_id}").onclick=()=>{{if(photosBusy())return;')

# ---- 6. nameplate card + real text extraction --------------------------------------
cut("function renderPlate(){", "function goPlate(){", r'''function renderPlate(){const a=A[cur],b=$("plateSt");if(!b)return;const p=a.plate,ok=p>=0&&p<a.n;
  b.innerHTML=ok?`<span class="pl-ok">✓</span><button type="button" class="pl-n" id="plateGo" title="الانتقال إلى الصورة">${esc(name(p))}</button><button type="button" class="pl-x" id="plateClr" title="إلغاء التحديد" aria-label="إلغاء تحديد صورة اللوحة">×</button>`
   :!a.loaded&&a.media&&a.media.plate?`<span class="pl-no">جارٍ تحميل صورة اللوحة…</span>`
   :`<span class="pl-no">لم تُحدَّد صورة اللوحة. اختر «تعيين كلوحة» على الصورة المناسبة في لوحة الصور.</span>`;
  const w=$("plateImgW");if(w)w.innerHTML=ok&&a.photos&&a.photos[p]?`<button type="button" class="plate-img thumb-pl" id="plateImg" title="عرض صورة اللوحة بحجم كبير" aria-label="عرض صورة اللوحة بحجم كبير"><img src="${a.photos[p]}" alt="صورة لوحة البيانات" decoding="async"><span class="zm" aria-hidden="true"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M21 3l-7 7M9 21H3v-6M3 21l7-7"/></svg></span></button>`
   :`<button type="button" class="plate-img thumb-pl none" id="plateImg" title="اختر «تعيين كلوحة» على صورة لوحة البيانات في لوحة الصور" aria-label="لا توجد صورة لوحة بعد"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 9"/></svg></button>`;
  if(ok&&(a.ocr==null||a.ocrFor!==p||(a.ocr==="loading"&&!a.ocrReq)))runOcr();else if(!ok&&a.ocr!=null){a.ocr=null;renderOcr()}}
''')
rep('''$("plateSt").addEventListener("click",''', '''$("plateImgW").addEventListener("click",e=>{if(!e.target.closest("#plateImg"))return;const a=A[cur];if(a.plate>=0&&a.plate<a.n){openLb(a.plate);return}
  if(SR.querySelector(".cols").classList.contains("c-photos"))togglePanel("photos");toast("اختر «تعيين كلوحة» على صورة لوحة البيانات في لوحة الصور")});
$("plateSt").addEventListener("click",''')
cut("// AI text extraction (demo results)", '$("form").onsubmit', r'''// قراءة لوحة البيانات: تعمل فقط على الصورة المعيّنة «لوحة البيانات» (ويتحقق الخادم من ذلك)
const specLabel=k=>(typeOf(d()).cols.find(c=>c.id===k)||(CATALOG.find(c=>c[0]===k)||[,k]).slice(1).reduce((a,b)=>({label:b}),{label:k})).label;
function ocrRows(r){const L=(r.fields||[]).filter(f=>f&&f.key&&String(f.value||"").trim()).map(f=>[String(f.value),f.key]);L.extra=Array.isArray(r.extra)?r.extra:[];L.text=r.text||"";L.engine=r.engine;L.notPlate=r.isNameplate===false;return L}
function renderOcr(){const a=A[cur],box=$("ocr");box.hidden=!a.ocr;if(!a.ocr)return;
  const re='<button type="button" class="mini" data-ocr="retry" title="قراءة صورة اللوحة مرة أخرى">↻ إعادة القراءة</button>';
  if(a.ocr==="loading"){box.innerHTML='<div class="ocr-h"><span class="ocr-ld"><i aria-hidden="true"></i>جارٍ قراءة بيانات اللوحة…</span></div><p class="ocr-n">تُقرأ الصورة المعيّنة كلوحة بيانات فقط.</p>';return}
  if(a.ocr==="off"){box.innerHTML='<div class="ocr-h"><span>جارٍ تجهيز صورة اللوحة…</span></div>';return}
  if(a.ocr.err!=null){box.innerHTML=`<div class="ocr-h"><span>تعذّرت قراءة اللوحة</span>${re}</div><p class="ocr-n">${esc(a.ocr.err||"حاول مرة أخرى بعد قليل.")}</p>`;return}
  const x=d(),L=a.ocr,srcL=L.engine==="ai"?"قُرئت بالذكاء الاصطناعي":"قُرئت آليًا (OCR)";
  const extra=L.extra.length?`<details class="ocr-x"><summary>بيانات أخرى في اللوحة (${L.extra.length})</summary>${L.extra.map(e=>`<div class="ocr-r"><span class="v">${esc(String(e.value||""))}</span><span class="k">${esc(String(e.label||""))}</span></div>`).join("")}</details>`:"";
  const txt=L.text?`<details class="ocr-x"><summary>النص الكامل المقروء</summary><pre class="ocr-t" dir="auto">${esc(L.text)}</pre></details>`:"";
  if(L.notPlate){box.innerHTML=`<div class="ocr-h"><span>الصورة المحددة لا تبدو لوحة بيانات</span>${re}</div><p class="ocr-n">تأكد أن «تعيين كلوحة» على صورة لوحة البيانات نفسها.</p>${txt}`;return}
  if(!L.length){box.innerHTML=`<div class="ocr-h"><span>لم تُقرأ بيانات من صورة اللوحة</span>${re}</div>${extra}${txt}`;return}
  box.innerHTML=`<div class="ocr-h"><span>البيانات المقروءة من اللوحة</span><button type="button" class="mini" data-ocr="all">تطبيق الكل</button></div>`+
   L.map((o,i)=>{const done=(x.specs[o[1]]||"")===o[0];return `<div class="ocr-r"><span class="v">${esc(o[0])}</span><span class="k">← ${esc(specLabel(o[1]))}</span><button type="button" class="ap ${done?"done":""}" data-ocr="${i}" ${done?"disabled":""}>${done?"✓ مطبّق":"تطبيق"}</button></div>`}).join("")+
   extra+txt+`<div class="ocr-f"><p class="ocr-n">${srcL} · راجعها قبل التطبيق.</p>${re}</div>`}
function runOcr(force){const a=A[cur],me=a;a.ocrFor=a.plate;const key=a.loaded&&a.plate>=0?a.keys[a.plate]:null;
  if(!key){a.ocr="off";renderOcr();return}
  const c=a.media.ocr;if(!force&&c&&c.key===key){a.ocr=ocrRows(c);renderOcr();return}
  a.ocr="loading";renderOcr();if(a.ocrReq||a.mediaPending||a.media.plate!==key)return;
  a.ocrReq=true;HOST.readPlate(a.id,key).then(r=>{me.ocrReq=false;if(__dead)return;me.media.ocr=Object.assign({},r,{key});saveMedia(me);
    if(me.plate>=0&&me.keys[me.plate]===key){me.ocr=ocrRows(me.media.ocr);me.ocrFor=me.plate}if(A[cur]===me)renderOcr()})
   .catch(err=>{me.ocrReq=false;if(__dead)return;if(me.plate>=0&&me.keys[me.plate]===key)me.ocr={err:String(err&&err.message||"")};if(A[cur]===me)renderOcr()})}
$("ocr").onclick=e=>{const b=e.target.closest("[data-ocr]");if(!b)return;const a=A[cur],v=b.dataset.ocr;
  if(v==="close"){a.ocr=null;renderOcr();return}
  if(v==="retry"){runOcr(true);return}
  if(!Array.isArray(a.ocr))return;const x=d(),T=typeOf(x);let cols=false;
  (v==="all"?a.ocr:[a.ocr[+v]]).forEach(o=>{if(!o||/^\s*\[[^\]]*\]\s*$/.test(String(o[0])))return;x.specs[o[1]]=o[1]==="year"?yClean(o[0]):o[0];
    const c=T.cols.find(q=>q.id===o[1]);if(!c){T.cols.push(mkCol(o[1]));cols=true}else if(c.hidden){c.hidden=false;cols=true}});
  if(cols){persist();$("specs").dataset.sig="";renderMC(true)}touch()};
''')

# ---- 7. assets / folders through the Assets tab APIs -----------------------------------
cut('$("asSave").onclick=', '$("asName").onkeydown=', r'''$("asSave").onclick=()=>{const a=A[cur],v=$("asName").value.trim();if(!v){$("asName").focus();return}const f=$("asFolder").value,moved=f!==a.city,renamed=v!==a.name;
  if(!moved&&!renamed){toggleAs(false);return}const old={name:a.name,city:a.city};
  a.name=v;a.city=f;toggleAs(false);if(moved&&cityF!=="all")cityF=f;renderList();renderPhotos();renderData();toast(moved?`تم نقل ${v} إلى ${f}`:"تم تحديث اسم الأصل");
  HOST.updateAsset(a.id,{name:renamed?v:undefined,folder:moved?f:undefined}).catch(err=>{a.name=old.name;a.city=old.city;renderList();if(A[cur]===a){renderPhotos();renderData()}toast("تعذّر تحديث الأصل"+errMsg(err))})};
''')
cut('$("asDel").onclick=', 'document.addEventListener("click",e=>{if(!$("asPop").hidden', r'''$("asDel").onclick=e=>arm(e.currentTarget,()=>{if(A.length<2){toast("لا يمكن حذف آخر أصل في المشروع");return}
  const a=A[cur],nm=a.name;if(rec)rec.stop();stopAudio();toggleAs(false);
  HOST.deleteAsset(a.id).then(()=>{const at=A.indexOf(a);if(at<0)return;const was=A[cur]===a;A.splice(at,1);
    if(!was){if(at<cur)cur--;renderList();return}cur=Math.min(at,A.length-1);let n=A.findIndex((b,i)=>i>=at&&inScope(b));if(n<0)n=A.findIndex(inScope);if(n<0)n=cur;select(n);toast("نُقل "+nm+" إلى سلة المحذوفات")})
   .catch(err=>toast("تعذّر حذف الأصل"+errMsg(err)))});
''')
cut('$("mkForm").onsubmit=', 'document.addEventListener("click",e=>{if(!$("mkPop").hidden', r'''$("mkForm").onsubmit=e=>{e.preventDefault();const v=$("mkName").value.trim();if(!v)return;const sb=$("mkForm").querySelector('[type="submit"]');if(sb.disabled)return;sb.disabled=true;const done=()=>{sb.disabled=false};
  if(mkMode==="folder"){if(CITIES.includes(v)){toast("يوجد مجلد بهذا الاسم");done();return}
    HOST.createFolder(v).then(()=>{done();CITIES.push(v);cityF=v;renderList();toast("تم إنشاء مجلد "+v+". أضف أول أصل فيه");openMk("asset",v)}).catch(err=>{done();toast("تعذّر إنشاء المجلد"+errMsg(err))});return}
  const f=$("mkFolder").value;
  HOST.createAsset(v,f).then(o=>{done();addHostAsset(o);if(cityF!=="all"&&cityF!==f)cityF=f;toggleMk(false);select(A.length-1);toast("تم إنشاء الأصل "+v+". أضف صوره")}).catch(err=>{done();toast("تعذّر إنشاء الأصل"+errMsg(err))})};
''')
cut("  rd.onload=()=>{let rows=", "  rd.readAsText(f)};", r'''  rd.onload=async()=>{let rows=String(rd.result).replace(/^﻿/,"").split(/\r?\n/).map(l=>l.split(/[,;\t]/).map(s=>s.trim().replace(/^"|"$/g,""))).filter(r=>r[0]&&r[1]);
    if(rows.length&&/مجلد|folder/i.test(rows[0][0]))rows.shift();
    if(!rows.length){toast("لم نجد صفوفًا. العمود الأول: المجلد، والثاني: الأصل");return}
    toast(`جارٍ إنشاء ${rows.length} أصل…`);const nf=new Set();let made=0,fail=0;
    for(const [fo,as] of rows){if(__dead)return;try{if(!CITIES.includes(fo)){await HOST.createFolder(fo);CITIES.push(fo);nf.add(fo)}addHostAsset(await HOST.createAsset(as,fo));made++}catch(err){fail++}}
    renderList();toast(`تم إنشاء ${made} أصل و${nf.size} مجلد جديد`+(fail?` · تعذّر ${fail}`:""))};
''')
# المجلدات: إعادة التسمية والحذف في تبويب الأصول نفسه
rep('const old=fe.dataset.fe,li=fe.closest("li"),empty=!A.some(a=>a.city===old);',
    'const old=fe.dataset.fe,li=fe.closest("li"),empty=!A.some(a=>a.city===old||a.city.startsWith(old+" / "))&&!CITIES.some(c=>c.startsWith(old+" / "));')
rep('''CITIES[CITIES.indexOf(old)]=v;A.forEach(a=>{if(a.city===old)a.city=v});if(cityF===old)cityF=v;renderList();renderPhotos();renderFolds();if(!$("pVal").hidden)renderVal();toast("تمت إعادة تسمية المجلد إلى "+v)};''',
    '''HOST.renameFolder(old,v).then(np=>{const sw=c=>c===old?np:c.startsWith(old+" / ")?np+c.slice(old.length):c;CITIES.splice(0,CITIES.length,...CITIES.map(sw));A.forEach(a=>{a.city=sw(a.city)});cityF=cityF==="all"?"all":sw(cityF);
      renderList();renderPhotos();renderFolds();if(!$("pVal").hidden)renderVal();toast("تمت إعادة تسمية المجلد إلى "+np)}).catch(err=>{renderFolds();toast("تعذّرت إعادة تسمية المجلد"+errMsg(err))})};''')
rep('''if(rm)rm.onclick=ev=>{ev.stopPropagation();CITIES.splice(CITIES.indexOf(old),1);if(cityF===old)cityF="all";renderList();renderFolds();toast("تم حذف المجلد "+old)};''',
    '''if(rm)rm.onclick=ev=>{ev.stopPropagation();HOST.deleteFolder(old).then(()=>{const i=CITIES.indexOf(old);if(i>=0)CITIES.splice(i,1);if(cityF===old)cityF="all";renderList();renderFolds();toast("نُقل المجلد "+old+" إلى سلة المحذوفات")}).catch(err=>toast("تعذّر حذف المجلد"+errMsg(err)))};''')

# ---- عرض الأقسام الثلاثة: نِسب من عرض الحاوية بدل بكسلات ثابتة ----
# في المصدر تُحفظ العروض بالبكسل، ويُقصّها حدث resize ‏(L.w1/L.w2) دون حفظ: فبعد تكبير المتصفح ثم الرجوع لـ100% يتغيّر
# التوزيع، وبعد إعادة التحميل يعود العرض المحفوظ القديم. هنا: النسبة هي المحفوظة، والقصّ عند العرض فقط (لا يغيّر المحفوظ).
cut('// Resizable dividers\n(function(){const C=document.querySelector(".cols"),K="assetReview.layout";', "\n// Resizable dividers between the audit sub-panels", r"""// Resizable dividers — widths are fractions of the columns area (stable across zoom / window / sidebar changes)
(function(){const C=document.querySelector(".cols"),K="assetReview.layout2";let L={};try{L=JSON.parse(localStorage.getItem(K)||"{}")||{}}catch(e){}
  // العروض القديمة بالبكسل لا تُنقل (التوزيع الافتراضي الجديد 20% | 20% | 60%)، ونسبة الارتفاع تُنقل كما هي
  try{const o=JSON.parse(localStorage.getItem("assetReview.layout")||"null");if(o){if(o.h1&&!L.h1)L.h1=o.h1;localStorage.removeItem("assetReview.layout");localStorage.setItem(K,JSON.stringify(L))}}catch(e){}
  ["w1","w2"].forEach(k=>{if(!(L[k]>0&&L[k]<1))delete L[k]});
  const nav=C.querySelector("nav.col"),dat=C.querySelector(".data-col"),pho=C.querySelector(".photos-col");
  const M1=140,M2=190,MD=380;// أقل عرض: الأصول | الصور | المعاينة والتقييم
  const avail=()=>{const g=[$("g1"),$("g2")].reduce((t,x)=>t+(x?x.offsetWidth:0),0);return C.clientWidth-g};
  const fit=(v,a,b)=>Math.max(a,Math.min(v,Math.max(a,b)));
  const px=()=>{const w=avail();if(w<300)return null;const e1=L.w1?fit(L.w1*w,M1,w-MD-M2):null;
    const e2=L.w2?fit(L.w2*w,M2,w-MD-(e1!=null?e1:nav.offsetWidth)):null;return {w,e1,e2}};
  const apply=()=>{const r=px();[["w1","e1"],["w2","e2"]].forEach(([k,e])=>{if(r&&r[e]!=null)C.style.setProperty("--"+k,Math.round(r[e])+"px");else C.style.removeProperty("--"+k)});
    if(L.h1)C.style.setProperty("--h1",(L.h1*100)+"%");else C.style.removeProperty("--h1")};
  const keep=()=>{try{localStorage.setItem(K,JSON.stringify(L))}catch(e){}};
  const set=(k,v)=>{if(k==="h1"){L.h1=Math.max(.15,Math.min(.85,v))}else{const w=avail();if(w<300)return;
      const lim=k==="w1"?[M1,w-MD-M2]:[M2,w-MD-(L.w1?fit(L.w1*w,M1,w-MD-M2):nav.offsetWidth)];L[k]=Math.round(fit(v,lim[0],lim[1])/w*1e4)/1e4}apply()};
  function drag(id,fn){const g=$(id);g.addEventListener("pointerdown",e=>{e.preventDefault();g.setPointerCapture(e.pointerId);g.classList.add("on");document.body.classList.add("resizing",g.classList.contains("v")?"v":"h");
      const mv=ev=>fn(ev),up=()=>{g.classList.remove("on");document.body.classList.remove("resizing","v","h");g.removeEventListener("pointermove",mv);g.removeEventListener("pointerup",up);g.removeEventListener("pointercancel",up);keep()};
      g.addEventListener("pointermove",mv);g.addEventListener("pointerup",up);g.addEventListener("pointercancel",up)});
    g.addEventListener("dblclick",()=>{const k={g1:"w1",g2:"w2",g3:"h1"}[id];delete L[k];apply();keep()})}
  drag("g1",e=>set("w1",nav.getBoundingClientRect().right-e.clientX-6));
  drag("g2",e=>set("w2",pho.getBoundingClientRect().right-e.clientX-6));
  drag("g3",e=>{const r=C.getBoundingClientRect();set("h1",(e.clientY-r.top-6)/(r.height-12))});
  [["g1","w1",()=>nav.offsetWidth],["g2","w2",()=>pho.offsetWidth]].forEach(([id,k,cur])=>$(id).addEventListener("keydown",e=>{const d=e.key==="ArrowLeft"?16:e.key==="ArrowRight"?-16:0;if(!d)return;e.preventDefault();e.stopPropagation();set(k,cur()+d);keep()}));
  $("g3").addEventListener("keydown",e=>{const d=e.key==="ArrowDown"?.04:e.key==="ArrowUp"?-.04:0;if(!d)return;e.preventDefault();e.stopPropagation();const r=C.getBoundingClientRect();set("h1",(L.h1||(dat.offsetHeight/(r.height-12)))+d);keep()});
  window.layoutSet=o=>{Object.entries(o).forEach(([k,v])=>set(k,v));keep()};
  // أي تغيّر في عرض الحاوية (نافذة، تكبير المتصفح، طيّ الشريط الجانبي، تمديد الصفحة) يعيد حساب البكسلات من النسب المحفوظة
  if(typeof ResizeObserver==="function"){const ro=new ResizeObserver(()=>apply());ro.observe(C);__offs.push(()=>ro.disconnect())}
  addEventListener("resize",apply);
  apply()})();""")

# ---- 8. removed features ----------------------------------------------------------
# «تنزيل الصور»: الزر وقائمته ومعالجاتها
cut("// Photos download: ZIP", '$("expPop").addEventListener("click"')
rep('localStorage.removeItem(LS)}catch(err){}DB.clear().then(()=>location.reload())', 'localStorage.removeItem(DK)}catch(err){}DB.clear().then(()=>HOST.reload())')
# «ضبط العرض»: يحفظ ثم يعيد تركيب الصفحة بدل إعادة تحميل المتصفح
cut('$("layoutReset").onclick=', "\n// Collapse / focus panels", '''$("layoutReset").onclick=()=>{try{flushPersist();writeLocal();
  ["assetReview.layout","assetReview.layout2","assetReview.sublayout","assetReview.colw"].forEach(k=>localStorage.removeItem(k));
  const t=JSON.parse(localStorage.getItem("assetReview.specTable")||"{}");t.z=1;localStorage.setItem("assetReview.specTable",JSON.stringify(t))}catch(e){}
  noPersist=true;HOST.reload()};''')

# ---- «معامل التصفية» و«إزالة الكسر العشري» داخل جدول المواصفات (المكان الأصلي) ----
# في المصدر ظهرا مع جدول «رأي القيمة» منفصلًا أسفل جدول المقارنات؛ أعيدا إلى الجدول الأساسي:
# خانتا الاختيار في أدوات الجدول، وعمود «التصفية %» قبل «رأي قيمة الوحدة» (معالجات spUseF/spRnd/spF موجودة في المصدر).
rep('<th class="spx spOpH spR" title="رأي القيمة بعد التسويات والتصفية · بحسب خيار إزالة الكسر العشري">',
    '<th class="spx spF" title="نسبة التصفية تُخصم من رأي قيمة الوحدة"><div class="th-in"><span class="tl">التصفية %</span></div></th><th class="spx spOpH spR" title="رأي القيمة بعد التسويات والتصفية · بحسب خيار إزالة الكسر العشري">')
rep('<td class="spx spOp spR fin"><b id="spOpR">—</b></td>',
    '<td class="spx spF"><span class="kc"><input id="spF" inputmode="decimal" dir="ltr" placeholder="0" aria-label="التصفية %"><i>%</i></span></td><td class="spx spOp spR fin"><b id="spOpR">—</b></td>')
rep('wireCols(tb,"sp",keys.map(c=>c.id).concat(["_opr","_tot"]))', 'wireCols(tb,"sp",keys.map(c=>c.id).concat(["_f","_opr","_tot"]))')
cut('function renderMOp(x){', '(function(){const box=$("mOpBox");',
    'function renderMOp(x){const g=$("spOptGrp");if(g)g.hidden=vTab!=="market";const box=$("mOpBox");if(box){box.hidden=true;box.innerHTML=""}}\n')

# ---- كل عناوين الأعمدة قابلة للتعديل (المواصفات + المقارنات؛ عناوين التكلفة قابلة للتعديل في المصدر) ----
# العناوين الثابتة تُحفظ في ‎HL‎ ضمن إعدادات التقييم للمشروع؛ الحقل الفارغ يعيد الاسم الأصلي.
rep('const setObj=()=>({v:1,T2:1,TV:2,CCV:5,CCOLS,CONDS,TYPES,MCO,CATS});',
    'let HL={};const hlv=(k,d)=>{const v=HL[k];return typeof v==="string"&&v.trim()?v:d};\n'
    'const hlIn=(k,d)=>{const v=hlv(k,d);return `<input class="sph hl-in" data-hlk="${esc(k)}" data-hld="${esc(d)}" value="${esc(v)}" size="${Math.max(2,v.length+1)}" aria-label="عنوان العمود: ${esc(d)}" title="انقر لتعديل العنوان · امسحه للرجوع إلى «${esc(d)}»">`};\n'
    'const setObj=()=>({v:1,T2:1,TV:2,CCV:5,CCOLS,CONDS,TYPES,MCO,CATS,HL});')
rep('  if(s){\n  if(Array.isArray(s.CONDS)&&s.CONDS.length)',
    '  if(s){\n  if(s.HL&&typeof s.HL==="object"&&!Array.isArray(s.HL))HL=Object.fromEntries(Object.entries(s.HL).filter(([k,v])=>typeof v==="string"&&v.trim()));\n  if(Array.isArray(s.CONDS)&&s.CONDS.length)')
# المواصفات: الأعمدة الأساسية مثل المضافة — عنوانها حقل قابل للتعديل
rep('${c.base?`<span class="tl">${esc(c.label)}</span>`:`<input class="sph" data-sh="${esc(c.id)}" value="${esc(c.label)}" size="${Math.max(4,c.label.length+1)}" aria-label="عنوان المواصفة">`}',
    '<input class="sph" data-sh="${esc(c.id)}" value="${esc(c.label)}" size="${Math.max(4,c.label.length+1)}" aria-label="عنوان المواصفة">')
rep('if(c&&!e.target.value.trim()){c.label="مواصفة";e.target.value=c.label}',
    'if(c&&!e.target.value.trim()){c.label=c.base?(e.target.defaultValue.trim()||"مواصفة"):"مواصفة";e.target.value=c.label;e.target.size=Math.max(4,c.label.length+1);$("specs").dataset.sig=specSig()}')
rep('<div class="th-in"><span class="tl">التصفية %</span></div>', '<div class="th-in">${hlIn("sp:f","التصفية %")}</div>')
rep('<div class="th-in"><span class="tl">رأي قيمة الوحدة</span></div>', '<div class="th-in">${hlIn("sp:opr","رأي قيمة الوحدة")}</div>')
rep('<div class="th-in"><span class="tl">رأي القيمة النهائية</span></div>', '<div class="th-in">${hlIn("sp:tot","رأي القيمة النهائية")}</div>')
# جدول المقارنات: الأعمدة الثابتة
rep("""<th>#</th><th style="min-width:52px" title="المقارن المعتمد لرأي القيمة">معتمد</th>${MCO.hd?"":'<th style="min-width:150px">الوصف</th>'}${MCO.hp?"":'<th style="min-width:110px" title="السعر المعروض من البائع">السعر المطلوب</th>'}${MCO.hb?"":'<th style="min-width:110px" title="آخر سوم (عرض شراء). إذا وُجد يُعتمد تلقائيًا">السوم</th>'}${fh}<th style="min-width:86px">مجموع المعاملات</th><th style="min-width:112px">القيمة بعد التسويات</th>${MCO.hs?"":'<th style="min-width:110px">المصدر</th>'}${MCO.hu?"":'<th style="min-width:160px">رابط المصدر</th>'}""",
    """<th data-mk="n">${hlIn("mc:n","#")}</th><th data-mk="adopt" style="min-width:52px" title="المقارن المعتمد لرأي القيمة">${hlIn("mc:adopt","معتمد")}</th>${MCO.hd?"":`<th data-mk="desc" style="min-width:150px">${hlIn("mc:desc","الوصف")}</th>`}${MCO.hp?"":`<th data-mk="price" style="min-width:110px" title="السعر المعروض من البائع">${hlIn("mc:price","السعر المطلوب")}</th>`}${MCO.hb?"":`<th data-mk="bid" style="min-width:110px" title="آخر سوم (عرض شراء). إذا وُجد يُعتمد تلقائيًا">${hlIn("mc:bid","السوم")}</th>`}${fh}<th data-mk="sum" style="min-width:86px">${hlIn("mc:sum","مجموع المعاملات")}</th><th data-mk="after" style="min-width:112px">${hlIn("mc:after","القيمة بعد التسويات")}</th>${MCO.hs?"":`<th data-mk="src" style="min-width:110px">${hlIn("mc:src","المصدر")}</th>`}${MCO.hu?"":`<th data-mk="url" style="min-width:160px">${hlIn("mc:url","رابط المصدر")}</th>`}""")
rep('<span class="kh">%</span>', '<span class="kh">${hlIn("mc:k:"+f.id,"%")}</span>')
# صف «المتوسط» يحدد أعمدته بمفتاح ثابت لا بنص العنوان (العنوان صار قابلًا للتعديل)
rep('const ix=t=>ths.findIndex(th=>th.textContent.trim()===t)',
    'const MK={"السعر المطلوب":"price","السوم":"bid","مجموع المعاملات":"sum","القيمة بعد التسويات":"after"},ix=t=>ths.findIndex(th=>th.dataset.mk===MK[t])')
# Excel: العنوان المعدّل يظهر في الملف، وبدون تعديل يبقى الملف كما في المصدر
rep('["التصفية %",9,6],["رأي قيمة الوحدة",15,3],["رأي القيمة النهائية",16,3]',
    '[hlv("sp:f","التصفية %"),9,6],[hlv("sp:opr","رأي قيمة الوحدة"),15,3],[hlv("sp:tot","رأي القيمة النهائية"),16,3]')
rep('const cc=[["#",5,6],["معتمد",8,2],["الوصف",26,2],["السعر المطلوب",14,3],["السوم",14,3],',
    'const cc=[[hlv("mc:n","#"),5,6],[hlv("mc:adopt","معتمد"),8,2],[hlv("mc:desc","الوصف"),26,2],[hlv("mc:price","السعر المطلوب"),14,3],[hlv("mc:bid","السوم"),14,3],')
rep('["مجموع المعاملات %",12,6],["القيمة بعد التسويات",16,3],["المصدر",16,2],["الرابط",30,2]]',
    '[HL["mc:sum"]?hlv("mc:sum","")+" %":"مجموع المعاملات %",12,6],[hlv("mc:after","القيمة بعد التسويات"),16,3],[hlv("mc:src","المصدر"),16,2],[hlv("mc:url","الرابط"),30,2]]')
rep('function renderMOp(x){const g=$("spOptGrp")', r"""// تعديل العناوين الثابتة: يُلتقط قبل معالجات الجداول حتى لا يُعامل كإدخال بيانات
{const isHL=t=>t&&t.dataset&&t.dataset.hlk!==undefined,fit=t=>{t.size=Math.max(2,t.value.length+1)};
 on(SR,"input",e=>{const t=e.target;if(!isHL(t))return;e.stopImmediatePropagation();const v=t.value.trim();if(v&&v!==t.dataset.hld)HL[t.dataset.hlk]=t.value;else delete HL[t.dataset.hlk];fit(t);persist()},true);
 on(SR,"change",e=>{const t=e.target;if(!isHL(t))return;e.stopImmediatePropagation();const v=t.value.trim();if(!v||v===t.dataset.hld){delete HL[t.dataset.hlk];t.value=t.dataset.hld}else{HL[t.dataset.hlk]=v;t.value=v}fit(t);persist()},true);
 on(SR,"keydown",e=>{const t=e.target;if(isHL(t)&&e.key==="Enter"){e.preventDefault();t.blur()}},true)}
function renderMOp(x){const g=$("spOptGrp")""")

# ---- جدول الأصل الأساسي: كل أعمدته تستجيب للإخفاء والإظهار ----
# «الحالة» كانت مستبعدة من جدول الأصل (تظهر في المقارنات فقط) رغم وجود خليتها ومعالجها في المصدر.
rep('keys=specColsOf(x).filter(c=>c.kind!=="cond"),sig=specSig();', 'keys=specColsOf(x),sig=specSig();')
# عمودا رأي القيمة: زر إخفاء في العنوان، وخيار في قائمة أعمدة الجدول، وشريحة لإظهارهما — ويُحفظ ذلك في إعدادات المشروع
rep('const setObj=()=>({v:1,T2:1,TV:2,CCV:5,CCOLS,CONDS,TYPES,MCO,CATS,HL});',
    'let XH={};const XCOL=[["opr","رأي قيمة الوحدة"],["tot","رأي القيمة النهائية"]];\n'
    'const applyXH=()=>{const b=$("specs");if(b)XCOL.forEach(([k])=>b.classList.toggle("xh-"+k,!!XH[k]))};\n'
    'const xEye=k=>`<span class="thbs"><button type="button" class="thb" data-xhide="${k}" title="إخفاء العمود" aria-label="إخفاء العمود"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A9.9 9.9 0 0112 6c6.5 0 10 6 10 6a17 17 0 01-3.1 3.9M6.6 6.6C3.8 8.3 2 12 2 12s3.5 6 10 6c1.7 0 3.2-.4 4.5-1"/></svg></button></span>`;\n'
    'const setObj=()=>({v:1,T2:1,TV:2,CCV:5,CCOLS,CONDS,TYPES,MCO,CATS,HL,XH});')
rep('  if(s){\n  if(s.HL&&', '  if(s){\n  if(s.XH&&typeof s.XH==="object")XCOL.forEach(([k])=>{if(s.XH[k])XH[k]=true});\n  if(s.HL&&')
rep('<div class="th-in">${hlIn("sp:opr","رأي قيمة الوحدة")}</div>', '<div class="th-in">${hlIn("sp:opr","رأي قيمة الوحدة")}${xEye("opr")}</div>')
rep('<div class="th-in">${hlIn("sp:tot","رأي القيمة النهائية")}</div>', '<div class="th-in">${hlIn("sp:tot","رأي القيمة النهائية")}${xEye("tot")}</div>')
i=s.index('$("spCols").innerHTML=T.cols.map(');j=s.index('.join("");',i)
s=s[:j]+'.join("")+XCOL.map(([k,l])=>`<div class="spc"><label><input type="checkbox" data-vx="${k}" ${XH[k]?"":"checked"}><span>${esc(hlv("sp:"+k,l))}</span></label><em class="bt">رأي القيمة</em></div>`).join("");'+s[j+len('.join("");'):]
rep('  if(!$("catPop").hidden)renderCatPop()}',
    '  {const xs=XCOL.filter(([k])=>XH[k]);if(xs.length)$("spBar").insertAdjacentHTML("beforeend",`<span class="spb-g"><span class="spb-l">مخفية:</span>${xs.map(([k,l])=>`<button type="button" class="chip" data-xshow="${k}" title="إظهار العمود">${esc(hlv("sp:"+k,l))} <b>+</b></button>`).join("")}</span>`)}\n'
    '  applyXH();if(!$("catPop").hidden)renderCatPop()}')
rep('function renderMOp(x){const g=$("spOptGrp")', r"""{const setX=(k,h)=>{if(h)XH[k]=true;else delete XH[k];applyXH();persist();renderSpBar(d());if(!$("spPop").hidden)renderSpOpts()};
 on(SR,"click",e=>{const b=e.target.closest&&e.target.closest("[data-xhide],[data-xshow]");if(!b)return;e.stopPropagation();if(b.dataset.xhide)setX(b.dataset.xhide,true);else setX(b.dataset.xshow,false)},true);
 on(SR,"change",e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.vx)return;e.stopImmediatePropagation();setX(t.dataset.vx,!t.checked)},true)}
function renderMOp(x){const g=$("spOptGrp")""")

# ---- «إعدادات التقييم»: حفظ قوائم وجداول المشروع كإعدادات المستخدم الافتراضية، أو تطبيقها على المشروع ----
TPL_JS = r'''
// ---- «إعدادات التقييم»: إعدادات المستخدم الافتراضية (القوائم والجداول والأعمدة وشكلها، بدون قيم الأصول) ----
{const btn=$("tplBtn"),pop=$("tplPop");
 const close=()=>{pop.hidden=true;btn.setAttribute("aria-expanded",false)};
 const look=()=>({spt:{z:SPT.z,two:!!SPT.two},mcz:MCZ,csz:CZ,fits:Object.assign({},FITS),colw:structuredClone(COLW)});
 const when=iso=>{try{return new Intl.DateTimeFormat("ar",{dateStyle:"medium",timeStyle:"short"}).format(new Date(iso))}catch(e){return ""}};
 const upd=()=>{const t=HOST.template,n=$("tplApplyN"),ab=pop.querySelector('[data-tp="apply"]');
   if(n)n.textContent=t?("محفوظة"+(t.updatedAt?" · "+when(t.updatedAt):"")+(t.source?" · من: "+t.source:"")+" — تستبدل قوائم وأعمدة هذا المشروع"):"لا توجد إعدادات محفوظة بعد";if(ab)ab.disabled=!t};
 btn.onclick=()=>{const o=pop.hidden;pop.hidden=!o;btn.setAttribute("aria-expanded",o);if(o)upd()};
 document.addEventListener("click",e=>{if(!pop.hidden&&!e.composedPath().some(n=>n.classList&&n.classList.contains("tplm")))close()});
 pop.addEventListener("click",e=>{const b=e.target.closest("[data-tp]");if(!b||b.disabled)return;e.stopPropagation();const k=b.dataset.tp;
   if(k==="open"){close();HOST.openSettings();return}
   if(k==="save"){arm(b,()=>{close();HOST.saveTemplate(Object.assign(setObj(),{UI:look()})).then(()=>{if(__dead)return;upd();toast("حُفظت قوائم وجداول هذا المشروع كإعداداتك الافتراضية")}).catch(err=>{if(!__dead)toast("تعذّر حفظ الإعدادات الافتراضية"+errMsg(err))})});return}
   if(k==="apply"){if(!HOST.template){toast("لا توجد إعدادات افتراضية محفوظة بعد");return}
     arm(b,()=>{close();flushPersist();writeLocal();
       // لا تُكتب إعدادات المشروع الحالية فوق المطبَّقة عند إعادة التركيب
       clearTimeout(setT);lastSet=JSON.stringify(setObj());noPersist=true;
       HOST.applyTemplate().catch(err=>{noPersist=false;if(!__dead)toast("تعذّر تطبيق الإعدادات"+errMsg(err))})})}});
}
'''
rep("// ---- الشريط الثابت: تمديد الصفحة + حفظ + حفظ والتالي ----", TPL_JS.strip("\n") + "\n// ---- الشريط الثابت: تمديد الصفحة + حفظ + حفظ والتالي ----")

# «صورة للتقرير»: بيانات الأصول وحساباتها لصورة «حسابات القيمة» في التقرير النهائي (report_image_patch.py)
from report_image_patch import patch_engine as _rpt_engine
s = _rpt_engine(s)

# تحويل الملاحظات الصوتية إلى نص + قراءة اللوحة فور تعيينها (voice_plate_patch.py)
from voice_plate_patch import patch_engine as _voice_plate_engine
s = _voice_plate_engine(s)

# التراجع عن تطبيق بيانات اللوحة: «↶ تراجع» لكل قيمة و«↶ تراجع عن الكل» (ocr_undo_patch.py)
from ocr_undo_patch import patch_engine as _ocr_undo_engine
s = _ocr_undo_engine(s)

# «تصدير بيانات الأصول فقط»: ورقة لكل فئة بلا أعمدة التقييم (export_data_patch.py)
from export_data_patch import patch_engine as _export_data_engine
s = _export_data_engine(s)

# «تصدير الأصول مع القيمة النهائية»: نفس بيانات الأصول + التصفية % ورأي القيمة (export_value_patch.py)
from export_value_patch import patch_engine as _export_value_engine
s = _export_value_engine(s)

# أسلوب التقييم الإجباري لكل أصل + أعمدة تكلفة موحّدة + «تصدير الأصول وأسلوب التقييم» (method_patch.py)
from method_patch import patch_engine as _method_engine
s = _method_engine(s)

# «+ مقارن» يبدأ بقيم الأصل في الأعمدة المشتركة مع جدول المقارنات (comp_seed_patch.py)
from comp_seed_patch import patch_engine as _comp_seed_engine
s = _comp_seed_engine(s)

# «تصدير الأصول مع الأسلوب (عدة أوراق)»: المقارنات في ورقة لكل فئة (method_sheets_patch.py)
from method_sheets_patch import patch_engine as _method_sheets_engine
s = _method_sheets_engine(s)

# اسم ملف «تصدير إكسل» = اسم الخيار + اسم المشروع (export_name_patch.py)
from export_name_patch import patch_engine as _export_name_engine
s = _export_name_engine(s)

# تعديل/حذف الأصل من القائمة، التنقل بين الحقول، لون التحديد، تجهيز الصور، شارة الأسلوب، ورقة «أسلوب التكلفة» (valuation_ux_patch.py)
from valuation_ux_patch import patch_engine as _ux_engine
s = _ux_engine(s)

# بحث ذكي، Alt+↑↓ بين الأصول، Ctrl+D، تلميح القيمة، «قُيّم X من Y» (valuation_tools_patch.py)
from valuation_tools_patch import patch_engine as _tools_engine
s = _tools_engine(s)

# «سنة التقييم» الفارغة = سنة تاريخ التقييم في بيانات التقرير بدل ساعة الجهاز (valuation_year_patch.py)
from valuation_year_patch import patch_engine as _valuation_year_engine
s = _valuation_year_engine(s)

# الحفظ يرسل آخر نسخة معروفة من التقييم فيحفظ الخادم ما تغيّر فقط (valuation_merge_patch.py)
from valuation_merge_patch import patch_engine as _valuation_merge_engine
s = _valuation_merge_engine(s)

# تحديث زميل يُدمج في الصفحة دون هدمها: HOST.applyRemote (remote_merge_patch.py)
from remote_merge_patch import patch_engine as _remote_merge_engine
s = _remote_merge_engine(s)

# «تم حفظ بيانات …» بعد نجاح الحفظ على الخادم (save_toast_patch.py)
from save_toast_patch import patch_engine as _save_toast_engine
s = _save_toast_engine(s)

# الأرقام العربية والفارسية و«٫» عبر HOST.parseNumber + الكمية حتى 3 منازل عشرية (localized_number_patch.py)
from localized_number_patch import patch_engine as _localized_number_engine
s = _localized_number_engine(s)

# عمر 0 لسنة صنع بعد سنة التقييم، والقيمة السالبة 0، مع تحذير على الأصل (cost_warn_patch.py)
from cost_warn_patch import patch_engine as _cost_warn_engine
s = _cost_warn_engine(s)

# القيمة النهائية للأصل من دالة واحدة HOST.assetFinalValue + «غير مكتمل» بلا قيمة (final_value_patch.py)
from final_value_patch import patch_engine as _final_value_engine
s = _final_value_engine(s)

# «تصدير إكسل»: الأصل بلا أسلوب أو بلا قيمة نهائية فارغ و«غير مكتمل» وخارج الإجمالي (export_incomplete_patch.py)
from export_incomplete_patch import patch_engine as _export_incomplete_engine
s = _export_incomplete_engine(s)

# جدول المقارنات: بلا صف «متوسط السعر والسوم معًا» ولا زر «استخدام كقيمة سوقية» (comp_footer_patch.py)
from comp_footer_patch import patch_engine as _comp_footer_engine
s = _comp_footer_engine(s)

# نسبة الحالة تلقائيًا في جدول المقارنات: (درجة المقارن − درجة الأصل) × 10 في خانة % للحالة (comp_cond_patch.py)
from comp_cond_patch import patch_engine as _comp_cond_engine
s = _comp_cond_engine(s)

# التبويبان للعرض فقط، والاعتماد بزر «اعتماد هذا الأسلوب» بجوارهما (method_view_patch.py)
from method_view_patch import patch_engine as _method_view_engine
s = _method_view_engine(s)

# ثلاثة مقارنات تلقائية ببيانات الأصل لا تُحفظ حتى أول تعديل فيها (comp_auto_patch.py)
from comp_auto_patch import patch_engine as _comp_auto_engine
s = _comp_auto_engine(s)

# تعديل بيانات الأصل يحدّث المقارنات التي ما زالت بقيمه السابقة، مع شريط «تراجع» (comp_sync_patch.py)
from comp_sync_patch import patch_engine as _comp_sync_engine
s = _comp_sync_engine(s)

# «مكتمل» ثم إلغاؤه (done: false) لا يُعدّ تعديلًا غير محفوظ (done_dirty_patch.py)
from done_dirty_patch import patch_engine as _done_dirty_engine
s = _done_dirty_engine(s)

# ارتفاع الصفوف + تلوين وتثبيت وعناوين سطرين في المقارنات من «إعدادات التقييم» (table_look_patch.py)
from table_look_patch import patch_engine as _table_look_engine
s = _table_look_engine(s)

# ---- 9. globals -> shadow root -----------------------------------------------------
rep('document.addEventListener("keydown",e=>{\n  if(lbOpen()){', 'on(document,"keydown",e=>{if(__dead||!SR.host||!SR.host.isConnected)return;\n  if(lbOpen()){')
rep('const tag=(e.target.tagName||"").toLowerCase();', 'const tag=((e.composedPath()[0]||e.target).tagName||"").toLowerCase();')
rep("window.layoutSet=", "layoutSet=")
rep("window.togglePanel=", "togglePanel=")
rep("document.body.appendChild(pp)", "BODY.appendChild(pp)")
s = s.replace("document.body.classList", "BODY.classList")
s = s.replace("document.addEventListener(", "on(SR,")
s = s.replace("document.querySelectorAll(", "SR.querySelectorAll(")
s = s.replace("document.querySelector(", "SR.querySelector(")
s = s.replace("document.activeElement", "SR.activeElement")
s = re.sub(r'(?<![.\w])addEventListener\("resize",', 'on(window,"resize",', s)

# أزرار «اعتماد هذا الأسلوب للقيمة النهائية» أزيلت من الواجهة: لا يبقى
# معالج خفي ولا تمييز يوحي بأن السوق أو التكلفة إلزاميًا هو الأسلوب الوحيد.
s, removed_adopt_handlers = re.subn(
    r'\n\s*SR\.querySelectorAll\("\.adopt"\)\.forEach\(b=>.*?\);',
    '',
    s,
)
if removed_adopt_handlers != 2:
    raise SystemExit(f"expected 2 approach-adoption handlers, found {removed_adopt_handlers}")
# نقطة التبويب الخضراء كانت تعرض الأسلوب القديم المخزن على أنه «المعتمد».
s, removed_adopt_tab_state = re.subn(
    r'\n\s*const m=methodOf\(x\);\["market","cost"\]\.forEach\(k=>\{\$\(k==="market"\?"tMkt":"tCst"\)\.classList\.toggle\("adopted",m===k\)\}\);',
    '',
    s,
)
if removed_adopt_tab_state != 1:
    raise SystemExit(f"expected 1 adopted-tab state, found {removed_adopt_tab_state}")

leftover = [m.group(0) for m in re.finditer(r'(?<![.\w])addEventListener\("[a-z]+"', s)]
if leftover:
    raise SystemExit(f"unexpected global listeners left: {leftover}")
for bad in ["location.reload", "location.hash", "history.", "window.__IMG", "pdlBtn", '"assetReview.v1"', "OCR_DEMO", "document.contains"]:
    if bad in s:
        raise SystemExit(f"leftover reference: {bad}")

open(out, "w", encoding="utf-8", newline="\n").write(s)
print("ok", len(s))

import os
open(os.path.join(os.path.dirname(out), "asset-valuation-defaults.js"), "w", encoding="utf-8", newline="\n").write(DEFAULTS_JS)
print("ok defaults", len(DEFAULTS_JS))

# ---- 10. English interface + left-to-right layout (see i18n-engine.cjs) ----------------------
import subprocess
subprocess.run(["node", os.path.join(os.path.dirname(os.path.abspath(__file__)), "i18n-engine.cjs"), out], check=True)
