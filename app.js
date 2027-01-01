(() => {
  const $ = (s, r=document) => r.querySelector(s);
  const store = {
    read(k, fallback) { try { return JSON.parse(localStorage.getItem('saya:'+k)) ?? fallback; } catch { return fallback; } },
    write(k,v) { localStorage.setItem('saya:'+k, JSON.stringify(v)); }
  };
  const defaults = {
    customers:[{id:1,name:'احمدی',phone:'',balance:0},{id:2,name:'رضایی',phone:'',balance:0}],
    inventory:[{id:1,name:'چوب راش',qty:180,unit:'کیلو'},{id:2,name:'پارچه مبلی',qty:47,unit:'متر'},{id:3,name:'اسفنج',qty:120,unit:'ورق'}],
    sales:[{id:1,customer:'احمدی',amount:25870000,date:new Date().toISOString().slice(0,10),title:'فاکتور نمونه'}],
    production:[{id:1,title:'مبل راحتی',qty:1,stage:'در حال ساخت',due:''}],
    transactions:[], expenses:[]
  };
  Object.keys(defaults).forEach(k => { if(!localStorage.getItem('saya:'+k)) store.write(k,defaults[k]); });
  const data = k => store.read(k,[]);
  const money = n => Number(n||0).toLocaleString('fa-IR')+' تومان';
  const number = n => Number(n||0).toLocaleString('fa-IR');
  const image = $('#dashboardImage');
  const board = $('#board');
  const modal = $('#workspace');
  const sections = {
    customers:['مشتریان','مدیریت پرونده مشتریان، اطلاعات تماس و مانده حساب.','customers'],
    inventory:['انبار','ثبت و کنترل مواد اولیه و موجودی انبار.','inventory'],
    production:['تولید','پیگیری سفارش‌ها و مراحل ساخت محصولات.','production'],
    sales:['فروش و فاکتور','ثبت فروش و صدور فاکتور مشتریان.','sales'],
    accounting:['دریافت و پرداخت','ثبت دریافت‌ها، پرداخت‌ها و گردش حساب.','transactions'],
    reports:['گزارش‌ها','خلاصه فروش، موجودی و وضعیت مالی کارگاه.','reports'],
    settings:['تنظیمات','تنظیمات پایه برنامه و اطلاعات کارگاه.','settings'],
    support:['پشتیبانی','راهنمای استفاده و اطلاعات برنامه.','support'],
    users:['مدیریت کاربران','مدیریت دسترسی کاربران سیستم.','users']
  };
  function refresh(){
    const sales=data('sales'), inv=data('inventory'), prod=data('production');
    const total=sales.reduce((a,x)=>a+Number(x.amount||0),0);
    const month=sales.filter(x=>(x.date||'').slice(0,7)===new Date().toISOString().slice(0,7)).reduce((a,x)=>a+Number(x.amount||0),0);
    $('#kpi-sales').textContent=money(month || total);
    $('#kpi-orders').textContent=number(sales.length);
    $('#kpi-products').textContent=number(prod.length);
    $('#kpi-materials').textContent=number(inv.reduce((a,x)=>a+Number(x.qty||0),0));
    $('#activityCount').textContent=number(sales.length+prod.length);
  }
  const fields = {
    customers:[['name','نام مشتری','text'],['phone','شماره تماس','text'],['balance','مانده حساب (تومان)','number']],
    inventory:[['name','نام کالا','text'],['qty','مقدار موجودی','number'],['unit','واحد','text']],
    production:[['title','نام محصول / سفارش','text'],['qty','تعداد','number'],['stage','مرحله تولید','text'],['due','تاریخ تحویل','date']],
    sales:[['customer','نام مشتری','text'],['title','شرح فاکتور','text'],['amount','مبلغ (تومان)','number'],['date','تاریخ','date']],
    transactions:[['customer','طرف حساب','text'],['kind','نوع (دریافت/پرداخت)','text'],['amount','مبلغ (تومان)','number'],['date','تاریخ','date']]
  };
  function openSection(key){
    const s=sections[key]; if(!s) return;
    const [title,desc,kind]=s;
    let body='';
    if(fields[kind]){
      const rows=data(kind);
      body='<div class="entry-form">'+fields[kind].map(([name,label,type])=>'<label>'+label+'<input name="'+name+'" type="'+type+'" '+(name==='date'?'value="'+new Date().toISOString().slice(0,10)+'"':'')+' required></label>').join('')+'<button class="primary" type="submit">ثبت اطلاعات</button></div>';
      body+='<div class="table-wrap"><table><thead><tr>'+fields[kind].map(f=>'<th>'+f[1]+'</th>').join('')+'<th>عملیات</th></tr></thead><tbody>'+rows.map((r,i)=>'<tr>'+fields[kind].map(f=>'<td>'+escapeHtml(r[f[0]]??'')+'</td>').join('')+'<td><button class="delete" data-delete="'+i+'">حذف</button></td></tr>').join('')+'</tbody></table></div>';
    } else if(kind==='reports'){
      const sales=data('sales'), inv=data('inventory');
      body='<div class="report-grid"><article><b>جمع فروش ثبت‌شده</b><strong>'+money(sales.reduce((a,x)=>a+Number(x.amount||0),0))+'</strong></article><article><b>تعداد مشتریان</b><strong>'+number(data('customers').length)+'</strong></article><article><b>اقلام انبار</b><strong>'+number(inv.length)+'</strong></article><article><b>سفارش‌های تولید</b><strong>'+number(data('production').length)+'</strong></article></div>';
    } else body='<p class="muted">این بخش آماده توسعه و اتصال به تنظیمات واقعی سیستم است.</p>';
    $('#workspaceTitle').textContent=title; $('#workspaceDesc').textContent=desc; $('#workspaceBody').innerHTML=body;
    modal.hidden=false;
    const form=$('.entry-form');
    if(form) form.addEventListener('submit',e=>{
      e.preventDefault(); const obj={id:Date.now()};
      new FormData(form).forEach((v,k)=>obj[k]=v);
      const arr=data(kind); arr.unshift(obj); store.write(kind,arr); openSection(key); refresh();
    });
    modal.querySelectorAll('[data-delete]').forEach(btn=>btn.addEventListener('click',()=>{
      const arr=data(kind); arr.splice(Number(btn.dataset.delete),1); store.write(kind,arr); openSection(key); refresh();
    }));
  }
  function escapeHtml(v){return String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
  const areas=[
    ['settings',2.2,13.8,11.4,21.8],['reports',13.9,13.8,11.5,21.8],['accounting',25.6,13.8,11.4,21.8],
    ['customers',37.3,13.8,11.5,21.8],['sales',49.0,13.8,11.5,21.8],['inventory',60.7,13.8,11.5,21.8],['production',72.4,13.8,11.5,21.8],
    ['dashboard',87.5,20.0,11.8,7.0],['sales',87.5,27.2,11.8,7.0],['inventory',87.5,34.5,11.8,7.0],['production',87.5,41.8,11.8,7.0],
    ['customers',87.5,49.0,11.8,7.0],['accounting',87.5,56.3,11.8,7.0],['reports',87.5,63.5,11.8,7.0],['support',87.5,70.8,11.8,7.0],['users',87.5,78.0,11.8,7.0],['settings',87.5,85.0,11.8,7.0]
  ];
  areas.forEach(([key,x,y,w,h])=>{
    const b=document.createElement('button'); b.className='hotspot'; b.style.cssText=`left:${x}%;top:${y}%;width:${w}%;height:${h}%`;
    b.setAttribute('aria-label',sections[key]?.[0]||'داشبورد'); b.title=sections[key]?.[0]||'داشبورد';
    b.addEventListener('click',()=>key==='dashboard'?refresh():openSection(key)); board.appendChild(b);
  });
  $('#closeWorkspace').addEventListener('click',()=>modal.hidden=true);
  modal.addEventListener('click',e=>{if(e.target===modal)modal.hidden=true;});
  document.addEventListener('keydown',e=>{if(e.key==='Escape')modal.hidden=true;});
  refresh();
})();