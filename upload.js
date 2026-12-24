// Local, removable upload queue. Original File objects never leave this device.
const uploadPickers=new Map(),uploadBatchLimit=50000000;
const uploadSize=n=>(n/1000000).toFixed(n<10000000?2:1)+' MB';
function uploadSummary(entries){
 const bytes=entries.reduce((n,e)=>n+e.file.size,0),pending=entries.some(e=>e.pending),invalid=entries.filter(e=>e.error).length,videos=entries.filter(e=>e.video).length;
 return {bytes,pending,invalid,videos,photos:entries.length-videos,ready:entries.length>0&&!pending&&!invalid&&bytes<=uploadBatchLimit};
}
function uploadPickerMarkup(id,video=false,single=false){
 return '<div class="upload-picker" id="'+id+'"><div class="upload-pick-buttons"><label class="upload-pick"><input type="file" data-pick="photo" accept="image/*" '+(single?'':'multiple')+'><b>＋ '+(single?'Chọn ảnh':'Thêm ảnh')+'</b><small>Thư viện ảnh / Tệp</small></label>'+(video?'<label class="upload-pick"><input type="file" data-pick="video" accept="video/*,.mov,.mp4" multiple><b>＋ Thêm video</b><small>MOV / MP4</small></label>':'')+'</div><div class="upload-summary" aria-live="polite"></div><div class="upload-list"></div><button type="button" class="alt upload-clear" hidden>Xóa lựa chọn</button><div class="upload-progress" hidden><progress max="100" value="0"></progress><small role="status"></small></div></div>';
}
function releaseUploadEntry(e){if(e.url){URL.revokeObjectURL(e.url);e.url=null}}
function disposeUploadPicker(s){for(const input of s.el.querySelectorAll('[data-pick]'))endNativeMediaPicker(input);for(const e of s.entries)releaseUploadEntry(e);if(s.preview?.open)s.preview.close()}
function mountUploadPicker(id,saveId,single=false){
 const el=$(id),save=$(saveId);if(!el||!save)return;
 const previous=uploadPickers.get(id);if(previous)disposeUploadPicker(previous);
 const s={el,save,entries:[],single,busy:false,preview:null};uploadPickers.set(id,s);
 el.querySelectorAll('[data-pick]').forEach(input=>{input.addEventListener('click',()=>beginNativeMediaPicker(input));input.addEventListener('cancel',()=>endNativeMediaPicker(input));input.addEventListener('change',async()=>{
  const files=Array.from(input.files||[]);input.value='';endNativeMediaPicker(input);if(secret)faceTimer();if(!files.length||s.busy)return;
  if(single){s.entries.forEach(releaseUploadEntry);s.entries=[]}
  const incoming=(single?files.slice(-1):files).map(file=>({file,video:input.dataset.pick==='video',pending:true,error:'',url:null}));
  s.entries.push(...incoming);paintUploadPicker(s);
  for(const e of incoming){
   try{await (e.video?albumVideoMime(e.file):photoMime(e.file));if(!e.video&&s.el.isConnected&&s.entries.includes(e))e.url=URL.createObjectURL(e.file)}
   catch(err){e.error=err.message||String(err)}
   finally{e.pending=false}
  }
  if(s.el.isConnected)paintUploadPicker(s);if(secret)faceTimer()
 })});
 el.querySelector('.upload-list').addEventListener('click',ev=>{
  const button=ev.target.closest('button[data-entry]');if(!button||s.busy)return;const i=Number(button.dataset.entry),e=s.entries[i];if(!e)return;
  if(button.dataset.action==='remove'){releaseUploadEntry(e);s.entries.splice(i,1);paintUploadPicker(s)}
  else if(!e.pending&&!e.error)previewUploadEntry(s,e)
 });
 el.querySelector('.upload-clear').onclick=()=>{if(!s.busy){s.entries.forEach(releaseUploadEntry);s.entries=[];paintUploadPicker(s)}};
 paintUploadPicker(s)
}
function paintUploadPicker(s){
 const q=uploadSummary(s.entries),el=s.el,list=el.querySelector('.upload-list'),summary=el.querySelector('.upload-summary');
 summary.textContent=!s.entries.length?'Chưa chọn tệp · 25 MB/tệp · 50 MB/lượt':(q.photos+' ảnh'+(q.videos?' · '+q.videos+' video':'')+' · '+uploadSize(q.bytes)+(q.bytes>uploadBatchLimit?' · Vượt 50 MB, hãy bỏ bớt tệp':'')+(q.invalid?' · '+q.invalid+' tệp không hợp lệ':'')+(q.pending?' · Đang kiểm tra…':''));
 summary.classList.toggle('error',q.bytes>uploadBatchLimit||q.invalid>0);
 list.innerHTML=s.entries.map((e,i)=>'<div class="upload-row"><button class="upload-thumb" type="button" data-action="preview" data-entry="'+i+'" aria-label="Xem trước '+esc(e.file.name)+'" '+(e.pending||e.error?'disabled':'')+'>'+(e.url?'<img src="'+esc(e.url)+'" alt="" loading="lazy" onerror="this.hidden=true;this.nextElementSibling.hidden=false"><span hidden>Ảnh</span>':(e.video?'▶':'Ảnh'))+'</button><div class="upload-info"><b>'+esc(e.file.name)+'</b><small>'+uploadSize(e.file.size)+(e.pending?' · Kiểm tra…':e.error?'':' · Sẵn sàng')+'</small>'+(e.error?'<small class="error">'+esc(e.error)+'</small>':'')+'</div><button class="alt upload-remove" type="button" data-action="remove" data-entry="'+i+'" aria-label="Bỏ tệp '+esc(e.file.name)+'">✕</button></div>').join('');
 el.querySelector('.upload-clear').hidden=!s.entries.length;s.save.disabled=s.busy||!q.ready;
}
function previewUploadEntry(s,e){
 if(s.preview?.open)return;const d=document.createElement('dialog');s.preview=d;document.body.append(d);const url=URL.createObjectURL(e.file);
 d.innerHTML=(e.video?'<video controls playsinline preload="metadata"></video>':'<img alt="Xem trước ảnh">')+'<p class="muted" id="preview-error" hidden>Thiết bị không xem trước được định dạng này.</p><p>'+esc(e.file.name)+' · '+uploadSize(e.file.size)+'</p><button type="button">Đóng</button>';
 const media=d.querySelector('img,video');media.onerror=()=>{d.querySelector('#preview-error').hidden=false};media.src=url;d.querySelector('button').onclick=()=>d.close();
 d.onclose=()=>{if(e.video){media.pause();media.removeAttribute('src');media.load()}URL.revokeObjectURL(url);d.remove();s.preview=null};d.showModal()
}
function getUploadSelection(id){
 const s=uploadPickers.get(id);if(!s||!s.el.isConnected||s.busy||!uploadSummary(s.entries).ready)throw Error('Chọn tệp hợp lệ trước khi lưu');return s.entries.slice()
}
function uploadProgress(id,label,done,total,indeterminate=false){
 const s=uploadPickers.get(id);if(!s||!s.el.isConnected)return;
 s.busy=true;s.save.disabled=true;const box=s.el.querySelector('.upload-progress'),bar=box.querySelector('progress');box.hidden=false;box.querySelector('small').textContent=label;
 if(indeterminate)bar.removeAttribute('value');else bar.value=total?Math.round(done/total*100):0
}
function finishUploadPicker(id,clear=false){
 if(secret)faceTimer();const s=uploadPickers.get(id);if(!s||!s.el.isConnected)return;
 if(clear){s.entries.forEach(releaseUploadEntry);s.entries=[]}s.busy=false;s.el.querySelector('.upload-progress').hidden=true;paintUploadPicker(s)
}
const uploadObserver=new MutationObserver(()=>{for(const [id,s] of uploadPickers)if(!s.el.isConnected){disposeUploadPicker(s);uploadPickers.delete(id)}});
uploadObserver.observe(document.getElementById('view'),{childList:true,subtree:true});

