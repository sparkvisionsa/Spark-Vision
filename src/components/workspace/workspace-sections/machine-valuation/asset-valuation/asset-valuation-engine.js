// @ts-nocheck
/* eslint-disable */
/**
 * محرّك صفحة «تقييم الأصول» — منقول من asset-review-source/app.js كما هو،
 * مع ربط البيانات والصور بأصول المشروع وتركيبه داخل Shadow DOM.
 * لا تعدّل هذا الملف يدويًا: يُولَّد بالسكربت scripts/asset-valuation/build-engine.py
 */
export function mountAssetValuation(SR, HOST){
const __L=typeof HOST.tr==="function"?HOST.tr:(s=>s);
/* اتجاه الصفحة: كل حسابات السحب والأسهم كُتبت للعربية (من اليمين لليسار) وتنعكس في الإنجليزية */
const RTL=HOST.dir!=="ltr",__S=RTL?1:-1,__after=(x,r)=>RTL?x<r.left+r.width/2:x>r.left+r.width/2,__fwd=k=>k===(RTL?"ArrowLeft":"ArrowRight"),__back=k=>k===(RTL?"ArrowRight":"ArrowLeft");
const IMG=[];
const __offs=[];const on=(t,ev,fn,opt)=>{t.addEventListener(ev,fn,opt);__offs.push(()=>t.removeEventListener(ev,fn,opt))};
const BODY=SR.querySelector(".arv-body");
let __dead=false,layoutSet=()=>{},togglePanel=()=>{},EXP=!!HOST.expanded;
const errMsg=e=>e&&e.message?" · "+String(e.message).slice(0,90):"";
const CONDS=[[__L("جديد"),"--c1"],[__L("ممتاز"),"--c2"],[__L("جيد جدًا"),"--c3"],[__L("جيد"),"--c4"],[__L("مقبول"),"--c5"],[__L("رديء"),"--c6"],[__L("خردة"),"--c7"],[__L("أخرى"),"--c8"]];
const SPECS=[["maker",__L("الشركة المصنعة"),"—"],["model",__L("الموديل"),"—"],["serial",__L("الرقم التسلسلي"),"—"],["year",__L("سنة الصنع"),"—"],["power",__L("القدرة / الجهد"),"—"],["loc",__L("الموقع"),"—"]];
const blank=()=>({cond:null,qty:1,specs:{},notes:"",clips:[],val:{price:"",count:"",factor:""}});
const mk=(name,n,photos,plate,data,city)=>({city,ocr:null,name,n,photos:photos?[...photos]:null,plate:plate??-1,main:0,cap:0,sel:new Set([...Array(n).keys()]),saved:Object.assign(blank(),data||{}),draft:null});
const A=HOST.assets.map(o=>mk(o.name,o.n|0,null,-1,null,o.city));
const CITIES=[...new Set(A.map(a=>a.city))];
let cityF="all";const collapsed=new Set();
let cur=0,img=0,view="grid",filter="all",extra=[];
const $=id=>SR.getElementById(id);
const stOf=a=>a.draft||a.saved;
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2,8);
// Local storage: data in localStorage, photo and audio files in IndexedDB
const DB=(()=>{let p;const open=()=>p||(p=new Promise((res,rej)=>{try{const r=indexedDB.open("assetReview",1);r.onupgradeneeded=()=>r.result.createObjectStore("blobs");r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)}catch(e){rej(e)}}));
  const tx=(m,f)=>open().then(db=>new Promise((res,rej)=>{const t=db.transaction("blobs",m);const r=f(t.objectStore("blobs"));t.oncomplete=()=>res(r&&r.result);t.onerror=()=>rej(t.error)}));
  return{put:(k,v)=>tx("readwrite",s=>s.put(v,k)).catch(()=>{}),get:k=>tx("readonly",s=>s.get(k)).catch(()=>null),del:k=>tx("readwrite",s=>s.delete(k)).catch(()=>{}),clear:()=>tx("readwrite",s=>s.clear()).catch(()=>{})}})();
const urlC=new Map();const urlFor=(k,b)=>{if(!urlC.has(k))urlC.set(k,URL.createObjectURL(b));return urlC.get(k)};

// ---- ربط البيانات بالمشروع: إعدادات التقييم على مستوى المشروع، وبيانات كل أصل في وثيقة الأصل نفسها ----
let persistT=null,noPersist=false,setT=null,lastSet=null;
const DK=HOST.draftKey;
let HL={};const hlv=(k,d)=>{const v=HL[k];return typeof v==="string"&&v.trim()?v:d};
const hlIn=(k,d)=>{const v=hlv(k,d);return `<input class="sph hl-in" data-hlk="${esc(k)}" data-hld="${esc(d)}" value="${esc(v)}" size="${Math.max(2,v.length+1)}" aria-label="${__L("عنوان العمود:")} ${esc(d)}" title="${__L("انقر لتعديل العنوان · امسحه للرجوع إلى «")}${esc(d)}${__L("»")}">`};
let XH={};const XCOL=[["opr",__L("رأي قيمة الوحدة")],["tot",__L("رأي القيمة النهائية")]];
const applyXH=()=>{const b=$("specs");if(b)XCOL.forEach(([k])=>b.classList.toggle("xh-"+k,!!XH[k]))};
const xEye=k=>`<span class="thbs"><button type="button" class="thb" data-xhide="${k}" title="${__L("إخفاء العمود")}" aria-label="${__L("إخفاء العمود")}"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A9.9 9.9 0 0112 6c6.5 0 10 6 10 6a17 17 0 01-3.1 3.9M6.6 6.6C3.8 8.3 2 12 2 12s3.5 6 10 6c1.7 0 3.2-.4 4.5-1"/></svg></button></span>`;
let CST=null;const CSTK=["cScrap","cFunc","cEcon","cDis","useF","rnd"];
const setObj=()=>({v:1,T2:1,TV:2,CCV:5,CCOLS,CONDS,TYPES,MCO,CATS,HL,XH,CST});
function writeLocal(){if(noPersist)return;try{const dr={};A.forEach(a=>{if(a.id&&isDirty(a))dr[a.id]=a.draft});localStorage.setItem(DK,JSON.stringify({cur:A[cur]&&A[cur].id,cityF,drafts:dr}))}catch(e){}}
function pushSettings(){if(noPersist)return;const st=JSON.stringify(setObj());if(st===lastSet)return;clearTimeout(setT);
  setT=setTimeout(()=>{const now=JSON.stringify(setObj());HOST.saveSettings(JSON.parse(now)).then(()=>{lastSet=now}).catch(()=>{toast(__L("تعذّر حفظ إعدادات التقييم في المشروع"))})},900)}
function flushPersist(){if(noPersist||!persistT)return;clearTimeout(persistT);persistT=null;writeLocal()}
function persist(){if(noPersist)return;clearTimeout(persistT);persistT=setTimeout(()=>{persistT=null;writeLocal()},250);pushSettings();syncMedia()}
on(window,"pagehide",flushPersist);on(document,"visibilitychange",()=>{if(document.visibilityState==="hidden")flushPersist()});
const CONDS_IDX=v=>{v=String(v??"").trim();if(!v)return null;let i=CONDS.findIndex(c=>c[0]===v);if(i<0){CONDS.push([v,"--c8"]);i=CONDS.length-1}return i};
const TYPE_BY_ASSET={vehicles:"car",machinery:"machine",electronics:"computer",furniture:"furniture"};
const mediaOf=o=>{const m=o&&o.valuation&&o.valuation.media;return{main:m&&typeof m.main==="string"?m.main:null,plate:m&&typeof m.plate==="string"?m.plate:null,ocr:m&&m.ocr&&typeof m.ocr==="object"?m.ocr:null}};
// الحقول المشتركة مع تبويب الأصول تُقرأ من وثيقة الأصل؛ بقية بيانات التقييم من ‎valuation.x‎
function fromHost(o){const b=o.valuation&&o.valuation.x&&typeof o.valuation.x==="object"?structuredClone(o.valuation.x):{};
  const x=Object.assign(blank(),b);x.specs=Object.assign({},b.specs||{});x.val=Object.assign({price:"",count:"",factor:""},b.val||{});
  x.desc=o.desc||"";x.notes=o.notes||"";const q=num(o.qty);x.qty=q==null?(num(b.qty)??1):Math.max(0,Math.round(q*1000)/1000);
  x.cond=CONDS_IDX(o.cond);
  [["maker","brand"],["model","model"],["year","year"],["odo","km"]].forEach(([k,h])=>{const v=o[h];x.specs[k]=v==null?"":String(v)});
  if(x.specs.year)x.specs.year=yClean(x.specs.year);
  if(!String(x.specs.loc||"").trim()&&o.loc)x.specs.loc=o.loc;
  if(!x.val.ctype){const t=TYPE_BY_ASSET[o.assetType];if(t&&TYPES.find(q=>q.id===t))x.val.ctype=t}
  x.clipTexts=Object.assign({},b.clipTexts||{});
  x.clips=(o.voice||[]).map((v,i)=>({name:__L("مقطع ")+(i+1),src:v.src,dur:0,text:x.clipTexts[v.key]||"",key:v.key}));
  return x}
function toHost(x,a){const sp=x.specs||{},c=x.cond!=null&&CONDS[x.cond]?CONDS[x.cond][0]:null,t=v=>{v=String(v??"").trim();return v||null};
  const ct=Object.assign({},x.clipTexts||{});(x.clips||[]).forEach(q=>{if(q.key)ct[q.key]=q.text||""});
  const b=structuredClone(x);delete b.clips;delete b.desc;delete b.notes;delete b.cond;b.clipTexts=ct;if(b.val&&Array.isArray(b.val.comps))b.val.comps=__acReal(b.val.comps);
  const m=a&&a.media?{main:a.media.main||null,plate:a.media.plate||null,ocr:a.media.ocr||null}:undefined;
  return{writtenDescription:x.desc||"",condition:c,quantity:x.qty??null,notes:x.notes||"",brand:t(sp.maker),model:t(sp.model),manufactureYear:t(sp.year),kilometersDriven:t(sp.odo),valuation:{v:1,x:b,media:m}}}
function pushSave(a,prev,nx){const P=toHost(prev,a),N=toHost(nx,a),body={};Object.keys(N).forEach(k=>{if(k==="valuation"||JSON.stringify(P[k])!==JSON.stringify(N[k]))body[k]=N[k]});
  return __avSave(a,body).then(()=>{writeLocal();return true}).catch(err=>{if(__dead)return false;if(!a.draft||!isDirty(a))a.draft=nx;a.saved=prev;
    toast(__L("تعذّر حفظ ")+a.name+errMsg(err));renderList();if(A[cur]===a)renderData();return false})}
// إعدادات صور الأصل (الرئيسية، اللوحة، نتيجة قراءة اللوحة) تُحفظ فورًا مع آخر نسخة محفوظة من التقييم
function saveMedia(a){if(!a.id)return Promise.resolve();a.mediaPending=(a.mediaPending||0)+1;
  return __avSave(a,{valuation:toHost(a.saved,a).valuation}).catch(err=>{if(!__dead)toast(__L("تعذّر حفظ إعدادات صور ")+a.name+errMsg(err))})
    .finally(()=>{a.mediaPending--;if(!__dead&&!a.mediaPending&&A[cur]===a&&a.ocr==="loading")runOcr()})}
// تحديد صور التقرير يتزامن مع تبويب الأصول (نفس الحقل includeInReport)
function selDiff(a){const ch=[];(a.keys||[]).forEach((k,i)=>{const w=a.sel.has(i);if(w!==a.serverSel.has(k))ch.push({key:k,include:w})});return ch}
function flushSel(a){const now=selDiff(a);if(!now.length||!a.id)return;now.forEach(c=>c.include?a.serverSel.add(c.key):a.serverSel.delete(c.key));
  HOST.saveSelection(a.id,now).catch(err=>{now.forEach(c=>c.include?a.serverSel.delete(c.key):a.serverSel.add(c.key));if(!__dead)toast(__L("تعذّر حفظ تحديد صور التقرير")+errMsg(err))})}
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
      const mkC=x=>{const ct=Object.assign({},x.clipTexts||{});(x.clips||[]).forEach(c=>{if(c.key)ct[c.key]=c.text||""});return list.map((v,i)=>({name:__L("مقطع ")+(i+1),src:v.src,dur:0,text:ct[v.key]||"",key:v.key}))};
      const dirty=isDirty(a);a.saved.clips=mkC(a.saved);if(a.draft)a.draft.clips=dirty?mkC(a.draft):structuredClone(a.saved.clips);
      list.forEach(v=>{const au=new Audio();au.preload="metadata";au.onloadedmetadata=()=>{if(!isFinite(au.duration))return;const du=Math.max(1,Math.round(au.duration));
        [a.saved,a.draft].forEach(x=>x&&(x.clips||[]).forEach(q=>{if(q.key===v.key)q.dur=du}));if(A[cur]===a)updPlayer()};au.src=v.src})}
    if(A[cur]===a){stopAudio();clipIdx=0;pos=0;img=Math.min(img,Math.max(0,a.n-1));renderPhotos();renderData();if(!$("lb").hidden){lbI=Math.min(lbI,Math.max(0,a.n-1));if(a.n)lbRender();else closeLb()}}
    renderList()
  }).catch(err=>{a.detailReq=false;if(!__dead&&A[cur]===a)toast(__L("تعذّر تحميل صور الأصل")+errMsg(err))})}
/* valuation_merge_patch v3: الحفظ يرسل آخر نسخة معروفة ليحفظ الخادم الفرق فقط، بطابور وعدّاد حفظ لكل أصل */function __avSave(a,body){a.saving=(a.saving||0)+1;const done=()=>{a.saving=Math.max(0,(a.saving||0)-1)};if(!body||!body.valuation){let q;try{q=Promise.resolve(HOST.saveAsset(a.id,body))}catch(e){q=Promise.reject(e)}q.then(done,done);return q}const sent=structuredClone(body.valuation),out=Object.assign({},body,{valuation:sent});const run=()=>{const req=a.vbase?Object.assign({},out,{valuationBase:a.vbase}):out;return HOST.saveAsset(a.id,req).then(r=>{a.vbase=sent;return r})};const p=(a.saveQ||Promise.resolve()).then(run,run);a.saveQ=p.catch(()=>{});p.then(done,done);return p}
function initHostAsset(a,o){a.id=o.id;a.media=mediaOf(o);a.keys=[];a.photos=null;a.serverSel=new Set();a.loaded=false;a.sel=new Set([...Array(Math.min(o.n|0,o.sel|0)).keys()]);a.saved=fromHost(o);a.vbase=o.valuation&&typeof o.valuation==="object"?structuredClone(o.valuation):null;return a}
function addHostAsset(o){const a=initHostAsset(mk(o.name,o.n|0,null,-1,null,o.city),o);a.loaded=!(o.n>0);A.push(a);return a}
/* remote_merge_patch v2: تحديث زميل يُدمج في الصفحة دون هدمها، ولا يُدمج وفيه حفظ لم ينتهِ */function __avApplyRemote(list,folders,changed){if(__dead||!Array.isArray(list)||!list.length)return false;if(A.some(a=>isDirty(a)||a.selT||a.detailReq||(a.saving|0)>0||(a.mediaPending|0)>0))return false;const ch=changed instanceof Set?changed:new Set(changed||[]),curId=A[cur]&&A[cur].id,byId=new Map(A.map(a=>[a.id,a]));let curTouched=false;const fix=x=>{if(!x)return;if(x.specs){const v=String(x.specs.atype||"").trim(),T=atl(typeOf(x));if(v&&!T.includes(v))T.push(v)}if(x.val&&x.val.cScrap===undefined&&String(x.val.res??"").trim()!=="")x.val.cScrap=true;if(!x.specs)return;Object.keys(x.specs).forEach(k=>{if(/^\s*\[[^\]]*\]\s*$/.test(String(x.specs[k]||"")))x.specs[k]=""});if(x.specs.year!=null)x.specs.year=yClean(x.specs.year);if(CST&&x.val&&x.val.method==="cost")cstApply(x)};const next=list.map(o=>{const b=initHostAsset(mk(o.name,o.n|0,null,-1,null,o.city),o);fix(b.saved);const a=byId.get(o.id);if(!a)return b;const mediaNew=ch.has(o.id)||JSON.stringify(b.media)!==JSON.stringify(a.media);if(a.loaded&&!mediaNew){const ct=Object.assign({},b.saved.clipTexts||{});(b.saved.clips||[]).forEach(c=>{if(c.key)ct[c.key]=c.text||""});b.saved.clips=(a.saved.clips||[]).map(c=>c.key?Object.assign({},c,{text:ct[c.key]||""}):Object.assign({},c))}a.vbase=b.vbase;if(a.name===b.name&&a.city===b.city&&!mediaNew&&dirtySig(a.saved)===dirtySig(b.saved))return a;if(a.id===curId)curTouched=true;a.name=b.name;a.city=b.city;a.saved=b.saved;a.draft=null;if(mediaNew||!a.loaded){a.media=b.media;a.keys=b.keys;a.photos=null;a.names=undefined;a.n=b.n;a.serverSel=b.serverSel;a.sel=b.sel;a.loaded=false;a.main=0;a.cap=0;a.plate=-1;a.ocr=null;a.ocrFor=undefined}return a});A.splice(0,A.length,...next);if(Array.isArray(folders))CITIES.splice(0,CITIES.length,...folders);if(!CITIES.length)A.forEach(a=>{if(!CITIES.includes(a.city))CITIES.push(a.city)});if(cityF!=="all"&&!CITIES.includes(cityF))cityF="all";mInferAll();const ni=curId?A.findIndex(a=>a.id===curId):-1;if(ni<0){select(Math.max(0,A.findIndex(inScope)));return true}cur=ni;renderList();if(curTouched){__csFor=null;__vtShA=null;renderPhotos();renderData()}if(!A[cur].loaded)loadDetail(A[cur]);return true}HOST.applyRemote=__avApplyRemote;
function restore(){const s=HOST.settings&&HOST.settings.v===1?HOST.settings:null;let L={};try{L=JSON.parse(localStorage.getItem(DK)||"{}")||{}}catch(e){}
  if(s){
  if(s.XH&&typeof s.XH==="object")XCOL.forEach(([k])=>{if(s.XH[k])XH[k]=true});
  if(s.HL&&typeof s.HL==="object"&&!Array.isArray(s.HL))HL=Object.fromEntries(Object.entries(s.HL).filter(([k,v])=>typeof v==="string"&&v.trim()));
  if(Array.isArray(s.CONDS)&&s.CONDS.length)CONDS.splice(0,CONDS.length,...s.CONDS);if(s.CST&&typeof s.CST==="object")CST=cstOf(s.CST);
  if(Array.isArray(s.CITIES))CITIES.splice(0,CITIES.length,...s.CITIES);
  extra=s.extra||[];if(s.T2&&Array.isArray(s.TYPES)&&s.TYPES.length){TYPES=s.TYPES.filter(t=>t&&t.id&&Array.isArray(t.cols)).map(t=>({id:String(t.id),name:String(t.name||__L("نوع")),alist:Array.isArray(t.alist)?t.alist.map(String).filter(Boolean):undefined,cols:t.cols.filter(f=>f&&f.id).map(f=>Object.assign({id:String(f.id),label:String(f.label||__L("عمود")),kl:f.kl||null,base:!!f.base,hidden:!!f.hidden,cmp:!!f.cmp,nok:f.nok===undefined?NOK_DEF.includes(String(f.id)):!!f.nok,mch:f.mch===undefined?MCH_DEF.includes(String(f.id)):!!f.mch,mco:!!f.mco},f.kind?{kind:f.kind}:{})),trash:(Array.isArray(t.trash)?t.trash:[]).filter(f=>f&&f.id).map(f=>Object.assign({id:String(f.id),label:String(f.label||__L("عمود")),kl:f.kl||null,base:false,hidden:false,cmp:!!f.cmp,nok:!!f.nok,mco:!!f.mco},f.kind?{kind:f.kind}:{}))}))}
  else if(Array.isArray(s.TYPES)){s.TYPES.forEach(t=>{if(t&&t.id&&!BUILTIN.includes(t.id))TYPES.push(fromTemplate("general",String(t.id),String(t.name||__L("نوع"))))})}
  if(!TYPES.length)TYPES=[fromTemplate("general")];
  if(s.T2&&Array.isArray(s.TYPES))s.TYPES.forEach(st=>{const t=TYPES.find(q=>q.id===String(st.id));if(t){t.tpl=st.tpl||(BUILTIN.includes(t.id)?t.id:"general");if(Array.isArray(st.cat))t.cat=st.cat.filter(c=>c&&c.id).map(c=>Object.assign({id:String(c.id),label:String(c.label||c.id),hidden:!!c.hidden},c.kind?{kind:c.kind}:{}))}});
  TYPES.forEach(t=>{if(!t.tpl)t.tpl=BUILTIN.includes(t.id)?t.id:"general";if(!Array.isArray(t.cat))t.cat=tplCat(t.tpl);[...t.cols,...(t.trash||[])].forEach(c=>{if(!t.cat.find(q=>q.id===c.id))t.cat.push({id:c.id,label:c.label,hidden:false})});if(!t.trash)t.trash=[]});
  TYPES.forEach(t=>{if(!t.cols.find(c=>c.id==="qty")){const i=t.cols.findIndex(c=>c.id==="cond");t.cols.splice(i>=0?i+1:1,0,mkCol("qty",{base:true,nok:true,mch:true}))}const q=t.cols.find(c=>c.id==="qty");q.kind="qty";q.base=true;q.hidden=false;q.mch=true;q.nok=true;if(t.cat&&!t.cat.find(c=>c.id==="qty"))t.cat.push({id:"qty",label:__L("الكمية"),kind:"qty",hidden:false})});
  TYPES.forEach(t=>{if(!t.cols.find(c=>c.id==="atype"))t.cols.unshift(mkCol("atype",BC));t.cols.forEach(c=>{if(c.id==="atype")delete c.kind})});
  if(s.MCO)Object.assign(MCO,s.MCO);
  if(Array.isArray(s.CCOLS)){ccMerge(s.CCOLS);if((s.CCV||1)<5){const i=CCOLS.findIndex(c=>c.id==="cond");if(i>=0){const c=CCOLS.splice(i,1)[0];CCOLS.splice(CCOLS.findIndex(c=>c.id==="life")+1,0,c)}}if((s.CCV||1)<4){const i=CCOLS.findIndex(c=>c.id==="base");if(i>=0){const c=CCOLS.splice(i,1)[0];CCOLS.splice(CCOLS.findIndex(c=>c.id==="scrapv")+1,0,c)}}if((s.CCV||1)<3){const mv=(id,after)=>{const i=CCOLS.findIndex(c=>c.id===id);if(i<0)return;const c=CCOLS.splice(i,1)[0];const j=CCOLS.findIndex(c=>c.id===after);CCOLS.splice(j+1,0,c)};mv("scrap","rcn");mv("scrapv","scrap");A.length;}if((s.CCV||1)<2){const i=CCOLS.findIndex(c=>c.id==="ar"),j=CCOLS.findIndex(c=>c.id==="econv");if(i>=0&&j>=0&&i<j){const c=CCOLS.splice(i,1)[0];CCOLS.splice(CCOLS.findIndex(c=>c.id==="econv")+1,0,c)}}}
  if((s.TV||1)<2)["computer","furniture","appliance"].forEach(id=>{if(!TYPES.find(t=>t.id===id))TYPES.push(fromTemplate(id))});
  TYPES.forEach(t=>atl(t));
  if(Array.isArray(s.CATS)&&s.CATS.length)CATS=s.CATS.filter(c=>c&&c.id).map(c=>Object.assign({id:String(c.id),label:String(c.label||c.id),hidden:!!c.hidden},c.kind?{kind:c.kind}:{}));
  if(!s.T2&&Array.isArray(s.extra)&&s.extra.length){const g=TYPES.find(t=>t.id==="general")||TYPES[0];s.extra.forEach(e=>{if(e&&e[0]&&!g.cols.find(c=>c.id===e[0]))g.cols.push({id:String(e[0]),label:String(e[1]||__L("مواصفة")),kl:null,base:false,hidden:false,cmp:false})})}
  }
  if(!TYPES.length)TYPES=[fromTemplate("general")];
  CF=colsOf(null);
  CITIES.splice(0,CITIES.length,...(HOST.folders||[]));
  A.splice(0,A.length,...HOST.assets.map(o=>{const a=initHostAsset(mk(o.name,o.n|0,null,-1,null,o.city),o);
    const dr=L.drafts&&L.drafts[o.id];if(dr&&typeof dr==="object"){a.draft=Object.assign(blank(),dr);if(!isDirty(a))a.draft=null}return a}));
  A.forEach(a=>[a.saved,a.draft].forEach(x=>{if(!x||!x.specs)return;const v=String(x.specs.atype||"").trim(),L=atl(typeOf(x));if(v&&!L.includes(v))L.push(v)}));
  A.forEach(a=>[a.saved,a.draft].forEach(x=>{if(x&&x.val&&x.val.cScrap===undefined&&String(x.val.res??"").trim()!=="")x.val.cScrap=true;if(!x||!x.specs)return;Object.keys(x.specs).forEach(k=>{if(/^\s*\[[^\]]*\]\s*$/.test(String(x.specs[k]||"")))x.specs[k]=""});if(x.specs.year!=null)x.specs.year=yClean(x.specs.year)}));
  if(!CITIES.length)A.forEach(a=>{if(!CITIES.includes(a.city))CITIES.push(a.city)});
  cityF=L.cityF&&(L.cityF==="all"||CITIES.includes(L.cityF))?L.cityF:"all";
  const ci=A.findIndex(a=>a.id===L.cur);cur=ci>=0?ci:Math.max(0,A.findIndex(inScope));
  mInferAll();lastSet=JSON.stringify(setObj())}
function arm(b,fn){if(b.dataset.armed){delete b.dataset.armed;b.classList.remove("armed");clearTimeout(b._t);fn();return}
  b.dataset.armed=1;b.classList.add("armed");toast(__L("اضغط مرة أخرى للتأكيد"));b._t=setTimeout(()=>{delete b.dataset.armed;b.classList.remove("armed")},3000)}
const d=()=>A[cur].draft||(A[cur].draft=structuredClone(A[cur].saved));
function score(x){let f=0;if(x.cond!==null)f++;if(x.qty>0)f++;if((x.specs.maker||"").trim())f++;if((x.specs.model||"").trim())f++;return Math.round(f/4*100)}
/* done_dirty_patch: «مكتمل» ثم إلغاؤه ليس تعديلًا غير محفوظ */
const dirtySig=x=>JSON.stringify(x,(k,v)=>(k==="done"&&v===false)||k==="compBase"||(k==="comps"&&Array.isArray(v)&&!(v=__acReal(v)).length)||(k==="subj"&&v&&typeof v==="object"&&!Array.isArray(v)&&!Object.keys(v).length)?undefined:v);
const isDirty=a=>!!a.draft&&dirtySig(a.draft)!==dirtySig(a.saved);

const inScope=a=>cityF==="all"||a.city===cityF;
function renderList(){
  const q=$("q").value.trim();
  const ul=$("assetList");ul.innerHTML="";
  const items=A.map((a,i)=>[a,i]).filter(([a])=>inScope(a));
  {
    items.forEach(([a,i],k)=>{
      const p=score(a.saved);
      if(q&&!uxFind(a,q))return;
      if(filter==="done"&&p<100)return;if(filter==="todo"&&p===100)return;
      const li=document.createElement("li");
      li.innerHTML=`<button class="asset" data-i="${i}" aria-current="${i===cur}"><span><span class="nm"><span class="sn">${String(k+1).padStart(2,"0")}</span><span class="nt"></span></span><span class="ct">${a.sel.size}/${a.n}${cityF==="all"?' · <span class="cf"></span>':''}${isDirty(a)?__L(' · <span class="dirty">غير محفوظ</span>'):''}${__avComplete(a.draft||a.saved)?__L(' · <span class="vd-ok">التقييم مكتمل</span>'):''}</span></span><span class="ring ${p===100?'full':''}" style="--p:${p}" aria-label="${__L("اكتمال")} ${p}%"></span></button>`;
      li.querySelector(".nt").textContent=a.name;
      const cf=li.querySelector(".cf");if(cf)cf.textContent=a.city;
      li.firstChild.onclick=()=>select(i);
      ul.appendChild(li);
    });
  }
  if(!ul.children.length){const li=document.createElement("li");li.className="list-empty";li.textContent=items.length?__L("لا توجد نتائج"):__L("لا توجد أصول في هذا المجلد بعد");ul.appendChild(li)}
  {const li=document.createElement("li");li.innerHTML=__L('<button type="button" class="add-asset">+ أصل جديد</button>');li.firstChild.onclick=()=>openMk("asset");ul.appendChild(li)}
  const sc=A.filter(inScope);
  const done=sc.filter(a=>score(a.saved)===100).length;
  $("progText").textContent=`${__L("اكتملت بيانات")} ${done} ${__L("من")} ${sc.length} ${__L("أصل")}${cityF==="all"?"":" · "+cityF}`;
  const pc=sc.length?Math.round(done/sc.length*100):0;$("progPct").textContent=pc+"%";$("progBar").style.width=pc+"%";
  SR.querySelectorAll(".filters button").forEach(b=>{const f=b.dataset.f;const c=f==="all"?sc.length:sc.filter(a=>(score(a.saved)===100)===(f==="done")).length;b.textContent=({all:__L("الكل"),todo:__L("ناقص"),done:__L("مكتمل")})[f]+" "+c;b.setAttribute("aria-pressed",f===filter)});
  $("foldName").textContent=cityF==="all"?__L("كل المجلدات"):cityF;$("foldCount").textContent=cityF==="all"?CITIES.length+__L(" مجلد"):sc.length+__L(" أصل");
  if(!$("foldPop").hidden)renderFolds();
  const ps=A.reduce((s,a)=>s+a.sel.size,0),pt=A.reduce((s,a)=>s+a.n,0);
  $("picTot").innerHTML=`${__L("إجمالي المحدد")} <b>${ps}</b> ${__L("من")} ${pt}`;
  persist();
}

const name=(i)=>{const a=A[cur];return (a.names&&a.names[i])||`image-${i+1}.jpg`};
const media=(a,i)=>a.photos&&a.photos[i]?`<img src="${a.photos[i]}" alt="${esc(name(i))}" loading="lazy" decoding="async">`:__L(`<div class="ph"><svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><rect x="3" y="6" width="18" height="14" rx="2"/><circle cx="12" cy="13" r="3.5"/><path d="M8 6l1.5-2h5L16 6"/></svg>جارٍ تحميل الصورة</div>`);
const chkSvg=on=>on?`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 12l3 3 5-6"/></svg>`:`<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#9aa6b1" stroke-width="2" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="4"/></svg>`;

function renderPhotos(){
  const a=A[cur];if(typeof renderPlate==="function")try{renderPlate()}catch(e){}
  $("phName").textContent=a.name;$("phCity").textContent=a.city;
  $("nSel").value=a.sel.size;$("selAll").disabled=a.sel.size===a.n;$("selMain").disabled=a.sel.size===1&&a.sel.has(a.cap)&&a.main===a.cap;$("selNone").disabled=a.sel.size===0;
  const box=$("photos");
  if(!a.n){box.innerHTML=__L(`<button class="empty-ph" data-add="1" style="width:100%;font:inherit"><svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3"/></svg><b>لا توجد صور لهذا الأصل</b><span>اسحب الصور من جهازك وأفلتها هنا، أو اضغط للاختيار</span></button>`);return}
  if(view==="grid"){
    box.innerHTML=`<div class="grid">${[...Array(a.n).keys()].map(i=>`<figure class="card ${a.sel.has(i)?'on':''} ${a.main===i?'main':''}" style="margin:0"><div class="thumb">${media(a,i)}<button class="icon-btn eye" data-eye="${i}" aria-label="${__L("عرض")} ${name(i)} ${__L("بحجم كبير")}"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg></button><button class="icon-btn chk" data-chk="${i}" aria-pressed="${a.sel.has(i)}" aria-label="${__L("تحديد")} ${name(i)}">${chkSvg(a.sel.has(i))}</button><button class="icon-btn del" data-del="${i}" aria-label="${__L("حذف")} ${esc(name(i))}" title="${__L("حذف الصورة")}"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 002 2h6a2 2 0 002-2l1-12M9 7V4h6v3"/></svg></button><button type="button" class="plate ${i===a.plate?"is":""}" data-plate="${i}" aria-pressed="${i===a.plate}">${i===a.plate?__L("لوحة البيانات"):__L("تعيين كلوحة")}</button><button class="star ${a.main===i?'is':''}" data-main="${i}" aria-pressed="${a.main===i}" aria-label="${__L("تعيين")} ${name(i)} ${__L("صورة رئيسية")}"><svg width="13" height="13" viewBox="0 0 24 24" fill="${a.main===i?"currentColor":"none"}" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3l2.8 5.7 6.2.9-4.5 4.4 1.1 6.2L12 17.3 6.4 20.2l1.1-6.2L3 9.6l6.2-.9z"/></svg>${a.main===i?__L('رئيسية'):''}</button></div><figcaption>${esc(name(i))}</figcaption></figure>`).join("")}<button class="add-tile" data-add="1"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M7.5 8.5L12 4l4.5 4.5M4 15v3a2 2 0 002 2h12a2 2 0 002-2v-3"/></svg>${__L("إضافة صور")}<small>${__L("أو اسحبها هنا")}</small></button></div>`;
  }else{
    img=Math.min(img,a.n-1);
    box.innerHTML=`<div class="review"><div class="stage">${media(a,img)}<div class="stage-tag"><span>${name(img)}</span>${img===a.plate?__L('<span class="pl">لوحة البيانات</span>'):''}</div><button class="nav prev" id="pv" aria-label="${__L("الصورة السابقة")}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg></button><button class="nav next" id="nx" aria-label="${__L("الصورة التالية")}"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg></button><span class="counter">${img+1} / ${a.n}</span><button class="main-btn ${a.main===img?'is':''}" data-main="${img}" aria-pressed="${a.main===img}">${a.main===img?__L('الصورة الرئيسية'):__L('تعيين كصورة رئيسية')}</button></div><div class="strip">${[...Array(a.n).keys()].map(i=>`<button data-go="${i}" aria-current="${i===img}" aria-label="${name(i)}">${a.photos&&a.photos[i]?`<img src="${a.photos[i]}" alt="" loading="lazy" decoding="async">`:`<span class="ph" style="font-size:11px">${i+1}</span>`}</button>`).join("")}</div></div>`;
    $("pv").onclick=()=>step(-1);$("nx").onclick=()=>step(1);
  }
}
function step(s){const n=A[cur].n;img=(img+s+n)%n;renderPhotos()}

function delPhoto(i){const a=A[cur];if(i<0||i>=a.n)return;if(!a.loaded||!a.keys[i]){toast(__L("الصور ما زالت قيد التحميل"));return}const dk=a.keys[i];if(a.selT){clearTimeout(a.selT);a.selT=null;flushSel(a)}HOST.deleteImage(a.id,dk).then(()=>{a.serverSel.delete(dk)}).catch(err=>{toast(__L("تعذّر حذف الصورة")+errMsg(err));loadDetail(a,true)});
  const k=a.pkeys&&a.pkeys[i];if(k)DB.del(k);
  [a.photos,a.names,a.pkeys,a.keys].forEach(arr=>{if(arr&&arr.length>i)arr.splice(i,1)});
  const fix=j=>j===i?-1:j>i?j-1:j;
  a.sel=new Set([...a.sel].filter(j=>j!==i).map(fix));a.plate=fix(a.plate);a.main=Math.max(0,fix(a.main));a.cap=Math.max(0,fix(a.cap));a.n--;
  if(!a.n){a.main=0;a.cap=0;a.plate=-1}img=Math.min(img,Math.max(0,a.n-1));
  renderPhotos();renderList();toast(__L("تم حذف الصورة"))}
$("photos").addEventListener("click",e=>{if(photosBusy())return;
  const om=e.target.closest(".thumb img, .thumb .ph, .stage img, .stage .ph");
  if(om&&!e.target.closest("button")){const c=om.closest(".card");openLb(c?+c.querySelector("[data-chk]").dataset.chk:img);return}
  const t=e.target.closest("button");if(!t)return;const a=A[cur];
  if(t.dataset.add){$("upIn").click();return}
  if(t.dataset.del!==undefined){arm(t,()=>delPhoto(+t.dataset.del));return}
  if(t.dataset.plate!==undefined){const i=+t.dataset.plate;a.plate=a.plate===i?-1:i;renderPhotos();renderList();if(a.plate===i)toast(__L("تم تعيين ")+name(i)+__L(" كصورة لوحة البيانات"));return}
  if(t.dataset.chk!==undefined){const i=+t.dataset.chk;a.sel.has(i)?a.sel.delete(i):a.sel.add(i);renderPhotos();renderList()}
  else if(t.dataset.main!==undefined){a.main=+t.dataset.main;a.sel.add(a.main);renderPhotos();renderList()}
  else if(t.dataset.eye!==undefined){openLb(+t.dataset.eye)}
  else if(t.dataset.go!==undefined){img=+t.dataset.go;renderPhotos()}
});
const photosBusy=()=>{const a=A[cur];if(a&&a.id&&!a.loaded&&a.n){toast(__L("جارٍ تحميل صور الأصل…"));return true}return false};
function setCount(n){const a=A[cur];if(!a.n||photosBusy())return;n=Math.max(1,Math.min(a.n,n||1));const order=[a.main,...[...Array(a.n).keys()].filter(i=>i!==a.main)];a.sel=new Set(order.slice(0,n));renderPhotos();renderList()}
$("nInc").onclick=()=>setCount(A[cur].sel.size+1);
$("nDec").onclick=()=>setCount(A[cur].sel.size-1);
$("nSel").onchange=e=>setCount(parseInt(e.target.value));
$("selMain").onclick=()=>{if(photosBusy())return;const a=A[cur];a.main=a.cap;a.sel=new Set([a.cap]);renderPhotos();renderList()};
$("selAll").onclick=()=>{if(photosBusy())return;const a=A[cur];a.sel=new Set([...Array(a.n).keys()]);renderPhotos();renderList()};
$("selNone").onclick=()=>{if(photosBusy())return;A[cur].sel=new Set();renderPhotos();renderList()};
function setView(v){view=v;$("vGrid").setAttribute("aria-pressed",v==="grid");$("vReview").setAttribute("aria-pressed",v==="review");renderPhotos()}
$("vGrid").onclick=()=>setView("grid");$("vReview").onclick=()=>setView("review");

