// Đặt cọc là hồ sơ chờ, không được tính là ca đã hoàn thành.
let convertingDepositId=null,depositBusy=false;
const deposits=()=>store.deposits||[];
const depositKey=d=>JSON.stringify([norm(d.name),d.year,d.phone]);
function validDepositDate(s){if(typeof s!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const dt=new Date(s+'T00:00:00Z');return !Number.isNaN(+dt)&&dt.toISOString().slice(0,10)===s}
function validDeposit(d){return !!d&&typeof d.id==='string'&&d.id.length>0&&typeof d.name==='string'&&!!d.name.trim()&&typeof d.year==='string'&&typeof d.phone==='string'&&typeof d.service==='string'&&!!d.service.trim()&&typeof d.note==='string'&&typeof d.appointment==='string'&&(!d.appointment||validDepositDate(d.appointment))&&validFinance({fee:d.fee,payments:d.payments})&&d.payments.length>0&&d.payments.every(p=>validDepositDate(p.date))}
function validDeposits(a){return Array.isArray(a)&&a.every(validDeposit)&&new Set(a.map(d=>d.id)).size===a.length}
function depositPaid(d){return d.payments.reduce((n,p)=>n+p.amount,0)}
function depositStats(a=deposits()){return {count:a.length,paid:a.reduce((n,d)=>n+depositPaid(d),0),balance:a.reduce((n,d)=>n+d.fee-depositPaid(d),0)}}
function pendingReceipts(m){return deposits().reduce((sum,d)=>sum+d.payments.filter(p=>!m||p.date.startsWith(m)).reduce((n,p)=>n+p.amount,0),0)}
function depositSummaryCard(){const s=depositStats();return '<div class="card deposit-card"><div class="deposit-head"><h3>Đã cọc · chưa làm</h3><span class="deposit-badge">'+s.count+' hồ sơ</span></div><div class="line">Đã nhận cọc <b>'+moneyText(s.paid)+'</b></div><div class="line">Còn lại dự kiến <b>'+moneyText(s.balance)+'</b></div><button class="alt deposit-action" onclick="go(6)">Xem hồ sơ đã cọc</button></div>'}
function depositView(){
 $('view').innerHTML='<h2>Khách đã cọc</h2>'+depositSummaryCard().replace('<button class="alt deposit-action" onclick="go(6)">Xem hồ sơ đã cọc</button>','')+'<button class="deposit-action" onclick="depositForm()">＋ Thêm khách đã cọc</button><input id="depositQuery" placeholder="Tìm tên, số điện thoại hoặc dịch vụ" oninput="depositResults()"><select id="depositSort" onchange="depositResults()"><option value="all">Tất cả hồ sơ chờ làm</option><option value="today">Hẹn hôm nay</option><option value="late">Quá ngày hẹn</option><option value="none">Chưa có lịch hẹn</option></select><div id="depositResults"></div>';depositResults()
}
function depositResults(){
 const query=norm($('depositQuery').value),filter=$('depositSort').value,t=today();
 const list=deposits().filter(d=>norm(d.name+' '+d.phone+' '+d.service).includes(query)&&(filter==='all'||filter==='today'&&d.appointment===t||filter==='late'&&d.appointment&&d.appointment<t||filter==='none'&&!d.appointment)).sort((a,b)=>(a.appointment||'9999').localeCompare(b.appointment||'9999')||a.name.localeCompare(b.name,'vi'));
 $('depositResults').innerHTML=list.map(d=>{const paid=depositPaid(d),label=!d.appointment?'Chưa hẹn':d.appointment<t?'Quá ngày hẹn':d.appointment===t?'Hẹn hôm nay':'Chờ đến hẹn';return '<div class="card"><div class="deposit-head"><h3>'+esc(d.name)+'</h3><span class="deposit-badge">Đã cọc</span></div><p class="muted">'+esc(d.year||'')+' · '+esc(d.phone||'')+'</p><p><b>'+esc(d.service)+'</b></p><div class="line">Giá dự kiến <b>'+moneyText(d.fee)+'</b></div><div class="line">Đã cọc <b>'+moneyText(paid)+'</b></div><div class="line">Còn lại <b>'+moneyText(d.fee-paid)+'</b></div><p class="muted">Hẹn: '+esc(d.appointment||'Chưa đặt')+' · '+esc(label)+'</p>'+(d.note?'<p>'+esc(d.note)+'</p>':'')+'<div class="deposit-buttons"><button class="alt" data-id="'+esc(d.id)+'" onclick="depositForm(this.dataset.id)">Xem / sửa</button><button data-id="'+esc(d.id)+'" onclick="startDepositConversion(this.dataset.id)">Đã làm · chuyển hồ sơ</button></div></div>'}).join('')||'<p class="muted">Không có hồ sơ chờ làm phù hợp.</p>'
}
function depositPaymentRow(p={}){
 const el=document.createElement('div');el.className='deposit-payment';el.innerHTML='<div class="grid"><label>Ngày cọc<input data-pay-date type="date" required value="'+esc(p.date||today())+'"></label><label>Số tiền (VNĐ)<input data-pay-amount type="number" inputmode="numeric" min="1" step="1" required value="'+esc(p.amount??'')+'"></label></div><label>Ghi chú khoản thu<input data-pay-note value="'+esc(p.note??'Đặt cọc')+'"></label><button type="button" class="alt" data-remove>Xóa dòng cọc</button>';
 el.querySelector('[data-remove]').onclick=()=>{if($('depositPaymentRows').children.length<=1)return status('Cần ít nhất một khoản cọc.',true);el.remove();depositFormTotal()};el.querySelector('[data-pay-amount]').oninput=depositFormTotal;return el
}
function depositForm(id=null){
 const d=id?deposits().find(x=>x.id===id):null;if(id&&!d)return depositView();
 const field=(id,label,val,type='text',extra='')=>'<label>'+label+'<input id="'+id+'" type="'+type+'" '+extra+' value="'+esc(val??'')+'"></label>';
 const services=[...new Set([...serviceNames(),...(d?[d.service]:[])])];
 $('view').innerHTML='<button class="alt" onclick="go(6)">‹ Danh sách đã cọc</button><h2>'+(d?'Sửa hồ sơ đã cọc':'Thêm khách đã cọc')+'</h2><form id="depositForm"><div class="card">'+field('depName','Họ và tên',d?.name,'text','required')+'<div class="grid">'+field('depYear','Năm sinh',d?.year,'number')+field('depPhone','Điện thoại',d?.phone,'tel')+'</div><label>Dịch vụ dự kiến<select id="depService" required><option value="">Chọn dịch vụ</option>'+services.map(s=>'<option '+(d?.service===s?'selected':'')+'>'+esc(s)+'</option>').join('')+'</select></label>'+field('depFee','Tổng tiền dự kiến (VNĐ)',d?.fee,'number','required min="1" step="1" inputmode="numeric"')+field('depAppointment','Ngày hẹn điều trị',d?.appointment,'date')+'<label>Ghi chú<textarea id="depNote">'+esc(d?.note??'')+'</textarea></label></div><div class="card"><h3>Các khoản đặt cọc</h3><div id="depositPaymentRows"></div><button type="button" class="alt" id="addDepositPayment">＋ Thêm khoản cọc</button><div id="depositFormTotal" class="muted" aria-live="polite"></div></div><button type="submit" class="deposit-action" id="saveDeposit">Lưu hồ sơ đã cọc</button></form>';
 for(const p of d?.payments||[{}])$('depositPaymentRows').append(depositPaymentRow(p));
 $('addDepositPayment').onclick=()=>{$('depositPaymentRows').append(depositPaymentRow());depositFormTotal()};$('depFee').oninput=depositFormTotal;$('depositForm').onsubmit=e=>saveDeposit(e,d?.id);depositFormTotal()
}
function depositFormTotal(){const fee=Number($('depFee').value)||0,paid=[...$('depositPaymentRows').querySelectorAll('[data-pay-amount]')].reduce((s,e)=>s+(Number(e.value)||0),0);$('depositFormTotal').textContent='Đã cọc: '+moneyText(paid)+' · Còn lại: '+moneyText(fee-paid)}
async function saveDeposit(e,id){
 e.preventDefault();if(depositBusy)return;
 const d={id:id||crypto.randomUUID(),name:$('depName').value.trim(),year:$('depYear').value,phone:$('depPhone').value.trim(),service:$('depService').value,fee:Number($('depFee').value),appointment:$('depAppointment').value,note:$('depNote').value.trim(),payments:[...$('depositPaymentRows').children].map(el=>({date:el.querySelector('[data-pay-date]').value,amount:Number(el.querySelector('[data-pay-amount]').value),note:el.querySelector('[data-pay-note]').value.trim()}))};
 if(!validDeposit(d))return status('Nhập đầy đủ tên, dịch vụ, ngày cọc và số tiền hợp lệ. Tổng cọc không vượt giá dự kiến.',true);
 depositBusy=true;$('nav').inert=true;$('view').inert=true;
 try{await queue;const list=deposits();if(id&&!list.some(x=>x.id===id))throw Error('Không tìm thấy hồ sơ đã cọc');await persist({...store,deposits:id?list.map(x=>x.id===id?d:x):[...list,d]});go(6);status('Đã lưu hồ sơ khách đã cọc')}
 catch(e){status(e.message||String(e),true)}
 finally{depositBusy=false;$('nav').inert=false;$('view').inert=false}
}
function startDepositConversion(id){const d=deposits().find(x=>x.id===id);if(!d)return depositView();convertingDepositId=id;editing=null;tab=2;render()}
function convertingDeposit(){return convertingDepositId?deposits().find(x=>x.id===convertingDepositId):null}
function depositToForm(d){return [null,d.name,d.year,d.phone,d.service,0,'','','','','','','','',d.note]}
function depositConversionCheck(d,p){if(!d||!validDeposit(d))throw Error('Hồ sơ đã cọc không còn hợp lệ');if(p.row)throw Error('Không chuyển cọc vào ca đã tồn tại');if(depositKey(d)!==JSON.stringify([norm(p.name.trim()),p.year,p.phone]))throw Error('Không đổi thông tin khách khi chuyển hồ sơ; hãy sửa hồ sơ đã cọc trước');if(!validDepositDate(p.done))throw Error('Nhập ngày hoàn thành điều trị');const f={fee:Number(p.fee),payments:d.payments.map(x=>({...x}))};if(!p.fee.trim()||!validFinance(f))throw Error('Tổng tiền dịch vụ không được thấp hơn số tiền đã cọc');return f}
