(() => {
 const $=(s,r=document)=>r.querySelector(s),board=$('#board'),modal=$('#workspace'),auth=$('#auth');
 const tables=['customers','inventory','production','sales','transactions','expenses'];
 let db=Object.fromEntries(tables.map(k=>[k,[]]));
 const money=n=>Number(n||0).toLocaleString('fa-IR')+' تومان',number=n=>Number(n||0).toLocaleString('fa-IR'),today=()=>new Date().toISOString().slice(0,10);
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const sections={customers:['مشتریان','پرونده مشتریان و مانده حساب','customers'],inventory:['انبار','مدیریت پارچه، اسفنج، چوب، MDF و یراق‌آلات','inventory'],production:['تولید','پیگیری سفارش‌ها و مراحل ساخت','production'],sales:['فروش و فاکتور','ثبت فروش و فاکتور مشتریان','sales'],accounting:['دریافت و پرداخت','گردش دریافت‌ها و پرداخت‌های مشتریان','transactions'],reports:['گزارش‌ها','گزارش خلاصه فروش، انبار و تولید','reports'],settings:['تنظیمات','تنظیمات پایه برنامه','settings'],support:['پشتیبانی','راهنمای استفاده از برنامه','support'],users:['مدیریت کاربران','مدیریت کاربران و سطح دسترسی','users']};
 const fields={
 customers:[['name','نام مشتری','text'],['phone','شماره تماس','tel'],['address','نشانی','text'],['balance','مانده حساب اولیه (تومان)','number'],['notes','توضیحات','text']],
 inventory:[['name','نام کالا','text'],['category','گروه کالا','text'],['qty','موجودی','number'],['unit','واحد','text'],['min_qty','حد هشدار','number'],['unit_price','قیمت واحد','number']],
 production:[['title','نام محصول / سفارش','text'],['customer','مشتری','text'],['qty','تعداد','number'],['stage','مرحله تولید','text'],['due','تاریخ تحویل','date'],['notes','توضیحات','text']],
 sales:[['customer','نام مشتری','text'],['title','شرح فاکتور','text'],['amount','مبلغ (تومان)','number'],['date','تاریخ','date']],
 transactions:[['customer','طرف حساب','text'],['kind','نوع (دریافت/پرداخت)','text'],['amount','مبلغ (تومان)','number'],['date','تاریخ','date'],['description','شرح','text']],
 expenses:[['title','شرح هزینه','text'],['category','دسته هزینه','text'],['amount','مبلغ (تومان)','number'],['date','تاریخ','date'],['description','توضیحات','text']]
 };
 async function api(path,opts={}){const r=await fetch('/api/'+path,{credentials:'same-origin',headers:{'Content-Type':'application/json'},...opts});let d={};try{d=await r.json()}catch{}if(!r.ok)throw new Error(d.error||'خطا در ارتباط با سرور');return d}
 function error(e){alert(e.message||'خطای نامشخص')}
 async function load(){db=await api('data');refresh()}
 function refresh(){
  const sales=db.sales||[],inv=db.inventory||[],prod=db.production||[];
  const month=sales.filter(x=>(x.date||'').slice(0,7)===today().slice(0,7)).reduce((a,x)=>a+Number(x.amount||0),0);
  $('#kpi-sales').textContent=money(month);$('#kpi-orders').textContent=number(sales.length);$('#kpi-products').textContent=number(prod.length);
  $('#kpi-materials').textContent=number(inv.reduce((a,x)=>a+Number(x.qty||0),0));$('#activityCount').textContent=number(sales.length+prod.length);
 }
 async function authStart(){
  const status=await api('auth/me');
  if(status.authenticated){auth.hidden=true;await load();return}
  board.inert=true;auth.hidden=false;
  const setup=status.setup_required;
  $('#authTitle').textContent=setup?'ساخت حساب مدیر':'ورود به سایا مبل';
  $('#authHint').textContent=setup?'برای شروع، نام کاربری و رمز عبور قوی مدیر را تعیین کنید. رمز باید حداقل ۱۲ نویسه باشد.':'برای دسترسی به اطلاعات کارگاه وارد شوید.';
  $('#authSubmit').textContent=setup?'ایجاد حساب مدیر':'ورود';
  $('#authForm').onsubmit=async e=>{
   e.preventDefault();const f=new FormData(e.currentTarget);
   try{await api(setup?'auth/setup':'auth/login',{method:'POST',body:JSON.stringify({username:f.get('username'),password:f.get('password')})});auth.hidden=true;board.inert=false;await load()}
   catch(err){$('#authError').textContent=err.message}
  };
 }
 async function openSection(key){
  const s=sections[key];if(!s)return;const [title,desc,kind]=s;let body='';
  if(fields[kind]){
   const rows=db[kind]||[];
   body='<form class="entry-form">'+fields[kind].map(([n,l,t])=>'<label>'+l+'<input name="'+n+'" type="'+t+'" '+(n==='date'?'value="'+today()+'"':'')+' '+(['name','title','amount'].includes(n)?'required':'')+'></label>').join('')+'<button class="primary" type="submit">ثبت اطلاعات</button></form>';
   body+='<div class="table-wrap"><table><thead><tr>'+fields[kind].map(f=>'<th>'+f[1]+'</th>').join('')+'<th>عملیات</th></tr></thead><tbody>'+rows.map(r=>'<tr>'+fields[kind].map(f=>'<td>'+esc(r[f[0]])+'</td>').join('')+'<td><button class="delete" data-delete="'+r.id+'">حذف</button></td></tr>').join('')+'</tbody></table></div>';
  }else if(kind==='reports'){
   const total=db.sales.reduce((a,x)=>a+Number(x.amount||0),0),received=db.transactions.filter(x=>x.kind==='دریافت').reduce((a,x)=>a+Number(x.amount||0),0),paid=db.transactions.filter(x=>x.kind==='پرداخت').reduce((a,x)=>a+Number(x.amount||0),0);
   body='<div class="report-grid">'+[['جمع فروش',money(total)],['دریافت‌ها',money(received)],['پرداخت‌ها',money(paid)],['مشتریان',number(db.customers.length)],['اقلام انبار',number(db.inventory.length)],['سفارش‌های تولید',number(db.production.length)]].map(x=>'<article><b>'+x[0]+'</b><strong>'+x[1]+'</strong></article>').join('')+'</div>';
  }else body='<p class="muted">این بخش در مرحله بعد تکمیل می‌شود. حساب مدیر فعلی به‌صورت امن روی سرور ذخیره می‌شود.</p>';
  $('#workspaceTitle').textContent=title;$('#workspaceDesc').textContent=desc;$('#workspaceBody').innerHTML=body;modal.hidden=false;
  const form=$('.entry-form');
  if(form)form.addEventListener('submit',async e=>{e.preventDefault();const obj=Object.fromEntries(new FormData(form));for(const k of ['qty','amount','balance','min_qty','unit_price'])if(k in obj)obj[k]=Number(obj[k]||0);try{await api(kind,{method:'POST',body:JSON.stringify(obj)});await load();await openSection(key)}catch(err){error(err)}});
  modal.querySelectorAll('[data-delete]').forEach(b=>b.addEventListener('click',async()=>{if(!confirm('این ردیف حذف شود؟'))return;try{await api(kind+'/'+b.dataset.delete,{method:'DELETE'});await load();await openSection(key)}catch(err){error(err)}}));
 }
 const areas=[['settings',2.2,13.8,11.4,21.8],['reports',13.9,13.8,11.5,21.8],['accounting',25.6,13.8,11.4,21.8],['customers',37.3,13.8,11.5,21.8],['sales',49,13.8,11.5,21.8],['inventory',60.7,13.8,11.5,21.8],['production',72.4,13.8,11.5,21.8],['dashboard',87.5,20,11.8,7],['sales',87.5,27.2,11.8,7],['inventory',87.5,34.5,11.8,7],['production',87.5,41.8,11.8,7],['customers',87.5,49,11.8,7],['accounting',87.5,56.3,11.8,7],['reports',87.5,63.5,11.8,7],['support',87.5,70.8,11.8,7],['users',87.5,78,11.8,7],['settings',87.5,85,11.8,7]];
 areas.forEach(([k,x,y,w,h])=>{const b=document.createElement('button');b.className='hotspot';b.style.cssText='left:'+x+'%;top:'+y+'%;width:'+w+'%;height:'+h+'%';b.setAttribute('aria-label',sections[k]?.[0]||'داشبورد');b.title=sections[k]?.[0]||'داشبورد';b.addEventListener('click',()=>k==='dashboard'?load().catch(error):openSection(k));board.appendChild(b)});
 $('#closeWorkspace').addEventListener('click',()=>modal.hidden=true);modal.addEventListener('click',e=>{if(e.target===modal)modal.hidden=true});document.addEventListener('keydown',e=>{if(e.key==='Escape')modal.hidden=true});
 authStart().catch(error);
})();