// Data panel
function esc(s){return s.replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c])}
function renderConds(edit){
  const box=$("conds");
  box.innerHTML=CONDS.map((c,i)=>edit===i
    ?`<input class="cond-in" id="condIn" value="${esc(c[0])}" aria-label="${__L("اسم الحالة")}">`
    :`<button type="button" class="cond" data-c="${i}" style="--k:var(${c[1]})" title="${__L("نقرتان لإعادة التسمية")}">${esc(c[0])}</button>`).join("")
    +(edit==="new"?__L(`<input class="cond-in" id="condIn" placeholder="حالة جديدة" aria-label="اسم الحالة الجديدة">`):"")
    +__L(`<button type="button" class="cond-add" id="condAdd" aria-label="إضافة حالة">+</button>`);
  const inp=$("condIn");
  if(inp){inp.focus();inp.select();
    const done=ok=>{if(inp.dataset.x)return;inp.dataset.x=1;const v=inp.value.trim();
      if(ok&&v){if(edit==="new")CONDS.push([v,"--c8"]);else CONDS[edit][0]=v}
      renderConds();renderData()};
    inp.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();done(true)}else if(e.key==="Escape")done(false)};
    inp.onblur=()=>done(true);}
  if(!edit&&edit!==0)renderCondState();
}
function renderCondState(){const x=d();SR.querySelectorAll(".cond").forEach(b=>b.setAttribute("aria-pressed",+b.dataset.c===x.cond))}
renderConds();
$("conds").addEventListener("dblclick",e=>{const b=e.target.closest(".cond");if(b)renderConds(+b.dataset.c)});
/* comp_sync_patch: تحديث المقارنات من بيانات الأصل */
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
  const st=document.createElement("style");st.textContent=`.cs-bar{align-items:center;gap:8px;margin:0 0 6px;padding:6px 10px;border:1px solid #f59e0b;border-radius:8px;background:#fef3c7;color:#92400e;font-size:11.5px;font-weight:600}.cs-bar:not([hidden]){display:flex}.cs-bar span{flex:1}.cs-bar button{font:inherit;font-size:11px;font-weight:700;cursor:pointer;border-radius:6px;padding:2px 10px;border:1px solid #f59e0b;background:#fff;color:#92400e}.cs-bar button:hover{background:#fde68a}.cs-bar .cs-x{padding:0 7px;border-color:transparent;background:transparent;font-size:14px;line-height:1}.cs-bar button:focus-visible{outline:2px solid #1d4ed8;outline-offset:1px}`;SR.appendChild(st);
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
function renderData(){
  const a=A[cur],x=d();if(__csFor!==__csKey(a)){__csFor=__csKey(a);if(__csRun(a,x))renderList()}if(!$("pVal").hidden)renderVal();
  if(SR.activeElement!==$("dName"))$("dName").value=x.desc||"";
  const p=score(x);
  $("dMeter").textContent=`${__L("اكتمال البيانات")} ${p}%`;$("dBar").style.width=p+"%";
  const pill=$("dPill");pill.className="pill "+(p===100?"ok":p>0?"part":"none");pill.textContent=p===100?__L("مكتمل"):p>0?__L("ناقص"):__L("لم يبدأ");
  renderCondState();
  $("qty").value=x.qty;
  const keys=specColsOf(x).filter(c=>c.kind!=="cond"&&c.kind!=="atype"&&c.kind!=="qty");
  renderSpecTable(x);
  const filled=keys.filter(c=>(x.specs[c.id]||"").trim()).length;
  $("specCount").textContent=`${filled} ${__L("من")} ${keys.length} ${__L("معبأة")}`;
  renderOcr();renderPlate();
  $("notes").value=x.notes;
  renderVoice();
  BODY.classList.toggle("is-dirty",isDirty(a));$("footNote").innerHTML=isDirty(a)?__L('<span class="dirty">تغييرات غير محفوظة</span> · <kbd>Ctrl</kbd>+<kbd>S</kbd> حفظ'):__L('كل التغييرات محفوظة · <kbd>Ctrl</kbd>+<kbd>Enter</kbd> للحفظ والتالي');
  persist();
}
function touch(){__csTouch();cstSync();renderData();renderList()}
// Valuation tab
/* localized_number_patch: الأرقام العربية والفارسية و«٫» + الكمية حتى 3 منازل عشرية */const num=v=>{if(typeof HOST.parseNumber==="function")return HOST.parseNumber(v);const n=parseFloat(String(v??"").replace(/[,٬\s]/g,"").replace(/[٠-٩]/g,d=>__L("٠١٢٣٤٥٦٧٨٩").indexOf(d)));return isFinite(n)?n:null};
function __avQty(v){const n=num(v);return n==null?0:Math.max(0,Math.round(n*1000)/1000)}
const money=n=>n==null?"—":n.toLocaleString("en-US",{maximumFractionDigits:2})+__L(" ريال");
const pct=v=>{const n=num(v);return n==null?null:Math.max(0,Math.min(100,n))};
function mktOf(x){const v=x.val||{};const p=num(v.price);if(p==null)return null;const c=num(v.count)??x.qty??1;const f=v.useF?pct(v.factor):null;return p*c*(f==null?1:1-f/100)}
/* valuation_year_patch: سنة التقييم الافتراضية = سنة تاريخ التقييم */function __avVy(){const y=Number(HOST.valuationYear);return Number.isInteger(y)&&y>1800&&y<2200?y:new Date().getFullYear()}
function costParts(x){const v=x.val||{},r=num(v.rcn);if(r==null)return null;const c=num(v.count)??x.qty??1,O=v.ov||{},A={};
  const ov_=k=>{if(["base","dc","ar"].includes(k))return null;const n=num(O[k]);return n==null?null:n};const pick=(k,a)=>{A[k]=a;const o=ov_(k);return o==null?a:o};
  const yr=num((x.specs||{}).year),life=num(v.life),vy=num(v.vyear)??__avVy();const fut=yr!=null&&yr>1800&&yr>vy;const age=pick("age",yr!=null&&yr>1800?Math.max(0,vy-yr):num(v.age));
  const auto=age!=null&&life>0?Math.min(1,age/life)*100:null,ov=pct(v.phys),phys=ov??auto??0,res=pct(v.res)??0;
  const S=v.cScrap?pick("S",r*res/100):0,base=pick("base",r-S),dep=pick("dep",base*phys/100),dc=pick("dc",base-dep);let u=dc;
  const fn=v.cFunc?pct(v.func)??0:0,afterF=v.cFunc?pick("afterF",u*(1-fn/100)):null;if(v.cFunc)u=afterF;
  const ec=v.cEcon?pct(v.econ)??0:0,afterE=v.cEcon?pick("afterE",u*(1-ec/100)):null;if(v.cEcon)u=afterE;
  const ar=v.cScrap?pick("ar",u+S):u;u=ar;
  const disf=v.cDis?pct(v.disf):null;A.dis=disf!=null?u*disf/100:null;const dis=v.cDis?num(v.dis)??A.dis??0:0,afterD=v.cDis?pick("afterD",u-dis):null;if(v.cDis)u=afterD;
  const neg=u<0;if(neg)u=0;return{r,c,age,life,auto,ov,phys,res,S,base,dep,dc,ar,fn,afterF,ec,afterE,disf,dis,afterD,unit:u,total:u*c,A,neg,future:fut&&ov_("age")==null}}
const costOf=x=>{const p=costParts(x);if(!p)return null;const f=(x.val||{}).useF?pct(x.val.factor):null;return p.total*(1-(f||0)/100)};
const methodOf=x=>(x.val&&x.val.method)==="cost"?"cost":"market";
function valOf(x){return methodOf(x)==="cost"?costOf(x):mktOf(x)}
/* final_value_patch: القيمة النهائية للأصل من HOST.assetFinalValue */function __avFinal(x){if(!x||!mChosen(x))return null;const o=opinionFor(x,methodOf(x));if(o==null)return null;const rn=(x.val||{}).rnd!==false,q=num(x.qty)??1;if(typeof HOST.assetFinalValue==="function"){const r=HOST.assetFinalValue({opinion:o,quantity:q,removeDecimals:rn});return r?r.total:null}const u=rn?Math.trunc(o+1e-9):Math.round(o*100)/100;return Math.round(u*q*100)/100}
function __avComplete(x){return !!(x&&x.val&&x.val.done)&&__avFinal(x)!=null}
let vTab="market";try{vTab=localStorage.getItem("assetReview.vTab")==="cost"?"cost":"market"}catch(e){}
/* method_view_patch: التبويبان للعرض فقط، والاعتماد بزر «اعتماد هذا الأسلوب» */
// الأصل الذي ضُبط له التبويب آخر مرة، وآخر (أصل، تبويب) ظهر
let __vtFor=null,__vtShA=null,__vtShT=null;
const __CVK=["cScrap","cFunc","cEcon","cDis"];
// تبويب للعرض فقط
function __vtShow(m){if(m!=="market"&&m!=="cost")return;vTab=m;try{localStorage.setItem("assetReview.vTab",m)}catch(e){}renderVal()}
// ظهور تبويب لأصل (انتقال إلى أصل أو إلى تبويب): ما يحتاجه العرض
function __vtShown(a,x){const k=a.id||a;if(__vtShA===k&&__vtShT===vTab)return;__vtShA=k;__vtShT=vTab;__vtOnShow(a,x)}
function __vtOnShow(a,x){__acSkip=false;if(vTab==="cost")__cstPrep(a,x)}
// أعمدة التكلفة الموحّدة لعرض تبويب التكلفة، في المسودة والمحفوظ معًا (لا «غير محفوظ»)؛ تعديل لم يُحفظ يبقى
function __cstPrep(a,x){if(!CST||!a||!x||!x.val||x.val.method==="cost")return;const s=a.saved&&a.saved.val;
  __CVK.forEach(k=>{if(!!x.val[k]===!!CST[k])return;if(s&&!!s[k]!==!!x.val[k])return;x.val[k]=CST[k];if(s)s[k]=CST[k]})}
// زر «اعتماد هذا الأسلوب» بعد التبويبين وشارة «حدد الأسلوب»
function __vaBtn(){let b=$("vAdopt");if(b)return b;const vt=SR.querySelector(".vtabs");if(!vt)return null;
  const st=document.createElement("style");st.textContent=`#vAdopt{height:28.9px;padding:0 9px;margin-inline-start:6px;border-radius:7.65px;font:inherit;font-size:11.05px;font-weight:700;white-space:nowrap;cursor:pointer;border:1.5px solid #f59e0b;background:#fef3c7;color:#92400e}#vAdopt:hover{background:#fde68a}#vAdopt.on{border-color:var(--accent);background:var(--accent-soft);color:var(--accent-ink);cursor:default}#vAdopt:focus-visible{outline:2px solid #1d4ed8;outline-offset:1px}#vAdopt.flash{animation:arvpk .9s ease 2}`;SR.appendChild(st);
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
const r2=n=>Math.round(n*100)/100;
/* comp_auto_patch: ثلاثة مقارنات تلقائية ببيانات الأصل */
// صفوف ‎__auto‎ لا تُحفظ ولا تُعدّ تغييرًا ولا تُصدَّر حتى أول تعديل في أي منها
function __acReal(v){return Array.isArray(v)&&v.some(r=>r&&r.__auto)?v.filter(r=>!(r&&r.__auto)):v}
let __acSkip=false;
function __acCan(){try{return typeof HOST.canEdit!=="function"||HOST.canEdit()!==false}catch(e){return false}}
function __acMake(a,x){if(!a||!x||__acSkip||vTab!=="market"||!__acCan())return false;const rows=compsOf(x);if(rows.length)return false;
  for(let i=0;i<3;i++)rows.push(__ccComp(x,{id:uid(),desc:"",price:"",bid:"",f:compSeed(x),src:"",url:"",__auto:1}));return true}
// أول تعديل في مقارن تلقائي: الثلاثة مقارنات عادية
function __acKeep(x){((x&&x.val&&x.val.comps)||[]).forEach(r=>{if(r&&r.__auto)delete r.__auto})}
function renderVal(){const a=A[cur],x=d();if(!x.val)x.val={price:"",count:"",factor:""};{const __k=a.id||a;if(__vtFor!==__k){__vtFor=__k;if(mChosen(x))vTab=x.val.method}}__vtShown(a,x);__acMake(a,x);
  $("vName").textContent=a.name;$("vCity").textContent=a.city;
  [["vPrice","price"],["vCount","count"],["vFactor","factor"]].forEach(([id,k])=>{if(SR.activeElement!==$(id))$(id).value=x.val[k]??""});
  $("vCount").placeholder=String(x.qty??1);
  const res=mktOf(x);$("vRes").textContent=money(res);
  renderCost(x);renderMC();__csBarSync();updOpinion(x);
  {const dn=__avComplete(x),b=$("vDone");b.setAttribute("aria-pressed",dn);b.classList.toggle("on",dn);b.innerHTML=dn?__L("✓ التقييم مكتمل"):__L("○ التقييم غير مكتمل");b.title=dn?__L("اضغط لإرجاعه غير مكتمل"):__L("اضغط لتحديده مكتملًا")}
  $("tMkt").setAttribute("aria-selected",vTab==="market");$("tCst").setAttribute("aria-selected",vTab==="cost");paneSync(x);
  const p=num(x.val.price),c=num(x.val.count)??x.qty??1,f=x.val.useF?num(x.val.factor):null;
  $("vUseF").checked=!!x.val.useF;$("vFactorCell").hidden=!x.val.useF;$("vMktGrid").classList.toggle("f3",!!x.val.useF);
  $("vFormula").textContent=p==null?__L("أدخل القيمة لحساب النتيجة"):`${p.toLocaleString("en-US")} × ${c}${f==null?"":" − "+f+"%"}`;
  $("expFolderL").textContent=cityF==="all"?__L("كل المجلدات"):__L("المجلد: ")+cityF;
  renderCmp();renderValSum()}
const fmtN=n=>n==null?"—":n.toLocaleString("en-US",{maximumFractionDigits:2});
const norm=s=>String(s).replace(/\s*\(\d+\)\s*$/,"").replace(/[أإآ]/g,"ا").replace(/ى/g,"ي").replace(/ة$/,"ه").replace(/\s+/g," ").trim();
function comps(a){const k=norm(a.name);return A.filter(b=>b!==a&&norm(b.name)===k).map(b=>({a:b,p:num((stOf(b).val||{}).price)})).filter(o=>o.p!=null)}
function renderCmp(){const a=A[cur],box=$("cmpBox"),cs=comps(a);box.hidden=!cs.length;if(!cs.length){box.innerHTML="";return}
  const ps=cs.map(o=>o.p),mn=Math.min(...ps),mx=Math.max(...ps),av=ps.reduce((s,p)=>s+p,0)/ps.length;
  box.innerHTML=`<div class="cmp-h"><span>${__L("مقارنات من أصول مشابهة (")}${cs.length})</span><button type="button" class="mini ai" id="useAvg">${__L("استخدام المتوسط")}</button></div>`
   +cs.map(o=>`<button type="button" class="cmp-r" data-vi="${A.indexOf(o.a)}"><span class="n">${esc(o.a.name)}</span><span class="c">${esc(o.a.city)}</span><b>${fmtN(o.p)}</b></button>`).join("")
   +`<div class="cmp-st"><div><span>${__L("الأقل")}</span><b>${fmtN(mn)}</b></div><div><span>${__L("المتوسط")}</span><b>${fmtN(av)}</b></div><div><span>${__L("الأعلى")}</span><b>${fmtN(mx)}</b></div></div><p class="cmp-n">${__L("سعر الوحدة لأصول بنفس الاسم داخل المشروع")}</p>`;
  $("useAvg").onclick=()=>{d().val.price=String(Math.round(av*100)/100);touch();renderVal()}}
// ---- Market comparables grid (column pairs shared across the project; rows per asset) ----
// Column widths (resize + fit to contents)
let COLW={mc:{},sp:{},cs:{}};try{const o=JSON.parse(localStorage.getItem("assetReview.colw")||"{}");if(o.mc)COLW.mc=o.mc;if(o.sp)COLW.sp=o.sp;if(o.cs)COLW.cs=o.cs}catch(e){}
const cwKeep=()=>{try{localStorage.setItem("assetReview.colw",JSON.stringify(COLW))}catch(e){}};
function setW(th,w){if(w){th.style.width=th.style.minWidth=th.style.maxWidth=w+"px"}else{th.style.width=th.style.maxWidth="";th.style.minWidth=th.dataset.mw||""}}
function wireCols(tbl,ns,keys){if(!tbl||!tbl.tHead)return;[...tbl.tHead.rows[0].cells].forEach((th,j)=>{const k=keys[j];if(k==null)return;th.dataset.ck=k;if(th.dataset.mw==null)th.dataset.mw=th.style.minWidth||"";setW(th,COLW[ns][k]);
  if(k!=="del"&&!th.querySelector(".crz")){const h=document.createElement("span");h.className="crz";h.title=__L("اسحب لتغيير عرض العمود · نقرتان للإرجاع");h.setAttribute("aria-hidden","true");th.appendChild(h)}});
  tbl.classList.toggle("cw",Object.keys(COLW[ns]).length>0)}
function fitCols(tbl,ns){if(!tbl)return;const cv=fitCols.c||(fitCols.c=document.createElement("canvas")),ctx=cv.getContext("2d");
  const meas=(el,t)=>{const cs=getComputedStyle(el);ctx.font=`${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;return ctx.measureText(t||"").width};
  [...tbl.tHead.rows[0].cells].forEach((th,j)=>{const k=th.dataset.ck;if(!k||k==="del")return;let m=0;
    const hin=th.querySelector("input,textarea");
    if(hin){const t=hin.value;m=(hin.tagName==="TEXTAREA"?Math.max(...t.split(/\s+/).map(w=>meas(hin,w)),meas(hin,t)/2+6):meas(hin,t))+18}
    else m=meas(th,(th.querySelector(".tl")||th).textContent.trim());
    if(th.querySelector(".grip"))m+=18;if(th.querySelector(".pair-ctl button"))m=Math.max(m,96);
    [...tbl.tBodies[0].rows].forEach(r=>{const c=r.cells[j];if(!c||c.colSpan>1)return;const i=c.querySelector("input,select");let t;if(i&&i.tagName==="SELECT")t=(i.selectedOptions[0]||{}).textContent||"—";else t=i?(i.value||i.placeholder):c.textContent.trim();m=Math.max(m,meas(i||c,t)+(i&&i.tagName==="SELECT"?22:0)+(c.querySelector(".kc span,.go,.bs")?26:0))});
    const w=Math.ceil(Math.max(k==="n"?30:48,m+24));COLW[ns][k]=w;setW(th,w)});
  tbl.classList.add("cw");cwKeep()}
[["mcBox","mc"],["specs","sp"],["cstBox","cs"]].forEach(([id,ns])=>{const box=$(id);
  box.addEventListener("pointerdown",e=>{const h=e.target.closest(".crz");if(!h)return;e.preventDefault();e.stopPropagation();const th=h.closest("th"),k=th.dataset.ck,x0=e.clientX,w0=th.getBoundingClientRect().width;
    h.setPointerCapture(e.pointerId);h.classList.add("on");BODY.classList.add("resizing","v");th.closest("table").classList.add("cw");
    const mv=ev=>{const w=Math.round(Math.max(40,w0+(x0-ev.clientX)*__S));COLW[ns][k]=w;setW(th,w)},up=()=>{h.classList.remove("on");BODY.classList.remove("resizing","v");h.removeEventListener("pointermove",mv);h.removeEventListener("pointerup",up);h.removeEventListener("pointercancel",up);cwKeep()};
    h.addEventListener("pointermove",mv);h.addEventListener("pointerup",up);h.addEventListener("pointercancel",up)});
  box.addEventListener("dblclick",e=>{const h=e.target.closest(".crz");if(!h)return;const th=h.closest("th");delete COLW[ns][th.dataset.ck];setW(th,null);th.closest("table").classList.toggle("cw",Object.keys(COLW[ns]).length>0);cwKeep()});
  box.addEventListener("dragstart",e=>{if(e.target.closest&&e.target.closest(".crz"))e.preventDefault()},true)});
// Value opinion: adopted comparable (or market unit value) minus liquidation %
const adoptedRow=x=>{const v=x.val||{};return v.adoptId?(v.comps||[]).find(r=>r.id===v.adoptId)||null:null};
function valOpinion(x){return opinionFor(x,methodOf(x))}
function mcSync(x){const ar=adoptedRow(x);if(ar){const a=cadj(ar,colsOf(x));if(a!=null&&x.val.price!==String(r2(a)))x.val.price=String(r2(a))}updOpinion(x)}
function opinionBase(x,m){const v=x.val||{};if(m==="cost"){const p=costParts(x);return p?p.unit:null}const ar=adoptedRow(x);return ar?cadj(ar,colsOf(x)):null}
/* cost_warn_patch: عمر 0 لسنة صنع لاحقة، والقيمة السالبة 0، مع تحذير على الأصل */function opinionFor(x,m){const b=opinionBase(x,m);if(b==null)return null;const v=x.val||{},f=v.useF?pct(v.factor):null;return Math.max(0,b*(1-(f||0)/100))}
function __avWarns(x,m){const v=x.val||{},W=[],NEG=__L("القيمة المحسوبة سالبة")+": "+__L("اعتُبرت")+" 0";if(m==="cost"){const p=costParts(x);if(p){if(num(v.life)==null)W.push(__L("العمر الافتراضي غير مُدخل"));if(p.future)W.push(__L("سنة الصنع بعد سنة التقييم")+": "+__L("اعتُبر العمر")+" 0");if(p.neg)W.push(NEG)}}else{const b=opinionBase(x,"market");if(b!=null&&b<0)W.push(NEG)}return W}
function __avWarnShow(x,m){const sp=$("specs");if(!sp)return;let w=$("avWarn");if(!w){w=document.createElement("div");w.id="avWarn";w.className="cst-hid";w.setAttribute("role","status");sp.insertAdjacentElement("afterend",w)}const W=__avWarns(x,m);w.style.display=W.length?"":"none";w.innerHTML=W.map(s=>`<span class="dirty">⚠ ${esc(s)}</span>`).join(" · ")}
function updOpinion(x){x=x||d();const v=x.val||{},m=mChosen(x)?methodOf(x):vTab,nom=!mChosen(x);__avWarnShow(x,m);
  {const sb=$("specs");if(sb)sb.classList.toggle("usef",!!v.useF);const cb=$("spUseF");if(cb)cb.checked=!!v.useF;const fi=$("spF");if(fi){if(SR.activeElement!==fi)fi.value=v.factor??"";const fn=num(fi.value);fi.closest("td").classList.toggle("neg",fn!=null&&fn>0)}
   const rn=v.rnd!==false;sb&&sb.classList.toggle("rnd",rn);const rc=$("spRnd");if(rc)rc.checked=rn;
   {const tt=$("spTot");if(tt){const o=nom?null:opinionFor(x,m),q=num(x.qty)??1;if(o==null){tt.textContent="—";tt.classList.add("muted")}else{const u=rn?Math.trunc(o+1e-9):Math.round(o*100)/100,t=Math.round(u*q*100)/100;tt.textContent=rn?fmtN(t):t.toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});tt.classList.remove("muted");tt.closest("td").title=`${fmtN(u)} × ${q}`}}}
   const opr=$("spOpR");if(opr){const o=nom?null:opinionFor(x,m);opr.textContent=o==null?"—":rn?fmtN(Math.trunc(o+1e-9)):(Math.round(o*100)/100).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});opr.classList.toggle("muted",o==null)}
   const op=$("spOp");if(op){const o=nom?null:opinionFor(x,m);op.textContent=o==null?"—":(Math.round(o*100)/100).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});op.classList.toggle("muted",o==null);op.closest("td").title=o==null?(m==="cost"?__L("أكمل بيانات أسلوب التكلفة"):__L("اعتمد مقارنًا من جدول المقارنات (✓)")):money(o)}}
  if($("vOp")){$("vopUse").checked=!!v.useF;$("vopFCell").hidden=!v.useF;$("vOp").classList.toggle("f",!!v.useF);
    const fi=$("vopF");if(SR.activeElement!==fi)fi.value=v.factor??"";const fn=num(fi.value);$("vopFCell").classList.toggle("neg",fn!=null&&fn>0);
    $("vopBaseL").textContent=m==="cost"?__L("قيمة الوحدة (أسلوب التكلفة)"):adoptedRow(x)?__L("قيمة الوحدة (المقارن المعتمد)"):__L("قيمة الوحدة (أسلوب السوق)");
    const b=opinionBase(x,m);$("vopBase").textContent=b==null?"—":money(b);const o=nom?null:opinionFor(x,m);$("vopVal").textContent=o==null?"—":money(o);$("vopVal").classList.toggle("muted",o==null)}
  const vp=$("vPrice");if(vp&&SR.activeElement!==vp)vp.value=(x.val||{}).price??"";const vr=$("vRes");if(vr)vr.textContent=money(mktOf(x))}
// Custom always-visible horizontal scrollbar (RTL aware)
function hbar(sc,bar){if(!sc||!bar)return;const th=bar.firstElementChild;
  const upd=()=>{const sw=sc.scrollWidth,cw=sc.clientWidth,need=sw>cw+1;bar.hidden=!need;if(!need)return;const bw=bar.clientWidth,tw=Math.max(36,bw*cw/sw),max=sw-cw,pos=max?Math.min(1,Math.abs(sc.scrollLeft)/max):0;th.style.width=tw+"px";th.style[RTL?"right":"left"]=(pos*(bw-tw))+"px"};
  bar.upd=upd;sc.onscroll=upd;
  th.onpointerdown=e=>{e.preventDefault();e.stopPropagation();th.setPointerCapture(e.pointerId);bar.classList.add("on");const x0=e.clientX,s0=Math.abs(sc.scrollLeft),bw=bar.clientWidth,tw=th.offsetWidth,max=sc.scrollWidth-sc.clientWidth;
    const mv=ev=>{const ns=Math.max(0,Math.min(max,s0+(x0-ev.clientX)*__S*max/Math.max(1,bw-tw)));sc.scrollLeft=RTL?-ns:ns},up=()=>{bar.classList.remove("on");th.removeEventListener("pointermove",mv);th.removeEventListener("pointerup",up);th.removeEventListener("pointercancel",up)};
    th.addEventListener("pointermove",mv);th.addEventListener("pointerup",up);th.addEventListener("pointercancel",up)};
  bar.onpointerdown=e=>{if(e.target===th)return;const r=bar.getBoundingClientRect(),pos=(RTL?r.right-e.clientX:e.clientX-r.left)/r.width;sc.scrollTo({left:__S*-Math.max(0,pos*sc.scrollWidth-sc.clientWidth/2),behavior:"smooth"})};
  if(sc._ro)sc._ro.disconnect();sc._ro=new ResizeObserver(upd);sc._ro.observe(sc);if(sc.firstElementChild)sc._ro.observe(sc.firstElementChild);upd()}
let mcLock=false;const MCO={hp:false,hb:false,hd:true,hs:true,hu:true};let MCZ=1;try{MCZ=+localStorage.getItem("assetReview.mcZ")||1}catch(e){}let mcPopOpen=false;
// Asset types: each type defines the technical columns of the asset and the comparables columns
const CATALOG=[["atype",__L("نوع الأصل")],["maker",__L("العلامة التجارية")],["model",__L("الموديل")],["serial",__L("الرقم التسلسلي")],["year",__L("سنة الصنع")],["cond",__L("الحالة"),"cond"],["qty",__L("الكمية"),"qty"],["power",__L("الحجم / القدرة")],["loc",__L("الموقع")],["odo",__L("عداد المسافة (كم)")],["hrs",__L("عداد الساعات")],["vin",__L("رقم الهيكل")],["plate",__L("رقم اللوحة")],["color",__L("اللون")],["fuel",__L("نوع الوقود")],["trans",__L("ناقل الحركة")],["weight",__L("الوزن")],["dims",__L("الأبعاد")],["origin",__L("بلد الصنع")],["volt",__L("الجهد الكهربائي")]];
let CATS=CATALOG.map(c=>Object.assign({id:c[0],label:c[1],hidden:false},c[2]?{kind:c[2]}:{}));
const NOK_DEF=["atype","serial","loc","vin","plate"],MCH_DEF=["serial","vin","plate"];
const mkCol=(id,o,cat)=>{const k=(cat||CATS).find(q=>q.id===id);const c=k?[k.id,k.label,k.kind]:(CATALOG.find(q=>q[0]===id)||[id,id]);return Object.assign({id,label:c[1],kl:null,base:false,hidden:false,cmp:false,nok:NOK_DEF.includes(id),mch:MCH_DEF.includes(id)},c[2]?{kind:c[2]}:{},o||{})};
const B={base:true},BC={base:true,cmp:true};
function defCols(t){const a=defCols0(t),i=a.findIndex(c=>c.id==="cond");a.splice(i+1,0,mkCol("qty",{base:true,nok:true,mch:true}));return [mkCol("atype",BC),...a]}
function defCols0(t){
  if(t==="car")return[mkCol("maker",BC),mkCol("model",BC),mkCol("year",BC),mkCol("cond",BC),mkCol("odo",BC),mkCol("vin"),mkCol("plate",{hidden:true}),mkCol("color"),mkCol("fuel",{hidden:true}),mkCol("trans",{hidden:true}),mkCol("loc")];
  if(t==="machine")return[mkCol("maker",BC),mkCol("model",B),mkCol("serial",B),mkCol("year",BC),mkCol("cond",BC),mkCol("power",BC),mkCol("hrs",BC),mkCol("loc")];
  return[mkCol("maker",BC),mkCol("model",B),mkCol("serial",B),mkCol("year",BC),mkCol("cond",BC),mkCol("power",BC),mkCol("loc")]}
// Category templates: the defaults that will come from the control panel (separate page, later).
// Each project keeps its own copy (TYPES) that the valuer can customise without changing the templates.
const TPL_CAT={general:["atype","maker","model","serial","year","cond","qty","power","loc","weight","dims","origin","volt"],car:["atype","maker","model","year","cond","qty","odo","vin","plate","color","fuel","trans","loc","origin"],machine:["atype","maker","model","serial","year","cond","qty","power","hrs","loc","weight","dims","origin","volt"]};
const TEMPLATES={general:{name:__L("عام")},car:{name:__L("سيارات")},machine:{name:__L("مكائن ومعدات")},computer:{name:__L("أجهزة كمبيوتر")},furniture:{name:__L("أثاث")},appliance:{name:__L("أجهزة منزلية")}};
TPL_CAT.computer=TPL_CAT.furniture=TPL_CAT.appliance=TPL_CAT.general;
const ATL_DEF={general:[__L("مكيف"),__L("مولد كهربائي"),__L("مضخة")],car:[__L("مركبة"),__L("معدة ثقيلة"),__L("كرين"),__L("بلدوزر"),__L("شاحنة"),__L("رافعة شوكية")],machine:[__L("مصنع"),__L("خط إنتاج"),__L("آلة"),__L("معدة")],computer:[__L("لابتوب"),__L("جهاز مكتبي"),__L("جهاز لوحي"),__L("شاشة"),__L("طابعة")],furniture:[__L("غرفة نوم"),__L("سرير"),__L("قطعة أثاث"),__L("مكتب"),__L("كنب")],appliance:[__L("غسالة"),__L("ثلاجة"),__L("فرن"),__L("مكيف"),__L("ميكروويف")]};
function tplCat(t){return(TPL_CAT[t]||TPL_CAT.general).map(id=>{const c=CATALOG.find(q=>q[0]===id)||[id,id];return Object.assign({id,label:c[1],hidden:false},c[2]?{kind:c[2]}:{})})}
function fromTemplate(t,id,name){return{id:id||t,name:name||(TEMPLATES[t]||TEMPLATES.general).name,tpl:TEMPLATES[t]?t:"general",cols:defCols(TEMPLATES[t]?t:"general"),cat:tplCat(t),trash:[]}}
const BUILTIN=["general","car","machine","computer","furniture","appliance"];
let TYPES=BUILTIN.map(t=>fromTemplate(t));
const atl=T=>Array.isArray(T.alist)?T.alist:(T.alist=(BUILTIN.includes(T.id)?ATL_DEF[T.tpl]||[]:[]).slice());
const typeOf=x=>TYPES.find(t=>t.id===((x&&x.val)||{}).ctype)||TYPES[0];
const specColsOf=x=>typeOf(x).cols.filter(c=>!c.hidden&&!c.mco);
const colsOf=x=>typeOf(x).cols.filter(c=>!c.hidden&&!c.mch&&c.kind!=="qty");
let CF=colsOf(null);
const kLabel=f=>f.kl||(__L("معامل ")+f.label);
const compsOf=x=>{if(!x.val)x.val={price:"",count:"",factor:""};return x.val.comps||(x.val.comps=[])};
const csum=(r,cols=CF)=>cols.reduce((s,f)=>s+(f.nok?0:(num(((r.f||{})[f.id]||{}).k)||0)),0);
const effBasis=r=>{if(MCO.hb)return "price";if(MCO.hp)return "bid";const a=num(r.price)!=null,b=num(r.bid)!=null;if(r.basis==="price"&&a)return "price";if(r.basis==="bid"&&b)return "bid";return b?"bid":a?"price":(r.basis||"bid")};
const basePrice=r=>num(effBasis(r)==="bid"?r.bid:r.price);
const cadj=(r,cols=CF)=>{const p=basePrice(r);return p==null?null:p*(1+csum(r,cols)/100)};
const cavg=x=>{const cl=colsOf(x),l=((x.val||{}).comps||[]).map(r=>cadj(r,cl)).filter(v=>v!=null);return l.length?l.reduce((s,v)=>s+v,0)/l.length:null};
const sgn=n=>(n>0?"+":n<0?"−":"")+r2(Math.abs(n))+__L("٪");
const safeUrl=u=>{u=String(u||"").trim();return /^https?:\/\/\S+$/i.test(u)?u:null};
const CHR='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>',CHL='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 6l-6 6 6 6"/></svg>';
function mcCalc(){const x=d(),rows=compsOf(x),box=$("mcBox");CF=colsOf(x);
  rows.forEach((r,i)=>{const s=csum(r),a=cadj(r),sc=box.querySelector(`[data-sum="${i}"]`),ac=box.querySelector(`[data-adj="${i}"]`);
    if(sc){sc.textContent=sgn(s);sc.className="calc "+(s>0?"pos":s<0?"neg":"")}if(ac){ac.textContent=fmtN(a);ac.classList.toggle("muted",a==null)}
    const go=box.querySelector(`[data-go="${i}"]`);if(go){const u=safeUrl(r.url);go.hidden=!u;if(u)go.href=u}});
  box.querySelectorAll('input[data-t="k"]').forEach(inp=>{const v=num(inp.value),td=inp.closest("td");td.classList.toggle("neg",v!=null&&v<0);td.classList.toggle("pos",v!=null&&v>0)});
  rows.forEach((r,i)=>{const eb=effBasis(r);box.querySelectorAll(`td.pc [data-r="${i}"][data-bs]`).forEach(bt=>{const on=bt.dataset.bs===eb;bt.setAttribute("aria-pressed",on);bt.closest("td").classList.toggle("sel",on)})});
  mcSync(x);box.querySelectorAll("tr.adopted [data-adj]").forEach(c=>c.classList.add("adv"));
  const av=cavg(x),el=$("mcAvg");if(el)el.textContent=av==null?"—":money(av)}
function mcFill(x){const box=$("mcBox"),rows=compsOf(x),sub=x.val.subj||{};
  box.querySelectorAll("input[data-t],select[data-t]").forEach(el=>{if(el===SR.activeElement)return;const t=el.dataset.t,r=el.dataset.r;let v;
    if(r==="s")v=sub[el.dataset.f];else{const row=rows[+r];if(!row)return;v=(t==="v"||t==="k")?(((row.f||{})[el.dataset.f]||{})[t]):row[t]}
    v=v??"";if(el.value!==String(v))el.value=v});
  box.querySelectorAll("[data-h]").forEach(el=>{if(el===SR.activeElement)return;const f=CF.find(c=>c.id===el.dataset.h);if(!f)return;const v=el.dataset.hk==="label"?f.label:kLabel(f);if(el.value!==v)el.value=v})}
// ---- مقارن جديد ببيانات الأصل (comp_seed_patch) ----
// قيم الأصل في الأعمدة المشتركة مع جدول المقارنات (نفس ما يعرضه صف «الأصل محل التقييم»)
function compSeed(x){const f={};colsOf(x).forEach(c=>{if(c.mco||c.kind==="atype")return;
  const v=c.kind==="cond"?(x.cond!=null&&CONDS[x.cond]?CONDS[x.cond][0]:""):String((x.specs||{})[c.id]??"").trim();if(v)f[c.id]={v}});return f}
/* comp_cond_patch: نسبة الحالة تلقائيًا في جدول المقارنات */
// خانة % لعمود «الحالة» في المقارن = HOST.conditionAdjustment(حالة الأصل، حالة المقارن). ‎true‎ إن تغيّرت.
const __ccName=i=>i!=null&&CONDS[i]?CONDS[i][0]:"";
const __ccCol=x=>colsOf(x).find(c=>c.kind==="cond"&&!c.nok);
function __ccSet(x,r,c){if(typeof HOST.conditionAdjustment!=="function")return false;
  const v=String(((r.f||{})[c.id]||{}).v||"").trim(),p=HOST.conditionAdjustment(__ccName(x.cond),v);if(p==null||!isFinite(p))return false;
  const f=r.f||(r.f={}),o=f[c.id]||(f[c.id]={}),k=String(p);if(String(o.k??"")===k)return false;o.k=k;return true}
// مقارن واحد (تغيّرت حالته، أو جديد)
function __ccComp(x,r){const c=__ccCol(x);if(c)__ccSet(x,r,c);return r}
// كل مقارنات الأصل بعد تغيّر حالته عن ‎prev‎ (اسم الحالة قبل التغيير)
function __ccAsset(x,prev){if(__ccName(x.cond)===prev)return;const c=__ccCol(x);if(!c)return;let n=0;
  ((x.val||{}).comps||[]).forEach(r=>{const __pk=((r.f||{})[c.id]||{}).k;if(__ccSet(x,r,c)){n++;__csNoteK(x,r,c,__pk)}});if(n&&$("mcBox").innerHTML)renderMC(true)}
function renderMC(force){const box=$("mcBox");box.hidden=vTab!=="market";if(box.hidden)return;
  const x=d(),rows=compsOf(x),sub=x.val.subj||(x.val.subj={});rows.forEach(r=>{if(!r.id)r.id=uid()});CF=colsOf(x);const TY=typeOf(x);
  const sig=[cur,TY.id,TY.name,CF.map(f=>f.nok?"n":"k").join(""),CF.map(f=>f.id+(f.kind==="cond"?"":String(x.specs[f.id]||""))).join(";"),x.cond,rows.map(r=>r.id).join(","),CF.map(f=>f.id).join(","),x.val.adoptId||""].join("|");
  if(!force&&box.innerHTML&&(mcLock||box.contains(SR.activeElement)||box.dataset.sig===sig)){if(box.dataset.sig===sig)mcFill(x);mcCalc();return}
  box.dataset.sig=sig;
  const cell=(r,t,f,v,cls,ph,extra)=>`<td${cls?` class="${cls}"`:""}><input data-r="${r}" data-t="${t}"${f?` data-f="${esc(f)}"`:""} value="${esc(String(v??""))}"${ph?` placeholder="${ph}"`:""}${t==="price"||t==="k"?' inputmode="decimal" dir="ltr" style="text-align:right"':""}${extra||""}></td>`;
  const fh=CF.map((f,j)=>`<th class="fa" data-col="${j}" style="min-width:128px"><div class="pair-ctl"><span class="dh" draggable="true" data-dg="${j}" title="${__L("اسحب لتحريك العمود ومعامله معًا")}" aria-hidden="true">⋮⋮</span><button type="button" data-mv="${j}" data-d="-1" title="${__L("تحريك يمينًا")}" aria-label="${__L("تحريك")} ${esc(f.label)} ${__L("ومعامله يمينًا")}" ${j===0?"disabled":""}>${CHR}</button><button type="button" data-mv="${j}" data-d="1" title="${__L("تحريك يسارًا")}" aria-label="${__L("تحريك")} ${esc(f.label)} ${__L("ومعامله يسارًا")}" ${j===CF.length-1?"disabled":""}>${CHL}</button><button type="button" class="rmf" data-rmf="${j}" title="${__L("إخفاء من المقارنات فقط (يبقى في بيانات الأصل)")}" aria-label="${__L("إخفاء")} ${esc(f.label)} ${__L("من المقارنات")}"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A9.9 9.9 0 0112 6c6.5 0 10 6 10 6a17 17 0 01-3.1 3.9M6.6 6.6C3.8 8.3 2 12 2 12s3.5 6 10 6c1.7 0 3.2-.4 4.5-1"/></svg></button>${f.base?"":`<button type="button" class="rmf del" data-delf="${j}" title="${__L("حذف العمود من الأصل والمقارنات")}" aria-label="${__L("حذف")} ${esc(f.label)}">×</button>`}</div><input data-h="${esc(f.id)}" data-hk="label" value="${esc(f.label)}" aria-label="${__L("عنوان العمود")}"></th>${f.nok?"":`<th class="k" data-col="${j}" style="min-width:58px" title="${esc(kLabel(f))} ${__L("(نسبة التسوية)")}"><div class="pair-ctl"></div><span class="kh">${hlIn("mc:k:"+f.id,"%")}</span></th>`}`).join("");
  const N=2+(MCO.hd?0:1)+(MCO.hp?0:1)+(MCO.hb?0:1)+CF.reduce((n,f)=>n+(f.nok?1:2),0)+2+(MCO.hs?0:1)+(MCO.hu?0:1);
  const urlCell=(i,r,u)=>`<td class="url"><div><input data-r="${i}" data-t="url" value="${esc(String(r.url||""))}" placeholder="https://" dir="ltr"><a class="go" data-go="${i}" target="_blank" rel="noopener noreferrer" ${u?`href="${esc(u)}"`:"hidden"} title="${__L("فتح الرابط")}" aria-label="${__L("فتح رابط المصدر")}">↗</a></div></td>`;
  const pcell=(i,t,v,sel)=>`<td class="pc${sel?" sel":""}" data-pc="${t}"><div class="pcw"><button type="button" tabindex="-1" class="bs" data-bs="${t}" data-r="${i}" aria-pressed="${sel}" title="${t==="bid"?__L("اعتماد السوم في التسويات"):__L("اعتماد السعر المطلوب في التسويات")}"></button><input data-r="${i}" data-t="${t}" value="${esc(String(v??""))}" placeholder="${t==="bid"?"—":"0"}" inputmode="decimal" dir="ltr" style="text-align:right"></div></td>`;rows.forEach(r=>{if(!r.id)r.id=uid()});
  const body=`<tr class="subj"><td class="n">—</td>${MCO.hd?__L('<td class="lbl">الأصل</td>'):__L('<td></td><td class="lbl">الأصل محل التقييم</td>')}${MCO.hp?"":'<td class="calc muted">—</td>'}${MCO.hb?"":'<td class="calc muted">—</td>'}${CF.map(f=>{const sv=f.kind==="atype"?typeOf(x).name:f.kind==="cond"?(x.cond!=null&&CONDS[x.cond]?CONDS[x.cond][0]:""):String(x.specs[f.id]||"").trim();return `<td class="lbl" title="${__L("من البيانات الفنية للأصل")}">${sv?esc(sv):'<span class="muted">—</span>'}</td>${f.nok?"":'<td class="k calc muted">—</td>'}`}).join("")}<td class="calc muted">—</td><td class="calc muted">—</td>${MCO.hs?"":"<td></td>"}${MCO.hu?"":"<td></td>"}</tr>`
   +(rows.length?rows.map((r,i)=>{const sm=csum(r),a=cadj(r),u=safeUrl(r.url);const on=r.id===x.val.adoptId,eb=effBasis(r);return `<tr class="${on?"adopted":""}"><td class="n"><span>${i+1}</span><button type="button" class="rmr" data-rmr="${i}" title="${__L("حذف المقارن")}" aria-label="${__L("حذف المقارن")} ${i+1}">×</button></td><td class="adc"><button type="button" class="adp ${on?"on":""}" data-adp="${i}" aria-pressed="${on}" title="${on?__L("المقارن المعتمد لرأي القيمة"):__L("اعتماد هذا المقارن لرأي القيمة")}">✓</button></td>${MCO.hd?"":cell(i,"desc",0,r.desc,"",__L("وصف المقارن"))}${MCO.hp?"":pcell(i,"price",r.price,eb==="price")}${MCO.hb?"":pcell(i,"bid",r.bid,eb==="bid")}${CF.map(f=>{const o=(r.f||{})[f.id]||{};const kv=num(o.k);return (f.id==="atype"?`<td class="sp-cond"><button type="button" class="cc-cell mcc" data-atr="${i}" aria-haspopup="true" aria-label="${__L("نوع الأصل: اختر من القائمة")}"><span class="${o.v?"":"ph"}">${o.v?esc(o.v):__L("اختر النوع")}</span><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></td>`:f.kind==="cond"?`<td class="sp-cond"><button type="button" class="cc-cell mcc" data-ccr="${i}" aria-haspopup="true" aria-label="${__L("الحالة: اختر من القائمة")}"><span class="${o.v?"":"ph"}">${o.v?esc(o.v):__L("اختر الحالة")}</span><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></td>`:cell(i,"v",f.id,o.v,"","—"))+(f.nok?"":`<td class="k${kv<0?" neg":kv>0?" pos":""}"><div class="kc"><input data-r="${i}" data-t="k" data-f="${esc(f.id)}" value="${esc(String(o.k??""))}" placeholder="0" inputmode="decimal" dir="ltr"><span>%</span></div></td>`)}).join("")}<td class="calc ${sm>0?"pos":sm<0?"neg":""}" data-sum="${i}">${sgn(sm)}</td><td class="calc ${a==null?"muted":""}" data-adj="${i}">${fmtN(a)}</td>${MCO.hs?"":cell(i,"src",0,r.src,"",__L("مثال: حراج"))}${MCO.hu?"":urlCell(i,r,u)}</tr>`}).join("")
   :`<tr><td colspan="${N}" class="empty">${__L("لا توجد مقارنات لهذا الأصل بعد. أضف أول مقارن.")}</td></tr>`);
  box.innerHTML=`<div class="mc-h"><h3>${__L("جدول المقارنات والتسويات")}</h3><span class="mc-type">${__L("الفئة:")} <b>${esc(TY.name)}</b></span><div class="zgrp" role="group" aria-label="${__L("حجم جدول المقارنات")}"><button type="button" id="mcZo" title="${__L("تصغير الجدول")}" aria-label="${__L("تصغير الجدول")}" ${MCZ<=.4?"disabled":""}>−</button><span id="mcZv" title="${__L("انقر للرجوع إلى 100%")}" style="cursor:pointer">${Math.round(MCZ*100)}%</span><button type="button" id="mcZi" title="${__L("تكبير الجدول")}" aria-label="${__L("تكبير الجدول")}" ${MCZ>=1.4?"disabled":""}>+</button></div><button type="button" class="mini fitall${FITS.mc?" on":""}" id="mcZFit" title="${__L("عرض هذا الجدول كاملًا · يبقى مفعّلًا ويتكيّف تلقائيًا مع طي اللوحات · اضغط مرة أخرى للإلغاء")}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/></svg>${__L("عرض كامل")}</button><span class="sp-opt mc-opt"><button type="button" class="mini" id="mcOptBtn" aria-haspopup="true" aria-expanded="${mcPopOpen}" title="${__L("أعمدة المقارنات")}" aria-label="${__L("أعمدة المقارنات")}">${__L("⚙ الأعمدة")}</button><div class="sp-pop mc-pop" id="mcPop"${mcPopOpen?"":" hidden"}><fieldset><legend>${__L("أعمدة السعر (أساسية)")}</legend><label class="spc"><input type="checkbox" data-mco="hp" ${MCO.hp?"":"checked"}><span>${__L("السعر المطلوب")}</span></label><label class="spc"><input type="checkbox" data-mco="hb" ${MCO.hb?"":"checked"}><span>${__L("السوم")}</span></label></fieldset><fieldset><legend>${__L("أعمدة خارج بيانات الأصل")}</legend><label class="spc"><input type="checkbox" data-mco="hd" ${MCO.hd?"":"checked"}><span>${__L("الوصف")}</span></label><label class="spc"><input type="checkbox" data-mco="hs" ${MCO.hs?"":"checked"}><span>${__L("المصدر")}</span></label><label class="spc"><input type="checkbox" data-mco="hu" ${MCO.hu?"":"checked"}><span>${__L("رابط المصدر")}</span></label></fieldset><fieldset><legend>${__L("أعمدة بيانات الأصل في المقارنات")}</legend>${typeOf(x).cols.filter(c=>!c.hidden&&c.kind!=="qty").map(c=>`<label class="spc"><input type="checkbox" data-mch="${esc(c.id)}" ${c.mch?"":"checked"}><span>${esc(c.label)}</span></label>`).join("")}</fieldset><p class="exp-n">${__L("إلغاء التحديد يخفي العمود من المقارنات فقط ويبقى في بيانات الأصل.")}</p></div></span><button type="button" class="mini" id="mcFit" title="${__L("ضبط عرض الأعمدة على محتواها · نقرتان على حد العمود لإرجاعه")}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3M4 5v14M20 5v14"/></svg>${__L("احتواء")}</button><small>${__L("المعامل نسبة مئوية (+ أو −) تُطبَّق على سعر المقارن · الأعمدة مطابقة للبيانات الفنية للأصل")}</small></div>
   <div class="mc-wrap"><table class="mct"><thead><tr><th data-mk="n">${hlIn("mc:n","#")}</th><th data-mk="adopt" style="min-width:52px" title="${__L("المقارن المعتمد لرأي القيمة")}">${hlIn("mc:adopt",__L("معتمد"))}</th>${MCO.hd?"":`<th data-mk="desc" style="min-width:150px">${hlIn("mc:desc",__L("الوصف"))}</th>`}${MCO.hp?"":`<th data-mk="price" style="min-width:110px" title="${__L("السعر المعروض من البائع")}">${hlIn("mc:price",__L("السعر المطلوب"))}</th>`}${MCO.hb?"":`<th data-mk="bid" style="min-width:110px" title="${__L("آخر سوم (عرض شراء). إذا وُجد يُعتمد تلقائيًا")}">${hlIn("mc:bid",__L("السوم"))}</th>`}${fh}<th data-mk="sum" style="min-width:86px">${hlIn("mc:sum",__L("مجموع المعاملات"))}</th><th data-mk="after" style="min-width:112px">${hlIn("mc:after",__L("القيمة بعد التسويات"))}</th>${MCO.hs?"":`<th data-mk="src" style="min-width:110px">${hlIn("mc:src",__L("المصدر"))}</th>`}${MCO.hu?"":`<th data-mk="url" style="min-width:160px">${hlIn("mc:url",__L("رابط المصدر"))}</th>`}</tr></thead><tbody>${body}</tbody><tfoot id="mcFoot"></tfoot></table></div><datalist id="condList">${CONDS.map(c=>`<option value="${esc(c[0])}"></option>`).join("")}</datalist><div class="hbar" id="mcHBar" hidden><i></i></div>
   <div class="mc-f"><button type="button" class="mini" id="mcAddR">${__L("+ مقارن")}</button>${rows.length?__L('<button type="button" class="mini mc-clr" id="mcClr">حذف كل المقارنات</button>'):""}<button type="button" class="mini" id="mcAddF" title="${__L("عمود يظهر في جدول المقارنات فقط")}">${__L("+ عمود")}</button></div>`;
  box.style.setProperty("--mz",MCZ);
  requestAnimationFrame(()=>hbar(box.querySelector(".mc-wrap"),$("mcHBar")));
  wireCols(box.querySelector(".mct"),"mc",["n","adp",...(MCO.hd?[]:["desc"]),...(MCO.hp?[]:["price"]),...(MCO.hb?[]:["bid"]),...CF.flatMap(f=>f.nok?[f.id+":v"]:[f.id+":v",f.id+":k"]),"sum","adj",...(MCO.hs?[]:["src"]),...(MCO.hu?[]:["url"])]);
  mcCalc()}
{const box=$("mcBox");
 box.addEventListener("input",e=>{const el=e.target;
   if(el.dataset.h){const f=CF.find(c=>c.id===el.dataset.h);if(!f)return;const v=el.value;
     if(el.dataset.hk==="label"){f.label=v;if(!f.kl){const ki=box.querySelector(`[data-h="${CSS.escape(f.id)}"][data-hk="kl"]`);if(ki)ki.value=kLabel(f)}}
     else f.kl=v.trim()&&v.trim()!==(__L("معامل ")+f.label)?v:null;
     persist();return}
   const t=el.dataset.t;if(!t)return;const x=d(),v=el.value;
   if(el.dataset.r==="s"){(x.val.subj||(x.val.subj={}))[el.dataset.f]=v;return}
   const r=compsOf(x)[+el.dataset.r];if(!r)return;if(r.__auto)__acKeep(x);
   if(t==="v"||t==="k"){const f=(r.f||(r.f={}));(f[el.dataset.f]||(f[el.dataset.f]={}))[t]=v}else r[t]=v;
   mcCalc()});
 box.addEventListener("change",e=>{
   if(e.target.dataset.mch){const c=typeOf(d()).cols.find(q=>q.id===e.target.dataset.mch);if(c){c.mch=!e.target.checked;persist();renderMC(true);renderSpBar(d())}return}
   if(e.target.dataset.mco){const k=e.target.dataset.mco,o=k==="hp"?"hb":k==="hb"?"hp":null;if(o&&!e.target.checked&&MCO[o]){e.target.checked=true;toast(__L("يجب أن يبقى عمود سعر واحد على الأقل"));return}MCO[k]=!e.target.checked;persist();renderMC(true);touch();return}
   if(e.target.dataset.t){mcLock=true;try{touch()}finally{mcLock=false}}else if(e.target.dataset.h){const el=e.target;if(el.dataset.hk==="label"&&!el.value.trim()){const f=CF.find(c=>c.id===el.dataset.h);if(f){f.label=__L("عمود");el.value=f.label}}persist();$("specs").dataset.sig="";renderSpecTable(d())}});
 box.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const x=d(),rows=compsOf(x);
   if(b.dataset.ccr!==undefined){e.stopPropagation();openCondPop(b,{kind:"comp",r:+b.dataset.ccr});return}
   if(b.dataset.atr!==undefined){e.stopPropagation();openAtPop(b,{kind:"comp",r:+b.dataset.atr});return}
   if(b.id==="mcZo"||b.id==="mcZi"){FITS.mc=false;mcZSet(Math.round((MCZ+(b.id==="mcZi"?.1:-.1))*10)/10);return}
   if(b.id==="mcZFit"){fitOne("mc");return}
   if(b.id==="mcOptBtn"){mcPopOpen=!mcPopOpen;$("mcPop").hidden=!mcPopOpen;b.setAttribute("aria-expanded",mcPopOpen);return}
   if(b.id==="mcClr"){arm(b,()=>{rows.splice(0,rows.length);x.val.adoptId=null;__acSkip=true;renderMC(true);touch();toast(__L("تم حذف كل المقارنات"))});return}
   if(b.id==="mcFit"){fitCols(box.querySelector(".mct"),"mc");return}
   if(b.id==="mcAddR"){__acKeep(x);rows.push(__ccComp(x,{id:uid(),desc:"",price:"",bid:"",f:compSeed(x),src:"",url:""}));renderMC(true);touch();const tr=box.querySelectorAll("tbody tr");const lt=tr[tr.length-1];const f=lt&&lt.querySelector("input[data-t]");if(f)f.focus();return}
   if(b.id==="mcAddF"){const f={id:uid(),label:__L("عمود ")+(CF.length+1),kl:null,base:false,hidden:false,cmp:true,nok:true,mco:true};typeOf(x).cols.push(f);renderMC(true);persist();$("specs").dataset.sig="";renderSpecTable(x);const h=box.querySelector(`[data-h="${f.id}"][data-hk="label"]`);if(h){h.focus();h.select()}return}
   if(b.dataset.mv!==undefined){const j=+b.dataset.mv,k=j+(+b.dataset.d);if(k<0||k>=CF.length)return;const tc=typeOf(x).cols,ia=tc.indexOf(CF[j]),ib=tc.indexOf(CF[k]);[tc[ia],tc[ib]]=[tc[ib],tc[ia]];renderMC(true);persist();$("specs").dataset.sig="";renderSpecTable(x);const nb=box.querySelector(`[data-mv="${k}"][data-d="${b.dataset.d}"]`);if(nb&&!nb.disabled)nb.focus();return}
   if(b.dataset.delf!==undefined){arm(b,()=>{const f=CF[+b.dataset.delf],T=typeOf(x);if(!f)return;const ix=T.cols.indexOf(f);if(ix>=0)(T.trash||(T.trash=[])).push(T.cols.splice(ix,1)[0]);persist();$("specs").dataset.sig="";renderData();renderMC(true);toast(__L("حُذف ")+f.label+__L(". يمكن استرجاعه من «محذوفة» تحت البيانات الفنية"))});return}
   if(b.dataset.rmf!==undefined){const f=CF[+b.dataset.rmf];if(f){f.mch=true;persist();renderMC(true);renderSpBar(x);toast(__L("أُخفي ")+f.label+__L(" من المقارنات فقط، وبقي في بيانات الأصل"))}return}
   if(b.dataset.bs){const r=rows[+b.dataset.r];if(!r)return;if(r.__auto)__acKeep(x);r.basis=b.dataset.bs;if(num(b.dataset.bs==="bid"?r.bid:r.price)==null){toast(b.dataset.bs==="bid"?__L("اكتب السوم أولًا"):__L("اكتب السعر المطلوب أولًا"))}mcCalc();touch();return}
   if(b.dataset.adp!==undefined){const r=rows[+b.dataset.adp];if(!r)return;if(r.__auto)__acKeep(x);const on=x.val.adoptId===r.id;x.val.adoptId=on?null:r.id;mcSync(x);renderMC(true);touch();toast(on?__L("أُلغي اعتماد المقارن"):__L("اعتُمد المقارن ")+(+b.dataset.adp+1)+__L(" لرأي القيمة"));return}
   if(b.dataset.rmr!==undefined){arm(b,()=>{const rr=rows[+b.dataset.rmr];if(rr&&rr.id===x.val.adoptId)x.val.adoptId=null;rows.splice(+b.dataset.rmr,1);__acKeep(x);if(!rows.length)__acSkip=true;renderMC(true);touch();toast(__L("تم حذف المقارن"))});return}});
 let dg=null;
 box.addEventListener("dragstart",e=>{const h=e.target.closest&&e.target.closest("[data-dg]");if(!h)return;dg=+h.dataset.dg;e.dataTransfer.effectAllowed="move";try{e.dataTransfer.setData("text/plain","col")}catch(err){}});
 box.addEventListener("dragover",e=>{if(dg==null)return;const th=e.target.closest&&e.target.closest("th[data-col]");box.querySelectorAll(".over").forEach(o=>o.classList.remove("over"));if(!th)return;e.preventDefault();box.querySelectorAll(`th[data-col="${th.dataset.col}"]`).forEach(o=>o.classList.add("over"))});
 box.addEventListener("drop",e=>{if(dg==null)return;e.preventDefault();e.stopPropagation();const th=e.target.closest&&e.target.closest("th[data-col]");const from=dg;dg=null;if(!th)return;const to=+th.dataset.col;if(to===from){renderMC(true);return}const tc=typeOf(d()).cols,a=CF[from],bb=CF[to];tc.splice(tc.indexOf(a),1);tc.splice(tc.indexOf(bb)+(to>from?1:0),0,a);renderMC(true);persist();$("specs").dataset.sig="";renderSpecTable(d())});
 box.addEventListener("dragend",()=>{dg=null;box.querySelectorAll(".over").forEach(o=>o.classList.remove("over"))});}

