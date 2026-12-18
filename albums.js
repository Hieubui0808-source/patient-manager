const albumCategories=['Veneer','Răng sứ thẩm mỹ','Đóng khe thưa','Implant','Chỉnh nha','Hàn thẩm mỹ','Khác'];
const albums=()=>store.albums||[];let albumBusy=false;
function validAlbums(a){return Array.isArray(a)&&a.every(x=>typeof x.id==='string'&&typeof x.name==='string'&&typeof x.category==='string'&&Array.isArray(x.images)&&x.images.every(p=>typeof p.id==='string'&&typeof p.data==='string'&&validAlbumMime(p.mime)))}
const imageURL=p=>`data:${p.mime};base64,${p.data}`;

const videoMimes=['video/mp4','video/quicktime'];
const videoLimit=25000000,albumBatchLimit=50000000;
const isVideo=p=>videoMimes.includes(p?.mime);
const validAlbumMime=m=>validPhotoMime(m)||videoMimes.includes(m);
async function albumVideoMime(file){
 if(!file.size||file.size>videoLimit)throw Error(file.name+': video tối đa 25 MB');
 const h=new Uint8Array(await file.slice(0,128).arrayBuffer());
 if(h.length<8)throw Error(file.name+': video không hợp lệ');
 const ascii=(s,e)=>String.fromCharCode(...h.slice(s,e)), atom=ascii(4,8),length=new DataView(h.buffer).getUint32(0);
 const namedMov=/\.mov$/i.test(file.name)||file.type==='video/quicktime';
 if(atom==='ftyp'&&h.length>=16&&length>=16&&length<=file.size){
  const brands=[ascii(8,12)];for(let i=16;i+4<=Math.min(length,h.length);i+=4)brands.push(ascii(i,i+4));
  if(brands.some(b=>['avif','avis','mif1','msf1','heic','heix','hevc','hevx','heim','heis','hevm','hevs'].includes(b)))throw Error(file.name+': đây không phải video MOV/MP4');
  if(brands.includes('qt  '))return 'video/quicktime';
  if(brands.some(b=>/^(isom|iso[2-9]|mp4[12]|avc1|hvc1|hev1|M4V |MSNV|dash|cmf[cv]|mp71|mp42)$/.test(b)))return 'video/mp4';
 }
 if(namedMov&&['moov','mdat','wide','free','skip'].includes(atom)&&(length===0||length===1||length>=8&&length<=file.size))return 'video/quicktime';
 throw Error(file.name+': chỉ hỗ trợ video MOV hoặc MP4');
}
async function readAlbumVideo(file){
 const mime=await albumVideoMime(file);
 const data=await new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result).split(',')[1]);r.onerror=()=>no(Error('Không đọc được '+file.name));r.onabort=()=>no(Error('Đã hủy đọc video'));r.readAsDataURL(file)});
 return {mime,data};
}
function mediaCount(items){const videos=items.filter(isVideo).length;return (items.length-videos)+' ảnh · '+videos+' video'}
function mediaSaveMessage(items,duplicates){return 'Đã lưu '+mediaCount(items)+(duplicates?' · Bỏ qua '+duplicates+' tệp trùng':'')+(items.length?' · Không nén lại':'')}
function albumTile(p,alt){if(!p)return '<div class="album-cover"></div>';return isVideo(p)?'<div class="album-cover video-cover"><b aria-hidden="true">▶</b><span>Video</span><small>'+((p.data.length*3/4)/1000000).toFixed(1)+' MB</small></div>':'<img class="album-cover" loading="lazy" onerror="photoPreviewError(this)" src="'+esc(imageURL(p))+'" alt="'+esc(alt)+'">'}
function videoObjectURL(p){const chunks=[];for(let i=0;i<p.data.length;i+=65536){const raw=atob(p.data.slice(i,i+65536)),bytes=new Uint8Array(raw.length);for(let j=0;j<raw.length;j++)bytes[j]=raw.charCodeAt(j);chunks.push(bytes)}return URL.createObjectURL(new Blob(chunks,{type:p.mime}))}

