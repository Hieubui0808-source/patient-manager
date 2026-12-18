// Exact-byte duplicate review. Never merge different patients, albums or clinical stages.
let duplicateBusy=false;
const duplicatePhotoLabels={avatar:'Ảnh đại diện',before:'Ảnh trước điều trị',after:'Ảnh sau điều trị'};
function duplicateBytes(p){return Math.max(0,Math.floor(p.data.length*3/4)-(p.data.endsWith('==')?2:p.data.endsWith('=')?1:0))}
function duplicateSize(n){return n<1000?n+' B':n<1000000?(n/1000).toFixed(1)+' KB':(n/1000000).toFixed(1)+' MB'}
function findDuplicatePhotos(snapshot,scope='all',target=null){
 const groups=[],buckets=new Map(),names=new Map();
 for(const row of snapshot.rows||[])if(Array.isArray(row.v))names.set(JSON.stringify([norm(row.v[1]),row.v[2],row.v[3]]),[row.v[1],row.v[2],row.v[3]?'ĐT …'+String(row.v[3]).slice(-4):''].filter(Boolean).join(' · '));
 function add(p,meta,index){
  if(!p||!validPhotoMime(p.mime)||typeof p.data!=='string'||!p.data)return;
  const k=JSON.stringify([meta.type,meta.container,meta.stage]);
  let bucket=buckets.get(k);if(!bucket)buckets.set(k,bucket=new Map());
  let group=bucket.get(p.data);if(!group){group={...meta,items:[]};bucket.set(p.data,group)}
  group.items.push({p,index});
 }
 if(scope!=='album')for(const [i,p] of (snapshot.photos||[]).entries()){
  if(scope==='patient'&&p.key!==target)continue;
  add(p,{type:'patient',container:p.key,stage:p.kind,label:(names.get(p.key)||'Hồ sơ khách hàng')+' · '+(duplicatePhotoLabels[p.kind]||'Ảnh khác')},i)
 }
 if(scope!=='patient')for(const [ai,a] of (snapshot.albums||[]).entries()){
  if(scope==='album'&&a.id!==target)continue;
  for(const [i,p] of (a.images||[]).entries()){
   add(p,{type:'album',container:ai,stage:p.kind,label:'Album '+a.name+' · '+(p.kind||'Khác'),cover:a.cover},i)
  }
 }
 for(const bucket of buckets.values())for(const group of bucket.values()){
  if(group.items.length<2)continue;
  const keep=group.type==='album'?(group.items.find(x=>x.p.id===group.cover)||group.items[0]):group.stage==='avatar'?group.items[group.items.length-1]:group.items[0];
  const remove=group.items.filter(x=>x!==keep);
  groups.push({...group,keep,remove,bytes:remove.reduce((n,x)=>n+duplicateBytes(x.p),0)})
 }
 return groups
}
function duplicatePlan(snapshot,selected){
 const patientIndices=new Set(),albumIndices=new Map();
 for(const group of selected){
  if(group.type==='patient'){for(const item of group.remove)patientIndices.add(item.index)}
  else{let indices=albumIndices.get(group.container);if(!indices)albumIndices.set(group.container,indices=new Set());for(const item of group.remove)indices.add(item.index)}
 }
 const next={...snapshot,photos:(snapshot.photos||[]).filter((p,i)=>!patientIndices.has(i)),albums:(snapshot.albums||[]).map((a,i)=>albumIndices.has(i)?{...a,images:a.images.filter((p,j)=>!albumIndices.get(i).has(j))}:a)};
 return {next,count:patientIndices.size+[...albumIndices.values()].reduce((n,x)=>n+x.size,0)}
}
function dupPatient(row){const x=rows.find(y=>y.row===row);if(x)openDuplicateReview('patient',JSON.stringify([norm(x.v[1]),x.v[2],x.v[3]]),()=>loadPhotos(x))}
function openDuplicateReview(scope='all',target=null,after=null){
 if(!secret||duplicateBusy)return;
 if([...uploadPickers.values()].some(s=>s.el.isConnected&&s.entries.length)){status('Hãy lưu hoặc xóa lựa chọn ảnh/video đang chờ trước khi lọc ảnh đã lưu.',true);return}
 const snapshot=store,groups=findDuplicatePhotos(snapshot,scope,target),count=groups.reduce((n,g)=>n+g.remove.length,0),bytes=groups.reduce((n,g)=>n+g.bytes,0);
 const d=document.createElement('dialog');d.className='duplicate-dialog';
 d.innerHTML='<div class="duplicate-head"><h2>Lọc ảnh trùng lặp</h2><button type="button" class="alt" data-close>Đóng</button></div>'+
 '<p class="muted">'+(scope==='album'?'Album hiện tại':scope==='patient'?'Hồ sơ hiện tại':'Toàn bộ kho ảnh')+' · Chỉ so sánh ảnh giống hệt nội dung trong cùng mục/giai đoạn.</p>'+
 '<div class="duplicate-summary"><div><small>Nhóm trùng</small><b>'+groups.length+'</b></div><div><small>Ảnh dư</small><b>'+count+'</b></div><div><small>Dung lượng gốc</small><b>'+duplicateSize(bytes)+'</b></div></div>'+
 (groups.length?'<p class="muted">Chọn nhóm muốn dọn dẹp. Mỗi nhóm giữ lại một ảnh; ảnh bìa album và ảnh đại diện hiện tại được ưu tiên giữ.</p><div class="duplicate-select"><button type="button" class="alt" data-all>Chọn tất cả</button><button type="button" class="alt" data-none>Bỏ chọn</button></div><div class="duplicate-groups">'+groups.map((g,i)=>'<label class="duplicate-group"><input type="checkbox" data-group="'+i+'"><div class="duplicate-preview">'+savedImageMarkup(i,'Ảnh đại diện nhóm trùng',false)+'</div><div class="duplicate-info"><b>'+esc(g.label)+'</b><small>'+g.items.length+' bản giống hệt · giữ 1</small><small>'+g.remove.length+' ảnh dư · '+duplicateSize(g.bytes)+'</small></div></label>').join('')+'</div><button type="button" class="danger upload-save" data-delete disabled>Xóa bản dư đã chọn</button><p class="muted" data-selected aria-live="polite">Chưa chọn nhóm nào.</p>':'<p class="duplicate-empty">Không tìm thấy ảnh trùng trong phạm vi này.</p>');
 $('view').append(d);d.onclose=()=>d.remove();d.querySelector('[data-close]').onclick=()=>{if(!duplicateBusy)d.close()};d.addEventListener('cancel',e=>{if(duplicateBusy)e.preventDefault()});d.showModal();mountSavedImages(d,groups.map(g=>g.keep.p));
 if(!groups.length)return;
 const boxes=[...d.querySelectorAll('[data-group]')],del=d.querySelector('[data-delete]'),selected=d.querySelector('[data-selected]');
 const chosen=()=>boxes.filter(b=>b.checked).map(b=>groups[Number(b.dataset.group)]);
 function update(){const list=chosen(),n=list.reduce((sum,g)=>sum+g.remove.length,0);del.disabled=!n||duplicateBusy;selected.textContent=n?'Đã chọn '+n+' ảnh dư · '+duplicateSize(list.reduce((sum,g)=>sum+g.bytes,0)):'Chưa chọn nhóm nào.'}
 boxes.forEach(b=>b.onchange=update);d.querySelector('[data-all]').onclick=()=>{boxes.forEach(b=>b.checked=true);update()};d.querySelector('[data-none]').onclick=()=>{boxes.forEach(b=>b.checked=false);update()};
 del.onclick=async()=>{
  if(duplicateBusy)return;const list=chosen(),n=list.reduce((sum,g)=>sum+g.remove.length,0);if(!n)return;
  if(!confirm('Xóa '+n+' bản ảnh dư đã chọn? Mỗi nhóm vẫn giữ một ảnh. Nên sao lưu trước khi dọn dẹp.'))return;
  duplicateBusy=true;d.querySelectorAll('button,input').forEach(el=>el.disabled=true);selected.textContent='Đang lưu thay đổi mã hóa…';
  try{await queue;if(store!==snapshot)throw Error('Kho đã thay đổi. Đóng và kiểm tra lại trước khi xóa.');const plan=duplicatePlan(snapshot,list);await persist(plan.next);d.close();try{if(after)await after()}catch(e){status('Đã xóa '+plan.count+' bản ảnh dư. Mở lại trang để làm mới hiển thị.',true);return}status('Đã xóa '+plan.count+' bản ảnh dư; giữ nguyên ảnh còn lại.')}
  catch(e){selected.textContent='Không hoàn tất: '+(e.message||String(e));d.querySelectorAll('button,input').forEach(el=>el.disabled=false);del.disabled=true}
  finally{duplicateBusy=false}
 };
}