// Cost approach table: preset columns (project-wide config), editable labels, hide/add/move; some locked
const CCOL_DEF=[["rcn",__L("تكلفة الإحلال الحديثة"),"in","rcn",1],["scrap",__L("معامل الخردة %"),"pin","res",0,"cScrap"],["scrapv",__L("قيمة الخردة"),"calc","S",0,"cScrap"],["base",__L("القيمة بعد خصم الخردة"),"calc","base",0,"cScrap"],["year",__L("سنة الصنع"),"year",0,1],["vyear",__L("سنة التقييم"),"vyear",0,1],["agev",__L("العمر الفعلي"),"calc","age",1],["life",__L("العمر الافتراضي"),"in","life",1],["cond",__L("الحالة"),"cond"],["phys",__L("معامل الإهلاك المادي %"),"pin","phys",1],["depv",__L("قيمة الإهلاك المادي"),"calc","dep"],["dc",__L("تكلفة الإحلال المهلكة"),"calc","dc"],["func",__L("معامل التقادم الوظيفي %"),"pin","func",0,"cFunc"],["funcv",__L("القيمة بعد التقادم الوظيفي"),"calc","afterF",0,"cFunc"],["econ",__L("معامل التقادم الاقتصادي %"),"pin","econ",0,"cEcon"],["econv",__L("القيمة بعد التقادم الاقتصادي"),"calc","afterE",0,"cEcon"],["ar",__L("القيمة بعد إعادة الخردة"),"calc","ar",0,"cScrap"],["disf",__L("معامل الفك %"),"pin","disf",0,"cDis"],["dis",__L("تكاليف الفك"),"in","dis",0,"cDis"],["disv",__L("القيمة بعد خصم تكاليف الفك"),"calc","afterD",0,"cDis"],["liq",__L("التصفية %"),"liq","factor",0,"useF"],["op",__L("رأي القيمة"),"op",0,1],["opr",__L("رأي القيمة النهائي"),"opr",0,1]]
  .map(([id,label,t,k,lock,g])=>({id,label,t,k:k||null,lock:!!lock,g:g||null,hidden:false}));
CCOL_DEF.forEach(c=>{if(c.id==="year"||c.id==="vyear"||c.id==="op"||c.id==="opr")c.lock=true});
let CCOLS=CCOL_DEF.map(c=>Object.assign({},c));
const CGRP=[["cScrap",__L("معامل الخردة")],["cFunc",__L("التقادم الوظيفي")],["cEcon",__L("التقادم الاقتصادي")],["cDis",__L("تكاليف الفك")],["useF",__L("معامل التصفية")],["rnd",__L("إزالة الكسر العشري")]];
function ccMerge(st){if(!Array.isArray(st))return;const out=[];st.forEach(c=>{if(!c||!c.id)return;const df=CCOL_DEF.find(q=>q.id===c.id);if(df)out.push(Object.assign({},df,{label:String(c.label||df.label),hidden:df.lock?false:!!c.hidden}));else if(c.custom)out.push({id:String(c.id),label:String(c.label||__L("عمود")),t:"txt",custom:true,hidden:!!c.hidden})});
  CCOL_DEF.forEach((df,i)=>{if(!out.find(c=>c.id===df.id)){const prev=CCOL_DEF[i-1],at=prev?out.findIndex(c=>c.id===prev.id):-1;out.splice(at+1,0,Object.assign({},df))}});CCOLS=out}
const ccVis=x=>{const v=x.val||{},fd=String(v.disf??"").trim()!=="";return CCOLS.filter(c=>(!c.hidden||(c.id==="dis"&&fd))&&(!c.g||v[c.g]))};
const CH2='<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>';
const EYE='<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A9.9 9.9 0 0112 6c6.5 0 10 6 10 6a17 17 0 01-3.1 3.9M6.6 6.6C3.8 8.3 2 12 2 12s3.5 6 10 6c1.7 0 3.2-.4 4.5-1"/></svg>';
const CC_RO=["base","dc","ar"];
function ccCell(c){switch(c.t){
  case"cond":return `<td class="sp-cond"><button type="button" class="cc-cell" id="ccCond" aria-haspopup="true" aria-label="${__L("الحالة: اختر من القائمة")}"><span id="ccCondT"></span>${CH2}</button></td>`;
  case"in":return `<td><input data-ck="${c.k}" inputmode="decimal" dir="ltr" placeholder="${c.k==="life"?__L("سنة"):"0"}" aria-label="${esc(c.label)}"></td>`;
  case"year":return `<td><input data-cy="1" inputmode="numeric" dir="ltr" maxlength="4" placeholder="—" aria-label="${esc(c.label)}"></td>`;
  case"vyear":return `<td><input data-cvy="1" inputmode="numeric" dir="ltr" maxlength="4" placeholder="${__avVy()}" aria-label="${esc(c.label)}"></td>`;
  case"pin":return `<td class="cpin${c.k==="phys"?" cphys":""}"><span class="kc"><input data-ck="${c.k}" inputmode="decimal" dir="ltr" placeholder="0" aria-label="${esc(c.label)}"><i>%</i></span></td>`;
  case"calc":if(CC_RO.includes(c.k))return `<td class="ccalc ro" data-cf="${c.k}" title="${__L("محسوبة آليًا")}"><b>—</b></td>`;return `<td class="ccalc" data-cf="${c.k}"><input data-co="${c.k}" inputmode="decimal" dir="ltr" placeholder="—" aria-label="${esc(c.label)}"></td>`;
  case"liq":return `<td class="cpin"><span class="kc"><input data-ck="factor" inputmode="decimal" dir="ltr" placeholder="0" aria-label="${esc(c.label)}"><i>%</i></span></td>`;
  case"op":return __L(`<td class="spOp" title="محسوب آليًا"><b data-cop="1">—</b></td>`);
  case"opr":return `<td class="spOp fin"><b data-copr="1">—</b></td>`;
  default:return `<td><input data-cu="${esc(c.id)}" placeholder="—" aria-label="${esc(c.label)}"></td>`}}
function renderCostT(x){const box=$("cstBox");if(!box)return;const v=x.val||(x.val={}),cols=ccVis(x);
  let agO=String(((v.ov||{}).age)??"").trim()!=="";{const ae0=SR.activeElement;if(ae0&&box.contains(ae0)&&ae0.dataset&&ae0.dataset.co==="age"&&box._agO!==undefined)agO=box._agO;box._agO=agO}const sig=JSON.stringify([agO,!!CST,(x.val||{}).method,cols.map(c=>[c.id,c.label]),CGRP.map(g=>g[0]==="rnd"?v.rnd!==false:!!v[g[0]]),CCOLS.filter(c=>c.hidden).map(c=>c.id)]);
  if(box.dataset.sig!==sig||!box.querySelector("table")){box.dataset.sig=sig;const hid=CCOLS.filter(c=>c.hidden);const w0=box.querySelector(".cst-wrap"),csl=w0?w0.scrollLeft:0,csn=scrSnap(box);box._scr=[csl,csn];const fa=SR.activeElement,fk=fa&&box.contains(fa)&&fa.tagName==="INPUT"?[...fa.attributes].filter(a=>/^data-c/.test(a.name)).map(a=>`[${a.name}="${a.value}"]`).join(""):"",fs=fk?[fa.selectionStart,fa.selectionEnd]:null;box._refocus=fk?[fk,fs,fa.value]:null;
    box.innerHTML=`<div class="cst-bar">${(()=>{const cb=([k,l])=>`<label class="sp-fchk"><input type="checkbox" data-cg="${k}" ${(k==="rnd"?v.rnd!==false:v[k])?"checked":""}> ${l}</label>`;return CGRP.filter(g=>g[0]!=="useF"&&g[0]!=="rnd").map(cb).join("")+`${CST&&(x.val||{}).method==="cost"?`<span class="cst-sync" title="${__L("أي تغيير هنا يُطبَّق على كل الأصول المقيّمة بأسلوب التكلفة في المشروع")}">${__L("⇆ موحّدة لكل أصول التكلفة")}</span>`:""}<span class="cst-sp"></span><span class="opt-grp" title="${__L("خيارات رأي القيمة")}">${CGRP.filter(g=>g[0]==="useF"||g[0]==="rnd").map(cb).join("")}</span>`})()}<div class="zgrp" role="group" aria-label="${__L("حجم جدول التقييم")}"><button type="button" id="csZo" title="${__L("تصغير الجدول")}" aria-label="${__L("تصغير الجدول")}">−</button><span id="csZv" title="${__L("انقر للرجوع إلى 100%")}" style="cursor:pointer">${Math.round(CZ*100)}%</span><button type="button" id="csZi" title="${__L("تكبير الجدول")}" aria-label="${__L("تكبير الجدول")}">+</button></div><button type="button" class="mini fitall${FITS.cs?" on":""}" id="csZFit" title="${__L("عرض هذا الجدول كاملًا · يبقى مفعّلًا ويتكيّف تلقائيًا مع طي اللوحات · اضغط مرة أخرى للإلغاء")}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M16 21h5v-5"/></svg>${__L("عرض كامل")}</button><button type="button" class="mini" id="csFit" title="${__L("ضبط عرض الأعمدة على محتواها · نقرتان على حد العمود لإرجاعه")}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 12h16M7 9l-3 3 3 3M17 9l3 3-3 3M4 5v14M20 5v14"/></svg>${__L("احتواء")}</button><button type="button" class="mini" id="ccAdd">${__L("+ عمود")}</button><button type="button" class="mini" id="ccReset" title="${__L("إرجاع أعمدة جدول التكلفة الافتراضية")}">${__L("إرجاع الافتراضي")}</button></div>
     <div class="cst-wrap"><table class="spt cst"><thead><tr>${cols.map(c=>`<th data-cc="${esc(c.id)}" style="min-width:${Math.round(Math.max(96,Math.min(150,c.label.length*4.4+52)))}px"${c.t==="op"||c.t==="opr"?' class="spOpH"':c.t==="calc"?' class="cch"':""}><div class="th-in"><span class="grip" draggable="true" data-cg2="${esc(c.id)}" title="${__L("اسحب لتحريك العمود")}" aria-hidden="true">⋮⋮</span><textarea class="sph cth" rows="2" data-cl="${esc(c.id)}" aria-label="${__L("عنوان العمود")}">${esc(c.id==="agev"&&agO&&c.label===__L("العمر الفعلي")?__L("العمر الفعال"):c.label)}</textarea><span class="thbs">${(c.t==="calc"&&!CC_RO.includes(c.k))||(c.t==="pin"&&c.k!=="disf")||c.k==="dis"?`<button type="button" class="thb crev" data-crev="${c.k}" title="${__L("إرجاع القيمة المحسوبة آليًا (اضغط مرتين للتأكيد)")}" aria-label="${__L("إرجاع")} ${esc(c.label)} ${__L("للمحسوب")}">↺</button>`:""}${c.lock||(c.id==="dis"&&String((x.val||{}).disf??"").trim()!=="")?__L('<span class="lk" title="عمود أساسي لا يُخفى ولا يُحذف">●</span>'):`<button type="button" class="thb" data-chide="${esc(c.id)}" title="${__L("إخفاء العمود")}" aria-label="${__L("إخفاء")} ${esc(c.label)}">${EYE}</button>`}${c.custom?`<button type="button" class="thb del" data-cdel="${esc(c.id)}" title="${__L("حذف العمود")}" aria-label="${__L("حذف")} ${esc(c.label)}">×</button>`:""}</span></div></th>`).join("")}</tr></thead><tbody><tr>${cols.map(ccCell).join("")}</tr></tbody></table></div>
     ${hid.length?`<div class="cst-hid">${__L("مخفية:")} ${hid.map(c=>`<button type="button" class="chip" data-cshow="${esc(c.id)}">${esc(c.label)} <b>+</b></button>`).join("")}</div>`:""}`;
    {const tb=box.querySelector("table.cst");if(tb)wireCols(tb,"cs",cols.map(c=>c.id));}{const w1=box.querySelector(".cst-wrap");if(w1&&box._scr){w1.scrollLeft=box._scr[0];scrBack(box._scr[1])}box._scr=null}if(typeof refitSoon==="function")refitSoon("cs");if(box._refocus){const [sel,ss,fv]=box._refocus;const el=box.querySelector("input"+sel);if(el){el.value=fv;el.focus();try{el.setSelectionRange(ss[0],ss[1])}catch(_){}}box._refocus=null}}
  box.style.setProperty("--cz",CZ);{const v=$("csZv");if(v)v.textContent=Math.round(CZ*100)+"%";if($("csZo"))$("csZo").disabled=CZ<=.4;if($("csZi"))$("csZi").disabled=CZ>=1.4}
  const p=costParts(x),ae=SR.activeElement;
  box.querySelectorAll("input[data-ck]").forEach(el=>{if(el!==ae)el.value=v[el.dataset.ck]??""});
  const ph=box.querySelector('input[data-ck="phys"]');if(ph){const has=String(v.phys??"").trim()!=="";if(ph!==ae)ph.value=has?v.phys:(p&&p.auto!=null?String(r2(p.auto)):"");ph.placeholder="0";const td=ph.closest("td");td.classList.toggle("auto",!has&&p&&p.auto!=null);td.classList.toggle("ovr",has);td.title=has?(p&&p.auto!=null?`${__L("مُعدّل يدويًا · المحسوب")} ${r2(p.auto)}${__L("٪ · امسح الخانة للرجوع للمحسوب")}`:__L("مُدخل يدويًا")):__L("محسوب: الفرق بين سنة التقييم وسنة الصنع ÷ العمر الافتراضي · يمكنك تعديله")}
  {const di=box.querySelector('input[data-ck="dis"]');if(di){const has=String(v.dis??"").trim()!=="",au=p&&p.A?p.A.dis:null;if(di!==ae)di.value=has?v.dis:(au!=null?String(r2(au)):"");const td=di.closest("td");td.classList.toggle("auto",!has&&au!=null);td.classList.toggle("ovr",has&&au!=null);td.title=au!=null?(has?`${__L("مُعدّلة يدويًا · المحسوبة")} ${fmtN(r2(au))} ${__L("· نقرتان على العنوان للإرجاع")}`:__L("محسوبة: القيمة قبل الفك × معامل الفك · يمكنك تعديلها")):""}}
  const vyi=box.querySelector("input[data-cvy]");if(vyi&&vyi!==ae)vyi.value=v.vyear||String(__avVy());
  const yi=box.querySelector("input[data-cy]");if(yi&&yi!==ae)yi.value=(x.specs||{}).year||"";
  box.querySelectorAll("input[data-cu]").forEach(el=>{if(el!==ae)el.value=((v.cx||{})[el.dataset.cu])??""});
  const O=v.ov||{},o0=opinionFor(x,"cost");
  box.querySelectorAll("td[data-cf]").forEach(td=>{const k=td.dataset.cf,inp=td.querySelector("input"),has=String(O[k]??"").trim()!=="";
    const n=k==="op"?o0:(p?p[k]:null),a=k==="op"?(()=>{const b=p?p.unit:null,f=v.useF?pct(v.factor):null;return b==null?null:b*(1-(f||0)/100)})():(p&&p.A?p.A[k]:null);
    if(inp&&inp!==ae)inp.value=n==null?"":fmtN(r2(n));if(!inp){const bb=td.querySelector("b");if(bb)bb.textContent=n==null?"—":fmtN(r2(n));td.classList.toggle("muted",n==null);return}td.classList.toggle("ovr",has);td.classList.toggle("muted",n==null);
    td.title=has?`${__L("مُعدّلة يدويًا · المحسوبة")} ${a==null?"—":fmtN(r2(a))} ${__L("· نقرتان على عنوان العمود للإرجاع")}`:__L("محسوبة آليًا · يمكنك تعديلها")});
  box.querySelectorAll("th[data-cc]").forEach(th=>{const b=th.querySelector("[data-crev]");if(!b)return;const k=b.dataset.crev,has=["phys","res","func","econ","dis","disf"].includes(k)?String(v[k]??"").trim()!=="":String(O[k]??"").trim()!=="";const autoC=!["res","func","econ","disf"].includes(k)&&(k!=="dis"||(p&&p.A&&p.A.dis!=null));th.classList.toggle("hasov",has&&autoC);th.title=has&&autoC?__L("قيمة معدّلة يدويًا · نقرتان على العنوان لإرجاع المحسوبة"):has?__L("نقرتان على العنوان لمسح القيمة"):""});
  const ct=$("ccCondT");if(ct){const has=x.cond!=null&&CONDS[x.cond];ct.textContent=has?CONDS[x.cond][0]:__L("اختر الحالة");ct.classList.toggle("ph",!has)}
  const o=opinionFor(x,"cost"),rn=v.rnd!==false;
  box.querySelectorAll("[data-cop]").forEach(b=>{b.textContent=o==null?"—":(Math.round(o*100)/100).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});b.classList.toggle("muted",o==null)});
  box.querySelectorAll("[data-copr]").forEach(b=>{b.textContent=o==null?"—":rn?fmtN(Math.trunc(o+1e-9)):(Math.round(o*100)/100).toLocaleString("en-US",{minimumFractionDigits:2,maximumFractionDigits:2});b.classList.toggle("muted",o==null)})}
