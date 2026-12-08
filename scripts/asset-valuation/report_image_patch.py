"""«صورة للتقرير» في صفحة «تقييم الأصول».

يضيف إلى المحرّك دالة تُخرج بيانات كل أصل وحساباته كما تعرضها الصفحة (بيانات الأصل، جدول المقارنات
والتسويات، جدول أسلوب التكلفة، رأي القيمة) ويسجّلها لدى المضيف (‎HOST.reportSource‎)، وزرًا في رأس
الصفحة يفتح نافذة «صورة حسابات القيمة للتقرير» (‎HOST.openReportImage‎). الرسم والرفع والإضافة إلى
«صور حسابات القيمة» في التقرير النهائي تتم في React (mv-asset-report-image*.ts[x]).

يُستخدم من build-engine.py / build-assets.py، ويمكن تشغيله مباشرة لترقيع الملفات المولّدة الحالية:
    python scripts/asset-valuation/report_image_patch.py <asset-valuation dir>
النصوص العربية مكتوبة عبر ‎__L(...)‎ مباشرة لأن الملف المولّد مُعالَج بالترجمة مسبقًا.
"""
import io
import json
import os
import re
import sys

ENGINE_ANCHOR = "// ---- الشريط الثابت: تمديد الصفحة + حفظ + حفظ والتالي ----"

RPT_JS = r'''
// ---- «صورة للتقرير»: بيانات الأصول وحساباتها كما في الصفحة لصورة «حسابات القيمة» في التقرير النهائي ----
{const condName=i=>i!=null&&CONDS[i]?CONDS[i][0]:"";
 const txt=v=>String(v??"").trim();
 const specVal=(x,c)=>c.kind==="qty"?txt(x.qty):c.kind==="cond"?condName(x.cond):txt((x.specs||{})[c.id]);
 const costCell=(x,c,p,v)=>{const O=v.ov||{};switch(c.t){
   case"cond":return{v:condName(x.cond),f:"text"};
   case"year":return{v:num((x.specs||{}).year),f:"year"};
   case"vyear":return{v:num(v.vyear)??new Date().getFullYear(),f:"year"};
   case"in":if(c.k==="life")return{v:num(v.life),f:"num"};if(c.k==="dis")return{v:String(v.dis??"").trim()!==""?num(v.dis):(p&&p.A?p.A.dis:null),f:"money"};return{v:num(v[c.k]),f:"money"};
   case"pin":if(c.k==="phys")return{v:String(v.phys??"").trim()!==""?pct(v.phys):(p&&p.auto!=null?r2(p.auto):null),f:"pct"};return{v:pct(v[c.k]),f:"pct"};
   case"calc":return{v:p?p[c.k]:null,f:c.k==="age"?"num":"money",manual:String(O[c.k]??"").trim()!==""};
   case"liq":return{v:v.useF?pct(v.factor):null,f:"pct"};
   case"op":return{v:opinionFor(x,"cost"),f:"money"};
   case"opr":{const o=opinionFor(x,"cost");return{v:o==null?null:v.rnd!==false?Math.trunc(o+1e-9):r2(o),f:"money"}}
   default:return{v:txt((v.cx||{})[c.id]),f:"text"}}};
 const rptAsset=a=>{const x=stOf(a),v=x.val||{},TY=typeOf(x),m=methodOf(x),q=num(x.qty)??1,rn=v.rnd!==false;
   const unitOf=k=>{const o=opinionFor(x,k);return o==null?null:rn?Math.trunc(o+1e-9):r2(o)};
   const cl=colsOf(x),rows=v.comps||[],cp=costParts(x),ar=adoptedRow(x),ageO=String((v.ov||{}).age??"").trim()!=="";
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
'''

RPT_BTN = (
    '<button type="button" class="btn-o" id="rptBtn" title="إعداد وإضافة جداول التقييم إلى التقرير النهائي">'
    '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" '
    'stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 10v10M15 10v10"/></svg>'
    "جداول التقييم للتقرير</button>\n        "
)
MARKUP_ANCHOR = '<div class="exp tplm">'


def patch_engine(s: str) -> str:
    if "HOST.reportSource" in s:
        raise SystemExit("report image block already present")
    if s.count(ENGINE_ANCHOR) != 1:
        raise SystemExit("engine anchor for the report image block not found")
    return s.replace(ENGINE_ANCHOR, RPT_JS.strip("\n") + "\n" + ENGINE_ANCHOR)


def patch_markup(html: str) -> str:
    if 'id="rptBtn"' in html:
        raise SystemExit("report image button already present")
    if html.count(MARKUP_ANCHOR) != 1:
        raise SystemExit("markup anchor for the report image button not found")
    return html.replace(MARKUP_ANCHOR, RPT_BTN + MARKUP_ANCHOR)


def _patch_generated(folder: str) -> None:
    engine = os.path.join(folder, "asset-valuation-engine.js")
    markup = os.path.join(folder, "asset-valuation-markup.ts")
    s = io.open(engine, encoding="utf-8").read()
    if "HOST.reportSource" not in s:
        io.open(engine, "w", encoding="utf-8", newline="\n").write(patch_engine(s))
        print("engine patched")
    t = io.open(markup, encoding="utf-8").read()
    m = re.search(r'(export const ASSET_VALUATION_MARKUP = )(".*");', t, re.S)
    if not m:
        raise SystemExit("markup constant not found")
    html = json.loads(m.group(2))
    if 'id="rptBtn"' not in html:
        html = patch_markup(html)
        t = t[: m.start(2)] + json.dumps(html, ensure_ascii=False) + t[m.end(2):]
        io.open(markup, "w", encoding="utf-8", newline="\n").write(t)
        print("markup patched")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        raise SystemExit("usage: report_image_patch.py <asset-valuation dir>")
    _patch_generated(sys.argv[1])
