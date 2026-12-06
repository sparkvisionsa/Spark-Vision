// Generated from asset-review-source — do not edit by hand (scripts/asset-valuation/build-engine.py).
/**
 * القيم الافتراضية لإعدادات «تقييم الأصول» (القوائم والجداول والأعمدة) وتطبيع أي إعدادات محفوظة،
 * منسوخة من المصدر نفسه الذي يعمل به المحرّك — لتبقى صفحة «إعدادات التقييم» والمحرّك على تعريف واحد.
 */
function kit(){
const CITIES=[];let extra=[];
const CONDS=[["جديد","--c1"],["ممتاز","--c2"],["جيد جدًا","--c3"],["جيد","--c4"],["مقبول","--c5"],["رديء","--c6"],["خردة","--c7"],["أخرى","--c8"]];
const MCO={hp:false,hb:false,hd:true,hs:true,hu:true};
const CATALOG=[["atype","نوع الأصل"],["maker","العلامة التجارية"],["model","الموديل"],["serial","الرقم التسلسلي"],["year","سنة الصنع"],["cond","الحالة","cond"],["qty","الكمية","qty"],["power","الحجم / القدرة"],["loc","الموقع"],["odo","عداد المسافة (كم)"],["hrs","عداد الساعات"],["vin","رقم الهيكل"],["plate","رقم اللوحة"],["color","اللون"],["fuel","نوع الوقود"],["trans","ناقل الحركة"],["weight","الوزن"],["dims","الأبعاد"],["origin","بلد الصنع"],["volt","الجهد الكهربائي"]];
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
const TEMPLATES={general:{name:"عام"},car:{name:"سيارات"},machine:{name:"مكائن ومعدات"},computer:{name:"أجهزة كمبيوتر"},furniture:{name:"أثاث"},appliance:{name:"أجهزة منزلية"}};
TPL_CAT.computer=TPL_CAT.furniture=TPL_CAT.appliance=TPL_CAT.general;
const ATL_DEF={general:["مكيف","مولد كهربائي","مضخة"],car:["مركبة","معدة ثقيلة","كرين","بلدوزر","شاحنة","رافعة شوكية"],machine:["مصنع","خط إنتاج","آلة","معدة"],computer:["لابتوب","جهاز مكتبي","جهاز لوحي","شاشة","طابعة"],furniture:["غرفة نوم","سرير","قطعة أثاث","مكتب","كنب"],appliance:["غسالة","ثلاجة","فرن","مكيف","ميكروويف"]};
function tplCat(t){return(TPL_CAT[t]||TPL_CAT.general).map(id=>{const c=CATALOG.find(q=>q[0]===id)||[id,id];return Object.assign({id,label:c[1],hidden:false},c[2]?{kind:c[2]}:{})})}
function fromTemplate(t,id,name){return{id:id||t,name:name||(TEMPLATES[t]||TEMPLATES.general).name,tpl:TEMPLATES[t]?t:"general",cols:defCols(TEMPLATES[t]?t:"general"),cat:tplCat(t),trash:[]}}
const BUILTIN=["general","car","machine","computer","furniture","appliance"];
let TYPES=BUILTIN.map(t=>fromTemplate(t));
const atl=T=>Array.isArray(T.alist)?T.alist:(T.alist=(BUILTIN.includes(T.id)?ATL_DEF[T.tpl]||[]:[]).slice());
const CCOL_DEF=[["rcn","تكلفة الإحلال الحديثة","in","rcn",1],["scrap","معامل الخردة %","pin","res",0,"cScrap"],["scrapv","قيمة الخردة","calc","S",0,"cScrap"],["base","القيمة بعد خصم الخردة","calc","base",0,"cScrap"],["year","سنة الصنع","year",0,1],["vyear","سنة التقييم","vyear",0,1],["agev","العمر الفعلي","calc","age",1],["life","العمر الافتراضي","in","life",1],["cond","الحالة","cond"],["phys","معامل الإهلاك المادي %","pin","phys",1],["depv","قيمة الإهلاك المادي","calc","dep"],["dc","تكلفة الإحلال المهلكة","calc","dc"],["func","معامل التقادم الوظيفي %","pin","func",0,"cFunc"],["funcv","القيمة بعد التقادم الوظيفي","calc","afterF",0,"cFunc"],["econ","معامل التقادم الاقتصادي %","pin","econ",0,"cEcon"],["econv","القيمة بعد التقادم الاقتصادي","calc","afterE",0,"cEcon"],["ar","القيمة بعد إعادة الخردة","calc","ar",0,"cScrap"],["disf","معامل الفك %","pin","disf",0,"cDis"],["dis","تكاليف الفك","in","dis",0,"cDis"],["disv","القيمة بعد خصم تكاليف الفك","calc","afterD",0,"cDis"],["liq","التصفية %","liq","factor",0,"useF"],["op","رأي القيمة","op",0,1],["opr","رأي القيمة النهائي","opr",0,1]]
  .map(([id,label,t,k,lock,g])=>({id,label,t,k:k||null,lock:!!lock,g:g||null,hidden:false}));
CCOL_DEF.forEach(c=>{if(c.id==="year"||c.id==="vyear"||c.id==="op"||c.id==="opr")c.lock=true});
let CCOLS=CCOL_DEF.map(c=>Object.assign({},c));
const CGRP=[["cScrap","معامل الخردة"],["cFunc","التقادم الوظيفي"],["cEcon","التقادم الاقتصادي"],["cDis","تكاليف الفك"],["useF","معامل التصفية"],["rnd","إزالة الكسر العشري"]];
function ccMerge(st){if(!Array.isArray(st))return;const out=[];st.forEach(c=>{if(!c||!c.id)return;const df=CCOL_DEF.find(q=>q.id===c.id);if(df)out.push(Object.assign({},df,{label:String(c.label||df.label),hidden:df.lock?false:!!c.hidden}));else if(c.custom)out.push({id:String(c.id),label:String(c.label||"عمود"),t:"txt",custom:true,hidden:!!c.hidden})});
  CCOL_DEF.forEach((df,i)=>{if(!out.find(c=>c.id===df.id)){const prev=CCOL_DEF[i-1],at=prev?out.findIndex(c=>c.id===prev.id):-1;out.splice(at+1,0,Object.assign({},df))}});CCOLS=out}
let HL={},XH={};
const XCOL=["opr","tot"];
function normalize(s){
  if(s&&typeof s==="object"&&s.v===1){
  if(s.HL&&typeof s.HL==="object"&&!Array.isArray(s.HL))HL=Object.fromEntries(Object.entries(s.HL).filter(([k,v])=>typeof v==="string"&&v.trim()));
  if(s.XH&&typeof s.XH==="object")XCOL.forEach(k=>{if(s.XH[k])XH[k]=true});
  if(Array.isArray(s.CONDS)&&s.CONDS.length)CONDS.splice(0,CONDS.length,...s.CONDS);
  if(Array.isArray(s.CITIES))CITIES.splice(0,CITIES.length,...s.CITIES);
  extra=s.extra||[];if(s.T2&&Array.isArray(s.TYPES)&&s.TYPES.length){TYPES=s.TYPES.filter(t=>t&&t.id&&Array.isArray(t.cols)).map(t=>({id:String(t.id),name:String(t.name||"نوع"),alist:Array.isArray(t.alist)?t.alist.map(String).filter(Boolean):undefined,cols:t.cols.filter(f=>f&&f.id).map(f=>Object.assign({id:String(f.id),label:String(f.label||"عمود"),kl:f.kl||null,base:!!f.base,hidden:!!f.hidden,cmp:!!f.cmp,nok:f.nok===undefined?NOK_DEF.includes(String(f.id)):!!f.nok,mch:f.mch===undefined?MCH_DEF.includes(String(f.id)):!!f.mch,mco:!!f.mco},f.kind?{kind:f.kind}:{})),trash:(Array.isArray(t.trash)?t.trash:[]).filter(f=>f&&f.id).map(f=>Object.assign({id:String(f.id),label:String(f.label||"عمود"),kl:f.kl||null,base:false,hidden:false,cmp:!!f.cmp,nok:!!f.nok,mco:!!f.mco},f.kind?{kind:f.kind}:{}))}))}
  else if(Array.isArray(s.TYPES)){s.TYPES.forEach(t=>{if(t&&t.id&&!BUILTIN.includes(t.id))TYPES.push(fromTemplate("general",String(t.id),String(t.name||"نوع")))})}
  if(!TYPES.length)TYPES=[fromTemplate("general")];
  if(s.T2&&Array.isArray(s.TYPES))s.TYPES.forEach(st=>{const t=TYPES.find(q=>q.id===String(st.id));if(t){t.tpl=st.tpl||(BUILTIN.includes(t.id)?t.id:"general");if(Array.isArray(st.cat))t.cat=st.cat.filter(c=>c&&c.id).map(c=>Object.assign({id:String(c.id),label:String(c.label||c.id),hidden:!!c.hidden},c.kind?{kind:c.kind}:{}))}});
  TYPES.forEach(t=>{if(!t.tpl)t.tpl=BUILTIN.includes(t.id)?t.id:"general";if(!Array.isArray(t.cat))t.cat=tplCat(t.tpl);[...t.cols,...(t.trash||[])].forEach(c=>{if(!t.cat.find(q=>q.id===c.id))t.cat.push({id:c.id,label:c.label,hidden:false})});if(!t.trash)t.trash=[]});
  TYPES.forEach(t=>{if(!t.cols.find(c=>c.id==="qty")){const i=t.cols.findIndex(c=>c.id==="cond");t.cols.splice(i>=0?i+1:1,0,mkCol("qty",{base:true,nok:true,mch:true}))}const q=t.cols.find(c=>c.id==="qty");q.kind="qty";q.base=true;q.hidden=false;q.mch=true;q.nok=true;if(t.cat&&!t.cat.find(c=>c.id==="qty"))t.cat.push({id:"qty",label:"الكمية",kind:"qty",hidden:false})});
  TYPES.forEach(t=>{if(!t.cols.find(c=>c.id==="atype"))t.cols.unshift(mkCol("atype",BC));t.cols.forEach(c=>{if(c.id==="atype")delete c.kind})});
  if(s.MCO)Object.assign(MCO,s.MCO);
  if(Array.isArray(s.CCOLS)){ccMerge(s.CCOLS);if((s.CCV||1)<5){const i=CCOLS.findIndex(c=>c.id==="cond");if(i>=0){const c=CCOLS.splice(i,1)[0];CCOLS.splice(CCOLS.findIndex(c=>c.id==="life")+1,0,c)}}if((s.CCV||1)<4){const i=CCOLS.findIndex(c=>c.id==="base");if(i>=0){const c=CCOLS.splice(i,1)[0];CCOLS.splice(CCOLS.findIndex(c=>c.id==="scrapv")+1,0,c)}}if((s.CCV||1)<3){const mv=(id,after)=>{const i=CCOLS.findIndex(c=>c.id===id);if(i<0)return;const c=CCOLS.splice(i,1)[0];const j=CCOLS.findIndex(c=>c.id===after);CCOLS.splice(j+1,0,c)};mv("scrap","rcn");mv("scrapv","scrap");A.length;}if((s.CCV||1)<2){const i=CCOLS.findIndex(c=>c.id==="ar"),j=CCOLS.findIndex(c=>c.id==="econv");if(i>=0&&j>=0&&i<j){const c=CCOLS.splice(i,1)[0];CCOLS.splice(CCOLS.findIndex(c=>c.id==="econv")+1,0,c)}}}
  if((s.TV||1)<2)["computer","furniture","appliance"].forEach(id=>{if(!TYPES.find(t=>t.id===id))TYPES.push(fromTemplate(id))});
  TYPES.forEach(t=>atl(t));
  if(Array.isArray(s.CATS)&&s.CATS.length)CATS=s.CATS.filter(c=>c&&c.id).map(c=>Object.assign({id:String(c.id),label:String(c.label||c.id),hidden:!!c.hidden},c.kind?{kind:c.kind}:{}));
  if(!s.T2&&Array.isArray(s.extra)&&s.extra.length){const g=TYPES.find(t=>t.id==="general")||TYPES[0];s.extra.forEach(e=>{if(e&&e[0]&&!g.cols.find(c=>c.id===e[0]))g.cols.push({id:String(e[0]),label:String(e[1]||"مواصفة"),kl:null,base:false,hidden:false,cmp:false})})}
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