(function(){const box=$("cstBox");if(!box)return;let dragId=null;
  const ccChanged=()=>{persist();box.dataset.sig="";renderCostT(d())};
  box.addEventListener("input",e=>{const t=e.target,x=d(),v=x.val||(x.val={});
    if(t.dataset.ck){v[t.dataset.ck]=t.value;renderVal();updOpinion(x)}
    else if(t.dataset.cy){x.specs.year=yClean(t.value);renderVal();updOpinion(x)}
    else if(t.dataset.cvy){const c=yClean(t.value);if(c!==t.value)t.value=c;v.vyear=c;renderVal();updOpinion(x)}
    else if(t.dataset.cu){(v.cx||(v.cx={}))[t.dataset.cu]=t.value}
    else if(t.dataset.co){(v.ov||(v.ov={}))[t.dataset.co]=t.value;if(!t.value.trim())delete v.ov[t.dataset.co];renderVal();updOpinion(x)}});
  box.addEventListener("change",e=>{const t=e.target;
    if(t.dataset.cg){const x=d();x.val[t.dataset.cg]=t.checked;touch();renderVal();return}
    if(t.dataset.cl){const c=CCOLS.find(q=>q.id===t.dataset.cl);if(c){const v=t.value.trim();if(v&&!(c.id==="agev"&&v===__L("العمر الفعال")))c.label=v;else if(!v)t.value=c.label}ccChanged();return}
    if(t.dataset.ck||t.dataset.cy||t.dataset.cvy||t.dataset.cu||t.dataset.co){touch();renderCostT(d())}});
  box.addEventListener("keydown",e=>{if(e.key==="Enter"&&(e.target.dataset.cl||e.target.dataset.co)){e.preventDefault();e.target.blur()}});
  function ccRevert(k){const x=d(),v=x.val||{};if(["phys","res","func","econ","dis","disf"].includes(k))v[k]="";else if(v.ov)delete v.ov[k];const pp=$("ccRevPop");if(pp)pp.hidden=true;touch();renderVal();updOpinion(x);box.dataset.sig="";renderCostT(x);toast(["res","func","econ","disf"].includes(k)?__L("رجعت القيمة الافتراضية"):__L("رجعت القيمة المحسوبة آليًا"))}
  box.addEventListener("dblclick",e=>{const td=e.target.closest("th[data-cc]");if(!td)return;const rb=td.querySelector("[data-crev]");const k=rb&&rb.dataset.crev;if(!k)return;const v=d().val||{};
    const has=["phys","res","func","econ","dis","disf"].includes(k)?String(v[k]??"").trim()!=="":String((v.ov||{})[k]??"").trim()!=="";if(!has)return;e.preventDefault();
    let pp=$("ccRevPop");if(!pp){pp=document.createElement("div");pp.id="ccRevPop";pp.className="cond-pop rev-pop";BODY.appendChild(pp);
      pp.addEventListener("click",ev=>{ev.stopPropagation();const b=ev.target.closest("button");if(!b)return;if(b.dataset.rk)ccRevert(b.dataset.rk);else pp.hidden=true});
      on(SR,"click",ev=>{if(!pp.hidden&&!ev.composedPath().includes(pp))pp.hidden=true})}
    const p=costParts(d()),inK=["res","func","econ","disf"].includes(k)||(k==="dis"&&!(costParts(d())||{A:{}}).A.dis),a=k==="dis"&&!inK?(p&&p.A?p.A.dis:null):inK?0:k==="phys"?(p?p.auto:null):k==="op"?(p?p.unit*(1-((v.useF?pct(v.factor):0)||0)/100):null):(p&&p.A?p.A[k]:null);
    pp.innerHTML=`<div class="cat-h">${inK?__L("مسح القيمة والرجوع للافتراضي؟"):__L("إرجاع القيمة المحسوبة آليًا؟")}</div><div class="rev-v">${a==null?"—":fmtN(r2(a))}${k==="phys"||(inK&&k!=="dis")?__L("٪"):""}</div><div class="rev-b"><button type="button" class="btn-g" data-rk="${k}">${__L("إرجاع")}</button><button type="button" class="mini">${__L("إلغاء")}</button></div>`;
    pp.hidden=false;const r=td.getBoundingClientRect();pp.style.left=Math.max(8,Math.min(innerWidth-pp.offsetWidth-8,r.left))+"px";pp.style.top=Math.min(innerHeight-pp.offsetHeight-8,r.bottom+4)+"px";const ib=pp.querySelector("[data-rk]");ib&&ib.focus()});
  box.addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;
    if(b.dataset.crev){arm(b,()=>ccRevert(b.dataset.crev));return}
    if(b.id==="csZo"||b.id==="csZi"){FITS.cs=false;fitMark();csSet(Math.round((CZ+(b.id==="csZi"?.1:-.1))*10)/10);return}
    if(b.id==="csZFit"){fitOne("cs");return}
    if(b.id==="csFit"){const tb=box.querySelector("table.cst");if(tb){fitCols(tb,"cs");toast(__L("ضُبط عرض الأعمدة على المحتوى"))}return}
    if(b.id==="ccCond"){e.stopPropagation();openCondPop(b,{kind:"asset"});return}
    if(b.dataset.chide){const c=CCOLS.find(q=>q.id===b.dataset.chide);if(c&&!c.lock){c.hidden=true;ccChanged();toast(__L("أُخفي «")+c.label+__L("» · تجده تحت الجدول"))}return}
    if(b.dataset.cshow){const c=CCOLS.find(q=>q.id===b.dataset.cshow);if(c){c.hidden=false;ccChanged()}return}
    if(b.dataset.cdel){arm(b,()=>{const i=CCOLS.findIndex(q=>q.id===b.dataset.cdel);if(i>=0){CCOLS.splice(i,1);ccChanged();toast(__L("حُذف العمود"))}});return}
    if(b.id==="ccAdd"){const id="u"+uid();const at=CCOLS.findIndex(c=>c.id==="op");CCOLS.splice(at<0?CCOLS.length:at,0,{id,label:__L("عمود جديد"),t:"txt",custom:true,hidden:false});ccChanged();const inp=box.querySelector(`[data-cl="${id}"]`);if(inp){inp.focus();inp.select()}return}
    if(b.id==="ccReset"){arm(b,()=>{CCOLS=CCOL_DEF.map(c=>Object.assign({},c));ccChanged();toast(__L("أُرجعت أعمدة جدول التكلفة الافتراضية"))})}});
  box.addEventListener("dragstart",e=>{const g=e.target.closest&&e.target.closest("[data-cg2]");if(!g)return;dragId=g.dataset.cg2;e.dataTransfer.effectAllowed="move";try{e.dataTransfer.setData("text/plain",dragId)}catch(_){}});
  box.addEventListener("dragover",e=>{if(!dragId)return;const th=e.target.closest("th[data-cc]");if(!th)return;e.preventDefault();box.querySelectorAll("th.dropL,th.dropR").forEach(t=>t.classList.remove("dropL","dropR"));const r=th.getBoundingClientRect();th.classList.add(__after(e.clientX,r)?"dropL":"dropR")});
  box.addEventListener("dragleave",e=>{const th=e.target.closest&&e.target.closest("th");if(th)th.classList.remove("dropL","dropR")});
  box.addEventListener("drop",e=>{if(!dragId)return;const th=e.target.closest("th[data-cc]");e.preventDefault();box.querySelectorAll("th.dropL,th.dropR").forEach(t=>t.classList.remove("dropL","dropR"));
    if(th&&th.dataset.cc!==dragId){const r=th.getBoundingClientRect(),left=__after(e.clientX,r);const from=CCOLS.findIndex(c=>c.id===dragId);const col=CCOLS.splice(from,1)[0];let to=CCOLS.findIndex(c=>c.id===th.dataset.cc);
      // RTL: visual right = earlier in order
      if(left)to+=1;CCOLS.splice(to,0,col);ccChanged()}dragId=null});
  box.addEventListener("dragend",()=>{dragId=null;box.querySelectorAll("th.dropL,th.dropR").forEach(t=>t.classList.remove("dropL","dropR"))});
})();
function renderCost(x){const v=x.val;renderCostT(x);
  SR.querySelectorAll("#vCst input[data-k]").forEach(el=>{if(SR.activeElement!==el)el.value=v[el.dataset.k]??""});
  $("cCount").placeholder=String(x.qty??1);
  const p=costParts(x);$("cPhys").placeholder=p&&p.auto!=null?String(r2(p.auto)):"0";
  $("cHint").textContent=p&&p.auto!=null?(p.ov!=null?`${__L("الإهلاك المحسوب من الأعمار")} ${r2(p.auto)}${__L("٪، والمُدخل يدويًا يُستخدم بدلًا منه")}`:`${__L("الإهلاك المادي محسوب من الأعمار:")} ${r2(p.auto)}${__L("٪")}`):__L("أدخل العمرين لحساب الإهلاك المادي تلقائيًا، أو اكتب نسبته مباشرة");
  $("cResOut").textContent=money(costOf(x));
  $("cFormula").textContent=p?`${p.r.toLocaleString("en-US")} × (1−${r2(p.phys)}${__L("٪)")}${p.fn?` × (1−${r2(p.fn)}${__L("٪)")}`:""}${p.ec?` × (1−${r2(p.ec)}${__L("٪)")}`:""} × ${p.c}${v.useF&&pct(v.factor)?` − ${r2(pct(v.factor))}${__L("٪")}`:""}`:__L("أدخل تكلفة الإحلال لحساب النتيجة")}
SR.querySelectorAll("#vCst input[data-k]").forEach(el=>{el.oninput=()=>{d().val[el.dataset.k]=el.value;if(el.dataset.k==="count"&&SR.activeElement!==$("vCount"))$("vCount").value=el.value;renderVal()};el.onchange=touch});
SR.querySelectorAll(".vtabs [data-vt]").forEach(b=>b.onclick=()=>__vtShow(b.dataset.vt));
SR.querySelector(".vtabs").addEventListener("keydown",e=>{if(e.key!=="ArrowLeft"&&e.key!=="ArrowRight")return;e.preventDefault();e.stopPropagation();__vtShow(vTab==="market"?"cost":"market");$(vTab==="market"?"tMkt":"tCst").focus()});
function renderValSum(){const sum=l=>l.reduce((s,a)=>s+(__avFinal(stOf(a))||0),0),vc=l=>l.filter(a=>__avFinal(stOf(a))!=null).length;
  const f=A[cur].city,fl=A.filter(a=>a.city===f);
  const fv=vc(fl),av=vc(A);
  $("tFolderL").textContent=__L("المجلد: ")+f;$("tFolder").textContent=money(sum(fl));$("tFolderN").textContent=`${fv} ${__L("من")} ${fl.length} ${__L("أصل مقيّم")}`;$("tFolderB").style.width=(fl.length?fv/fl.length*100:0)+"%";
  $("tAll").textContent=money(sum(A));$("tAllN").textContent=`${av} ${__L("من")} ${A.length} ${__L("أصل مقيّم")}`;$("tAllB").style.width=(A.length?av/A.length*100:0)+"%";
  let q=0;
  $("vRows").innerHTML=fl.map(a=>{const i=A.indexOf(a),x=stOf(a),v=__avFinal(x),c=num(x.qty)??1;q+=c;
    const m=methodOf(x);return `<tr data-vi="${i}" aria-current="${i===cur}"><td><button type="button" data-vi="${i}">${esc(a.name)}</button></td><td>${c}</td><td><span class="mtag ${m}">${m==="cost"?__L("تكلفة"):__L("سوق")}</span></td><td class="r ${v==null?"muted":""}">${fmtN(v)}</td></tr>`}).join("");
  $("vSumQ").textContent=q;$("vSum").textContent=fmtN(sum(fl))}
$("pVal").addEventListener("click",e=>{const b=e.target.closest("[data-vi]");if(b&&+b.dataset.vi!==cur)select(+b.dataset.vi)});
["vPrice","vCount","vFactor"].forEach(id=>{$(id).oninput=e=>{d().val[{vPrice:"price",vCount:"count",vFactor:"factor"}[id]]=e.target.value;renderVal()};$(id).onchange=touch});
function setTab(v){const val=v==="val";$("tabAudit").setAttribute("aria-selected",!val);$("tabVal").setAttribute("aria-selected",val);$("pAudit").hidden=val;$("pVal").hidden=!val;if(val)renderVal()}
$("vUseF").onchange=e=>{d().val.useF=e.target.checked;renderVal();if(e.target.checked)$("vFactor").focus();touch()};
$("expBtn").onclick=()=>{const o=$("expPop").hidden;$("expPop").hidden=!o;$("expBtn").setAttribute("aria-expanded",o)};

$("expPop").addEventListener("click",e=>{const b=e.target.closest("[data-xm]");if(!b)return;e.stopPropagation();const m=b.dataset.xm,n=A.filter(inScope).length;
  exportXlsx(m,(b.querySelector("b")||b).textContent).then(r=>{if(r)toast(`${__L("تم تصدير")} ${n} ${__L("أصل")}${m==="assets"?"":m==="data"?__L(" (بيانات فقط)"):m==="dataval"?__L(" مع القيمة النهائية"):m==="method"||m==="methods"?__L(" مع أسلوب التقييم"):__L(" مع المقارنات")} ${__L("إلى ملف إكسل")}`)}).catch(err=>{const c=err&&err.code;toast(c==="declined"?__L("تم إلغاء الحفظ"):c==="rate_limited"?__L("نافذة حفظ مفتوحة بالفعل"):__L("تعذّر حفظ ملف الإكسل"))});
  $("expPop").hidden=true;$("expBtn").setAttribute("aria-expanded",false)});
on(SR,"click",e=>{const p=$("expPop");if(!p.hidden&&!e.composedPath().some(n=>n.classList&&n.classList.contains("exp"))){p.hidden=true;$("expBtn").setAttribute("aria-expanded",false)}});
// --- Minimal XLSX writer (stored zip, RTL sheets) ---
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(b){let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0}
function zipBlob(files,type){const enc=new TextEncoder(),parts=[],cen=[];let off=0;
  files.forEach(([name,str])=>{const nb=enc.encode(name),data=typeof str==="string"?enc.encode(str):str,crc=crc32(data);
    const h=new DataView(new ArrayBuffer(30));h.setUint32(0,0x04034b50,true);h.setUint16(4,20,true);h.setUint16(6,0x0800,true);h.setUint16(12,0x21,true);h.setUint32(14,crc,true);h.setUint32(18,data.length,true);h.setUint32(22,data.length,true);h.setUint16(26,nb.length,true);
    parts.push(h,nb,data);
    const c=new DataView(new ArrayBuffer(46));c.setUint32(0,0x02014b50,true);c.setUint16(4,20,true);c.setUint16(6,20,true);c.setUint16(8,0x0800,true);c.setUint16(14,0x21,true);c.setUint32(16,crc,true);c.setUint32(20,data.length,true);c.setUint32(24,data.length,true);c.setUint16(28,nb.length,true);c.setUint32(42,off,true);
    cen.push(c,nb);off+=30+nb.length+data.length});
  const cs=cen.reduce((s,p)=>s+p.byteLength,0),e=new DataView(new ArrayBuffer(22));e.setUint32(0,0x06054b50,true);e.setUint16(8,files.length,true);e.setUint16(10,files.length,true);e.setUint32(12,cs,true);e.setUint32(16,off,true);
  return new Blob([...parts,...cen,e],{type})}
const colL=n=>{let s="";n++;while(n>0){const m=(n-1)%26;s=String.fromCharCode(65+m)+s;n=(n-m-1)/26}return s};
const xesc=v=>String(v).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"})[c]);
function sheetXml(rows,widths){
  const cell=(c,r,ci)=>{const o=c!==null&&typeof c==="object"?c:{v:c};const ref=colL(ci)+r,sa=o.s?` s="${o.s}"`:"";
    if(o.v==null||o.v===""||(typeof o.v==="number"&&!isFinite(o.v)))return o.s?`<c r="${ref}"${sa}/>`:"";
    return typeof o.v==="number"?`<c r="${ref}"${sa}><v>${o.v}</v></c>`:`<c r="${ref}" t="inlineStr"${sa}><is><t xml:space="preserve">${xesc(o.v)}</t></is></c>`};
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetViews><sheetView rightToLeft="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>${widths.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${rows.map((r,ri)=>`<row r="${ri+1}">${r.map((c,ci)=>cell(c,ri+1,ci)).join("")}</row>`).join("")}</sheetData></worksheet>`}
const XSTY=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><numFmts count="2"><numFmt numFmtId="164" formatCode="#,##0.00"/><numFmt numFmtId="165" formatCode="#,##0"/></numFmts><fonts count="3"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FFFFFFFF"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="4"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FF0B7A53"/><bgColor indexed="64"/></patternFill></fill><fill><patternFill patternType="solid"><fgColor rgb="FFEEF1F3"/><bgColor indexed="64"/></patternFill></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border><left style="thin"><color rgb="FFCFD6DC"/></left><right style="thin"><color rgb="FFCFD6DC"/></right><top style="thin"><color rgb="FFCFD6DC"/></top><bottom style="thin"><color rgb="FFCFD6DC"/></bottom><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="13"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment vertical="top"/></xf><xf numFmtId="0" fontId="2" fillId="3" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="164" fontId="2" fillId="3" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1"/><xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="top"/></xf><xf numFmtId="165" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="1" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="164" fontId="0" fillId="0" borderId="1" xfId="0" applyNumberFormat="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;
function buildXlsx(sheets){const W="http://schemas.openxmlformats.org/spreadsheetml/2006/main",R="http://schemas.openxmlformats.org/officeDocument/2006/relationships",P="http://schemas.openxmlformats.org/package/2006/relationships",X='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n';
  const files=[["[Content_Types].xml",X+`<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>${sheets.map((s,i)=>`<Override PartName="/xl/worksheets/sheet${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>`).join("")}</Types>`],
    ["_rels/.rels",X+`<Relationships xmlns="${P}"><Relationship Id="rId1" Type="${R}/officeDocument" Target="xl/workbook.xml"/></Relationships>`],
    ["xl/workbook.xml",X+`<workbook xmlns="${W}" xmlns:r="${R}"><bookViews><workbookView/></bookViews><sheets>${sheets.map((s,i)=>`<sheet name="${xesc(s.name)}" sheetId="${i+1}" r:id="rId${i+1}"/>`).join("")}</sheets>${printTitles(sheets)}</workbook>`],
    ["xl/_rels/workbook.xml.rels",X+`<Relationships xmlns="${P}">${sheets.map((s,i)=>`<Relationship Id="rId${i+1}" Type="${R}/worksheet" Target="worksheets/sheet${i+1}.xml"/>`).join("")}<Relationship Id="rId${sheets.length+1}" Type="${R}/styles" Target="styles.xml"/></Relationships>`],
    ["xl/styles.xml",XSTY]];
  sheets.forEach((s,i)=>files.push([`xl/worksheets/sheet${i+1}.xml`,(s.print?dataSheetXml(s):sheetXml(s.rows,s.widths))]));
  return zipBlob(files,"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")}
// ---- أسلوب التقييم الإجباري + أعمدة التكلفة الموحّدة + تصدير الأسلوب (method_patch) ----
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
    if(sv&&b.id&&b.saved)__avSave(b,{valuation:toHost(b.saved,b).valuation}).then(()=>{writeLocal()}).catch(err=>{if(!__dead)toast(__L("تعذّر حفظ أعمدة التكلفة لأصل")+errMsg(err))})});
  if(n)toast(__L("طُبّقت أعمدة التكلفة على")+" "+n+" "+__L("أصل بأسلوب التكلفة"))}
function setMethod(m){const a=A[cur];if(!a||(m!=="market"&&m!=="cost"))return;const x=d();if(!x.val)x.val={price:"",count:"",factor:""};
  vTab=m;try{localStorage.setItem("assetReview.vTab",m)}catch(e){}
  if(x.val.method===m){renderVal();return}
  x.val.method=m;if(m==="cost"){if(CST)cstApply(x);else{CST=cstOf(x.val);persist()}}
  touch();renderVal();toast(m==="cost"?__L("اعتُمد أسلوب التكلفة لتقييم هذا الأصل"):__L("اعتُمد أسلوب السوق لتقييم هذا الأصل"))}
function needPick(){toast(__L("اعتمد أسلوب التقييم أولًا بزر «اعتماد هذا الأسلوب»."));[__vaBtn(),$("vPick")].forEach(el=>{if(!el)return;el.classList.remove("flash");void el.offsetWidth;el.classList.add("flash")});
  const pk=$("vPick");if(pk&&!pk.hidden)pk.scrollIntoView({block:"nearest",behavior:"smooth"})}
function paneSync(x){const ch=mChosen(x),pk=$("vPick"),vt=SR.querySelector(".vtabs");
  $("vMkt").hidden=vTab!=="market";$("vCst").hidden=vTab!=="cost";if(pk)pk.hidden=ch;if(vt)vt.classList.toggle("need",!ch);
  if(pk){const sg=mSuggest(x);pk.querySelectorAll("[data-vpick]").forEach(b=>b.classList.toggle("sug",b.dataset.vpick===sg))}
  $("tMkt").title=__L("عرض أسلوب السوق");$("tCst").title=__L("عرض أسلوب التكلفة");__vaSync(x)}
// تصدير الأسلوب: جدول مقارنات أصل بأسلوب السوق (نفس أعمدة تصدير المقارنات)
function compBlock(a){const x=stOf(a),v=x.val||{};if(v.method!=="market")return null;const cl=colsOf(x),rows=__acReal(v.comps||[]);if(!rows.length)return null;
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
  case"vyear":return num(v.vyear)??__avVy();
  case"cond":return x.cond!=null&&CONDS[x.cond]?CONDS[x.cond][0]:null;
  case"pin":if(c.k==="phys")return has("phys")?num(v.phys):(p&&p.auto!=null?r2(p.auto):null);return num(v[c.k]);
  case"calc":return p&&p[c.k]!=null?r2(p[c.k]):null;
  case"liq":return v.useF?pct(v.factor):null;
  case"op":{const q=o();return q==null?null:r2(q)}
  case"opr":{const q=o();return q==null?null:(v.rnd!==false?Math.trunc(q+1e-9):r2(q))}
  default:{const q=(v.cx||{})[c.id];return q==null||String(q).trim()===""?null:String(q)}}}
const ccStyle=c=>c.t==="year"||c.t==="vyear"?10:c.t==="pin"||c.t==="liq"||c.k==="life"||c.k==="age"?12:c.t==="cond"||c.t==="txt"||c.custom?9:11;
function methodSheets(sep){const out=dataRows(true,true,sep),list=A.filter(inScope).filter(a=>((stOf(a).val||{}).method)==="cost");if(!list.length)return out;
  const pad=Math.max(2,String(A.length).length),no=a=>String(A.indexOf(a)+1).padStart(pad,"0");
  const cs=CCOLS.filter(c=>list.some(a=>ccVis(stOf(a)).includes(c)));
  const cols=[[__L("رقم الأصل"),8,9],[__L("المجلد"),16,8],[__L("اسم الأصل"),24,8],[__L("الفئة"),14,8],...cs.map(c=>[c.label,Math.max(11,Math.min(18,Math.ceil(c.label.length*0.9))),ccStyle(c)])];
  const rows=[cols.map(c=>({v:c[0],s:1}))];
  list.forEach(a=>{const x=stOf(a);rows.push([no(a),a.city,a.name,typeOf(x).name,...cs.map(c=>ccVal(x,c))].map((q,i)=>({v:q===""?null:q,s:cols[i][2]})))});
  let nm=__L("أسلوب التكلفة");if(out.some(s=>s.name===nm))nm=nm.slice(0,27)+" (2)";
  out.push({name:nm,rows,widths:cols.map(c=>c[1]),print:__L("أسلوب التكلفة")});return out}
// ---- تصدير بيانات الأصول فقط (export_data_patch) ----
// ورقة لكل فئة: بيانات الأصل كما أدخلها المستخدم بلا أعمدة التقييم
// ---- تصدير الأصول مع القيمة النهائية (export_value_patch) ----
// أعمدة القيمة لأصل (‎valCols‎ وليس ‎valOf‎ — ذلك اسم دالة قيمة الأصل في المحرّك): [التصفية %، رأي قيمة الوحدة، رأي القيمة النهائية] — نفس حساب جدول الأصل
function valCols(x){const v=x.val||{},o=mChosen(x)?opinionFor(x,methodOf(x)):null,u=o==null?null:(v.rnd!==false?Math.trunc(o+1e-9):r2(o)),q=num(x.qty)??1;
  return[v.useF?pct(v.factor):null,u,u==null?null:r2(u*q)]}
// ---- تصدير الأصول مع الأسلوب (عدة أوراق) (method_sheets_patch) ----
// ورقة «مقارنات - <الفئة>»: جداول مقارنات أصول السوق في الفئة، كل جدول تحت عنوان رقم الأصل
function cmpSheet(T,CMP,used){const rows=[],W=[];
  CMP.forEach(([n,a,b],i)=>{if(i)rows.push([]);rows.push([{v:__L("مقارنات رقم الأصل")+" "+n+" · "+a.name,s:4}]);b.forEach(r=>rows.push(r));b.w.forEach((w,j)=>{W[j]=Math.max(W[j]||0,w)})});
  const base=(__L("مقارنات - ")+String(T.name||"")).replace(/[\\\/?*\[\]:]/g," ").trim().slice(0,31);let nm=base,k=2;
  while(used.has(nm.toLowerCase())){const sf=` (${k++})`;nm=base.slice(0,31-sf.length)+sf}used.add(nm.toLowerCase());
  return{name:nm,rows,widths:W,print:__L("المقارنات - ")+T.name,noRep:true}}
function dataRows(withVal,meth,sep){const list=A.filter(inScope),pad=Math.max(2,String(A.length).length),NUMK={odo:1,hrs:1};
  const no=a=>String(A.indexOf(a)+1).padStart(pad,"0");
  const groups=[];list.forEach(a=>{const T=typeOf(stOf(a));let g=groups.find(q=>q.T===T);if(!g)groups.push(g={T,list:[]});g.list.push(a)});
  groups.sort((p,q)=>TYPES.indexOf(p.T)-TYPES.indexOf(q.T));
  if(!groups.length)return[{name:__L("بيانات الأصول"),rows:[[{v:__L("لا توجد أصول للتصدير"),s:1}]],widths:[40],print:__L("بيانات الأصول")}];
  const used=new Set();
  return groups.flatMap(({T,list})=>{const sc=T.cols.filter(c=>!c.hidden&&!c.mco);
    const wOf=c=>c.kind==="qty"?8:c.kind==="cond"||c.id==="year"?10:NUMK[c.id]?12:c.id==="atype"?14:16;
    const sOf=c=>c.kind==="qty"||c.id==="year"?10:NUMK[c.id]?7:c.kind==="cond"?9:8;
    const cols=[[__L("رقم الأصل"),8,9],[__L("المجلد"),16,8],[__L("اسم الأصل"),24,8],...sc.map(c=>[c.label,wOf(c),sOf(c)]),[__L("المواصفات"),42,8],[__L("الملاحظات"),28,8],...(meth?[[__L("أسلوب التقييم"),12,9]]:[]),...(withVal?[[hlv("sp:f",__L("التصفية %")),10,12],[hlv("sp:opr",__L("رأي قيمة الوحدة")),16,11],[hlv("sp:tot",__L("رأي القيمة النهائية")),18,11]]:[])];
    const val=(x,c)=>{if(c.kind==="cond")return x.cond!=null&&CONDS[x.cond]?CONDS[x.cond][0]:"";if(c.kind==="qty")return num(x.qty);
      const v=String(x.specs[c.id]??"").trim();if(v&&(c.id==="year"||NUMK[c.id])&&/^[\d.,\s]+$/.test(v)){const n=Number(v.replace(/[,\s]/g,""));if(isFinite(n))return n}return v};
    const rows=[cols.map(c=>({v:c[0],s:1}))];
    list.forEach(a=>{const x=stOf(a);rows.push([no(a),a.city,a.name,...sc.map(c=>val(x,c)),x.desc||"",x.notes||"",...(meth?[mName(x)]:[]),...(withVal?valCols(x):[])].map((v,i)=>({v:v===""?null:v,s:cols[i][2]})))});
    if(withVal){const t=cols.map(()=>({v:null,s:4})),qi=sc.findIndex(c=>c.kind==="qty");let tq=0,tv=0;list.forEach(a=>{const x=stOf(a),r=valCols(x);tq+=num(x.qty)||0;if(r[2]!=null)tv+=r[2]});t[2].v=__L("الإجمالي");if(qi>=0)t[3+qi]={v:tq,s:4};t[cols.length-1]={v:r2(tv),s:5};rows.push(t)}
    const CWX=[],CMP=[];if(meth)list.forEach(a=>{const b=compBlock(a);if(!b)return;if(sep){CMP.push([no(a),a,b]);return}rows.push([]);rows.push([{v:__L("مقارنات رقم الأصل")+" "+no(a)+" · "+a.name,s:4}]);b.forEach(r=>rows.push(r));b.w.forEach((w,i)=>{CWX[i]=Math.max(CWX[i]||0,w)})});
    const base=String(T.name||"").replace(/[\\\/?*\[\]:]/g," ").trim().slice(0,31)||__L("فئة");let nm=base,k=2;
    while(used.has(nm.toLowerCase())){const sf=` (${k++})`;nm=base.slice(0,31-sf.length)+sf}used.add(nm.toLowerCase());
    const sh={name:nm,rows,widths:cols.map(c=>c[1]).map((w,i)=>Math.max(w,CWX[i]||0)).concat(CWX.slice(cols.length)),print:(meth?__L("الأصول وأسلوب التقييم - "):withVal?__L("الأصول والقيمة النهائية - "):__L("بيانات الأصول - "))+T.name};return CMP.length?[sh,cmpSheet(T,CMP,used)]:sh})}