const savedImages=new Map();
function savedImageMarkup(index,alt,cover){return '<div class="saved-image'+(cover?' album-cover':'')+'" data-saved-image="'+index+'"><img alt="'+esc(alt)+'" hidden><div class="saved-fallback" hidden>Không xem được ảnh. <a>Tải gốc</a></div></div>'}
function releaseSavedImage(el,item){if(!item?.url)return;const img=el.querySelector('img'),fallback=el.querySelector('.saved-fallback');img.onload=img.onerror=null;img.removeAttribute('src');img.hidden=true;fallback.hidden=true;fallback.querySelector('a')?.removeAttribute('href');URL.revokeObjectURL(item.url);item.url=null}
function showSavedImage(el){const item=savedImages.get(el);if(!item||item.url||!el.isConnected)return;try{item.url=mediaObjectURL(item.p);const img=el.querySelector('img'),fallback=el.querySelector('.saved-fallback'),link=fallback.querySelector('a');if(!link)return;const current=item.url;link.href=current;link.download='anh-goc.'+(item.p.mime==='image/jpeg'?'jpg':item.p.mime.split('/')[1]);img.onerror=()=>{if(item.url===current){img.hidden=true;fallback.hidden=false}};img.onload=()=>{if(item.url===current){img.hidden=false;fallback.hidden=true}};img.src=current}catch(e){el.querySelector('.saved-fallback').hidden=false}}
const savedImageObserver=typeof IntersectionObserver==='function'?new IntersectionObserver(entries=>{for(const e of entries){if(e.isIntersecting)showSavedImage(e.target);else releaseSavedImage(e.target,savedImages.get(e.target))}},{rootMargin:'180px'}):null;
function mountSavedImages(root,images){for(const el of root.querySelectorAll('[data-saved-image]')){if(savedImages.has(el))continue;const p=images[Number(el.dataset.savedImage)];if(!p||isVideo(p))continue;savedImages.set(el,{p,url:null});if(savedImageObserver)savedImageObserver.observe(el);else showSavedImage(el)}}
const savedCleanup=new MutationObserver(()=>{for(const [el,item] of savedImages)if(!el.isConnected){savedImageObserver?.unobserve(el);releaseSavedImage(el,item);savedImages.delete(el)}});
savedCleanup.observe(document.getElementById('view'),{childList:true,subtree:true});
