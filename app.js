(() => {
 const $=(s,r=document)=>r.querySelector(s),board=$('#board'),modal=$('#workspace'),auth=$('#auth');
 const tables=['customers','inventory','production','sales','transactions','expenses'];
 let db=Object.fromEntries(tables.map(k=>[k,[]]));
 const money=n=>Number(n||0).toLocaleString('fa-IR')+' تومان',number=n=>Number(n||0).toLocaleString('fa-IR');
 const faDate=new Intl.DateTimeFormat('fa-IR-u-ca-persian-nu-latn',{year:'numeric',month:'2-digit',day:'2-digit'});
 const isoToJalali=value=>{if(!value)return '';const m=String(value).match(/^(\\d{4})-(\\d{2})-(\\d{2})/);if(!m)return value;const d=new Date(Date.UTC(+m[1],+m[2]-1,+m[3],12));return faDate.format(d).replaceAll('-','/').replaceAll('\\u200f','')};
 const jalaliToIso=value=>{const normalized=String(value||'').replace(/[۰-۹]/g,d=>String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d))).replace(/[٠-٩]/g,d=>String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));const m=normalized.trim().match(/^(\\d{4})[\\/-](\\d{1,2})[\\/-](\\d{1,2})$/);if(!m)throw new Error('تاریخ را به شکل شمسی ۱۴۰۵/۰۱/۱۵ وارد کنید');const jy=+m[1],jm=+m[2],jd=+m[3];if(jm<1||jm>12||jd<1||jd>(jm<=6?31:jm<=11?30:30))throw new Error('تاریخ شمسی معتبر نیست');const fmt=new Intl.DateTimeFormat('en-u-ca-persian-nu-latn',{year:'numeric',month:'numeric',day:'numeric',timeZone:'UTC'});const start=Date.UTC(jy+621,0,1,12),end=Date.UTC(jy+622,3,1,12);for(let t=start;t<=end;t+=86400000){const p=Object.fromEntries(fmt.formatToParts(new Date(t)).map(x=>[x.type,x.value]));if(+p.year===jy&&+p.month===jm&&+p.day===jd){const d=new Date(t);return d.getUTCFullYear()+'-'+String(d.getUTCMonth()+1).padStart(2,'0')+'-'+String(d.getUTCDate()).padStart(2,'0')}}throw new Error('تاریخ شمسی معتبر نیست')};
 const today=()=>isoToJalali(new Date().toISOString().slice(0,10));
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const sections={customers:['مشتریان','پرونده مشتریان و مانده حساب','customers'],inventory:['انبار','مدیریت پارچه، اسفنج، چوب، MDF و یراق‌آلات','inventory'],production:['تولید','پیگیری سفارش‌ها و مراحل ساخت','production'],sales:['فروش و فاکتور','ثبت فروش و فاکتور مشتریان','sales'],accounting:['دریافت و پرداخت','گردش دریافت‌ها و پرداخت‌های مشتریان','transactions'],reports:['گزارش‌ها','گزارش خلاصه فروش، انبار و تولید','reports'],settings:['پشتیبان‌گیری','ذخیره نسخه پشتیبان اطلاعات','settings'],support:['راهنمای برنامه','راهنمای استفاده از برنامه','support']};
 const fields={
 customers:[['name','نام مشتری','text'],['phone','شماره تماس','tel'],['address','نشانی','text'],['balance','مانده حساب اولیه (تومان)','number'],['notes','توضیحات','text']],
 inventory:[['name','نام کالا','text'],['category','گروه کالا','text'],['qty','موجودی','number'],['unit','واحد','text'],['min_qty','حد هشدار','number'],['unit_price','قیمت واحد','number']],
 production:[['title','نام محصول / سفارش','text'],['customer','مشتری','text'],['qty','تعداد','number'],['stage','مرحله تولید','text'],['due','تاریخ تحویل (شمسی)','text'],['materials','مصرف مواد (شناسه کالا: مقدار در هر خط)','text'],['notes','توضیحات','text']],
 sales:[['customer','نام مشتری','text'],['title','شرح فاکتور','text'],['amount','مبلغ (تومان)','number'],['date','تاریخ (شمسی)','text']],
 transactions:[['customer','طرف حساب','text'],['kind','نوع (دریافت/پرداخت)','text'],['amount','مبلغ (تومان)','number'],['date','تاریخ (شمسی)','text'],['description','شرح','text']],
 expenses:[['title','شرح هزینه','text'],['category','دسته هزینه','text'],['amount','مبلغ (تومان)','number'],['date','تاریخ','date'],['description','توضیحات','text']]
 };
 async function api(path,opts={}){const r=await fetch('/api/'+path,{credentials:'same-origin',headers:{'Content-Type':'application/json'},...opts});let d={};try{d=await r.json()}catch{}if(!r.ok)throw new Error(d.error||'خطا در ارتباط با سرور');return d}
 function error(e){alert(e.message||'خطای نامشخص')}
 async function load(){db=await api('data');refresh()}
 function refresh(){
  const sales=db.sales||[],prod=db.production||[];
  $('#activityCount').textContent=number(sales.length+prod.length);
 }
 async function authStart(){
  const status=await api('auth/me');
  if(status.authenticated){auth.hidden=true;await load();return}
  board.inert=true;auth.hidden=false;
  const setup=false;
  $('#authTitle').textContent='ورود به سایا مبل';
  $('#authHint').textContent='نام کاربری: admin | رمز پیش‌فرض: 1234';
  $('#authSubmit').textContent='ورود';
  $('#authForm').onsubmit=async e=>{
   e.preventDefault();const f=new FormData(e.currentTarget);
   try{await api('auth/login',{method:'POST',body:JSON.stringify({username:f.get('username'),password:f.get('password')})});auth.hidden=true;board.inert=false;await load()}
   catch(err){$('#authError').textContent=err.message}
  };
 }
 async function openSection(key){
  const s=sections[key];if(!s)return;const [title,desc,kind]=s;let body='';
  if(fields[kind]){
   const rows=db[kind]||[];
   body='<p class="muted">'+(kind==='production'?'برای کسر خودکار مواد از انبار، هر خط را به شکل شناسه کالا: مقدار وارد کنید. شناسه کالا در جدول انبار نمایش داده می‌شود. مثال: 12:3':'اطلاعات را وارد کنید؛ برای ویرایش هر ردیف از دکمه ویرایش استفاده کنید.')+'</p><form class="entry-form" id="recordForm">'+fields[kind].map(([n,l,t])=>'<label>'+l+'<input name="'+n+'" type="'+t+'" '+(n==='date'?'value="'+today()+'" placeholder="۱۴۰۵/۰۱/۱۵"':(n==='due'?'placeholder="۱۴۰۵/۰۱/۱۵"':''))+' '+(['name','title','amount'].includes(n)?'required':'')+'></label>').join('')+'<button class="primary" type="submit">ثبت اطلاعات</button></form>';
   body+='<div class="table-wrap"><table><thead><tr>'+fields[kind].map(f=>'<th>'+f[1]+'</th>').join('')+'<th>عملیات</th></tr></thead><tbody>'+rows.map(r=>'<tr>'+fields[kind].map(f=>'<td>'+esc(f[0]==='date'||f[0]==='due'?isoToJalali(r[f[0]]):r[f[0]])+'</td>').join('')+'<td><button class="primary" data-edit="'+r.id+'">ویرایش</button> <button class="delete" data-delete="'+r.id+'">حذف</button>'+(kind==='sales'?' <button class="primary" data-invoice="'+r.id+'">چاپ فاکتور</button>':'')+'</td></tr>').join('')+'</tbody></table></div>';
  }else if(kind==='reports'){
   const total=db.sales.reduce((a,x)=>a+Number(x.amount||0),0),costs=db.expenses.reduce((a,x)=>a+Number(x.amount||0),0),received=db.transactions.filter(x=>x.kind==='دریافت').reduce((a,x)=>a+Number(x.amount||0),0),paid=db.transactions.filter(x=>x.kind==='پرداخت').reduce((a,x)=>a+Number(x.amount||0),0);
   body='<div class="report-grid">'+[['جمع فروش',money(total)],['هزینه‌ها',money(costs)],['مانده فروش پس از هزینه',money(total-costs)],['دریافت‌ها',money(received)],['پرداخت‌ها',money(paid)],['مشتریان',number(db.customers.length)],['اقلام انبار',number(db.inventory.length)],['سفارش‌های تولید',number(db.production.length)]].map(x=>'<article><b>'+x[0]+'</b><strong>'+x[1]+'</strong></article>').join('')+'</div>';
  }else if(kind==='settings'){
   body='<p class="muted">فایل پشتیبان را دوره‌ای دریافت کنید. بازیابی، اطلاعات فعلی را با اطلاعات فایل پشتیبان جایگزین می‌کند.</p><a class="primary" href="/api/backup" style="display:inline-block;text-decoration:none">دریافت فایل پشتیبان اطلاعات</a><form id="restoreForm" class="entry-form"><label>انتخاب فایل پشتیبان SQLite<input id="restoreFile" type="file" accept=".sqlite3,.db" required></label><button class="delete" type="submit">بازیابی نسخه پشتیبان</button></form>';
  }else body='<p class="muted">راهنمای استفاده: ابتدا مشتری را ثبت کنید؛ سپس سفارش تولید را در بخش تولید وارد کنید. اطلاعات فروش، دریافت‌ها و پرداخت‌ها را در بخش‌های مربوط ثبت کنید. برای جلوگیری از ازدست‌رفتن اطلاعات، مرتباً از بخش پشتیبان‌گیری نسخه پشتیبان بگیرید.</p>';
  $('#workspaceTitle').textContent=title;$('#workspaceDesc').textContent=desc;$('#workspaceBody').innerHTML=body;modal.hidden=false;
  const restoreForm=$('#restoreForm');
  if(restoreForm)restoreForm.addEventListener('submit',async e=>{e.preventDefault();const file=$('#restoreFile').files[0];if(!file)return;if(!confirm('تمام اطلاعات فعلی با نسخه پشتیبان جایگزین می‌شود. ادامه می‌دهید؟'))return;try{const bytes=new Uint8Array(await file.arrayBuffer());let binary='';for(let i=0;i<bytes.length;i+=0x8000)binary+=String.fromCharCode(...bytes.subarray(i,i+0x8000));await api('restore',{method:'POST',body:JSON.stringify({backup:btoa(binary)})});alert('بازیابی انجام شد. صفحه دوباره بارگذاری می‌شود.');location.reload()}catch(err){error(err)}});
  const form=$('#recordForm');
  if(form)form.addEventListener('submit',async e=>{e.preventDefault();const obj=Object.fromEntries(new FormData(form));for(const k of ['date','due'])if(obj[k])obj[k]=jalaliToIso(obj[k]);for(const k of ['qty','amount','balance','min_qty','unit_price'])if(k in obj)obj[k]=Number(obj[k]||0);const ident=form.dataset.edit;try{await api(ident?kind+'/'+ident:kind,{method:ident?'PUT':'POST',body:JSON.stringify(obj)});await load();await openSection(key)}catch(err){error(err)}});
  modal.querySelectorAll('[data-edit]').forEach(b=>b.addEventListener('click',()=>{const row=(db[kind]||[]).find(x=>String(x.id)===b.dataset.edit);if(!row)return;form.dataset.edit=row.id;Object.entries(row).forEach(([k,val])=>{const el=form.elements[k];if(el)el.value=(k==='date'||k==='due')?isoToJalali(val):val??''});form.querySelector('button[type=submit]').textContent='ذخیره ویرایش'}));
  modal.querySelectorAll('[data-invoice]').forEach(b=>b.addEventListener('click',()=>{const x=(db.sales||[]).find(y=>String(y.id)===b.dataset.invoice);if(!x)return;const w=window.open('','_blank');if(!w){alert('اجازه بازشدن پنجره چاپ را بدهید');return}w.document.write('<html lang="fa" dir="rtl"><meta charset="utf-8"><title>فاکتور فروش</title><style>body{font:16px Tahoma;padding:40px}h1{text-align:center}table{width:100%;border-collapse:collapse;margin-top:30px}td,th{border:1px solid #555;padding:12px;text-align:right}</style><h1>سایا مبل - فاکتور فروش</h1><p>شماره فاکتور: '+esc(x.id)+'</p><p>تاریخ: '+esc(isoToJalali(x.date||''))+'</p><p>مشتری: '+esc(x.customer||'')+'</p><table><tr><th>شرح</th><th>مبلغ (تومان)</th></tr><tr><td>'+esc(x.title||'')+'</td><td>'+money(x.amount)+'</td></tr></table><h3>جمع کل: '+money(x.amount)+'</h3><p>امضا و مهر</p><script>window.onload=()=>window.print()<\/script></html>');w.document.close()}));
  modal.querySelectorAll('[data-delete]').forEach(b=>b.addEventListener('click',async()=>{if(!confirm('این ردیف حذف شود؟'))return;try{await api(kind+'/'+b.dataset.delete,{method:'DELETE'});await load();await openSection(key)}catch(err){error(err)}}));
 }
 const areas=[
  // کارت‌های اصلی بالای داشبورد؛ مختصات بر اساس تصویر 1536×1024
  ['settings',2.1,14.0,11.9,21.3],
  ['reports',14.3,14.0,12.2,21.3],
  ['accounting',26.6,14.0,12.3,21.3],
  ['customers',38.9,14.0,12.4,21.3],
  ['sales',51.4,14.0,12.3,21.3],
  ['inventory',63.8,14.0,12.2,21.3],
  ['production',76.1,14.0,11.7,21.3],
  // منوی عمودی سمت راست
  ['dashboard',87.7,20.1,11.8,7.2],
  ['sales',87.7,27.5,11.8,6.9],
  ['inventory',87.7,34.6,11.8,6.9],
  ['production',87.7,41.7,11.8,6.9],
  ['customers',87.7,48.8,11.8,6.9],
  ['accounting',87.7,55.9,11.8,6.9],
  ['reports',87.7,63.0,11.8,6.9],
  ['support',87.7,70.1,11.8,6.9],
  ['support',87.7,84.3,11.8,6.9]
 ]; areas.forEach(([k,x,y,w,h])=>{const b=document.createElement('button');b.className='hotspot';b.style.cssText='left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%';b.setAttribute('aria-label',sections[k]?.[0]||'داشبورد');b.title=sections[k]?.[0]||'داشبورد';b.addEventListener('click',()=>k==='dashboard'?load().catch(error):openSection(k));board.appendChild(b)});
 $('#closeWorkspace').addEventListener('click',()=>modal.hidden=true);modal.addEventListener('click',e=>{if(e.target===modal)modal.hidden=true});document.addEventListener('keydown',e=>{if(e.key==='Escape')modal.hidden=true});
 authStart().catch(error);
})();