// ورقة بيانات: ارتفاع الصفوف يتسع للنص الملتف، وإعداد طباعة عرضي بعرض صفحة واحدة مع عنوان وترقيم
function dataSheetXml(s){const ws=s.widths;
  const lines=(v,w)=>v==null||v===""?1:String(v).split("\n").reduce((n,p)=>n+Math.max(1,Math.ceil(p.length/Math.max(1,w*1.2))),0);
  const cell=(o,r,ci)=>{const ref=colL(ci)+r,sa=o.s?` s="${o.s}"`:"";
    if(o.v==null||o.v===""||(typeof o.v==="number"&&!isFinite(o.v)))return `<c r="${ref}"${sa}/>`;
    return typeof o.v==="number"?`<c r="${ref}"${sa}><v>${o.v}</v></c>`:`<c r="${ref}" t="inlineStr"${sa}><is><t xml:space="preserve">${xesc(o.v)}</t></is></c>`};
  const body=s.rows.map((r,ri)=>{const n=r.length<2?1:Math.max(...r.map((c,ci)=>lines(c&&c.v,ws[ci]||10)));const h=ri===0?Math.max(32,n*15+6):Math.max(24,n*15+8);
    return `<row r="${ri+1}" ht="${h}" customHeight="1">${r.map((c,ci)=>cell(c,ri+1,ci)).join("")}</row>`}).join("");
  const hf=`<headerFooter><oddHeader>&amp;C&amp;"-,Bold"&amp;12${xesc(s.print)}</oddHeader><oddFooter>&amp;C${xesc(__L("صفحة"))} &amp;P ${xesc(__L("من"))} &amp;N</oddFooter></headerFooter>`;
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView rightToLeft="${RTL?1:0}" workbookViewId="0">${s.noRep?"":'<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>'}</sheetView></sheetViews><cols>${ws.map((w,i)=>`<col min="${i+1}" max="${i+1}" width="${w}" customWidth="1"/>`).join("")}</cols><sheetData>${body}</sheetData><printOptions horizontalCentered="1"/><pageMargins left="0.4" right="0.4" top="0.7" bottom="0.6" header="0.3" footer="0.3"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>${hf}</worksheet>`}
// تكرار صف العناوين في كل صفحة مطبوعة لأوراق البيانات
function printTitles(sheets){const d=sheets.map((s,i)=>s.print&&!s.noRep?`<definedName name="_xlnm.Print_Titles" localSheetId="${i}">'${xesc(s.name.replace(/'/g,"''"))}'!$1:$1</definedName>`:"").join("");return d?`<definedNames>${d}</definedNames>`:""}
function exportRows(mode){if(mode==="method"||mode==="methods")return methodSheets(mode==="methods");if(mode==="data"||mode==="dataval")return dataRows(mode==="dataval");
  const list=A.filter(inScope);
  const keys=[];list.forEach(a=>specColsOf(stOf(a)).forEach(c=>{if(c.kind!=="cond"&&c.kind!=="atype"&&c.kind!=="qty"&&!keys.find(k=>k.id===c.id))keys.push(c)}));
  /* export_incomplete_patch: الأصل غير المكتمل بلا قيمة في الإكسل */const unitOf=x=>{if(!mChosen(x))return null;const o=opinionFor(x,methodOf(x));if(o==null)return null;return (x.val||{}).rnd!==false?Math.trunc(o+1e-9):r2(o)};
  const cols=[[__L("م"),5,6],[__L("المجلد"),14,2],[__L("الأصل"),18,2],[__L("الفئة"),12,2],[__L("نوع الأصل"),14,2],[__L("المواصفات"),30,2],[__L("الحالة"),10,2],[__L("الكمية"),8,6],...keys.filter(k=>k.id!=="atype").map(k=>[k.label,16,2]),[__L("الملاحظات"),30,2],[__L("نص الملاحظة الصوتية"),34,2],[__L("الصور المحددة"),9,6],
    [__L("أسلوب السوق: المقارن المعتمد بعد التسويات"),18,3],[__L("متوسط المقارنات بعد التسويات"),16,3],
    [__L("تكلفة الإحلال الحديثة"),16,3],[__L("سنة الصنع"),9,6],[__L("سنة التقييم"),9,6],[__L("العمر الفعلي"),9,6],[__L("العمر الافتراضي"),9,6],[__L("معامل الإهلاك المادي %"),10,6],[__L("قيمة الإهلاك المادي"),14,3],[__L("معامل الخردة %"),9,6],[__L("قيمة الخردة"),14,3],[__L("التقادم الوظيفي %"),9,6],[__L("التقادم الاقتصادي %"),9,6],[__L("تكاليف الفك"),14,3],[__L("أسلوب التكلفة: قيمة الوحدة"),16,3],
    [__L("الأسلوب المعتمد"),12,2],[hlv("sp:f",__L("التصفية %")),9,6],[hlv("sp:opr",__L("رأي قيمة الوحدة")),15,3],[hlv("sp:tot",__L("رأي القيمة النهائية")),16,3],[__L("حالة التقييم"),12,2],[__L("اكتمال البيانات %"),10,6]];
  const aRow=(a,i)=>{const x=stOf(a),v=x.val||{},cp=costParts(x),ar=adoptedRow(x),u=unitOf(x),q=num(x.qty)??1;
    return [i+1,a.city,a.name,typeOf(x).name,x.specs.atype||"",x.desc||"",x.cond==null?"":(CONDS[x.cond]||[""])[0],x.qty,...keys.filter(k=>k.id!=="atype").map(k=>x.specs[k.id]||""),x.notes||"",(x.clips||[]).map(c=>c.text).filter(Boolean).join(" | "),a.sel.size,
      ar?cadj(ar,colsOf(x)):null,cavg(x),
      num(v.rcn),num(x.specs.year),num(v.vyear)??__avVy(),cp?cp.age:null,num(v.life),cp?r2(cp.phys):null,cp?cp.dep:null,v.cScrap?pct(v.res):null,cp&&v.cScrap?cp.S:null,v.cFunc?pct(v.func):null,v.cEcon?pct(v.econ):null,cp&&v.cDis?cp.dis:null,cp?cp.unit:null,
      methodOf(x)==="cost"?__L("التكلفة"):__L("السوق"),v.useF?pct(v.factor):null,u,u==null?null:r2(u*q),__avComplete(x)?__L("مكتمل"):__L("غير مكتمل"),score(x)]};
  const head=cols.map(c=>({v:c[0],s:1}));const fin=cols.length-3;
  // comparables block for one asset (its own columns)
  const cBlock=a=>{const x=stOf(a),cl=colsOf(x),rows=__acReal(((x.val||{}).comps)||[]);if(!rows.length)return null;
    const cc=[[hlv("mc:n","#"),5,6],[hlv("mc:adopt",__L("معتمد")),8,2],[hlv("mc:desc",__L("الوصف")),26,2],[hlv("mc:price",__L("السعر المطلوب")),14,3],[hlv("mc:bid",__L("السوم")),14,3],[__L("الأساس"),11,2],...cl.flatMap(f=>f.nok?[[f.label,16,2]]:[[f.label,16,2],[f.label+" %",10,6]]),[HL["mc:sum"]?hlv("mc:sum","")+" %":__L("مجموع المعاملات %"),12,6],[hlv("mc:after",__L("القيمة بعد التسويات")),16,3],[hlv("mc:src",__L("المصدر")),16,2],[hlv("mc:url",__L("الرابط")),30,2]];
    const n=v=>{const k=num(v);return k==null?(String(v||"").trim()||null):k};
    const out=[cc.map(c=>({v:c[0],s:1}))];
    rows.forEach((r,i)=>out.push([i+1,r.id&&r.id===x.val.adoptId?"✓":"",r.desc||"",num(r.price),num(r.bid),effBasis(r)==="bid"?__L("السوم"):__L("السعر المطلوب"),...cl.flatMap(f=>{const o=(r.f||{})[f.id]||{};return f.nok?[n(o.v)]:[n(o.v),num(o.k)]}),csum(r,cl),cadj(r,cl),r.src||"",r.url||""].map((v,ci)=>({v,s:cc[ci][2]}))));
    const t=cc.map(()=>({v:null,s:4}));t[2].v=__L("متوسط القيم بعد التسويات");t[cc.length-3]={v:cavg(x),s:5};out.push(t);return{rows:out,cc}};
  let tq=0,tv=0;list.forEach(a=>{const x=stOf(a),u=unitOf(x);tq+=num(x.qty)||0;if(u!=null)tv+=u*(num(x.qty)??1)});
  const totRow=()=>{const t=cols.map(()=>({v:null,s:4}));t[2].v=__L("الإجمالي");t[7]={v:tq,s:4};t[fin]={v:r2(tv),s:5};return t};
  const W=cols.map(c=>c[1]);
  if(mode==="one"){const rows=[head];list.forEach((a,i)=>{rows.push(aRow(a,i).map((v,ci)=>({v,s:i%2?cols[ci][2]:cols[ci][2]})));const b=cBlock(a);if(b){b.rows.forEach(r=>rows.push([{v:null,s:2},...r]));}rows.push(cols.map(()=>({v:null,s:2})))});rows.push(totRow());
    return[{name:__L("الأصول والمقارنات"),rows,widths:W.map((w,i)=>Math.max(w,14))}]}
  const rows=[head];list.forEach((a,i)=>rows.push(aRow(a,i).map((v,ci)=>({v,s:cols[ci][2]}))));rows.push(totRow());
  const folders=[...new Set(list.map(a=>a.city))];
  const srows=[[__L("المجلد"),__L("عدد الأصول"),__L("مكتمل التقييم"),__L("إجمالي رأي القيمة النهائية (ريال)")].map(v=>({v,s:1}))];let sa=0,sd=0,ss=0;
  folders.forEach(f=>{const l=list.filter(a=>a.city===f),dn=l.filter(a=>__avComplete(stOf(a))).length,sm=l.reduce((s,a)=>{const x=stOf(a),u=unitOf(x);return s+(u==null?0:u*(num(x.qty)??1))},0);sa+=l.length;sd+=dn;ss+=sm;srows.push([{v:f,s:2},{v:l.length,s:6},{v:dn,s:6},{v:r2(sm),s:3}])});
  srows.push([{v:__L("الإجمالي"),s:4},{v:sa,s:4},{v:sd,s:4},{v:r2(ss),s:5}]);
  const out=[{name:__L("الأصول"),rows,widths:W}];
  if(mode==="multi"){const cr=[];let cw=[];list.forEach(a=>{const b=cBlock(a);if(!b)return;cr.push([{v:a.city+" · "+a.name,s:1}]);b.rows.forEach(r=>cr.push(r));cr.push([]);if(b.cc.length>cw.length)cw=b.cc.map(c=>c[1])});
    if(cr.length)out.push({name:__L("المقارنات"),rows:cr,widths:cw})}
  out.push({name:__L("الملخص"),rows:srows,widths:[20,12,14,24]});
  return out}
let dlP=null;const getDl=()=>dlP||(dlP=(window.claude&&typeof window.claude.use==="function")?window.claude.use("downloads").catch(()=>null):Promise.resolve(null));
getDl();
async function exportXlsx(mode,label){const sheets=exportRows(mode),blob=buildXlsx(sheets);
  /* export_name_patch: اسم الملف = اسم الخيار + اسم المشروع */const pn=String(HOST.projectName||"").replace(/\s+/g," ").trim(),lb=String(label||"").replace(/\s+/g," ").trim()||__L("تصدير إكسل");
  const fn=((pn?lb+" - "+pn:lb).replace(/[\\/:*?"<>|\u0000-\u001F]+/g," ").replace(/\s+/g," ").trim().replace(/[. ]+$/,"").slice(0,180)||"export")+".xlsx";
  const dl=await getDl();if(dl){await dl.save({filename:fn,data:blob});return true}
  // No download capability here: copy the table so it can be pasted into Excel, and still try a direct download
  const tsv=sheets[0].rows.map(r=>r.map(c=>{const v=c&&typeof c==="object"?c.v:c;return v==null?"":String(typeof v==="number"?Math.round(v*100)/100:v).replace(/[\t\r\n]+/g," ")}).join("\t")).join("\n");
  try{await navigator.clipboard.writeText(tsv);toast(__L("نُسخ الجدول. افتح إكسل واضغط لصق (Ctrl+V)"))}catch(e){}
  const u=URL.createObjectURL(blob),l=document.createElement("a");l.href=u;l.download=fn;document.body.appendChild(l);l.click();l.remove();setTimeout(()=>URL.revokeObjectURL(u),5000);return true}
$("conds").onclick=e=>{if(e.target.id==="condAdd"){renderConds("new");return}const b=e.target.closest(".cond");if(!b||e.detail>1)return;const x=d(),v=+b.dataset.c,__p=__ccName(x.cond);x.cond=x.cond===v?null:v;__ccAsset(x,__p);touch()};
$("qInc").onclick=()=>{const x=d();x.qty=__avQty((x.qty??0)+1);touch()};
$("qDec").onclick=()=>{const x=d();x.qty=__avQty(x.qty-1);touch()};
$("qty").onchange=e=>{d().qty=__avQty(e.target.value);touch()};
$("specs").addEventListener("input",e=>{if(e.target.dataset.sh){const c=typeOf(d()).cols.find(q=>q.id===e.target.dataset.sh);if(c){c.label=e.target.value;$("specs").dataset.sig=specSig();persist()}return}const k=e.target.dataset.s;if(!k)return;d().specs[k]=k==="year"?yClean(e.target.value):e.target.value;const p=score(d());$("dMeter").textContent=`${__L("اكتمال البيانات")} ${p}%`;$("dBar").style.width=p+"%"});
$("specs").addEventListener("change",e=>{if(e.target.dataset.sh){const c=typeOf(d()).cols.find(q=>q.id===e.target.dataset.sh);if(c&&!e.target.value.trim()){c.label=c.base?(e.target.defaultValue.trim()||__L("مواصفة")):__L("مواصفة");e.target.value=c.label;e.target.size=Math.max(4,c.label.length+1);$("specs").dataset.sig=specSig()}persist();renderMC(true);return}touch()});
$("dName").oninput=e=>{d().desc=e.target.value};
$("dName").onchange=touch;
$("notes").oninput=e=>{d().notes=e.target.value};
$("notes").onchange=touch;
// Voice player
const audio=new Audio();let clipIdx=0,playing=false,pos=0,rate=1,timer=null;
const PLAY='<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15l13-7.5z"/></svg>',PAUSE='<svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6" y="4.5" width="4" height="15" rx="1"/><rect x="14" y="4.5" width="4" height="15" rx="1"/></svg>';
const fmt=s=>{s=Math.max(0,Math.floor(s||0));return Math.floor(s/60)+":"+String(s%60).padStart(2,"0")};
const clip=()=>d().clips[clipIdx];
function stopAudio(){playing=false;clearInterval(timer);audio.pause();updPlayer()}
function updPlayer(){const c=clip();if(!c)return;const dur=c.dur||0;
  $("clipTime").textContent=fmt(pos)+" / "+fmt(dur);
  const bars=$("wave").children,f=dur?pos/dur:0;for(let i=0;i<bars.length;i++)bars[i].className=i/bars.length<f?"on":"";
  $("playBtn").innerHTML=playing?PAUSE:PLAY;$("playBtn").setAttribute("aria-label",playing?__L("إيقاف مؤقت"):__L("تشغيل"));$("speed").textContent=rate+"×"}
function renderVoice(){const cs=d().clips;clipIdx=Math.min(clipIdx,Math.max(0,cs.length-1));const has=cs.length>0;
  $("player").hidden=!has;$("noClip").hidden=has;$("clipText").disabled=!has;
  if(SR.activeElement!==$("clipText"))$("clipText").value=has?cs[clipIdx].text:"";
  if(has){let s=(clipIdx+3)*97+cur*31;$("wave").innerHTML=Array.from({length:32},()=>{s=(s*9301+49297)%233280;return `<i style="height:${20+Math.round(s/233280*80)}%"></i>`}).join("");updPlayer()}renderClips();renderTx();autoTx()}
$("playBtn").onclick=()=>{const c=clip();if(!c)return;if(playing){stopAudio();return}
  if(pos>=(c.dur||0))pos=0;playing=true;
  if(c.src){if(audio.src!==c.src)audio.src=c.src;audio.currentTime=pos;audio.playbackRate=rate;audio.play().catch(()=>{playing=false;updPlayer()})}
  else timer=setInterval(()=>{pos+=0.1*rate;if(pos>=c.dur){pos=0;stopAudio()}updPlayer()},100);
  updPlayer()};
audio.ontimeupdate=()=>{if(playing){pos=audio.currentTime;updPlayer()}};
audio.onended=()=>{pos=0;stopAudio()};
$("wave").onclick=e=>{const c=clip();if(!c||!c.dur)return;const r=$("wave").getBoundingClientRect();pos=Math.min(1,Math.max(0,(e.clientX-r.left)/r.width))*c.dur;if(c.src&&playing)audio.currentTime=pos;updPlayer()};
$("speed").onclick=()=>{rate=rate===1?1.5:rate===1.5?2:1;audio.playbackRate=rate;updPlayer()};
$("clipText").oninput=e=>{const c=clip();if(c)c.text=e.target.value};
$("clipText").onchange=touch;
// Record / attach / switch / delete clips
let rec=null,recT=0,recTimer=null,recog=null;
const MIC='<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0014 0M12 18v3"/></svg>';
function renderClips(){const cs=d().clips;
  $("clips").innerHTML=cs.map((c,i)=>`<button type="button" class="clip" data-clip="${i}" aria-pressed="${i===clipIdx}">${esc(c.name)}</button>`).join("")
   +`<button type="button" class="rec" data-dict="clipText" hidden></button>`
   +__L(`<label class="attach" for="audIn">إرفاق ملف صوتي</label>`)
   +(cs.length?__L(`<button type="button" class="clip-del" id="clipDel">حذف المقطع</button>`):"");renderDictBtns()}
function addClip(ai,blob,dur,text){const a=A[ai];if(!a)return null;const x=a.draft||(a.draft=structuredClone(a.saved));const k=uid();DB.put(k,blob);
  const c={name:__L("مقطع ")+(x.clips.length+1),src:urlFor(k,blob),dur:Math.max(1,Math.round(dur||0)),text:text||"",key:k};x.clips.push(c);
  if(ai===cur){stopAudio();clipIdx=x.clips.length-1;pos=0;renderData()}renderList();toast(__L("تمت إضافة ")+c.name+__L(" إلى ")+a.name);return c}
async function toggleRec(){if(rec){rec.stop();return}
  if(!navigator.mediaDevices||!navigator.mediaDevices.getUserMedia||!window.MediaRecorder){toast(__L("المتصفح لا يدعم التسجيل. أرفق ملفًا صوتيًا بدلًا منه"));return}
  let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:true})}catch(e){toast(__L("تعذّر الوصول إلى الميكروفون. اسمح بالوصول أو أرفق ملفًا صوتيًا"));return}
  stopAudio();const chunks=[],ai=cur;let txt="",made=null;const mr=new MediaRecorder(stream);rec=mr;recT=0;
  mr.ondataavailable=e=>{if(e.data&&e.data.size)chunks.push(e.data)};
  mr.onstop=()=>{stream.getTracks().forEach(t=>t.stop());clearInterval(recTimer);rec=null;
    made=addClip(ai,new Blob(chunks,{type:mr.mimeType||"audio/webm"}),recT,txt.trim());
    if(recog){try{recog.stop()}catch(e){}setTimeout(()=>{recog=null},3000)}
    if(ai!==cur)renderClips()};
  mr.start();recTimer=setInterval(()=>{recT++;const t=SR.querySelector("#recBtn .t");if(t)t.textContent=fmt(recT)},1000);
  const SR=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(SR){try{const r=new SR();recog=r;r.lang="ar-SA";r.continuous=true;r.interimResults=false;
    r.onresult=e=>{for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)txt+=e.results[i][0].transcript+" ";
      if(made){made.text=txt.trim();if(ai===cur&&clip()===made&&SR.activeElement!==$("clipText"))$("clipText").value=made.text;persist()}};
    r.onerror=()=>{};r.start()}catch(e){recog=null}}
  renderClips()}
$("clips").onclick=e=>{const b=e.target.closest("button");if(!b)return;
  if(b.dataset.clip!==undefined){stopAudio();clipIdx=+b.dataset.clip;pos=0;renderVoice();return}
  if(b.id==="clipDel")arm(b,()=>{stopAudio();const x=d();x.clips.splice(clipIdx,1);clipIdx=Math.max(0,clipIdx-1);pos=0;touch();toast(__L("تم حذف المقطع"))})};
// Dictation (speech to text) into the notes or the clip transcript
let dict=null,dictT=null,dictBase="";
function setDictVal(v){if(!dictT)return;$(dictT).value=v;if(dictT==="notes")d().notes=v;else{const c=clip();if(c)c.text=v}}
function renderDictBtns(){SR.querySelectorAll("[data-dict]").forEach(b=>{b.hidden=!dict;const on=dictT===b.dataset.dict;b.classList.toggle("on",on);b.setAttribute("aria-pressed",on);
  b.innerHTML=on?__L('<i class="dot"></i>إيقاف الإملاء'):MIC+(b.dataset.dict==="notes"?__L("إملاء"):__L("إملاء النص"));
  b.disabled=!on&&(!!dictT||(b.dataset.dict==="clipText"&&!d().clips.length))})}
function stopDict(){if(dict&&dictT)dict.stop().catch(()=>{})}
try{if(window.claude&&typeof window.claude.use==="function")window.claude.use("dictation").then(x=>{if(!x)return;dict=x;
  x.onPartial(({text})=>setDictVal(dictBase+text));
  x.onFinal(({text})=>{if(!dictT)return;dictBase+=text+" ";setDictVal(dictBase)});
  x.onState(({state})=>{if(state!=="listening"&&dictT){setDictVal(dictBase.trim());dictT=null;touch()}renderDictBtns()});
  renderDictBtns()}).catch(()=>{})}catch(e){}
on(SR,"click",e=>{const b=e.target.closest("[data-dict]");if(!b||!dict)return;
  if(dictT){stopDict();return}
  const id=b.dataset.dict;dictT=id;const v=$(id).value;dictBase=v?v.replace(/\s*$/," "):"";
  dict.start().catch(err=>{dictT=null;renderDictBtns();toast(err&&err.code==="not_granted"?__L("لم يُسمح بالإملاء الصوتي"):__L("تعذّر بدء الإملاء"))});renderDictBtns()});
$("audIn").onchange=e=>{const f=e.target.files[0];e.target.value="";if(!f)return;if(!/^audio\//.test(f.type)&&!/\.(mp3|m4a|wav|ogg|webm|aac|opus)$/i.test(f.name)){toast(__L("الملف المختار ليس ملفًا صوتيًا"));return}
  const ai=cur,u=URL.createObjectURL(f),au=new Audio();let done=false;const fin=dur=>{if(done)return;done=true;URL.revokeObjectURL(u);addClip(ai,f,dur,"")};
  au.preload="metadata";au.onloadedmetadata=()=>fin(isFinite(au.duration)?au.duration:0);au.onerror=()=>fin(0);setTimeout(()=>fin(0),4000);au.src=u};

// ---- تحويل الملاحظات الصوتية إلى نص (voice_plate_patch) ----
{const st=document.createElement("style");st.textContent=`
.clip-tx{display:flex;align-items:center;gap:6px;flex-wrap:wrap;font-size:10px;line-height:1.5;color:var(--muted);margin-top:-1px}
.clip-tx:empty{display:none}
.clip-tx .ocr-ld{color:var(--accent-ink);font-weight:600;gap:6px}
.clip-tx .ocr-ld i{width:10px;height:10px;border-width:2px}
.clip-tx .tx-err{color:var(--c6);font-weight:600}
.clip-tx .tx-ok{color:var(--accent-ink);font-weight:600}
.clip-tx .mini{height:20px;font-size:10px;margin-inline-start:auto}
.clip-tx .mini.armed{border-color:var(--c6);color:var(--c6)}
#clipText.tx-busy{background-image:linear-gradient(90deg,transparent,var(--accent-soft),transparent);background-size:200% 100%;animation:arvtx 1.4s linear infinite}
@keyframes arvtx{from{background-position:200% 0}to{background-position:-200% 0}}`;SR.appendChild(st);
 const fl=$("clipText")&&$("clipText").closest(".fld");if(fl&&!$("clipTx")){const el=document.createElement("div");el.id="clipTx";el.className="clip-tx";el.setAttribute("aria-live","polite");fl.after(el)}}
// حالة التحويل لكل مقطع (بمفتاحه): "loading" | {err} | {empty:true} | {done:true}
const TXS=new Map(),TXQ=new Map();
const canTx=()=>typeof HOST.transcribeVoice==="function";
function renderTx(){const box=$("clipTx");if(!box)return;const a=A[cur],c=clip(),ta=$("clipText");
  if(!a||!c||!c.key||!canTx()){box.innerHTML="";if(ta)ta.classList.remove("tx-busy");return}
  const s=TXS.get(c.key),busy=s==="loading",has=!!String(c.text||"").trim();if(ta)ta.classList.toggle("tx-busy",busy&&!has);
  if(busy){box.innerHTML=__L('<span class="ocr-ld"><i aria-hidden="true"></i>جارٍ تحويل المقطع إلى نص…</span>');return}
  const btn=(label,title)=>`<button type="button" class="mini" data-tx="${has?"redo":"run"}" title="${title}">${label}</button>`;
  if(s&&s.err!=null){box.innerHTML=`<span class="tx-err">${__L("تعذّر تحويل المقطع إلى نص")}${s.err?" · "+esc(String(s.err).slice(0,120)):""}</span>`+btn(__L("↻ إعادة المحاولة"),__L("تحويل المقطع إلى نص مرة أخرى"));return}
  if(s&&s.empty&&!has){box.innerHTML=`<span>${__L("لم يُتعرّف على كلام واضح في هذا المقطع.")}</span>`+btn(__L("↻ إعادة المحاولة"),__L("تحويل المقطع إلى نص مرة أخرى"));return}
  if(!c.src){box.innerHTML="";return}
  box.innerHTML=(s&&s.done&&has?`<span class="tx-ok">${__L("✓ حُوّل المقطع إلى نص بالذكاء الاصطناعي · راجعه قبل الاعتماد.")}</span>`:"")+
   (has?btn(__L("↻ إعادة التحويل"),__L("استبدال النص الحالي بتحويل جديد للمقطع")):btn(__L("تحويل إلى نص"),__L("تحويل المقطع الصوتي إلى نص بالذكاء الاصطناعي")))}
// مقطع محفوظ في ملاحظات الأصل: يُكتب نصه في النسخة المحفوظة (والمسودة إن كان نصها فارغًا) ويُحفظ تقييم الأصل فورًا.
// مقطع محلي (سُجّل أو أُرفق في المتصفح): يُكتب نصه في المسودة ويُحفظ مع الأصل عند «حفظ».
function applyTx(a,key,text,force,local){let hit=false;
  (local?[a.draft]:[a.saved,a.draft]).forEach(x=>x&&(x.clips||[]).forEach(q=>{if(q.key===key&&(force||!String(q.text||"").trim())){q.text=text;hit=true}}));
  if(!hit)return false;
  if(!local&&a.id&&a.saved){a.saved.clipTexts=Object.assign({},a.saved.clipTexts||{},{[key]:text});
    __avSave(a,{valuation:toHost(a.saved,a).valuation}).then(()=>{writeLocal()}).catch(err=>{if(!__dead)toast(__L("تعذّر حفظ نص المقطع")+errMsg(err))})}
  else persist();
  if(A[cur]===a){const c=clip(),ta=$("clipText");if(c&&c.key===key&&ta&&SR.activeElement!==ta)ta.value=c.text||"";renderList()}
  return true}
function runTx(a,c,force){if(!a||!a.id||!c||!c.key||!c.src||!canTx()||TXQ.has(c.key))return;const key=c.key,local=/^(blob:|data:)/.test(String(c.src));
  TXS.set(key,"loading");if(A[cur]===a)renderTx();
  const p=Promise.resolve().then(()=>HOST.transcribeVoice(a.id,{key,src:c.src})).then(r=>{if(__dead)return;const text=String(r&&r.text||"").trim();
      if(!text){TXS.set(key,{empty:true});return}
      if(applyTx(a,key,text,force,local))TXS.set(key,{done:true});else TXS.delete(key)})
    .catch(err=>{if(!__dead)TXS.set(key,{err:String(err&&err.message||"")})})
    .finally(()=>{TXQ.delete(key);if(!__dead&&A[cur]===a)renderTx()});
  TXQ.set(key,p)}
// تحويل تلقائي لكل مقطع بلا نص في الأصل المفتوح (مرة واحدة لكل مقطع في الجلسة)
function autoTx(){const a=A[cur];if(!a||!a.loaded||!canTx())return;
  (d().clips||[]).forEach(c=>{if(c&&c.key&&c.src&&!String(c.text||"").trim()&&!TXS.has(c.key))runTx(a,c,false)})}
on(SR,"click",e=>{const b=e.target.closest&&e.target.closest("[data-tx]");if(!b)return;const a=A[cur],c=clip();if(!a||!c)return;
  if(b.dataset.tx==="redo"){arm(b,()=>runTx(a,c,true));return}runTx(a,c,false)});
$("clipText").addEventListener("input",()=>{const c=clip();if(c&&TXS.get(c.key)&&TXS.get(c.key).done){TXS.delete(c.key);renderTx()}});

// Technical data table: columns come from the asset type (base / optional, show-hide, catalog, custom)
let SPT={z:1,two:false};try{const o=JSON.parse(localStorage.getItem("assetReview.specTable")||"{}");if(o.z)SPT.z=o.z;SPT.two=!!o.two}catch(e){}
const sptKeep=()=>{try{localStorage.setItem("assetReview.specTable",JSON.stringify(SPT))}catch(e){}};
const specSig=()=>{const t=typeOf(d());return t.id+"|"+specColsOf(d()).map(c=>c.id+"="+c.label).join("|")+"#"+SPT.two};
function renderSpecTable(x){const box=$("specs"),T=typeOf(x),keys=specColsOf(x),sig=specSig();
  box.style.setProperty("--z",1);box.style.setProperty("--sz",SPT.z);$("spZv").textContent=Math.round(SPT.z*100)+"%";$("spZo").disabled=SPT.z<=.4;$("spZi").disabled=SPT.z>=1.4;
  let rebuilt=false;
  let spS=null;if(box.dataset.sig!==sig||!box.querySelector("table")){box.dataset.sig=sig;rebuilt=true;spS=[box.scrollLeft,scrSnap(box.parentElement),focSnap(box)];
    box.innerHTML=keys.length?`<table class="spt ${SPT.two?"two":""}"><thead><tr>${keys.map(c=>`<th data-sk="${esc(c.id)}"${c.base?' class="base"':""}><div class="th-in"><span class="grip" draggable="true" data-gk="${esc(c.id)}" title="${__L("اسحب لتحريك العمود")}" aria-hidden="true">⋮⋮</span><input class="sph" data-sh="${esc(c.id)}" value="${esc(c.label)}" size="${Math.max(4,c.label.length+1)}" aria-label="${__L("عنوان المواصفة")}"><span class="thbs">${c.kind==="qty"?"":`<button type="button" class="thb" data-hide="${esc(c.id)}" title="${__L("إخفاء العمود")}" aria-label="${__L("إخفاء")} ${esc(c.label)}"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A9.9 9.9 0 0112 6c6.5 0 10 6 10 6a17 17 0 01-3.1 3.9M6.6 6.6C3.8 8.3 2 12 2 12s3.5 6 10 6c1.7 0 3.2-.4 4.5-1"/></svg></button>`}${c.base?"":`<button type="button" class="thb del" data-del="${esc(c.id)}" title="${__L("حذف العمود")}" aria-label="${__L("حذف")} ${esc(c.label)}">×</button>`}</span></div></th>`).join("")}<th class="spx spF" title="${__L("نسبة التصفية تُخصم من رأي قيمة الوحدة")}"><div class="th-in">${hlIn("sp:f",__L("التصفية %"))}</div></th><th class="spx spOpH spR" title="${__L("رأي القيمة بعد التسويات والتصفية · بحسب خيار إزالة الكسر العشري")}"><div class="th-in">${hlIn("sp:opr",__L("رأي قيمة الوحدة"))}${xEye("opr")}</div></th><th class="spx spOpH spTot" title="${__L("رأي قيمة الوحدة × الكمية")}"><div class="th-in">${hlIn("sp:tot",__L("رأي القيمة النهائية"))}${xEye("tot")}</div></th></tr></thead><tbody><tr>${keys.map(c=>c.id==="atype"?__L(`<td class="sp-cond sp-at"><button type="button" class="cc-cell" id="atEdit" aria-haspopup="true" aria-label="نوع الأصل: اختر من القائمة"><span id="atTxt"></span><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></td>`):c.kind==="cond"?__L(`<td class="sp-cond"><button type="button" class="cc-cell" id="condEdit" aria-haspopup="true" aria-label="الحالة: اختر من القائمة"><span id="condTxt"></span><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></button></td>`):c.kind==="qty"?__L(`<td class="sp-qty"><div class="qc"><button type="button" class="qb" data-q="1" aria-label="زيادة الكمية">+</button><input id="spQty" inputmode="decimal" dir="ltr" aria-label="الكمية"><button type="button" class="qb" data-q="-1" aria-label="إنقاص الكمية">−</button></div></td>`):`<td><input id="sp-${esc(c.id)}" data-s="${esc(c.id)}"${c.id==="year"?' inputmode="numeric" dir="ltr" maxlength="4"':""} placeholder="—" aria-label="${esc(c.label)}"></td>`).join("")}<td class="spx spF"><span class="kc"><input id="spF" inputmode="decimal" dir="ltr" placeholder="0" aria-label="${__L("التصفية %")}"><i>%</i></span></td><td class="spx spOp spR fin"><b id="spOpR">—</b></td><td class="spx spOp fin sptot"><b id="spTot">—</b></td></tr></tbody></table>`:__L('<p class="sp-empty">كل الأعمدة مخفية. أظهرها من خيارات الجدول.</p>')}
  keys.forEach(c=>{const el=$("sp-"+c.id);if(el&&SR.activeElement!==el)el.value=x.specs[c.id]||""});
  renderTypeSel(x);renderSpBar(x);requestAnimationFrame(()=>hbar($("specs"),$("spHBar")));if(rebuilt&&$("mcBox").innerHTML)renderMC(true);
  const ct=$("condTxt");if(ct){const has=x.cond!=null&&CONDS[x.cond];ct.textContent=has?CONDS[x.cond][0]:__L("اختر الحالة");ct.classList.toggle("ph",!has)}
  const atx=$("atTxt");if(atx){const v=String(x.specs.atype||"").trim();atx.textContent=v||__L("اختر النوع");atx.classList.toggle("ph",!v)}
  const qi=$("spQty");if(qi){if(SR.activeElement!==qi)qi.value=x.qty??0;qFit(qi)}
  $("condList2").innerHTML=CONDS.map(c=>`<option value="${esc(c[0])}"></option>`).join("");
  const tb=box.querySelector("table");if(tb)wireCols(tb,"sp",keys.map(c=>c.id).concat(["_f","_opr","_tot"]));updOpinion(x);if(spS){box.scrollLeft=spS[0];scrBack(spS[1]);focBack(box,spS[2]);requestAnimationFrame(()=>{box.scrollLeft=spS[0];hbar(box,$("spHBar"))})}if(rebuilt&&typeof refitSoon==="function")refitSoon("sp");updOpinion(x);
  if(!$("spPop").hidden)renderSpOpts()}
function renderSpBar(x){const T=typeOf(x),hid=T.cols.filter(c=>c.hidden),tr=T.trash||[];
  const mh=T.cols.filter(c=>!c.hidden&&c.mch&&c.kind!=="qty");
  $("spBar").innerHTML=(mh.length?`<span class="spb-g"><span class="spb-l">${__L("غير ظاهرة في المقارنات:")}</span>${mh.map(c=>`<button type="button" class="chip mh" data-mshow="${esc(c.id)}" title="${__L("إظهار في المقارنات")}">${esc(c.label)} <b>+</b></button>`).join("")}</span>`:"")+(hid.length?`<span class="spb-g"><span class="spb-l">${__L("مخفية:")}</span>${hid.map(c=>`<button type="button" class="chip" data-show="${esc(c.id)}" title="${__L("إظهار العمود")}">${esc(c.label)} <b>+</b></button>`).join("")}</span>`:"")
   +(tr.length?`<span class="spb-g"><span class="spb-l">${__L("محذوفة:")}</span>${tr.map(c=>`<button type="button" class="chip tr" data-restore="${esc(c.id)}" title="${__L("استرجاع العمود")}">${esc(c.label)} <b>↺</b></button>`).join("")}</span>`:"");
  {const xs=XCOL.filter(([k])=>XH[k]);if(xs.length)$("spBar").insertAdjacentHTML("beforeend",`<span class="spb-g"><span class="spb-l">${__L("مخفية:")}</span>${xs.map(([k,l])=>`<button type="button" class="chip" data-xshow="${k}" title="${__L("إظهار العمود")}">${esc(hlv("sp:"+k,l))} <b>+</b></button>`).join("")}</span>`)}
  applyXH();if(!$("catPop").hidden)renderCatPop()}
// Column catalog: predefined items, managed inline (add/hide/show, rename, hide from list, delete)
let catEdit=null;
function catItems(){const T=typeOf(d());if(!T.cat)T.cat=tplCat(T.tpl);const list=T.cat.map(c=>({id:c.id,label:c.label,cat:c}));T.cols.forEach(c=>{if(!list.find(q=>q.id===c.id))list.push({id:c.id,label:c.label,cat:null})});const isB=q=>{const c=T.cols.find(x=>x.id===q.id);return c&&c.base?0:1};return list.map((q,i)=>[q,i]).sort((a,b)=>isB(a[0])-isB(b[0])||a[1]-b[1]).map(z=>z[0])}
function renderCatPop(){const T=typeOf(d()),items=catItems(),vis=items.filter(q=>!(q.cat&&q.cat.hidden)),hidL=items.filter(q=>q.cat&&q.cat.hidden);
  const row=q=>{const col=T.cols.find(c=>c.id===q.id);if(col&&col.kind==="qty")return `<div class="cat-r st-shown"><span class="cat-st fixed">✓</span><span class="cat-n">${esc(q.label)}</span><em class="bt">${__L("ثابت")}</em></div>`;const st=col?(col.hidden?"hidden":"shown"):"none",base=col&&col.base;
    return `<div class="cat-r st-${st}"><button type="button" class="cat-st" data-tog="${esc(q.id)}" title="${st==="shown"?__L("ظاهر في الجدول (اضغط للإخفاء)"):st==="hidden"?__L("مخفي (اضغط للإظهار)"):__L("غير مضاف (اضغط للإضافة)")}" aria-pressed="${st==="shown"}">${st==="shown"?"✓":st==="hidden"?"–":"+"}</button>`
     +(catEdit===q.id?`<input class="cat-in" id="catIn" value="${esc(q.label)}" aria-label="${__L("اسم العنصر")}">`:`<span class="cat-n">${esc(q.label)}</span>${base?__L('<em class="bt">أساسي</em>'):""}${col&&col.mco?__L('<em class="bt">مقارنات فقط</em>'):""}`)
     +(col?`<button type="button" class="cat-m ${col.mch?"":"on"}" data-mt="${esc(q.id)}" title="${col.mch?__L("غير ظاهر في المقارنات (اضغط للإظهار)"):__L("ظاهر في المقارنات (اضغط للإخفاء منها فقط)")}" aria-pressed="${!col.mch}">⚖</button>`:"")+(col?`<button type="button" class="cat-k ${col.nok?"":"on"}" data-kt="${esc(q.id)}" title="${col.nok?__L("بدون معامل في المقارنات (اضغط لإضافة معامل)"):__L("له معامل في المقارنات (اضغط لإلغائه)")}" aria-pressed="${!col.nok}">%</button>`:"")+`<button type="button" class="cat-a" data-ren="${esc(q.id)}" title="${__L("تعديل الاسم")}" aria-label="${__L("تعديل")} ${esc(q.label)}">✎</button>`
     +(q.cat?`<button type="button" class="cat-a" data-hidecat="${esc(q.id)}" title="${__L("إخفاء من القائمة")}" aria-label="${__L("إخفاء")} ${esc(q.label)} ${__L("من القائمة")}">`+'<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 3l18 18M10.6 6.1A9.9 9.9 0 0112 6c6.5 0 10 6 10 6a17 17 0 01-3.1 3.9M6.6 6.6C3.8 8.3 2 12 2 12s3.5 6 10 6c1.7 0 3.2-.4 4.5-1"/></svg>'+`</button>`:"")
     +(base?"":`<button type="button" class="cat-a del" data-delcat="${esc(q.id)}" title="${__L("حذف")}" aria-label="${__L("حذف")} ${esc(q.label)}">×</button>`)+`</div>`};
  $("catPop").innerHTML=`<div class="cat-h">${__L("قائمة فئة «")}${esc(T.name)}${__L("» · نسخة هذا المشروع")} <small>${__L("✓ ظاهر · – مخفي · + غير مضاف · ⚖ ظاهر في المقارنات · % له معامل")}</small></div><div class="cat-l">${vis.map(row).join("")}</div>`
   +(hidL.length?`<details class="cat-hid"><summary>${__L("مخفية من القائمة (")}${hidL.length})</summary>${hidL.map(q=>`<div class="cat-r"><span class="cat-n">${esc(q.label)}</span><button type="button" class="cat-a" data-unhidecat="${esc(q.id)}" title="${__L("إرجاع للقائمة")}">↺</button></div>`).join("")}</details>`:"")
   +__L(`<div class="cat-new"><input id="catNew" placeholder="عنصر جديد، مثال: السعة" aria-label="عنصر جديد"><button type="button" class="btn-g" id="catNewAdd">إضافة</button></div><div class="cat-f"><span>القائمة الأصلية لكل فئة تُدار من لوحة التحكم. تعديلاتك هنا لا تغيّرها.</span><button type="button" class="cat-rst" id="catReset">إرجاع لقالب لوحة التحكم</button></div>`);
  const ci=$("catIn");if(ci){ci.focus();ci.select()}}
function catAfter(){persist();$("specs").dataset.sig="";renderData();renderMC(true);renderCatPop()}
function catRename(id,v){v=v.trim();catEdit=null;if(!v){renderCatPop();return}const T=typeOf(d()),k=(T.cat||[]).find(c=>c.id===id);if(k)k.label=v;[...T.cols,...(T.trash||[])].forEach(c=>{if(c.id===id)c.label=v});catAfter()}
$("spAddBtn").onclick=()=>{const p=$("catPop"),o=p.hidden;p.hidden=!o;$("spAddBtn").setAttribute("aria-expanded",o);if(o)renderCatPop()};
on(SR,"click",e=>{const p=$("catPop");if(!p.hidden&&!e.composedPath().some(n=>n.id==="spAddW")){p.hidden=true;catEdit=null;$("spAddBtn").setAttribute("aria-expanded",false)}});
$("catPop").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;e.stopPropagation();const T=typeOf(d());
  if(b.dataset.tog){const id=b.dataset.tog,col=T.cols.find(c=>c.id===id);if(!col){const tr=T.trash||[],ti=tr.findIndex(c=>c.id===id);T.cols.push(ti>=0?Object.assign(tr.splice(ti,1)[0],{hidden:false}):mkCol(id,{},T.cat))}else col.hidden=!col.hidden;catAfter();return}
  if(b.dataset.mt){const col=T.cols.find(c=>c.id===b.dataset.mt);if(col){col.mch=!col.mch;catAfter();toast(col.mch?col.label+__L(": أُخفي من المقارنات"):col.label+__L(": ظاهر في المقارنات"))}return}
  if(b.dataset.kt){const col=T.cols.find(c=>c.id===b.dataset.kt);if(col){col.nok=!col.nok;catAfter();toast(col.nok?col.label+__L(": بدون معامل"):col.label+__L(": أُضيف له معامل"))}return}
  if(b.dataset.ren){catEdit=b.dataset.ren;renderCatPop();return}
  if(b.dataset.hidecat){const k=(T.cat||[]).find(c=>c.id===b.dataset.hidecat);if(k)k.hidden=true;persist();renderCatPop();return}
  if(b.dataset.unhidecat){const k=(T.cat||[]).find(c=>c.id===b.dataset.unhidecat);if(k)k.hidden=false;persist();renderCatPop();return}
  if(b.dataset.delcat){arm(b,()=>{const id=b.dataset.delcat;T.cat=(T.cat||[]).filter(c=>c.id!==id);const ix=T.cols.findIndex(c=>c.id===id);if(ix>=0)(T.trash||(T.trash=[])).push(T.cols.splice(ix,1)[0]);catAfter();toast(__L("تم الحذف. إذا كان في الجدول تجده في «محذوفة»"))});return}
  if(b.id==="catReset"){arm(b,()=>{const f=fromTemplate(T.tpl||"general");T.cols=f.cols;T.cat=f.cat;T.trash=[];catAfter();toast(__L("أُرجعت قائمة «")+T.name+__L("» لقالب لوحة التحكم"))});return}
  if(b.id==="catNewAdd"){const v=$("catNew").value.trim();if(!v){$("catNew").focus();return}const id=uid();(T.cat||(T.cat=[])).push({id,label:v,hidden:false});T.cols.push(mkCol(id,{},T.cat));catAfter();toast(__L("أُضيف ")+v);const n=$("catNew");if(n)n.focus()}});