function consult(){ $('view').innerHTML=`<h2>Thư viện tư vấn</h2><div class="card"><label>Tên album<input id="an" placeholder="Ví dụ: Veneer tự nhiên"></label><label>Danh mục<select id="ac">${albumCategories.map(c=>`<option>${c}</option>`).join('')}</select></label><button onclick="createAlbum()">＋ Tạo album</button><p class="muted">Chỉ sử dụng ảnh và video đã được khách hàng đồng ý cho mục đích tư vấn. Không ghi tên hoặc thông tin nhận diện.</p></div><input id="aq" placeholder="Tìm album hoặc danh mục" oninput="albumList()"><div id="al" class="album-grid"></div>`;albumList()}
function albumList(){const q=norm($('aq').value);$('al').innerHTML=albums().filter(a=>norm(a.name+' '+a.category).includes(q)).map(a=>`<div class="card">${albumTile(a.images.find(p=>p.id===a.cover)||a.images.find(p=>!isVideo(p))||a.images[0],"Ảnh bìa")}<h3>${esc(a.name)}</h3><p class="muted">${esc(a.category)} · ${mediaCount(a.images)}</p><button class="alt" data-id="${esc(a.id)}" onclick="openAlbum(this.dataset.id)">Mở album</button></div>`).join('')||'<p>Chưa có album phù hợp.</p>'}
async function albumChange(fn,done){if(albumBusy||!secret)return;albumBusy=true;const nav=$('nav');nav.inert=true;$('view').inert=true;try{await queue;const next=structuredClone(store);next.albums??=[];const result=await fn(next.albums);if(!result?.skipPersist)await persist(next);done();status(result?.message??'Đã lưu mã hóa trên thiết bị')}catch(e){status(e.message||String(e),true)}finally{albumBusy=false;nav.inert=false;$('view').inert=false}}
function createAlbum(){const name=$('an').value.trim(),category=$('ac').value;if(!name)return status('Nhập tên album',true);albumChange(a=>a.push({id:crypto.randomUUID(),name,category,images:[]}),consult)}
function openAlbum(id){const a=albums().find(x=>x.id===id);if(!a)return consult();$('view').innerHTML=`<button class="alt" onclick="consult()">‹ Album</button><div class="card"><h2>${esc(a.name)}</h2><p>${esc(a.category)} · ${mediaCount(a.images)}</p><p class="muted">Ảnh HEIC/HEIF, JPEG, PNG… và video MOV/MP4. Tối đa 25 MB/tệp, 50 MB/lượt tải. Không nén lại, tự lọc tệp trùng.</p><label>Chọn ảnh<input id="af" type="file" multiple accept="image/*"></label><label>Chọn video<input id="vf" type="file" multiple accept="video/mp4,video/quicktime,.mp4,.mov"></label><label>Giai đoạn<select id="ak"><option>Trước điều trị</option><option>Sau điều trị</option><option>Khác</option></select></label><label><input style="width:auto" type="checkbox" id="consent"> Đã có đồng ý sử dụng ảnh/video để tư vấn</label><button data-id="${esc(id)}" onclick="addAlbumPhotos(this.dataset.id)">Lưu ảnh &amp; video</button> <button class="alt" data-id="${esc(id)}" onclick="renameAlbum(this.dataset.id)">Đổi tên</button></div><div class="album-grid">${a.images.map((p,i)=>`<div class="card">${albumTile(p,"Ảnh tư vấn")}<p>${esc(p.kind)}</p><button class="alt" data-id="${esc(id)}" onclick="showAlbumPhoto(this.dataset.id,${i})">${isVideo(p)?'▶ Phát video':'Xem lớn'}</button><button class="alt" data-id="${esc(id)}" onclick="coverAlbum(this.dataset.id,${i})">Đặt bìa</button><button class="alt" data-id="${esc(id)}" onclick="removePhoto(this.dataset.id,${i})">${isVideo(p)?'Xóa video':'Xóa ảnh'}</button></div>`).join('')}</div><button class="danger" data-id="${esc(id)}" onclick="removeAlbum(this.dataset.id)">Xóa album</button>`}
function addAlbumPhotos(id){
 const files=[...$('af').files].map(file=>({file,video:false})).concat([...$('vf').files].map(file=>({file,video:true}))),kind=$('ak').value;
 if(!$('consent').checked)return status('Cần xác nhận đồng ý sử dụng ảnh/video',true);
 if(!files.length)return status('Chọn ảnh hoặc video từ thư viện hoặc Tệp',true);
 if(files.reduce((sum,x)=>sum+x.file.size,0)>albumBatchLimit)return status('Tối đa 50 MB mỗi lượt tải. Vui lòng chia thành nhiều lượt.',true);
 albumChange(async a=>{const x=a.find(x=>x.id===id);if(!x)throw Error('Không tìm thấy album');const images=[];for(let i=0;i<files.length;i++){status('Đang đọc tệp '+(i+1)+'/'+files.length+'…');const {file,video}=files[i];images.push(await (video?readAlbumVideo(file):readPhoto(file)))}const {fresh,duplicates}=uniquePhotos(x.images,images);if(fresh.length){x.images.push(...fresh.map(p=>({id:crypto.randomUUID(),kind,...p})));status('Đang mã hóa và lưu tệp…')}return {skipPersist:!fresh.length,message:mediaSaveMessage(fresh,duplicates)}},()=>openAlbum(id))
}
function renameAlbum(id){const name=prompt('Tên album mới',albums().find(a=>a.id===id).name)?.trim();if(name)albumChange(a=>a.find(x=>x.id===id).name=name,()=>openAlbum(id))}
function coverAlbum(id,i){albumChange(a=>{const x=a.find(x=>x.id===id);x.cover=x.images[i].id},()=>openAlbum(id))}
function removePhoto(id,i){if(confirm('Xóa tệp này?'))albumChange(a=>a.find(x=>x.id===id).images.splice(i,1),()=>openAlbum(id))}
function removeAlbum(id){if(confirm('Xóa toàn bộ album, ảnh và video?'))albumChange(a=>a.splice(a.findIndex(x=>x.id===id),1),consult)}
function showAlbumPhoto(id,i){
 const a=albums().find(x=>x.id===id);if(!a?.images.length)return;const d=document.createElement('dialog');document.body.append(d);let url=null;
 function release(){const v=d.querySelector('video');if(v){v.pause();v.removeAttribute('src');v.load()}if(url){URL.revokeObjectURL(url);url=null}}
 function draw(){release();const p=a.images[i],video=isVideo(p);
 d.innerHTML=(video?'<video id="albumPlayer" controls playsinline preload="metadata"></video><p id="videoError" class="muted" hidden>Thiết bị không phát được codec của video này. Anh vẫn có thể tải tệp gốc để mở bằng ứng dụng Ảnh/Tệp.</p>':'<img onerror="photoPreviewError(this)" src="'+esc(imageURL(p))+'" alt="Ảnh tư vấn">')+
 '<p>'+esc(p.kind)+' · '+(i+1)+'/'+a.images.length+'</p><div class="media-actions"><button id="prev" aria-label="Tệp trước">‹</button><button id="next" aria-label="Tệp tiếp theo">›</button><button id="close">Đóng</button>'+(video?'<a id="videoDownload" download="video-goc.'+(p.mime==='video/quicktime'?'mov':'mp4')+'">Tải video gốc</a>':'')+'</div>';
 if(video){try{url=videoObjectURL(p);const v=d.querySelector('#albumPlayer');v.onerror=()=>{const msg=d.querySelector('#videoError');if(msg)msg.hidden=false};d.querySelector('#videoDownload').href=url;v.src=url}catch(e){d.querySelector('#videoError').hidden=false;d.querySelector('#videoDownload').hidden=true}}
 d.querySelector('#prev').onclick=()=>{i=(i+a.images.length-1)%a.images.length;draw()};d.querySelector('#next').onclick=()=>{i=(i+1)%a.images.length;draw()};d.querySelector('#close').onclick=()=>d.close()
 }
 d.onclose=()=>{release();d.remove()};draw();d.showModal()
}