$("catPop").addEventListener("keydown",e=>{if(e.target.id==="catIn"){if(e.key==="Enter"){e.preventDefault();catRename(catEdit,e.target.value)}else if(e.key==="Escape"){e.stopPropagation();catEdit=null;renderCatPop()}}
  else if(e.target.id==="catNew"&&e.key==="Enter"){e.preventDefault();$("catNewAdd").click()}
  else if(e.key==="Escape"){$("catPop").hidden=true;$("spAddBtn").focus()}});
$("catPop").addEventListener("focusout",e=>{if(e.target.id==="catIn"&&catEdit){const v=e.target.value,id=catEdit;setTimeout(()=>{if(catEdit===id)catRename(id,v)},120)}});
$("spBar").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const T=typeOf(d());
  if(b.dataset.mshow){const c=T.cols.find(q=>q.id===b.dataset.mshow);if(c){c.mch=false;persist();renderSpBar(d());renderMC(true);toast(c.label+__L(" ظاهر في المقارنات"))}return}
  if(b.dataset.show){const c=T.cols.find(q=>q.id===b.dataset.show);if(c){c.hidden=false;persist();renderSpecTable(d());renderMC(true)}return}
  if(b.dataset.restore){const tr=T.trash||[],ix=tr.findIndex(q=>q.id===b.dataset.restore);if(ix>=0){const [c]=tr.splice(ix,1);c.hidden=false;T.cols.push(c);persist();$("specs").dataset.sig="";renderData();renderMC(true);toast(__L("تم استرجاع ")+c.label)}}});
$("specs").addEventListener("click",e=>{const b=e.target.closest(".thb");if(!b)return;e.preventDefault();const T=typeOf(d());
  if(b.dataset.hide){const c=T.cols.find(q=>q.id===b.dataset.hide);if(c){c.hidden=true;persist();renderSpecTable(d());renderMC(true);toast(__L("أُخفي ")+c.label+__L(". تجده في «مخفية» تحت الجدول"))}return}
  if(b.dataset.del){arm(b,()=>{const ix=T.cols.findIndex(q=>q.id===b.dataset.del);if(ix<0)return;const [c]=T.cols.splice(ix,1);(T.trash||(T.trash=[])).push(c);persist();$("specs").dataset.sig="";renderData();renderMC(true);toast(__L("حُذف ")+c.label+__L(". يمكن استرجاعه من «محذوفة»"))})}});
function renderTypeSel(x){const w=$("aTypeW");if(!w||w.querySelector("input"))return;const T=typeOf(x);
  w.innerHTML=`<span>${__L("الفئة")}</span><select id="aType" aria-label="${__L("فئة الأصل (تحدد الأعمدة)")}" title="${__L("الفئة تحدد أعمدة البيانات الفنية والمقارنات")}">${TYPES.map(t=>`<option value="${esc(t.id)}"${t.id===T.id?" selected":""}>${esc(t.name)}</option>`).join("")}<option value="__new">${__L("+ نوع جديد…")}</option></select><button type="button" class="mini" id="aTypeRen" title="${__L("إعادة تسمية هذا النوع")}" aria-label="${__L("إعادة تسمية نوع الأصل")}">✎</button>`}
function startTypeRename(){const w=$("aTypeW");if(!w)return;const t=typeOf(d()),builtin=BUILTIN.includes(t.id);
  w.innerHTML=`<span>${__L("الفئة")}</span><input id="aTypeIn" value="${esc(t.name)}" aria-label="${__L("اسم النوع")}"><button type="button" class="mini ai" id="aTypeOk">${__L("حفظ")}</button>${builtin?"":__L('<button type="button" class="mini" id="aTypeDel" title="حذف هذا النوع">حذف</button>')}`;
  const inp=$("aTypeIn");inp.focus();inp.select();let done=false;
  const fin=ok=>{if(done)return;done=true;if(ok&&inp.value.trim()){t.name=inp.value.trim();persist()}w.innerHTML="";renderTypeSel(d());renderMC(true)};
  inp.onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();fin(true)}else if(e.key==="Escape"){e.stopPropagation();fin(false)}};
  $("aTypeOk").onmousedown=e=>e.preventDefault();$("aTypeOk").onclick=()=>fin(true);
  const del=$("aTypeDel");if(del){del.onmousedown=e=>e.preventDefault();del.onclick=()=>arm(del,()=>{done=true;TYPES=TYPES.filter(q=>q!==t);A.forEach(a=>[a.saved,a.draft].forEach(x=>{if(x&&x.val&&x.val.ctype===t.id)x.val.ctype="general"}));w.innerHTML="";touch();persist();toast(__L("تم حذف النوع"))})}
  inp.onblur=()=>setTimeout(()=>fin(true),150)}
SR.querySelector(".spec-card").addEventListener("change",e=>{if(e.target.id!=="aType")return;e.stopImmediatePropagation();const x=d();if(!x.val)x.val={price:"",count:"",factor:""};let v=e.target.value,nw=null;
  if(v==="__new"){nw=fromTemplate("general",uid(),__L("فئة ")+(TYPES.length+1));TYPES.push(nw);v=nw.id}
  x.val.ctype=v;touch();persist();if(nw)startTypeRename();else toast(__L("الفئة: ")+typeOf(x).name)},true);
SR.querySelector(".spec-card").addEventListener("click",e=>{if(e.target.closest("#aTypeRen"))startTypeRename()});
function renderSpOpts(){const T=typeOf(d());SR.querySelectorAll(".sp-seg [data-hl]").forEach(b=>b.setAttribute("aria-pressed",(b.dataset.hl==="2")===SPT.two));
  $("spTypeN").textContent=T.name;
  $("spCols").innerHTML=T.cols.map(c=>`<div class="spc"><label><input type="checkbox" data-vk="${esc(c.id)}" ${c.hidden?"":"checked"}><span>${esc(c.label)}</span></label>${c.base?__L('<em class="bt">أساسي</em>'):""}<button type="button" class="cmpt ${c.cmp?"on":""}" data-ck="${esc(c.id)}" aria-pressed="${c.cmp}" title="${c.cmp?__L("مستخدم في المقارنات"):__L("غير مستخدم في المقارنات")}">⚖</button>${c.base?"":`<button type="button" class="sp-rm" data-rk="${esc(c.id)}" title="${__L("حذف العمود")}" aria-label="${__L("حذف")} ${esc(c.label)}">×</button>`}</div>`).join("")+XCOL.map(([k,l])=>`<div class="spc"><label><input type="checkbox" data-vx="${k}" ${XH[k]?"":"checked"}><span>${esc(hlv("sp:"+k,l))}</span></label><em class="bt">${__L("رأي القيمة")}</em></div>`).join("");
  const av=(T.cat||[]).filter(q=>!q.hidden&&!T.cols.find(c=>c.id===q.id)&&!(T.trash||[]).find(c=>c.id===q.id));$("spCat").innerHTML=av.length?__L(`<option value="">اختر من القائمة…</option>`)+av.map(q=>`<option value="${esc(q.id)}">${esc(q.label)}</option>`).join(""):__L('<option value="">لا توجد أعمدة إضافية</option>');$("spCatAdd").disabled=!av.length}
function addTypeCol(col){const T=typeOf(d());T.cols.push(col);persist();$("specs").dataset.sig="";renderData();renderMC(true);return col}
const zSet=z=>{SPT.z=Math.round(Math.max(.4,Math.min(1.4,z))*100)/100;sptKeep();renderSpecTable(d())};
// Condition + quantity inside the technical data table
function setCondByName(v){const x=d(),__p=__ccName(x.cond);v=String(v||"").trim();if(!v){x.cond=null;touch();return}let i=CONDS.findIndex(c=>c[0]===v);if(i<0){CONDS.push([v,"--c8"]);i=CONDS.length-1;renderConds();toast(__L("أُضيفت الحالة «")+v+__L("» للقائمة"))}x.cond=i;__ccAsset(x,__p);touch()}
$("specs").addEventListener("change",e=>{if(e.target.id==="spCondIn"){e.stopImmediatePropagation();setCondByName(e.target.value)}else if(e.target.id==="spQty"){e.stopImmediatePropagation();d().qty=__avQty(e.target.value);touch()}},true);
$("specs").addEventListener("input",e=>{if(e.target.id==="spCondIn"||e.target.id==="spQty")e.stopImmediatePropagation()},true);
$("specs").addEventListener("keydown",e=>{if(e.target.id==="spCondIn"&&e.key==="Enter"){e.preventDefault();e.target.blur()}if(e.target.id==="spQty"&&e.key==="Enter"){e.preventDefault();e.target.blur()}});
$("specs").addEventListener("click",e=>{const q=e.target.closest(".qb");if(q){const x=d();x.qty=__avQty((x.qty||0)+(+q.dataset.q));touch();return}
  if(e.target.closest("#condEdit")){e.stopPropagation();openCondPop(e.target.closest("#condEdit"),{kind:"asset"})}});
let condEditI=null,condCtx={kind:"asset"};
const ccRow=()=>condCtx.kind==="comp"?compsOf(d())[condCtx.r]:null;
const condSel=()=>{if(condCtx.kind==="comp"){const r=ccRow();const v=r&&((r.f||{}).cond||{}).v;return v?CONDS.findIndex(c=>c[0]===v):-1}return d().cond};
function openCondPop(btn,ctx){const p=$("condPop");if(!p.hidden&&p._btn===btn){p.hidden=true;return}condCtx=ctx;p._btn=btn;condEditI=null;p.hidden=false;renderCondPop();
  const r=btn.getBoundingClientRect();p.style.left=(RTL?Math.max(8,r.right-p.offsetWidth):Math.max(8,Math.min(innerWidth-p.offsetWidth-8,r.left)))+"px";p.style.top=Math.max(8,Math.min(innerHeight-p.offsetHeight-8,r.bottom+4))+"px";p.scrollTop=0}
function condPick(k){const name=k>=0&&CONDS[k]?CONDS[k][0]:"";if(condCtx.kind==="comp"){const r=ccRow();if(r){if(r.__auto)__acKeep(d());const f=r.f||(r.f={}),__p=String((f.cond||{}).v||"");(f.cond||(f.cond={})).v=name;if(name!==__p)__ccComp(d(),r)}renderMC(true);touch()}else{const x=d(),__p=__ccName(x.cond);x.cond=k<0?null:k;__ccAsset(x,__p);touch()}}
const allData=()=>A.flatMap(a=>[a.saved,a.draft].filter(Boolean));
const compCondRename=(o,n)=>allData().forEach(x=>{((x.val||{}).comps||[]).forEach(r=>{const c=(r.f||{}).cond;if(c&&c.v===o)c.v=n});__csRename(x,o,n)});

// Asset-type list: one reusable list per category (TYPES[].alist), editable in place
let atCtx={kind:"asset"},atEditI=null;
const atRow=()=>atCtx.kind==="comp"?compsOf(d())[atCtx.r]:null;
const atVal=()=>{if(atCtx.kind==="comp"){const r=atRow();return r?String(((r.f||{}).atype||{}).v||"").trim():""}return String(d().specs.atype||"").trim()};
function atSet(v){const x=d();if(atCtx.kind==="comp"){const r=atRow();if(r){if(r.__auto)__acKeep(x);const f=r.f||(r.f={});(f.atype||(f.atype={})).v=v}renderMC(true);touch()}else{x.specs.atype=v;touch();if($("mcBox").innerHTML)renderMC(true)}}
function openAtPop(btn,ctx){const p=$("atPop");if(!p.hidden&&p._btn===btn){p.hidden=true;return}$("condPop").hidden=true;atCtx=ctx;p._btn=btn;atEditI=null;p.hidden=false;p.innerHTML="";renderAtPop();
  const r=btn.getBoundingClientRect();p.style.left=(RTL?Math.max(8,r.right-p.offsetWidth):Math.max(8,Math.min(innerWidth-p.offsetWidth-8,r.left)))+"px";p.style.top=Math.max(8,Math.min(innerHeight-p.offsetHeight-8,r.bottom+4))+"px";p.scrollTop=0;const q=$("atNew");if(q&&atEditI==null)q.focus()}
function atRowsHtml(){const T=typeOf(d()),L=atl(T),cv=atVal(),q=(($("atNew")||{}).value||"").trim();
  const it=L.map((n,i)=>[n,i]).filter(([n])=>!q||n.includes(q));
  return (it.length?it.map(([n,i])=>`<div class="cp-r${n===cv?" sel":""}">${atEditI===i?`<input value="${esc(n)}" data-ai="${i}" id="atRen" aria-label="${__L("اسم النوع")}">`:`<button type="button" class="cp-pick" data-ap="${i}" aria-pressed="${n===cv}">${n===cv?"✓ ":""}${esc(n)}</button>`}<button type="button" class="cat-a" data-ae="${i}" title="${__L("تعديل الاسم")}" aria-label="${__L("تعديل")} ${esc(n)}">✎</button><button type="button" class="cat-a del" data-ad="${i}" title="${__L("حذف من القائمة")}" aria-label="${__L("حذف")} ${esc(n)}">×</button></div>`).join(""):`<div class="at-none">${L.length?__L("لا يوجد تطابق"):__L("القائمة فارغة. اكتب نوعًا وأضفه.")}</div>`)
   +(q&&!L.includes(q)?`<button type="button" class="cp-clr at-add" id="atAddQ">${__L("+ إضافة «")}${esc(q)}${__L("» واختياره")}</button>`:"")
   +(cv?__L('<button type="button" class="cp-clr" id="atClr">إلغاء الاختيار</button>'):"")}
function renderAtPop(){const T=typeOf(d());const q=$("atNew")?$("atNew").value:"";
  $("atPop").innerHTML=`<div class="cat-h">${__L("نوع الأصل ·")} ${esc(T.name)} <small>${__L("✎ تعديل · × حذف")}</small></div><div class="cat-new at-q"><input id="atNew" placeholder="${__L("ابحث أو اكتب نوعًا جديدًا")}" aria-label="${__L("بحث أو نوع جديد")}" value="${esc(q)}"></div><div id="atRows" style="display:flex;flex-direction:column;gap:4px">${atRowsHtml()}</div>`;
  const ri=$("atRen");if(ri){ri.focus();ri.select()}}
function atRenameAll(T,o,n){A.forEach(a=>[a.saved,a.draft].forEach(x=>{if(!x||typeOf(x)!==T)return;if(String(x.specs.atype||"").trim()===o)x.specs.atype=n;((x.val||{}).comps||[]).forEach(r=>{const c=(r.f||{}).atype;if(c&&String(c.v||"").trim()===o)c.v=n})}))}
function atChanged(){$("specs").dataset.sig="";renderData();if($("mcBox").innerHTML)renderMC(true);persist();renderAtPop()}
function atAdd(v){const T=typeOf(d()),L=atl(T);v=v.trim();if(!v)return;if(!L.includes(v)){L.push(v);toast(__L("أُضيف «")+v+__L("» لقائمة ")+T.name)}$("atPop").hidden=true;persist();atSet(v)}
$("atPop").addEventListener("input",e=>{if(e.target.id==="atNew"){$("atRows").innerHTML=atRowsHtml()}});
$("atPop").addEventListener("change",e=>{const i=e.target.dataset.ai;if(i===undefined)return;const T=typeOf(d()),L=atl(T),v=e.target.value.trim();atEditI=null;if(L[+i]===undefined)return;
  if(v&&v!==L[+i]){if(L.includes(v)){toast(__L("الاسم موجود في القائمة"))}else{atRenameAll(T,L[+i],v);L[+i]=v}}atChanged()});
$("atPop").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();if(e.target.id==="atNew"){const v=e.target.value.trim();if(!v)return;const L=atl(typeOf(d()));const m=L.filter(n=>n.includes(v));atAdd(L.includes(v)?v:(m.length===1?m[0]:v))}else e.target.blur()}
  if(e.key==="Escape"){e.stopPropagation();if(atEditI!=null){atEditI=null;renderAtPop()}else{const p=$("atPop");p.hidden=true;if(p._btn&&p._btn.isConnected)p._btn.focus()}}});
$("atPop").addEventListener("click",e=>{e.stopPropagation();const b=e.target.closest("button");if(!b)return;const T=typeOf(d()),L=atl(T);
  if(b.dataset.ap!==undefined){$("atPop").hidden=true;atSet(L[+b.dataset.ap]||"");return}
  if(b.id==="atClr"){$("atPop").hidden=true;atSet("");return}
  if(b.id==="atAddQ"){atAdd($("atNew").value);return}
  if(b.dataset.ae!==undefined){atEditI=+b.dataset.ae;renderAtPop();return}
  if(b.dataset.ad!==undefined){arm(b,()=>{const k=+b.dataset.ad;const n=L[k];L.splice(k,1);atChanged();toast(__L("حُذف «")+n+__L("» من القائمة · الأصول المسجلة تحتفظ بقيمتها"))})}});
on(SR,"click",e=>{const p=$("atPop");if(!p.hidden&&!e.composedPath().some(n=>n.id==="atPop"))p.hidden=true});
$("specs").addEventListener("click",e=>{const b=e.target.closest("#atEdit");if(b){e.stopPropagation();openAtPop(b,{kind:"asset"})}});
function pcFit(el){el.style.width=`calc(${Math.max(5,String(el.value||el.placeholder||"").length)+1.4}ch)`}
function pcFitAll(){SR.querySelectorAll("#mcBox .pcw input").forEach(pcFit)}
on(SR,"input",e=>{if(e.target.matches&&e.target.matches("#mcBox .pcw input"))pcFit(e.target)},true);
{const _r=renderMC,_f=mcFill;renderMC=function(){setTimeout(kcFitAll,0);const bx=$("mcBox"),w0=bx.querySelector(".mc-wrap"),sl=w0?w0.scrollLeft:0,sn=scrSnap(bx),fo=focSnap(bx);const o=_r.apply(this,arguments);const w1=bx.querySelector(".mc-wrap");if(w1&&w1!==w0){w1.scrollLeft=sl;requestAnimationFrame(()=>{w1.scrollLeft=sl;if(typeof hbar==="function")hbar(w1,$("mcHBar"))})}scrBack(sn);if(w1!==w0)focBack(bx,fo);pcFitAll();try{mcAvg();fitMark();refitSoon("mc")}catch(e){}return o};mcFill=function(){const o=_f.apply(this,arguments);pcFitAll();return o}}
function mcAvg(){const ft=$("mcFoot");if(!ft)return;const x=d(),rows=compsOf(x),tb=ft.closest("table"),box=$("mcBox");
  const P=rows.map(r=>num(r.price)).filter(v=>v!=null&&v>0),B=rows.map(r=>num(r.bid)).filter(v=>v!=null&&v>0);
  const el=rows.map((r,i)=>({i,s:csum(r),a:cadj(r)})).filter(o=>o.a!=null),S=el.map(o=>o.s),V=el.map(o=>o.a);
  // nearest-to-zero adjustment rows
  box.querySelectorAll("tbody tr.near0").forEach(t=>t.classList.remove("near0"));
  if(el.length){const m=Math.min(...el.map(o=>Math.abs(o.s))),hit=el.filter(o=>Math.abs(Math.abs(o.s)-m)<1e-9);
    if(el.length===1||hit.length<el.length)hit.forEach(o=>{const c=box.querySelector(`[data-sum="${o.i}"]`);if(c)c.closest("tr").classList.add("near0")})}
  const av=a=>a.length?a.reduce((s,v)=>s+v,0)/a.length:null,cnt=n=>n===1?__L("قيمة واحدة"):n===2?__L("قيمتان"):n+__L(" قيم");
  const cv=(a,pct)=>a.length?`<b dir="ltr" title="${__L("من")} ${a.length} ${a.length>10?__L("قيمة"):__L("قيم")}"${pct?` class="${av(a)>0?"pos":av(a)<0?"neg":""}"`:""}>${pct?sgn(Math.round(av(a)*100)/100):fmtN(Math.round(av(a)*100)/100)}</b>`:'<span class="muted">—</span>';
  const ths=[...tb.querySelectorAll("thead tr:first-child th")],tot=ths.reduce((s,th)=>s+(th.colSpan||1),0);
  const MK={"السعر المطلوب":"price","السوم":"bid","مجموع المعاملات":"sum","القيمة بعد التسويات":"after"},ix=t=>ths.findIndex(th=>th.dataset.mk===MK[t]),iP=ix("السعر المطلوب"),iB=ix("السوم"),iS=ix("مجموع المعاملات"),iV=ix("القيمة بعد التسويات"),lead=MCO.hd?2:3;
  const row=(label,map,cls)=>{let h=`<tr class="avg-r${cls?" "+cls:""}"><td class="avg-l" colspan="${lead}">${label}</td>`,k=lead;
    while(k<tot){const m=map[k];if(m){h+=`<td class="avg"${m.cs>1?` colspan="${m.cs}"`:""}>${m.h}</td>`;k+=m.cs}else{let e=k;while(e<tot&&!map[e])e++;h+=`<td colspan="${e-k}"></td>`;k=e}}
    return h+"</tr>"};
  const m1={};if(iP>=0)m1[iP]={cs:1,h:cv(P)};if(iB>=0)m1[iB]={cs:1,h:cv(B)};if(iS>=0)m1[iS]={cs:1,h:cv(S,1)};if(iV>=0)m1[iV]={cs:1,h:cv(V)};
  let h=row(__L("المتوسط"),m1);
  /* comp_footer_patch: بلا «متوسط السعر والسوم معًا» ولا «استخدام كقيمة سوقية» */
  ft.innerHTML=h}
{const _c=mcCalc;mcCalc=function(){const o=_c.apply(this,arguments);try{mcAvg()}catch(e){}return o}}
function mcZSet(z){const box=$("mcBox");MCZ=Math.round(Math.max(.4,Math.min(1.4,z))*100)/100;try{localStorage.setItem("assetReview.mcZ",MCZ)}catch(err){}box.style.setProperty("--mz",MCZ);
  const v=$("mcZv");if(v)v.textContent=Math.round(MCZ*100)+"%";if($("mcZo"))$("mcZo").disabled=MCZ<=.4;if($("mcZi"))$("mcZi").disabled=MCZ>=1.4;
  const w=box.querySelector(".mc-wrap");requestAnimationFrame(()=>{if(w)hbar(w,$("mcHBar"));fitMark()})}
let FITON=false;
function mcFitZ(){const box=$("mcBox"),w=box.querySelector(".mc-wrap"),t=box.querySelector(".mct");if(!w||!t||box.hidden)return null;
  const om=t.style.minWidth;t.style.minWidth="0";box.style.setProperty("--mz",1);const nat=t.getBoundingClientRect().width;t.style.minWidth=om;box.style.setProperty("--mz",MCZ);
  return Math.max(.4,Math.min(1,Math.floor((w.clientWidth-2)/nat*100)/100))}
function spFitZ(){const box=$("specs"),t=box.querySelector("table");if(!t)return null;const om=t.style.minWidth;t.style.minWidth="0";box.style.setProperty("--sz",1);
  const nat=t.getBoundingClientRect().width;t.style.minWidth=om;box.style.setProperty("--sz",SPT.z);return Math.max(.4,Math.min(1,Math.floor((box.clientWidth-2)/nat*100)/100))}
let CZ=1;try{CZ=+localStorage.getItem("assetReview.csZ")||1}catch(e){}
function csSet(z){CZ=Math.round(Math.max(.4,Math.min(1.4,z))*100)/100;try{localStorage.setItem("assetReview.csZ",CZ)}catch(e){}const b=$("cstBox");if(b)b.style.setProperty("--cz",CZ);const v=$("csZv");if(v)v.textContent=Math.round(CZ*100)+"%";if($("csZo"))$("csZo").disabled=CZ<=.4;if($("csZi"))$("csZi").disabled=CZ>=1.4}
function csFitZ(){const box=$("cstBox"),w=box&&box.querySelector(".cst-wrap"),t=box&&box.querySelector(".spt.cst");if(!w||!t||!w.offsetParent)return null;
  const om=t.style.minWidth;t.style.minWidth="0";box.style.setProperty("--cz",1);const nat=t.getBoundingClientRect().width;t.style.minWidth=om;box.style.setProperty("--cz",CZ);
  return Math.max(.4,Math.min(1,Math.floor((w.clientWidth-2)/nat*100)/100))}
const FITS={sp:false,mc:false,cs:false};try{Object.assign(FITS,JSON.parse(localStorage.getItem("assetReview.fits")||"{}"))}catch(e){}
const fitsKeep=()=>{try{localStorage.setItem("assetReview.fits",JSON.stringify(FITS))}catch(e){}};
function fitMark(){fitsKeep();[["sp","spZFit"],["mc","mcZFit"],["cs","csZFit"]].forEach(([t,id])=>{const b=$(id);if(b){b.classList.toggle("on",FITS[t]);b.setAttribute("aria-pressed",FITS[t])}})}
function fitOne(t){const set={sp:zSet,mc:mcZSet,cs:csSet}[t],calc={sp:spFitZ,mc:mcFitZ,cs:csFitZ}[t];
  if(FITS[t]){FITS[t]=false;set(1);fitMark();toast(__L("رجع الجدول إلى 100%"));return}
  const z=calc();if(z==null)return;set(z);FITS[t]=true;fitMark();
  requestAnimationFrame(()=>{const w=t==="sp"?$("specs"):SR.querySelector(t==="mc"?"#mcBox .mc-wrap":"#cstBox .cst-wrap");if(w&&w.scrollWidth>w.clientWidth+2)toast(__L("صُغّر لأقل حجم ممكن · بقي جزء يحتاج تمرير"));requestAnimationFrame(fitMark)})}
function fitBoth(){fitOne("mc")}
function refit(t){if(!FITS[t])return;const z={sp:spFitZ,mc:mcFitZ,cs:csFitZ}[t]();if(z==null)return;const cz={sp:SPT.z,mc:MCZ,cs:CZ}[t];if(Math.abs(z-cz)>.004)({sp:zSet,mc:mcZSet,cs:csSet})[t](z)}
const refitSoon=(()=>{const T={};return t=>{clearTimeout(T[t]);T[t]=setTimeout(()=>{try{refit(t)}catch(e){}},140)}})();
if(window.ResizeObserver){const W={};[["specs","sp"],["mcBox","mc"],["cstBox","cs"]].forEach(([id,t])=>{const el=$(id);if(!el)return;new ResizeObserver(en=>{const w=Math.round(en[0].contentRect.width);if(!w||w===W[t])return;W[t]=w;refitSoon(t)}).observe(el)})}
setTimeout(()=>{["sp","mc","cs"].forEach(refitSoon);fitMark()},400);
on(SR,"click",e=>{if(e.target.closest&&e.target.closest("#spZFit")){fitOne("sp")}});

on(SR,"click",e=>{if(e.target.id==="mcZv"){FITS.mc=false;mcZSet(1)}if(e.target.id==="csZv"){FITS.cs=false;fitMark();csSet(1)}});
const yClean=v=>String(v??"").replace(/[٠-٩]/g,d=>__L("٠١٢٣٤٥٦٧٨٩").indexOf(d)).replace(/[۰-۹]/g,d=>__L("۰۱۲۳۴۵۶۷۸۹").indexOf(d)).replace(/\D/g,"").slice(0,4);
on(SR,"input",e=>{const t=e.target;if(t.matches&&(t.matches('#specs input[data-s="year"]')||t.matches("#cstBox input[data-cy]"))){const c=yClean(t.value);if(c!==t.value){const p=t.selectionStart,dl=t.value.length-c.length;t.value=c;try{const q=Math.max(0,Math.min(c.length,p-dl));t.setSelectionRange(q,q)}catch(_){}}}},true);
function scrSnap(el){const L=[];for(let n=el;n&&n!==document.body;n=n.parentElement){if(n.scrollTop||n.scrollLeft)L.push([n,n.scrollTop,n.scrollLeft])}return L}
function scrBack(L){L.forEach(([n,t,l])=>{if(n.isConnected){n.scrollTop=t;n.scrollLeft=l}})}
function focSnap(box){const a=SR.activeElement;if(!a||!box.contains(a)||!/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName))return null;
  const sel=a.id?"#"+CSS.escape(a.id):a.tagName.toLowerCase()+[...a.attributes].filter(t=>/^data-/.test(t.name)).map(t=>`[${t.name}="${CSS.escape(t.value)}"]`).join("");let ss=null;try{ss=[a.selectionStart,a.selectionEnd]}catch(_){}return{sel,ss,v:a.value}}
function focBack(box,f){if(!f)return;const a=SR.activeElement;if(a&&box.contains(a))return;const el=box.querySelector(f.sel);if(!el)return;el.focus({preventScroll:true});try{if(f.ss&&f.ss[0]!=null)el.setSelectionRange(f.ss[0],f.ss[1])}catch(_){}}
function kcFit(el){el.style.width=`calc(${Math.max(1,String(el.value||el.placeholder||"").length)+.7}ch)`}
function kcFitAll(){SR.querySelectorAll(".kc>input").forEach(kcFit)}
on(SR,"input",e=>{if(e.target.matches&&e.target.matches(".kc>input"))kcFit(e.target);if(e.target.classList&&e.target.classList.contains("sph")&&e.target.tagName==="INPUT")e.target.size=Math.max(4,e.target.value.length+1)},true);
{const _ct=renderCostT;renderCostT=function(){const o=_ct.apply(this,arguments);kcFitAll();return o};const _uo=updOpinion;updOpinion=function(){const o=_uo.apply(this,arguments);try{renderMOp(arguments[0]||d())}catch(e){}kcFitAll();return o}}
on(SR,"click",e=>{const k=e.target.closest&&e.target.closest("td");if(!k||e.target.tagName==="INPUT")return;const i=k.querySelector(".kc>input");if(i)i.focus()});
// تعديل العناوين الثابتة: يُلتقط قبل معالجات الجداول حتى لا يُعامل كإدخال بيانات
{const isHL=t=>t&&t.dataset&&t.dataset.hlk!==undefined,fit=t=>{t.size=Math.max(2,t.value.length+1)};
 on(SR,"input",e=>{const t=e.target;if(!isHL(t))return;e.stopImmediatePropagation();const v=t.value.trim();if(v&&v!==t.dataset.hld)HL[t.dataset.hlk]=t.value;else delete HL[t.dataset.hlk];fit(t);persist()},true);
 on(SR,"change",e=>{const t=e.target;if(!isHL(t))return;e.stopImmediatePropagation();const v=t.value.trim();if(!v||v===t.dataset.hld){delete HL[t.dataset.hlk];t.value=t.dataset.hld}else{HL[t.dataset.hlk]=v;t.value=v}fit(t);persist()},true);
 on(SR,"keydown",e=>{const t=e.target;if(isHL(t)&&e.key==="Enter"){e.preventDefault();t.blur()}},true)}
{const setX=(k,h)=>{if(h)XH[k]=true;else delete XH[k];applyXH();persist();renderSpBar(d());if(!$("spPop").hidden)renderSpOpts()};
 on(SR,"click",e=>{const b=e.target.closest&&e.target.closest("[data-xhide],[data-xshow]");if(!b)return;e.stopPropagation();if(b.dataset.xhide)setX(b.dataset.xhide,true);else setX(b.dataset.xshow,false)},true);
 on(SR,"change",e=>{const t=e.target;if(!t||!t.dataset||!t.dataset.vx)return;e.stopImmediatePropagation();setX(t.dataset.vx,!t.checked)},true)}
function renderMOp(x){const g=$("spOptGrp");if(g)g.hidden=vTab!=="market";const box=$("mOpBox");if(box){box.hidden=true;box.innerHTML=""}}
(function(){const box=$("mOpBox");if(!box)return;
  box.addEventListener("change",e=>{const t=e.target,x=d();if(!x.val)x.val={};if(t.dataset.mo){x.val[t.dataset.mo]=t.checked;touch();renderVal();updOpinion(x);if(t.dataset.mo==="useF"&&t.checked){const i=box.querySelector("[data-mliq]");i&&i.focus()}}else if(t.dataset.mliq)touch()});
  box.addEventListener("input",e=>{if(e.target.dataset.mliq){const x=d();x.val.factor=e.target.value;updOpinion(x);renderCost(x)}})})();
function qFit(el){el.style.width=`calc(${Math.max(2,String(el.value||"").length)+1.6}ch)`}
on(SR,"input",e=>{if(e.target.id==="spQty")qFit(e.target)},true);
function renderCondPop(){const cur_=condSel();$("condPop").innerHTML=`<div class="cat-h">${__L("اختر الحالة")} <small>${__L("✎ تعديل · × حذف")}</small></div>${CONDS.map((c,i)=>`<div class="cp-r${i===cur_?" sel":""}">${condEditI===i?`<input value="${esc(c[0])}" data-ci="${i}" id="condRen" aria-label="${__L("اسم الحالة")}">`:`<button type="button" class="cp-pick" data-pick="${i}" aria-pressed="${i===cur_}">${i===cur_?"✓ ":""}${esc(c[0])}</button>`}<button type="button" class="cat-a" data-ce="${i}" title="${__L("تعديل الاسم")}" aria-label="${__L("تعديل")} ${esc(c[0])}">✎</button><button type="button" class="cat-a del" data-cd="${i}" title="${__L("حذف الحالة")}" aria-label="${__L("حذف")} ${esc(c[0])}">×</button></div>`).join("")}${cur_!=null&&cur_>=0?__L('<button type="button" class="cp-clr" data-pick="-1">إلغاء اختيار الحالة</button>'):""}<div class="cat-new"><input id="condNew" placeholder="${__L("حالة جديدة")}" aria-label="${__L("حالة جديدة")}"><button type="button" class="btn-g" id="condNewAdd">${__L("إضافة")}</button></div>`;
  const ci=$("condRen");if(ci){ci.focus();ci.select()}}
function condsChanged(){renderConds();$("specs").dataset.sig="";renderData();renderMC(true);persist();renderCondPop()}
$("condPop").addEventListener("change",e=>{const i=e.target.dataset.ci;if(i===undefined)return;const v=e.target.value.trim();condEditI=null;if(!CONDS[+i])return;if(v&&v!==CONDS[+i][0]){compCondRename(CONDS[+i][0],v);CONDS[+i][0]=v}condsChanged()});
$("condPop").addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();if(e.target.id==="condNew")$("condNewAdd").click();else e.target.blur()}if(e.key==="Escape"){if(condEditI!=null){condEditI=null;renderCondPop()}else{$("condPop").hidden=true;const b=$("condEdit");if(b)b.focus()}}});
$("condPop").addEventListener("click",e=>{e.stopPropagation();const b=e.target.closest("button");if(!b)return;
  if(b.dataset.pick!==undefined){$("condPop").hidden=true;condPick(+b.dataset.pick);return}
  if(b.dataset.ce!==undefined){condEditI=+b.dataset.ce;renderCondPop();return}
  if(b.id==="condNewAdd"){const v=$("condNew").value.trim();if(!v)return;let k=CONDS.findIndex(c=>c[0]===v);if(k<0){CONDS.push([v,"--c8"]);k=CONDS.length-1}$("condPop").hidden=true;condsChanged();condPick(k);toast(__L("أُضيفت الحالة «")+v+__L("» واختيرت"));return}
  if(b.dataset.cd!==undefined){arm(b,()=>{const k=+b.dataset.cd;if(CONDS.length<2){toast(__L("يجب أن تبقى حالة واحدة على الأقل"));return}const dn=CONDS[k][0];CONDS.splice(k,1);compCondRename(dn,"");A.forEach(a=>[a.saved,a.draft].forEach(x=>{if(!x||x.cond==null)return;if(x.cond===k)x.cond=null;else if(x.cond>k)x.cond--}));condsChanged();toast(__L("حُذفت الحالة"))})}});
on(SR,"click",e=>{const p=$("condPop");if(!p.hidden&&!e.composedPath().some(n=>n.id==="condPop"))p.hidden=true});
$("spFit").onclick=()=>{const tb=$("specs").querySelector("table");if(tb)fitCols(tb,"sp")};
$("spZo").onclick=()=>{FITS.sp=false;fitMark();zSet(SPT.z-.1)};$("spZi").onclick=()=>{FITS.sp=false;fitMark();zSet(SPT.z+.1)};
$("spOptBtn").onclick=()=>{const o=$("spPop").hidden;$("spPop").hidden=!o;$("spOptBtn").setAttribute("aria-expanded",o);if(o)renderSpOpts()};
on(SR,"click",e=>{if(mcPopOpen&&!e.composedPath().some(n=>n.classList&&n.classList.contains("mc-opt"))){mcPopOpen=false;const p=$("mcPop");if(p)p.hidden=true}});
on(SR,"click",e=>{if(!$("spPop").hidden&&!e.composedPath().some(n=>n.classList&&n.classList.contains("sp-opt"))){$("spPop").hidden=true;$("spOptBtn").setAttribute("aria-expanded",false)}});
$("spPop").addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation();$("spPop").hidden=true;$("spOptBtn").setAttribute("aria-expanded",false);$("spOptBtn").focus()}
  if(e.key==="Enter"&&e.target.id==="spNew"){e.preventDefault();$("spNewAdd").click()}});
$("spPop").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;const T=typeOf(d());
  if(b.dataset.hl){SPT.two=b.dataset.hl==="2";sptKeep();renderSpecTable(d());return}
  if(b.dataset.ck){e.preventDefault();const c=T.cols.find(q=>q.id===b.dataset.ck);if(c){c.cmp=!c.cmp;persist();renderSpecTable(d());renderMC(true);renderSpOpts();toast(c.cmp?c.label+__L(" أُضيف للمقارنات"):c.label+__L(" أُزيل من المقارنات"))}return}
  if(b.id==="spCatAdd"){const id=$("spCat").value;if(!id)return;addTypeCol(mkCol(id,{cmp:["year","cond","power","odo","hrs","maker"].includes(id)}));renderSpOpts();toast(__L("أُضيف العمود لنوع ")+T.name);return}
  if(b.id==="spNewAdd"){const v=$("spNew").value.trim();if(!v){$("spNew").focus();return}addTypeCol({id:uid(),label:v,kl:null,base:false,hidden:false,cmp:false});$("spNew").value="";renderSpOpts();toast(__L("أُضيف العمود ")+v);return}
  if(b.id==="spReset"){const f=fromTemplate(T.tpl||"general");T.cols=f.cols;T.cat=f.cat;T.trash=[];SPT={z:1,two:false};COLW.sp={};cwKeep();sptKeep();persist();$("specs").dataset.sig="";renderData();renderMC(true);renderSpOpts();toast(__L("تم إرجاع الجدول للوضع الافتراضي"));return}
  if(b.dataset.rk){e.preventDefault();arm(b,()=>{const ix=T.cols.findIndex(q=>q.id===b.dataset.rk);if(ix>=0)(T.trash||(T.trash=[])).push(T.cols.splice(ix,1)[0]);persist();$("specs").dataset.sig="";renderData();renderMC(true);renderSpOpts();toast(__L("تم حذف العمود"))})}});
$("spPop").addEventListener("change",e=>{const k=e.target.dataset.vk;if(!k)return;const c=typeOf(d()).cols.find(q=>q.id===k);if(c){c.hidden=!e.target.checked;persist();renderSpecTable(d());renderMC(true)}});
{let dk=null;const box=$("specs");
 box.addEventListener("dragstart",e=>{const g=e.target.closest&&e.target.closest("[data-gk]");if(!g)return;dk=g.dataset.gk;e.dataTransfer.effectAllowed="move";try{e.dataTransfer.setData("text/plain","spec")}catch(err){}g.closest("th").classList.add("dragging")});
 box.addEventListener("dragover",e=>{if(!dk)return;const th=e.target.closest&&e.target.closest("th[data-sk]");box.querySelectorAll(".over").forEach(o=>o.classList.remove("over"));if(!th)return;e.preventDefault();if(th.dataset.sk!==dk)th.classList.add("over")});
 box.addEventListener("drop",e=>{if(!dk)return;e.preventDefault();e.stopPropagation();const th=e.target.closest&&e.target.closest("th[data-sk]");const from=dk;dk=null;if(!th||th.dataset.sk===from){box.dataset.sig="";renderSpecTable(d());return}
   const cols=typeOf(d()).cols,fi=cols.findIndex(c=>c.id===from);const [c]=cols.splice(fi,1);const ti=cols.findIndex(q=>q.id===th.dataset.sk);const r=th.getBoundingClientRect();cols.splice(__after(e.clientX,r)?ti+1:ti,0,c);persist();renderSpecTable(d());renderMC(true)});
 box.addEventListener("dragend",()=>{dk=null;box.querySelectorAll(".over,.dragging").forEach(o=>o.classList.remove("over","dragging"))});}
$("addSpec").onclick=()=>{const n=typeOf(d()).cols.filter(c=>!c.base).length+1;const c=addTypeCol({id:uid(),label:__L("مواصفة ")+n,kl:null,base:false,hidden:false,cmp:false});const h=SR.querySelector(`[data-sh="${c.id}"]`);if(h){h.focus();h.select()}};
function renderPlate(){const a=A[cur],b=$("plateSt");if(!b)return;const p=a.plate,ok=p>=0&&p<a.n;
  b.innerHTML=ok?`<span class="pl-ok">✓</span><button type="button" class="pl-n" id="plateGo" title="${__L("الانتقال إلى الصورة")}">${esc(name(p))}</button><button type="button" class="pl-x" id="plateClr" title="${__L("إلغاء التحديد")}" aria-label="${__L("إلغاء تحديد صورة اللوحة")}">×</button>`
   :!a.loaded&&a.media&&a.media.plate?__L(`<span class="pl-no">جارٍ تحميل صورة اللوحة…</span>`)
   :__L(`<span class="pl-no">لم تُحدَّد صورة اللوحة. اختر «تعيين كلوحة» على الصورة المناسبة في لوحة الصور.</span>`);
  const w=$("plateImgW");if(w)w.innerHTML=ok&&a.photos&&a.photos[p]?`<button type="button" class="plate-img thumb-pl" id="plateImg" title="${__L("عرض صورة اللوحة بحجم كبير")}" aria-label="${__L("عرض صورة اللوحة بحجم كبير")}"><img src="${a.photos[p]}" alt="${__L("صورة لوحة البيانات")}" decoding="async"><span class="zm" aria-hidden="true"><svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M15 3h6v6M21 3l-7 7M9 21H3v-6M3 21l7-7"/></svg></span></button>`
   :__L(`<button type="button" class="plate-img thumb-pl none" id="plateImg" title="اختر «تعيين كلوحة» على صورة لوحة البيانات في لوحة الصور" aria-label="لا توجد صورة لوحة بعد"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2.5"/><circle cx="9" cy="10" r="1.8"/><path d="M21 16l-5-5-8 9"/></svg></button>`);
  if(ok&&(a.ocr==null||a.ocrFor!==p||(a.ocr==="loading"&&!a.ocrReq)))runOcr();else if(!ok&&a.ocr!=null){a.ocr=null;renderOcr()}}
function goPlate(){const a=A[cur],p=a.plate;if(p<0||p>=a.n)return;
  if(view==="review"){img=p;renderPhotos();return}
  const c=$("photos").querySelector(`[data-chk="${p}"]`);const card=c&&c.closest(".card");if(!card)return;
  card.scrollIntoView({block:"center",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth"});card.classList.remove("flash");void card.offsetWidth;card.classList.add("flash");setTimeout(()=>card.classList.remove("flash"),1600)}
$("plateImgW").addEventListener("click",e=>{if(!e.target.closest("#plateImg"))return;const a=A[cur];if(a.plate>=0&&a.plate<a.n){openLb(a.plate);return}
  if(SR.querySelector(".cols").classList.contains("c-photos"))togglePanel("photos");toast(__L("اختر «تعيين كلوحة» على صورة لوحة البيانات في لوحة الصور"))});
$("plateSt").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;if(b.id==="plateGo")goPlate();else if(b.id==="plateClr"){A[cur].plate=-1;renderPhotos();renderList()}});
// قراءة لوحة البيانات: تعمل فقط على الصورة المعيّنة «لوحة البيانات» (ويتحقق الخادم من ذلك)
const specLabel=k=>(typeOf(d()).cols.find(c=>c.id===k)||(CATALOG.find(c=>c[0]===k)||[,k]).slice(1).reduce((a,b)=>({label:b}),{label:k})).label;
function ocrRows(r){const L=(r.fields||[]).filter(f=>f&&f.key&&String(f.value||"").trim()).map(f=>[String(f.value),f.key]);L.extra=Array.isArray(r.extra)?r.extra:[];L.text=r.text||"";L.engine=r.engine;L.notPlate=r.isNameplate===false;return L}
function renderOcr(){const a=A[cur],box=$("ocr");box.hidden=!a.ocr;if(!a.ocr)return;
  const re=__L('<button type="button" class="mini" data-ocr="retry" title="قراءة صورة اللوحة مرة أخرى">↻ إعادة القراءة</button>');
  if(a.ocr==="loading"){box.innerHTML=__L('<div class="ocr-h"><span class="ocr-ld"><i aria-hidden="true"></i>جارٍ قراءة بيانات اللوحة…</span></div><p class="ocr-n">تُقرأ الصورة المعيّنة كلوحة بيانات فقط.</p>');return}
  if(a.ocr==="off"){box.innerHTML=__L('<div class="ocr-h"><span>جارٍ تجهيز صورة اللوحة…</span></div>');return}
  if(a.ocr.err!=null){box.innerHTML=`<div class="ocr-h"><span>${__L("تعذّرت قراءة اللوحة")}</span>${re}</div><p class="ocr-n">${esc(a.ocr.err||__L("حاول مرة أخرى بعد قليل."))}</p>`;return}
  const x=d(),L=a.ocr,srcL=L.engine==="ai"?__L("قُرئت بالذكاء الاصطناعي"):__L("قُرئت آليًا (OCR)");
  const extra=L.extra.length?`<details class="ocr-x"><summary>${__L("بيانات أخرى في اللوحة (")}${L.extra.length})</summary>${L.extra.map(e=>`<div class="ocr-r"><span class="v">${esc(String(e.value||""))}</span><span class="k">${esc(String(e.label||""))}</span></div>`).join("")}</details>`:"";
  const txt=L.text?`<details class="ocr-x"><summary>${__L("النص الكامل المقروء")}</summary><pre class="ocr-t" dir="auto">${esc(L.text)}</pre></details>`:"";
  if(L.notPlate){box.innerHTML=`<div class="ocr-h"><span>${__L("الصورة المحددة لا تبدو لوحة بيانات")}</span>${re}</div><p class="ocr-n">${__L("تأكد أن «تعيين كلوحة» على صورة لوحة البيانات نفسها.")}</p>${txt}`;return}
  if(!L.length){box.innerHTML=`<div class="ocr-h"><span>${__L("لم تُقرأ بيانات من صورة اللوحة")}</span>${re}</div>${extra}${txt}`;return}
  const U=ocrU(a,x),uN=Object.keys(U).length,applied=o=>{const cv=String(x.specs[o[1]]??"");return cv===o[0]||cv===(o[1]==="year"?yClean(o[0]):o[0])};
  box.innerHTML=`<div class="ocr-h"><span>${__L("البيانات المقروءة من اللوحة")}</span><span class="ocr-hb">${uN?`<button type="button" class="mini ocr-undo" data-ocr="uall" title="${__L("إرجاع كل القيم المطبّقة من اللوحة إلى ما كانت عليه")}">${__L("↶ تراجع عن الكل")}</button>`:""}<button type="button" class="mini" data-ocr="all">${__L("تطبيق الكل")}</button></span></div>`+
   L.map((o,i)=>{const done=applied(o),u=U[o[1]];return `<div class="ocr-r"><span class="v">${esc(o[0])}</span><span class="k">← ${esc(specLabel(o[1]))}</span>${u?`<button type="button" class="ap undo" data-ocr="u${i}" title="${u.asset===false?__L("إرجاع القيم السابقة في المقارنات"):__L("إرجاع القيمة السابقة")+": "+esc(String(u.prev).trim()||__L("فارغة"))}">${__L("↶ تراجع")}</button>`:""}<button type="button" class="ap ${done?"done":""}" data-ocr="${i}" ${done?"disabled":""}>${done?__L("✓ مطبّق"):__L("تطبيق")}</button></div>`}).join("")+
   extra+txt+`<div class="ocr-f"><p class="ocr-n">${srcL} ${__L("· راجعها قبل التطبيق.")}</p>${re}</div>`}
// ---- التراجع عن تطبيق بيانات اللوحة (ocr_undo_patch) ----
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
function runOcr(force){const a=A[cur],me=a;a.ocrFor=a.plate;const key=a.loaded&&a.plate>=0?a.keys[a.plate]:null;
  if(!key){a.ocr="off";renderOcr();return}
  const c=a.media.ocr;if(!force&&c&&c.key===key){a.ocr=ocrRows(c);renderOcr();return}
  a.ocr="loading";renderOcr();if(a.ocrReq===key)return;
  // تبدأ القراءة فورًا (الخادم يقبل أي صورة من صور الأصل)، ومصدر الصورة المعروضة يُغني عن تنزيل الأصل الكامل
  a.ocrReq=key;const src=a.photos&&a.plate>=0?a.photos[a.plate]:undefined;
  const still=()=>me.plate>=0&&me.keys[me.plate]===key,again=()=>{if(me.ocr==="loading"&&A[cur]===me)runOcr()};
  HOST.readPlate(a.id,key,src).then(r=>{if(me.ocrReq===key)me.ocrReq=false;if(__dead)return;
    if(!still()){again();return}
    me.media.ocr=Object.assign({},r,{key});me.ocr=ocrRows(me.media.ocr);me.ocrFor=me.plate;saveMedia(me);if(A[cur]===me)renderOcr()})
   .catch(err=>{if(me.ocrReq===key)me.ocrReq=false;if(__dead)return;if(!still()){again();return}
    me.ocr={err:String(err&&err.message||"")};if(A[cur]===me)renderOcr()})}
$("ocr").onclick=e=>{const b=e.target.closest("[data-ocr]");if(!b)return;const a=A[cur],v=b.dataset.ocr;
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
    if(m==="both")toast(__L("طُبّقت بيانات اللوحة على الأصل والمقارنات"));else if(m==="comps")toast(__L("طُبّقت بيانات اللوحة على المقارنات"))})};
$("form").onsubmit=e=>e.preventDefault();

function toast(t){const el=$("toast");el.textContent=t;el.classList.add("show");clearTimeout(toast.h);toast.h=setTimeout(()=>el.classList.remove("show"),1800)}
/* save_toast_patch: رسالة الحفظ بعد نجاحه على الخادم */function save(){const a=A[cur];let sent=null;if(a.draft){const prev=a.saved;if(isDirty(a)){a.saved=structuredClone(a.draft);a.draft=null;sent=pushSave(a,prev,a.saved)}else a.draft=null}const done=()=>toast(__L("تم حفظ بيانات ")+a.name);if(sent)sent.then(ok=>{if(ok&&!__dead)done()});else done();renderList();renderData()}
function select(i){if(i<0||!A[i])return;if(rec)rec.stop();if(dictT){setDictVal(dictBase.trim());stopDict();dictT=null}stopAudio();clipIdx=0;pos=0;cur=i;img=0;renderList();renderPhotos();renderData();loadDetail(A[i]);
  const sm=matchMedia("(prefers-reduced-motion: reduce)").matches?"auto":"smooth";
  SR.querySelector(".data-col").scrollTo({top:0,behavior:sm});$("photos").scrollTo({top:0,behavior:sm});
  if(innerWidth<=900)window.scrollTo({top:0,behavior:sm});
  const act=SR.querySelector('.asset[aria-current="true"]');if(act)act.scrollIntoView({block:"nearest",inline:"nearest"})}
$("save").onclick=save;
$("saveNext").onclick=()=>{save();const ok=(a,i)=>inScope(a)&&score(a.saved)<100;let n=A.findIndex((a,i)=>i>cur&&ok(a,i));if(n<0)n=A.findIndex(ok);if(n<0){n=A.findIndex((a,i)=>i>cur&&inScope(a));if(n<0)n=A.findIndex(inScope)}select(n)};
function renderFolds(){const q=$("foldQ").value.trim();
  const row=(k,l,list,cls)=>{const dn=list.filter(a=>score(a.saved)===100).length;return `<li class="${cls||""}"><button data-city="${esc(k)}" aria-pressed="${k===cityF}"><span class="fn">${esc(l)}</span><span class="fc">${dn}/${list.length}</span><span class="fb"><i style="width:${list.length?Math.round(dn/list.length*100):0}%"></i></span></button>${k!=="all"?`<button class="fe" data-fe="${esc(k)}" aria-label="${__L("تعديل")} ${esc(l)}" title="${__L("إعادة تسمية أو حذف")}"><svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 20h4L19 9l-4-4L4 16v4zM13.5 6.5l4 4"/></svg></button>`:""}</li>`};
  $("foldList").innerHTML=(q?"":row("all",__L("كل المجلدات"),A,"all"))+CITIES.filter(c=>!q||c.includes(q)).map(c=>row(c,c,A.filter(a=>a.city===c))).join("")+__L('<li class="new-f"><button data-newf="1">+ مجلد جديد</button></li>')}
function toggleFold(open){$("foldPop").hidden=!open;$("foldBtn").setAttribute("aria-expanded",open);if(open){$("foldQ").value="";renderFolds();$("foldQ").focus()}}
$("foldBtn").onclick=()=>toggleFold($("foldPop").hidden);
$("foldQ").oninput=renderFolds;
$("foldList").onclick=e=>{const fe=e.target.closest("[data-fe]");
  if(fe){e.stopPropagation();const old=fe.dataset.fe,li=fe.closest("li"),empty=!A.some(a=>a.city===old||a.city.startsWith(old+" / "))&&!CITIES.some(c=>c.startsWith(old+" / "));
    li.innerHTML=`<div class="fedit"><input aria-label="${__L("اسم المجلد")}"><button type="button" class="ok">${__L("حفظ")}</button>${empty?__L('<button type="button" class="rm" title="المجلد فارغ">حذف</button>'):""}</div>`;
    const inp=li.querySelector("input");inp.value=old;inp.focus();inp.select();
    const ok=()=>{const v=inp.value.trim();if(!v||v===old){renderFolds();return}if(CITIES.includes(v)){toast(__L("يوجد مجلد بهذا الاسم"));return}
      HOST.renameFolder(old,v).then(np=>{const sw=c=>c===old?np:c.startsWith(old+" / ")?np+c.slice(old.length):c;CITIES.splice(0,CITIES.length,...CITIES.map(sw));A.forEach(a=>{a.city=sw(a.city)});cityF=cityF==="all"?"all":sw(cityF);
      renderList();renderPhotos();renderFolds();if(!$("pVal").hidden)renderVal();toast(__L("تمت إعادة تسمية المجلد إلى ")+np)}).catch(err=>{renderFolds();toast(__L("تعذّرت إعادة تسمية المجلد")+errMsg(err))})};
    li.querySelector(".ok").onclick=ev=>{ev.stopPropagation();ok()};
    inp.onclick=ev=>ev.stopPropagation();
    inp.onkeydown=ev=>{if(ev.key==="Enter"){ev.preventDefault();ok()}else if(ev.key==="Escape"){ev.stopPropagation();renderFolds()}};
    const rm=li.querySelector(".rm");if(rm)rm.onclick=ev=>{ev.stopPropagation();HOST.deleteFolder(old).then(()=>{const i=CITIES.indexOf(old);if(i>=0)CITIES.splice(i,1);if(cityF===old)cityF="all";renderList();renderFolds();toast(__L("نُقل المجلد ")+old+__L(" إلى سلة المحذوفات"))}).catch(err=>toast(__L("تعذّر حذف المجلد")+errMsg(err)))};
    return}
  if(e.target.closest("[data-newf]")){toggleFold(false);openMk("folder");return}const b=e.target.closest("[data-city]");if(!b)return;cityF=b.dataset.city;toggleFold(false);$("foldBtn").focus();if(!inScope(A[cur])&&A.some(inScope))select(A.findIndex(inScope));else renderList()};
on(SR,"click",e=>{if(!$("foldPop").hidden&&!e.target.closest(".fold"))toggleFold(false)});
$("foldPop").addEventListener("keydown",e=>{if(e.key==="Escape"){toggleFold(false);$("foldBtn").focus()}});
$("q").oninput=renderList;

SR.querySelectorAll(".filters button").forEach(b=>b.onclick=()=>{filter=b.dataset.f;renderList()});

// Create folders / assets
let mkMode=null;
function toggleMk(open){$("mkPop").hidden=!open;$("mkBtn").setAttribute("aria-expanded",open);if(open){$("mkMenu").hidden=false;$("mkForm").hidden=true}}
function openMk(mode,folder){mkMode=mode;toggleMk(true);$("mkMenu").hidden=true;$("mkForm").hidden=false;
  $("mkLabel").textContent=mode==="folder"?__L("اسم المجلد"):__L("اسم الأصل");$("mkName").value="";$("mkName").placeholder=mode==="folder"?__L("مثال: فرع الدمام"):__L("مثال: مكبس هيدروليك");
  $("mkFolderWrap").hidden=mode!=="asset";
  $("mkFolder").innerHTML=CITIES.map(c=>`<option>${esc(c)}</option>`).join("");$("mkFolder").value=folder||(cityF!=="all"?cityF:A[cur].city);
  $("mkName").focus()}
$("mkBtn").onclick=()=>toggleMk($("mkPop").hidden);
$("mkMenu").onclick=e=>{const b=e.target.closest("[data-mk]");if(b)openMk(b.dataset.mk)};
$("mkCancel").onclick=()=>{toggleMk(false);$("mkBtn").focus()};
$("mkForm").onsubmit=e=>{e.preventDefault();const v=$("mkName").value.trim();if(!v)return;const sb=$("mkForm").querySelector('[type="submit"]');if(sb.disabled)return;sb.disabled=true;const done=()=>{sb.disabled=false};
  if(mkMode==="folder"){if(CITIES.includes(v)){toast(__L("يوجد مجلد بهذا الاسم"));done();return}
    HOST.createFolder(v).then(()=>{done();CITIES.push(v);cityF=v;renderList();toast(__L("تم إنشاء مجلد ")+v+__L(". أضف أول أصل فيه"));openMk("asset",v)}).catch(err=>{done();toast(__L("تعذّر إنشاء المجلد")+errMsg(err))});return}
  const f=$("mkFolder").value;
  HOST.createAsset(v,f).then(o=>{done();addHostAsset(o);if(cityF!=="all"&&cityF!==f)cityF=f;toggleMk(false);select(A.length-1);toast(__L("تم إنشاء الأصل ")+v+__L(". أضف صوره"))}).catch(err=>{done();toast(__L("تعذّر إنشاء الأصل")+errMsg(err))})};
on(SR,"click",e=>{if(!$("mkPop").hidden&&!e.target.closest(".mk")&&!e.target.closest(".add-asset")&&!e.target.closest("[data-newf]"))toggleMk(false)});
$("mkPop").addEventListener("keydown",e=>{if(e.key==="Escape"){toggleMk(false);$("mkBtn").focus()}});
$("csvIn").onchange=e=>{const f=e.target.files[0];e.target.value="";if(!f)return;toggleMk(false);const rd=new FileReader();
  rd.onload=async()=>{let rows=String(rd.result).replace(/^﻿/,"").split(/\r?\n/).map(l=>l.split(/[,;\t]/).map(s=>s.trim().replace(/^"|"$/g,""))).filter(r=>r[0]&&r[1]);
    if(rows.length&&/مجلد|folder/i.test(rows[0][0]))rows.shift();
    if(!rows.length){toast(__L("لم نجد صفوفًا. العمود الأول: المجلد، والثاني: الأصل"));return}
    toast(`${__L("جارٍ إنشاء")} ${rows.length} ${__L("أصل…")}`);const nf=new Set();let made=0,fail=0;
    for(const [fo,as] of rows){if(__dead)return;try{if(!CITIES.includes(fo)){await HOST.createFolder(fo);CITIES.push(fo);nf.add(fo)}addHostAsset(await HOST.createAsset(as,fo));made++}catch(err){fail++}}
    renderList();toast(`${__L("تم إنشاء")} ${made} ${__L("أصل و")}${nf.size} ${__L("مجلد جديد")}`+(fail?` ${__L("· تعذّر")} ${fail}`:""))};
  rd.readAsText(f)};

// Upload photos (picker + drag & drop)
let upTarget=null;
function addFiles(ai,files){const imgs=[...files].filter(f=>f.type.startsWith("image/"));if(!imgs.length){toast(__L("الملفات المختارة ليست صورًا"));return}
  const a=A[ai];if(!a||!a.id){toast(__L("تعذّر تحديد الأصل"));return}
  toast(`${__L("جارٍ رفع")} ${imgs.length} ${__L("صورة إلى")} ${a.name}…`);a.uploading=(a.uploading||0)+imgs.length;if(ai===cur)renderPhotos();
  HOST.uploadImages(a.id,imgs).then(()=>{a.uploading=Math.max(0,a.uploading-imgs.length);if(__dead)return;toast(`${__L("تمت إضافة")} ${imgs.length} ${__L("صورة إلى")} ${a.name}`);loadDetail(a,true)})
    .catch(err=>{a.uploading=Math.max(0,a.uploading-imgs.length);if(__dead)return;toast(__L("تعذّر رفع الصور")+errMsg(err));if(A[cur]===a)renderPhotos()})}
$("upBtn").onclick=()=>{upTarget=cur;$("upIn").click()};
$("upIn").onchange=e=>{addFiles(upTarget??cur,e.target.files);upTarget=null;e.target.value=""};
let dragN=0;const hasFiles=e=>e.dataTransfer&&[...e.dataTransfer.types].includes("Files");
function clearDrop(){dragN=0;$("drop").hidden=true;SR.querySelectorAll(".asset.drop-on").forEach(x=>x.classList.remove("drop-on"))}
on(SR,"dragenter",e=>{if(!hasFiles(e))return;e.preventDefault();dragN++;$("dropName").textContent=A[cur].name;$("drop").hidden=false});
on(SR,"dragleave",e=>{if(!hasFiles(e))return;if(--dragN<=0)clearDrop()});
on(SR,"dragover",e=>{if(!hasFiles(e))return;e.preventDefault();
  SR.querySelectorAll(".asset.drop-on").forEach(x=>x.classList.remove("drop-on"));const it=e.target.closest&&e.target.closest(".asset[data-i]");
  if(it){it.classList.add("drop-on");$("dropName").textContent=A[+it.dataset.i].name}else $("dropName").textContent=A[cur].name});
on(SR,"drop",e=>{if(!hasFiles(e))return;e.preventDefault();const it=e.target.closest&&e.target.closest(".asset[data-i]");
  const ai=it?+it.dataset.i:cur;clearDrop();addFiles(ai,e.dataTransfer.files)});

// Asset options: rename / move / delete
function toggleAs(open){$("asPop").hidden=!open;$("asBtn").setAttribute("aria-expanded",open);
  if(open){const a=A[cur];$("asName").value=a.name;$("asFolder").innerHTML=CITIES.map(c=>`<option>${esc(c)}</option>`).join("");$("asFolder").value=a.city;$("asName").focus();$("asName").select()}}
$("asBtn").onclick=()=>toggleAs($("asPop").hidden);
$("asCancel").onclick=()=>{toggleAs(false);$("asBtn").focus()};
$("asSave").onclick=()=>{const a=A[cur],v=$("asName").value.trim();if(!v){$("asName").focus();return}const f=$("asFolder").value,moved=f!==a.city,renamed=v!==a.name;
  if(!moved&&!renamed){toggleAs(false);return}const old={name:a.name,city:a.city};
  a.name=v;a.city=f;toggleAs(false);if(moved&&cityF!=="all")cityF=f;renderList();renderPhotos();renderData();toast(moved?`${__L("تم نقل")} ${v} ${__L("إلى")} ${f}`:__L("تم تحديث اسم الأصل"));
  HOST.updateAsset(a.id,{name:renamed?v:undefined,folder:moved?f:undefined}).catch(err=>{a.name=old.name;a.city=old.city;renderList();if(A[cur]===a){renderPhotos();renderData()}toast(__L("تعذّر تحديث الأصل")+errMsg(err))})};
$("asName").onkeydown=e=>{if(e.key==="Enter"){e.preventDefault();$("asSave").click()}};
$("asDel").onclick=e=>arm(e.currentTarget,()=>{if(A.length<2){toast(__L("لا يمكن حذف آخر أصل في المشروع"));return}
  const a=A[cur],nm=a.name;if(rec)rec.stop();stopAudio();toggleAs(false);
  HOST.deleteAsset(a.id).then(()=>{const at=A.indexOf(a);if(at<0)return;const was=A[cur]===a;A.splice(at,1);
    if(!was){if(at<cur)cur--;renderList();return}cur=Math.min(at,A.length-1);let n=A.findIndex((b,i)=>i>=at&&inScope(b));if(n<0)n=A.findIndex(inScope);if(n<0)n=cur;select(n);toast(__L("نُقل ")+nm+__L(" إلى سلة المحذوفات"))})
   .catch(err=>toast(__L("تعذّر حذف الأصل")+errMsg(err)))});
on(SR,"click",e=>{if(!$("asPop").hidden&&!e.target.closest(".as-wrap"))toggleAs(false)});
$("asPop").addEventListener("keydown",e=>{if(e.key==="Escape"){e.stopPropagation();toggleAs(false);$("asBtn").focus()}});
$("resetData").onclick=e=>arm(e.currentTarget,()=>{noPersist=true;clearTimeout(persistT);try{localStorage.removeItem(DK)}catch(err){}DB.clear().then(()=>HOST.reload())});

// Lightbox
let lbI=0,sc=1,tx=0,ty=0,lastFocus=null;
const lbOpen=()=>!$("lb").hidden;
function lbApply(){$("lbImg").style.transform=`translate(${tx}px,${ty}px) scale(${sc})`;$("lbReset").textContent=Math.round(sc*100)+"%";$("lbOut").disabled=sc<=1}
function lbRender(){const a=A[cur];$("lbName").textContent=name(lbI);$("lbPos").textContent=`${lbI+1} / ${a.n} · ${a.name}`;
  $("lbImg").innerHTML=media(a,lbI);sc=1;tx=0;ty=0;lbApply();
  const s=a.sel.has(lbI);$("lbSel").className="lb-b"+(s?" on":"");$("lbSel").setAttribute("aria-pressed",s);$("lbSel").textContent=s?__L("✓ محددة"):__L("تحديد");
  lbStripRender();
  const m=a.main===lbI;$("lbMain").className="lb-b"+(m?" main":"");$("lbMain").textContent=m?__L("★ رئيسية"):__L("☆ تعيين رئيسية");const pl=a.plate===lbI;$("lbPlate").className="lb-b"+(pl?" on":"");$("lbPlate").textContent=pl?__L("✓ لوحة البيانات"):__L("تعيين كلوحة بيانات")}
let lbTop=false;try{lbTop=localStorage.getItem("lbTop")==="1"}catch(e){}
let sw=110,sh=80;try{sw=+localStorage.getItem("lbSW")||110;sh=+localStorage.getItem("lbSH")||80}catch(e){}
const isTop=()=>lbTop||innerWidth<=700;
function lbSize(){sw=Math.min(360,Math.max(70,sw));sh=Math.min(260,Math.max(54,sh));$("lb").style.setProperty("--sw",sw+"px");$("lb").style.setProperty("--sh",sh+"px");$("lbRz").setAttribute("aria-orientation",isTop()?"horizontal":"vertical");try{localStorage.setItem("lbSW",sw);localStorage.setItem("lbSH",sh)}catch(e){}}
{const h=$("lbRz");let s=null;
 h.addEventListener("pointerdown",e=>{h.setPointerCapture(e.pointerId);s={x:e.clientX,y:e.clientY,w:sw,h:sh};h.classList.add("on")});
 h.addEventListener("pointermove",e=>{if(!s)return;if(isTop())sh=s.h+(e.clientY-s.y);else sw=s.w+(e.clientX-s.x);lbSize()});
 const end=()=>{s=null;h.classList.remove("on");const c=$("lbStrip").querySelector('[aria-current="true"]');if(c)c.scrollIntoView({block:"nearest",inline:"nearest"})};
 h.addEventListener("pointerup",end);h.addEventListener("pointercancel",end);
 h.addEventListener("keydown",e=>{const k=e.key;let d=0;if(isTop()){if(k==="ArrowDown")d=16;if(k==="ArrowUp")d=-16}else{if(k==="ArrowRight")d=16;if(k==="ArrowLeft")d=-16}
   if(d){e.preventDefault();e.stopPropagation();if(isTop())sh+=d;else sw+=d;lbSize()}});
 h.addEventListener("dblclick",()=>{if(isTop())sh=80;else sw=110;lbSize()});}
function lbLayout(){lbSize();$("lb").classList.toggle("top",lbTop);$("lbLayP").setAttribute("d",lbTop?"M3 9h18":"M15 4v16")}
function lbStripRender(){const a=A[cur];
  $("lbStrip").innerHTML=[...Array(a.n).keys()].map(i=>`<button class="lb-th" data-th="${i}" aria-current="${i===lbI}" aria-label="${esc(name(i))}">${a.photos&&a.photos[i]?`<img src="${a.photos[i]}" alt="" loading="lazy" decoding="async">`:`<span class="n">${i+1}</span>`}${a.sel.has(i)?'<span class="ck"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12l4 4 10-10"/></svg></span>':''}${a.main===i?'<span class="st">★</span>':''}</button>`).join("");
  const c=$("lbStrip").querySelector('[aria-current="true"]');if(c)c.scrollIntoView({block:"nearest",inline:"nearest"})}
$("lbStrip").onclick=e=>{const b=e.target.closest("[data-th]");if(b){lbI=+b.dataset.th;lbRender()}};
$("lbLay").onclick=()=>{lbTop=!lbTop;try{localStorage.setItem("lbTop",lbTop?"1":"0")}catch(e){}lbLayout()};
function openLb(i){lbLayout();lastFocus=SR.activeElement;lbI=i;$("lb").hidden=false;lbLayer(true);SR.querySelector(".app").hidden=true;lbRender();$("lbBack").focus();}
function hideLb(){if($("lb").hidden)return;lbLayer(false);$("lb").hidden=true;SR.querySelector(".app").hidden=false;img=lbI;renderPhotos();if(lastFocus&&lastFocus.isConnected)lastFocus.focus()}
function closeLb(){hideLb()}
const lbToastHome=$("toast").parentNode;
function lbLayer(on){const lb=$("lb"),t=$("toast");
  if(on){if(t.parentNode!==lb)lb.appendChild(t)}else if(t.parentNode!==lbToastHome)lbToastHome.appendChild(t);
  if(typeof lb.showPopover!=="function")return;
  try{const open=lb.matches(":popover-open");if(on&&!open)lb.showPopover();else if(!on&&open)lb.hidePopover()}catch(e){}}
$("lbBack").onclick=closeLb;
function lbStep(s){const n=A[cur].n;lbI=(lbI+s+n)%n;lbRender()}
function zoomAt(f,cx,cy){const r=$("lbStage").getBoundingClientRect();const ox=(cx??r.left+r.width/2)-r.left-r.width/2,oy=(cy??r.top+r.height/2)-r.top-r.height/2;
  const ns=Math.min(6,Math.max(1,sc*f));const k=ns/sc;tx=ox-(ox-tx)*k;ty=oy-(oy-ty)*k;sc=ns;if(sc===1){tx=0;ty=0}lbApply()}
$("lbIn").onclick=()=>zoomAt(1.4);$("lbOut").onclick=()=>zoomAt(1/1.4);
$("lbReset").onclick=()=>{sc=1;tx=0;ty=0;lbApply()};
$("lbClose").onclick=closeLb;$("lbPrev").onclick=()=>lbStep(-1);$("lbNext").onclick=()=>lbStep(1);
$("lbSel").onclick=()=>{const a=A[cur];a.sel.has(lbI)?a.sel.delete(lbI):a.sel.add(lbI);const k=[sc,tx,ty];lbRender();[sc,tx,ty]=k;lbApply();renderList()};
$("lbDel").onclick=e=>arm(e.currentTarget,()=>{delPhoto(lbI);const n=A[cur].n;if(!n){closeLb();return}lbI=Math.min(lbI,n-1);lbRender()});
$("lbPlate").onclick=()=>{const a=A[cur];a.plate=a.plate===lbI?-1:lbI;const k=[sc,tx,ty];lbRender();[sc,tx,ty]=k;lbApply();renderPhotos();renderList()};
$("lbMain").onclick=()=>{const a=A[cur];a.main=lbI;a.sel.add(lbI);const k=[sc,tx,ty];lbRender();[sc,tx,ty]=k;lbApply();renderList()};
const st=$("lbStage");
let wAcc=0,wT=0;st.addEventListener("wheel",e=>{e.preventDefault();
  if(e.ctrlKey||e.metaKey||sc>1){zoomAt(e.deltaY<0?1.15:1/1.15,e.clientX,e.clientY);return}
  const dl=Math.abs(e.deltaY)>=Math.abs(e.deltaX)?e.deltaY:-e.deltaX*__S;wAcc+=e.deltaMode===1?dl*30:dl;const now=Date.now();
  if(now-wT<260){return}if(Math.abs(wAcc)>=40){lbStep(wAcc>0?1:-1);wT=now;wAcc=0}},{passive:false});
st.addEventListener("dblclick",e=>{if(e.target.closest("button"))return;sc>1?$("lbReset").click():zoomAt(2.5,e.clientX,e.clientY)});
let drag=null;const ptrs=new Map();let pinch=null;
st.addEventListener("pointerdown",e=>{if(e.target.closest("button"))return;st.setPointerCapture(e.pointerId);ptrs.set(e.pointerId,[e.clientX,e.clientY]);
  if(ptrs.size===2){const [a,b]=[...ptrs.values()];pinch={d:Math.hypot(a[0]-b[0],a[1]-b[1]),s:sc};drag=null}else{drag={x:e.clientX-tx,y:e.clientY-ty};st.classList.add("drag")}});
st.addEventListener("pointermove",e=>{if(!ptrs.has(e.pointerId))return;ptrs.set(e.pointerId,[e.clientX,e.clientY]);
  if(pinch&&ptrs.size===2){const [a,b]=[...ptrs.values()];const d=Math.hypot(a[0]-b[0],a[1]-b[1]);zoomAt(pinch.s*d/pinch.d/sc,(a[0]+b[0])/2,(a[1]+b[1])/2)}
  else if(drag&&sc>1){tx=e.clientX-drag.x;ty=e.clientY-drag.y;lbApply()}});
const up=e=>{ptrs.delete(e.pointerId);if(ptrs.size<2)pinch=null;if(!ptrs.size){drag=null;st.classList.remove("drag")}};
st.addEventListener("pointerup",up);st.addEventListener("pointercancel",up);

on(document,"keydown",e=>{if(__dead||!SR.host||!SR.host.isConnected)return;
  if(lbOpen()){
    if(e.key==="Escape")closeLb();else if(__fwd(e.key)||e.key==="ArrowDown")lbStep(1);else if(__back(e.key)||e.key==="ArrowUp")lbStep(-1);
    else if(e.key==="+"||e.key==="=")zoomAt(1.4);else if(e.key==="-")zoomAt(1/1.4);else if(e.key==="0")$("lbReset").click();
    return}
  if((e.ctrlKey||e.metaKey)&&(e.key==="s"||e.key==="S"||e.code==="KeyS")){e.preventDefault();const ae=SR.activeElement;if(ae&&ae.blur)ae.blur();save();return}
  if((e.ctrlKey||e.metaKey)&&e.key==="Enter"){e.preventDefault();const ae=SR.activeElement;if(ae&&ae.blur)ae.blur();$("saveNext").click();return}
  const tag=((e.composedPath()[0]||e.target).tagName||"").toLowerCase();if(tag==="input"||tag==="textarea")return;
  if(/^[1-9]$/.test(e.key)&&+e.key<=CONDS.length){const x=d(),__p=__ccName(x.cond);x.cond=+e.key-1;__ccAsset(x,__p);touch()}
  else if(view==="review"&&__fwd(e.key))step(1);
  else if(view==="review"&&__back(e.key))step(-1);
});
// Resizable dividers — widths are fractions of the columns area (stable across zoom / window / sidebar changes)
(function(){const C=SR.querySelector(".cols"),K="assetReview.layout2";let L={};try{L=JSON.parse(localStorage.getItem(K)||"{}")||{}}catch(e){}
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
  function drag(id,fn){const g=$(id);g.addEventListener("pointerdown",e=>{e.preventDefault();g.setPointerCapture(e.pointerId);g.classList.add("on");BODY.classList.add("resizing",g.classList.contains("v")?"v":"h");
      const mv=ev=>fn(ev),up=()=>{g.classList.remove("on");BODY.classList.remove("resizing","v","h");g.removeEventListener("pointermove",mv);g.removeEventListener("pointerup",up);g.removeEventListener("pointercancel",up);keep()};
      g.addEventListener("pointermove",mv);g.addEventListener("pointerup",up);g.addEventListener("pointercancel",up)});
    g.addEventListener("dblclick",()=>{const k={g1:"w1",g2:"w2",g3:"h1"}[id];delete L[k];apply();keep()})}
  drag("g1",e=>set("w1",(RTL?nav.getBoundingClientRect().right-e.clientX:e.clientX-nav.getBoundingClientRect().left)-6));
  drag("g2",e=>set("w2",(RTL?pho.getBoundingClientRect().right-e.clientX:e.clientX-pho.getBoundingClientRect().left)-6));
  drag("g3",e=>{const r=C.getBoundingClientRect();set("h1",(e.clientY-r.top-6)/(r.height-12))});
  [["g1","w1",()=>nav.offsetWidth],["g2","w2",()=>pho.offsetWidth]].forEach(([id,k,cur])=>$(id).addEventListener("keydown",e=>{const d=__fwd(e.key)?16:__back(e.key)?-16:0;if(!d)return;e.preventDefault();e.stopPropagation();set(k,cur()+d);keep()}));
  $("g3").addEventListener("keydown",e=>{const d=e.key==="ArrowDown"?.04:e.key==="ArrowUp"?-.04:0;if(!d)return;e.preventDefault();e.stopPropagation();const r=C.getBoundingClientRect();set("h1",(L.h1||(dat.offsetHeight/(r.height-12)))+d);keep()});
  layoutSet=o=>{Object.entries(o).forEach(([k,v])=>set(k,v));keep()};
  // أي تغيّر في عرض الحاوية (نافذة، تكبير المتصفح، طيّ الشريط الجانبي، تمديد الصفحة) يعيد حساب البكسلات من النسب المحفوظة
  if(typeof ResizeObserver==="function"){const ro=new ResizeObserver(()=>apply());ro.observe(C);__offs.push(()=>ro.disconnect())}
  on(window,"resize",apply);
  apply()})();
// Resizable dividers between the audit sub-panels
(function(){const F=$("form"),K="assetReview.sublayout";let L={};try{L=JSON.parse(localStorage.getItem(K)||"{}")||{}}catch(e){}
  const dsc=F.querySelector(".data-head"),cnd=F.querySelector(".voice-card");
  const apply=()=>{const W=F.clientWidth-28-24;["a1","a2"].forEach(k=>{if(L[k]){const o=k==="a1"?(L.a2||cnd.offsetWidth):(L.a1||dsc.offsetWidth);L[k]=Math.max(120,Math.min(L[k],W-o-200));F.style.setProperty("--"+k,L[k]+"px")}else F.style.removeProperty("--"+k)})};
  const keep=()=>{try{localStorage.setItem(K,JSON.stringify(L))}catch(e){}};
  [["dg1","a1",dsc],["dg2","a2",cnd]].forEach(([id,k,el])=>{const g=$(id);
    g.addEventListener("pointerdown",e=>{e.preventDefault();g.setPointerCapture(e.pointerId);g.classList.add("on");BODY.classList.add("resizing","v");
      const mv=ev=>{L[k]=(RTL?el.getBoundingClientRect().right-ev.clientX:ev.clientX-el.getBoundingClientRect().left)-6;apply()},up=()=>{g.classList.remove("on");BODY.classList.remove("resizing","v");g.removeEventListener("pointermove",mv);g.removeEventListener("pointerup",up);g.removeEventListener("pointercancel",up);keep()};
      g.addEventListener("pointermove",mv);g.addEventListener("pointerup",up);g.addEventListener("pointercancel",up)});
    g.addEventListener("dblclick",()=>{delete L[k];apply();keep()});
    g.addEventListener("keydown",e=>{const d=__fwd(e.key)?16:__back(e.key)?-16:0;if(!d)return;e.preventDefault();e.stopPropagation();L[k]=(L[k]||el.offsetWidth)+d;apply();keep()})});
  {const g=$("dg3");g.addEventListener("pointerdown",e=>{e.preventDefault();g.setPointerCapture(e.pointerId);g.classList.add("on");BODY.classList.add("resizing","h");
     const mv=ev=>{L.th=Math.max(110,Math.min(700,ev.clientY-dsc.getBoundingClientRect().top-6));F.style.setProperty("--toph",L.th+"px")},up=()=>{g.classList.remove("on");BODY.classList.remove("resizing","h");g.removeEventListener("pointermove",mv);g.removeEventListener("pointerup",up);g.removeEventListener("pointercancel",up);keep()};
     g.addEventListener("pointermove",mv);g.addEventListener("pointerup",up);g.addEventListener("pointercancel",up)});
   g.addEventListener("dblclick",()=>{delete L.th;F.style.removeProperty("--toph");keep()});
   g.addEventListener("keydown",e=>{const d=e.key==="ArrowDown"?16:e.key==="ArrowUp"?-16:0;if(!d)return;e.preventDefault();e.stopPropagation();L.th=Math.max(110,Math.min(700,(L.th||dsc.offsetHeight)+d));F.style.setProperty("--toph",L.th+"px");keep()});
   if(L.th)F.style.setProperty("--toph",L.th+"px")}
  new ResizeObserver(()=>apply()).observe(F);apply()})();
$("vDone").onclick=e=>{e.stopPropagation();const x=d();if(!x.val)x.val={price:"",count:"",factor:""};if(!x.val.done&&!mChosen(x)){needPick();return}if(!x.val.done&&__avFinal(x)==null){toast(__L("لا توجد قيمة نهائية لهذا الأصل")+": "+(methodOf(x)==="cost"?__L("أكمل بيانات أسلوب التكلفة"):__L("اعتمد مقارنًا من جدول المقارنات")+" (✓)"));return}x.val.done=!x.val.done;touch();renderVal();renderList();toast(x.val.done?__L("تم تحديد تقييم ")+A[cur].name+__L(" مكتملًا"):__L("أُرجع التقييم غير مكتمل"))};
$("vopUse").onchange=e=>{const x=d();if(!x.val)x.val={price:"",count:"",factor:""};x.val.useF=e.target.checked;touch();renderVal();if(e.target.checked)$("vopF").focus()};
$("vopF").oninput=e=>{const x=d();x.val.factor=e.target.value;const vf=$("vFactor");if(vf)vf.value=e.target.value;updOpinion(x);$("vRes").textContent=money(mktOf(x));renderCost(x)};
$("vopF").onchange=touch;
on(SR,"change",e=>{if(e.target.id==="spRnd"){const x=d();if(!x.val)x.val={price:"",count:"",factor:""};x.val.rnd=e.target.checked;touch();updOpinion(x);return}if(e.target.id==="spUseF"){const x=d();if(!x.val)x.val={price:"",count:"",factor:""};x.val.useF=e.target.checked;touch();renderVal();updOpinion(x);if(e.target.checked){const f=$("spF");if(f)setTimeout(()=>f.focus(),30)}}
  else if(e.target.id==="spF"){e.stopImmediatePropagation();touch()}},true);
on(SR,"input",e=>{if(e.target.id==="spF"){e.stopImmediatePropagation();const x=d();x.val.factor=e.target.value;const vf=$("vFactor");if(vf)vf.value=e.target.value;updOpinion(x);renderCost(x)}},true);
$("layoutFit").onclick=()=>{try{
  // 1) tables: fit columns to content
  const st=$("specs").querySelector("table");if(st)fitCols(st,"sp");const mt=SR.querySelector("#mcBox .mct");if(mt)fitCols(mt,"mc");
  // 2) asset list width from the longest name
  const cv=document.createElement("canvas").getContext("2d"),f=getComputedStyle(SR.querySelector(".asset .nm")||document.body);cv.font=`700 ${f.fontSize} ${f.fontFamily}`;
  const nw=Math.max(...A.map(a=>cv.measureText(a.name).width),60);
  // 3) photos column from the number of photos
  const n=A[cur].n,pc=n>=4?2:1,w2=pc*170+(pc-1)*14+44;
  // 4) height split between inspection and valuation by content length
  const C=SR.querySelector(".cols"),dc=SR.querySelector(".data-col"),vc=SR.querySelector(".val-col"),vb=vc.querySelector(".val"),vt=vc.querySelector(".val-top");
  const H=C.getBoundingClientRect().height-12,need1=dc.scrollHeight,need2=(vt?vt.offsetHeight:0)+(vb?vb.scrollHeight:0);
  let h1=need1+need2<=H?need1/H:need1/(need1+need2);h1=Math.max(.22,Math.min(.75,h1));
  layoutSet({w1:Math.round(Math.max(250,Math.min(360,nw+150))),w2:Math.round(Math.max(240,Math.min(420,w2))),h1});
  requestAnimationFrame(()=>["spHBar","mcHBar"].forEach(id=>{const b=$(id);if(b&&b.upd)b.upd()}));
  toast(__L("تم ضبط اللوحات والأعمدة حسب المحتوى"))}catch(err){toast(__L("تعذّر الاحتواء"))}};
$("layoutReset").onclick=()=>{try{flushPersist();writeLocal();
  ["assetReview.layout","assetReview.layout2","assetReview.sublayout","assetReview.colw"].forEach(k=>localStorage.removeItem(k));
  const t=JSON.parse(localStorage.getItem("assetReview.specTable")||"{}");t.z=1;localStorage.setItem("assetReview.specTable",JSON.stringify(t))}catch(e){}
  noPersist=true;HOST.reload()};
// Collapse / focus panels
(function(){const C=SR.querySelector(".cols"),K="assetReview.panels",ALL=["nav","photos","data","val"];let H=[];try{H=JSON.parse(localStorage.getItem(K)||"[]")||[]}catch(e){}
  const apply=()=>{ALL.forEach(k=>{const on=H.includes(k);C.classList.toggle("c-"+k,on);const el=C.querySelector(`[data-pn="${k}"]`);if(el)el.classList.toggle("collapsed",on);const b=SR.querySelector(`.pnl [data-pt="${k}"]`);if(b)b.setAttribute("aria-pressed",!on)});try{localStorage.setItem(K,JSON.stringify(H))}catch(e){}
    requestAnimationFrame(()=>{["spHBar","mcHBar"].forEach(id=>{const b=$(id);if(b&&b.upd)b.upd()})})};
  const toggle=k=>{H=H.includes(k)?H.filter(q=>q!==k):[...H,k];apply()};
  const focus=k=>{const t=ALL.filter(q=>q!==k),same=t.every(q=>H.includes(q))&&!H.includes(k);H=same?[]:t;apply();toast(same?__L("عادت كل اللوحات"):__L("تكبير: ")+({nav:__L("الأصول"),photos:__L("الصور"),data:__L("معلومات المعاينة"),val:__L("التقييم")})[k]+__L(" · نقرتان مرة أخرى للإرجاع"))};
  C.addEventListener("click",e=>{const c=e.target.closest(".col-cap");if(c){H=H.filter(q=>q!==c.dataset.exp);apply()}});
  togglePanel=k=>{H=H.includes(k)?H.filter(q=>q!==k):[...H,k];apply()};
  SR.querySelectorAll(".ptog").forEach(h=>{h.addEventListener("click",()=>togglePanel(h.dataset.ptog));h.addEventListener("keydown",e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();togglePanel(h.dataset.ptog)}})});
  try{localStorage.removeItem("assetReview.subhide")}catch(e){}
  {const f=$("phFold");if(f)f.onclick=()=>{if(!H.includes("photos")){H=[...H,"photos"];apply();toast(__L("طُويت لوحة الصور · اضغط شريط «الصور» لإظهارها"))}}}
  {const fb=$("foldBoth");const mark=()=>{const on=H.includes("nav")&&H.includes("photos");fb.classList.toggle("on",on);fb.setAttribute("aria-pressed",on);fb.title=on?__L("إظهار المجلدات والصور"):__L("طي المجلدات والصور لإتاحة مساحة للمعاينة والتقييم")};
   if(fb){fb.onclick=()=>{const on=H.includes("nav")&&H.includes("photos");H=on?H.filter(k=>k!=="nav"&&k!=="photos"):[...new Set([...H,"nav","photos"])];apply();mark()};const cl=SR.querySelector(".cols");if(cl)new MutationObserver(mark).observe(cl,{attributes:true,attributeFilter:["class"]});mark()}}
  {const f=$("nvFold");if(f)f.onclick=e=>{e.stopPropagation();if(!H.includes("nav")){H=[...H,"nav"];apply();toast(__L("طُويت لوحة الأصول · اضغط شريط «الأصول» لإظهارها"))}}}
  apply()})();
// ---- «إعدادات التقييم»: إعدادات المستخدم الافتراضية (القوائم والجداول والأعمدة وشكلها، بدون قيم الأصول) ----
{const btn=$("tplBtn"),pop=$("tplPop");
 const close=()=>{pop.hidden=true;btn.setAttribute("aria-expanded",false)};
 const look=()=>Object.assign({spt:{z:SPT.z,two:!!SPT.two},mcz:MCZ,csz:CZ,fits:Object.assign({},FITS),colw:structuredClone(COLW)},__tlRead());
 const when=iso=>{try{return new Intl.DateTimeFormat(RTL?"ar":"en",{dateStyle:"medium",timeStyle:"short"}).format(new Date(iso))}catch(e){return ""}};
 const upd=()=>{const t=HOST.template,n=$("tplApplyN"),ab=pop.querySelector('[data-tp="apply"]');
   if(n)n.textContent=t?(__L("محفوظة")+(t.updatedAt?" · "+when(t.updatedAt):"")+(t.source?__L(" · من: ")+t.source:"")+__L(" — تستبدل قوائم وأعمدة هذا المشروع")):__L("لا توجد إعدادات محفوظة بعد");if(ab)ab.disabled=!t};
 btn.onclick=()=>{const o=pop.hidden;pop.hidden=!o;btn.setAttribute("aria-expanded",o);if(o)upd()};
 on(SR,"click",e=>{if(!pop.hidden&&!e.composedPath().some(n=>n.classList&&n.classList.contains("tplm")))close()});
 pop.addEventListener("click",e=>{const b=e.target.closest("[data-tp]");if(!b||b.disabled)return;e.stopPropagation();const k=b.dataset.tp;
   if(k==="open"){close();HOST.openSettings();return}
   if(k==="save"){arm(b,()=>{close();HOST.saveTemplate(Object.assign(setObj(),{UI:look()})).then(()=>{if(__dead)return;upd();toast(__L("حُفظت قوائم وجداول هذا المشروع كإعداداتك الافتراضية"))}).catch(err=>{if(!__dead)toast(__L("تعذّر حفظ الإعدادات الافتراضية")+errMsg(err))})});return}
   if(k==="apply"){if(!HOST.template){toast(__L("لا توجد إعدادات افتراضية محفوظة بعد"));return}
     arm(b,()=>{close();flushPersist();writeLocal();
       // لا تُكتب إعدادات المشروع الحالية فوق المطبَّقة عند إعادة التركيب
       clearTimeout(setT);lastSet=JSON.stringify(setObj());noPersist=true;
       HOST.applyTemplate().catch(err=>{noPersist=false;if(!__dead)toast(__L("تعذّر تطبيق الإعدادات")+errMsg(err))})})}});
}
// ---- «صورة للتقرير»: بيانات الأصول وحساباتها كما في الصفحة لصورة «حسابات القيمة» في التقرير النهائي ----
{const condName=i=>i!=null&&CONDS[i]?CONDS[i][0]:"";
 const txt=v=>String(v??"").trim();
 const specVal=(x,c)=>c.kind==="qty"?txt(x.qty):c.kind==="cond"?condName(x.cond):txt((x.specs||{})[c.id]);
 const costCell=(x,c,p,v)=>{const O=v.ov||{};switch(c.t){
   case"cond":return{v:condName(x.cond),f:"text"};
   case"year":return{v:num((x.specs||{}).year),f:"year"};
   case"vyear":return{v:num(v.vyear)??__avVy(),f:"year"};
   case"in":if(c.k==="life")return{v:num(v.life),f:"num"};if(c.k==="dis")return{v:String(v.dis??"").trim()!==""?num(v.dis):(p&&p.A?p.A.dis:null),f:"money"};return{v:num(v[c.k]),f:"money"};
   case"pin":if(c.k==="phys")return{v:String(v.phys??"").trim()!==""?pct(v.phys):(p&&p.auto!=null?r2(p.auto):null),f:"pct"};return{v:pct(v[c.k]),f:"pct"};
   case"calc":return{v:p?p[c.k]:null,f:c.k==="age"?"num":"money",manual:String(O[c.k]??"").trim()!==""};
   case"liq":return{v:v.useF?pct(v.factor):null,f:"pct"};
   case"op":return{v:opinionFor(x,"cost"),f:"money"};
   case"opr":{const o=opinionFor(x,"cost");return{v:o==null?null:v.rnd!==false?Math.trunc(o+1e-9):r2(o),f:"money"}}
   default:return{v:txt((v.cx||{})[c.id]),f:"text"}}};
 const rptAsset=a=>{const x=stOf(a),v=x.val||{},TY=typeOf(x),m=methodOf(x),q=num(x.qty)??1,rn=v.rnd!==false;
   const unitOf=k=>{const o=opinionFor(x,k);return o==null?null:rn?Math.trunc(o+1e-9):r2(o)};
   const cl=colsOf(x),rows=__acReal(v.comps||[]),cp=costParts(x),ar=adoptedRow(x),ageO=String((v.ov||{}).age??"").trim()!=="";
   const opinion=k=>{const u=unitOf(k);return{base:opinionBase(x,k),factor:v.useF?pct(v.factor):null,unit:u,qty:q,total:u==null?null:r2(u*q)}};
   return{id:a.id,name:a.name,folder:a.city,category:TY.name,atype:txt((x.specs||{}).atype),desc:txt(x.desc),notes:txt(x.notes),
     method:m,done:!!v.done,complete:!!(a.saved&&a.saved.val&&a.saved.val.done),dirty:isDirty(a),useF:!!v.useF,round:rn,
     spec:specColsOf(x).map(c=>({id:c.id,label:c.label,kind:c.kind||(c.id==="atype"?"atype":""),value:specVal(x,c)})),
     market:{cols:cl.map(c=>({id:c.id,label:c.label,pct:!c.nok,pctLabel:kLabel(c)})),
       subject:Object.fromEntries(cl.map(c=>[c.id,c.kind==="cond"?condName(x.cond):txt((x.specs||{})[c.id])])),
       rows:rows.map((r,i)=>({n:i+1,adopted:!!(r.id&&r.id===v.adoptId),desc:txt(r.desc),price:num(r.price),bid:num(r.bid),basis:effBasis(r),
         f:Object.fromEntries(cl.map(c=>{const o=(r.f||{})[c.id]||{};return[c.id,{v:txt(o.v),k:num(o.k)}]})),
         sum:csum(r,cl),after:cadj(r,cl),src:txt(r.src),url:txt(r.url)})),
       avg:cavg(x),adopted:ar?cadj(ar,cl):null,opinion:opinion("market")},
     cost:{has:!!cp,cols:ccVis(x).map(c=>Object.assign({id:c.id,label:c.id==="agev"&&ageO&&c.label===__L("العمر الفعلي")?__L("العمر الفعال"):c.label,group:c.g||null,lock:!!c.lock},costCell(x,c,cp,v))),opinion:opinion("cost")}}};
 const model=ids=>{const set=Array.isArray(ids)?new Set(ids):null;
   return{assets:A.filter(a=>!set||set.has(a.id)).map(rptAsset),currency:__L("ريال"),
     headers:{n:hlv("mc:n","#"),adopt:hlv("mc:adopt",__L("معتمد")),desc:hlv("mc:desc",__L("الوصف")),price:hlv("mc:price",__L("السعر المطلوب")),bid:hlv("mc:bid",__L("السوم")),
       sum:hlv("mc:sum",__L("مجموع المعاملات")),after:hlv("mc:after",__L("القيمة بعد التسويات")),src:hlv("mc:src",__L("المصدر")),url:hlv("mc:url",__L("رابط المصدر")),
       f:hlv("sp:f",__L("التصفية %")),opr:hlv("sp:opr",__L("رأي قيمة الوحدة")),tot:hlv("sp:tot",__L("رأي القيمة النهائية"))},
     show:{desc:!MCO.hd,price:!MCO.hp,bid:!MCO.hb,src:!MCO.hs,url:!MCO.hu,opr:!XH.opr,tot:!XH.tot}}};
 if(typeof HOST.reportSource==="function")HOST.reportSource({model,
   current:()=>A[cur]?A[cur].id:null,
   folder:()=>cityF==="all"?null:cityF,
   inFolder:()=>A.filter(inScope).map(a=>a.id),
   all:()=>A.map(a=>a.id)});
 const rb=$("rptBtn");if(rb)rb.onclick=()=>{if(typeof HOST.openReportImage==="function")HOST.openReportImage()};}
// ---- الشريط الثابت: تمديد الصفحة + حفظ + حفظ والتالي ----
{const rb=$("railExpand");const setE=on_=>{EXP=on_;BODY.classList.toggle("expanded",on_);rb.setAttribute("aria-pressed",on_);
   const t=on_?__L("الرجوع للوضع الافتراضي"):__L("تمديد الصفحة");rb.setAttribute("aria-label",t);rb.title=t;
   try{HOST.setExpanded(on_)}catch(e){}requestAnimationFrame(()=>{["spHBar","mcHBar"].forEach(id=>{const b=$(id);if(b&&b.upd)b.upd()});["sp","mc","cs"].forEach(k=>{try{refitSoon(k)}catch(e){}})})};
 rb.onclick=()=>setE(!EXP);setE(EXP);
 $("railSave").onclick=()=>$("save").click();$("railNext").onclick=()=>$("saveNext").click()}
// ---- تحسينات الاستخدام: تعديل/حذف من القائمة، التنقل بين الحقول، التحديد، الصور، الأسلوب (valuation_ux_patch) ----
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
// ---- أدوات إضافية: بحث ذكي، Alt+↑↓ بين الأصول، Ctrl+D، تلميح القيمة، عدد المقيَّم (valuation_tools_patch) ----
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
  const n=sc.filter(a=>__avComplete(stOf(a))).length;el.textContent+=` · ${__L("قُيّم")} ${n} ${__L("من")} ${sc.length}`}
{const ul=$("assetList");ul.addEventListener("mouseover",e=>{const b=e.target.closest&&e.target.closest("button.asset[data-i]");if(!b||b.dataset.uxTip==="1")return;
   const a=A[+b.dataset.i];if(!a)return;try{b.title=uxTip(a);b.dataset.uxTip="1"}catch(err){}})}
{const _rl=renderList;renderList=function(){const o=_rl.apply(this,arguments);try{uxValCount()}catch(e){}return o}}
// على مستوى المستند (المرحلة الأولى) حتى يعمل الاختصار والتركيز خارج حقول الصفحة أيضًا
on(document,"keydown",e=>{if(__dead||!SR.host||!SR.host.isConnected||e.defaultPrevented||e.isComposing)return;if(typeof lbOpen==="function"&&lbOpen())return;
  if(e.altKey&&!e.ctrlKey&&!e.metaKey&&!e.shiftKey&&(e.key==="ArrowDown"||e.key==="ArrowUp")){if(SR.querySelector(".ux-ed"))return;e.preventDefault();e.stopPropagation();uxAssetStep(e.key==="ArrowDown"?1:-1);return}
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&(e.key==="d"||e.key==="D"||e.code==="KeyD")){const el=e.composedPath()[0];
    if(!el||!el.matches||!el.matches(UXF)||!el.closest("td"))return;const src=uxTarget(el,"ArrowUp");if(!src||src.value===el.value)return;
    e.preventDefault();e.stopPropagation();el.value=src.value;el.dispatchEvent(new Event("input",{bubbles:true}));el.dispatchEvent(new Event("change",{bubbles:true}));uxGo(el)}},true);
/* table_look_patch: ارتفاع الصفوف + تلوين وتثبيت وعناوين سطرين في المقارنات */
// من «إعدادات التقييم» عبر المتصفح: غياب المفتاح أو قيمة غير معروفة = الشكل الحالي بالضبط
function __tlRead(){const rh=v=>v==="c"||v==="r"?v:"n";let o=null;try{o=JSON.parse(localStorage.getItem("assetReview.tableLook")||"null")}catch(e){}
  const r=o&&o.rows&&typeof o.rows==="object"?o.rows:{},m=o&&o.mct&&typeof o.mct==="object"?o.mct:{};
  return {rows:{sp:rh(r.sp),mc:rh(r.mc),cs:rh(r.cs)},mct:{two:m.two===true,zebra:m.zebra===true,pin:m.pin===true}}}
const __TL=__tlRead();
{const st=document.createElement("style");st.textContent=`
.spt.tl-rc td input,.spt.tl-rc td .cc-cell{height:calc(28px*var(--z,1))}
.spt.tl-rr td input,.spt.tl-rr td .cc-cell{height:calc(42px*var(--z,1))}
.mct.tl-rc td input,.mct.tl-rc td select,.mct.tl-rc td .cc-cell{height:22px}
.mct.tl-rr td input,.mct.tl-rr td select,.mct.tl-rr td .cc-cell{height:34px}
.mct.tl-pin .tl-pc{position:sticky;inset-inline-start:0;z-index:3;box-shadow:inset ${RTL?1:-1}px 0 0 var(--line-2)}
:where(.mct.tl-pin td.tl-pc){background-color:var(--surface)}
:where(.mct.tl-zb>tbody>tr:nth-child(2n+3))>td{background-color:color-mix(in srgb,var(--surface-2) 55%,var(--surface))}
.mct.tl-two th{white-space:normal}
.mct textarea.tl-th{display:block;width:auto;min-width:0;max-width:none;height:auto;resize:none;overflow:hidden;font:inherit;font-size:10px;font-weight:700;line-height:1.3;color:var(--fg);background:var(--surface);border:1px solid var(--line);border-radius:5.1px;padding:1.86px 3.72px;text-align:inherit;outline:0}
.mct textarea.tl-th:focus{border-color:var(--accent)}`;SR.appendChild(st)}
// عرض مربع العنوان بسطرين: نصف الاسم أو أطول كلمة فيه
function __tlCols(ta){const v=ta.value.trim();ta.cols=Math.max(2,Math.max(Math.ceil(v.length/2),...v.split(/\s+/).map(w=>w.length))+1)}
function __tlTwo(t){t.classList.add("tl-two");let n=0;
  t.tHead.querySelectorAll("input.hl-in,input[data-h]").forEach(el=>{if(el.closest(".kh")||el.dataset.hlk==="mc:n")return;
    const ta=document.createElement("textarea");for(const a of [...el.attributes])if(!["size","value","type","inputmode","dir","style"].includes(a.name))ta.setAttribute(a.name,a.value);
    ta.classList.add("tl-th");ta.rows=2;ta.value=el.value;__tlCols(ta);
    // «+ عمود» يركّز خانة عنوان العمود الجديد ويحدّد نصها قبل هذا الاستبدال: ينتقل التركيز والتحديد إلى المربع
    const fo=SR.activeElement===el,ss=el.selectionStart,se=el.selectionEnd,sd=el.selectionDirection;el.replaceWith(ta);
    if(fo){ta.focus({preventScroll:true});try{ta.setSelectionRange(ss??0,se??ss??0,sd||"none")}catch(e){}}n++});
  if(n&&typeof refitSoon==="function")refitSoon("mc")}
function __tlPin(t){const head=t.tHead&&t.tHead.rows[0],th=__TL.mct.pin&&head?head.querySelector('th[data-mk="desc"]'):null;
  t.classList.toggle("tl-pin",!!th);if(!th)return;const i=th.cellIndex,n=head.cells.length;th.classList.add("tl-pc");
  [...t.tBodies].forEach(b=>[...b.rows].forEach(r=>{if(r.cells.length===n&&r.cells[i])r.cells[i].classList.add("tl-pc")}))}
function __tlApply(){if(__dead)return;
  const sb=$("specs"),sp=sb?sb.querySelector(":scope>table.spt"):null,mb=$("mcBox"),mc=mb?mb.querySelector("table.mct"):null,cb=$("cstBox"),cs=cb?cb.querySelector("table.cst"):null;
  const rh=(t,v)=>{if(!t)return;t.classList.toggle("tl-rc",v==="c");t.classList.toggle("tl-rr",v==="r")};
  rh(sp,__TL.rows.sp);rh(mc,__TL.rows.mc);rh(cs,__TL.rows.cs);
  if(mc){mc.classList.toggle("tl-zb",__TL.mct.zebra);__tlPin(mc);if(__TL.mct.two&&!mc.classList.contains("tl-two"))__tlTwo(mc)}}
// الجداول تُبنى من جديد بـ innerHTML: يُعاد التطبيق بعد كل بناء
{const mo=new MutationObserver(()=>{try{__tlApply()}catch(e){}});["specs","mcBox","cstBox"].forEach(id=>{const el=$(id);if(el)mo.observe(el,{childList:true})});try{__tlApply()}catch(e){}
 // مربع العنوان: «Enter» ينهي التعديل، ولا أسطر جديدة عند اللصق (قبل معالجات الصفحة)
 on(SR.host,"keydown",e=>{const t=e.composedPath()[0];if(t&&t.classList&&t.classList.contains("tl-th")&&e.key==="Enter"){e.preventDefault();t.blur()}},true);
 on(SR.host,"input",e=>{const t=e.composedPath()[0];if(!t||!t.classList||!t.classList.contains("tl-th"))return;if(/\n/.test(t.value))t.value=t.value.replace(/\s*\n\s*/g," ");__tlCols(t)},true)}
function destroy(){if(__dead)return;__dead=true;
  try{flushPersist();writeLocal()}catch(e){}
  try{const st=JSON.stringify(setObj());clearTimeout(setT);if(st!==lastSet)HOST.saveSettings(JSON.parse(st)).catch(()=>{})}catch(e){}
  try{A.forEach(a=>{if(a.selT){clearTimeout(a.selT);a.selT=null;flushSel(a)}})}catch(e){}
  try{stopAudio();audio.removeAttribute("src")}catch(e){}try{if(rec)rec.stop()}catch(e){}
  __offs.splice(0).forEach(f=>{try{f()}catch(e){}})}
restore();
select(cur);
return destroy;
}
