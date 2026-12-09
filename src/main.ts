import {createTreeScene} from './components/card/treeScene';
import {MusicBox} from './lib/card/musicBox';
const $=(id:string)=>document.getElementById(id) as any;
const defaults={recipient:'特别的你',title:'圣诞快乐',message:'愿这个冬天温暖而浪漫，愿所有遗憾都成为过去，所有美好都如约而至。愿你眼里有光，心中有爱，新的一年，万事胜意。',sender:'',giftTitle:'好运降临',giftMessage:'愿你所求皆如愿，所行皆坦途。',speech:'',images:[] as string[],audio:''};
type Card=typeof defaults;
const fields=['recipient','title','message','sender','giftTitle','giftMessage','speech'] as const;
const clean=(x:any):Card=>{const c={...defaults};for(const k of fields)if(typeof x?.[k]==='string')c[k]=x[k].slice(0,3000);c.images=Array.isArray(x?.images)?x.images.filter((s:any)=>typeof s==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(s)).slice(0,3):[];c.audio=typeof x?.audio==='string'&&/^data:audio\/[\w.+-]+(?:;codecs=[\w.-]+)?;base64,/.test(x.audio)?x.audio:'';return c};
let embedded:any=null;try{embedded=JSON.parse(document.getElementById('card-data')?.textContent||'null')}catch{}
let linked:any=null;try{if(location.hash.startsWith('#card='))linked=JSON.parse(decodeURIComponent(location.hash.slice(6)))}catch{}
const readonly=!!(embedded||linked);
let data=clean(embedded||linked||defaults),draft=clean(data),lights=true;
function localDB():Promise<IDBDatabase>{return new Promise((resolve,reject)=>{const r=indexedDB.open('christmas-card-local',1);r.onupgradeneeded=()=>r.result.createObjectStore('cards');r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)})}
async function readSaved():Promise<Card|null>{try{const db=await localDB();return await new Promise((resolve,reject)=>{const t=db.transaction('cards','readonly'),r=t.objectStore('cards').get('active');r.onsuccess=()=>resolve(r.result?clean(r.result):null);r.onerror=()=>reject(r.error);t.oncomplete=()=>db.close()})}catch{return null}}
async function persist(d:Card){const db=await localDB();await new Promise<void>((resolve,reject)=>{const t=db.transaction('cards','readwrite');t.objectStore('cards').put(d,'active');t.oncomplete=()=>{db.close();resolve()};t.onerror=()=>{db.close();reject(t.error)};t.onabort=()=>{db.close();reject(t.error)}})}
const music=new MusicBox();let playingVoice:HTMLAudioElement|null=null,rec:MediaRecorder|null=null,stream:MediaStream|null=null,recordTimer:number=0;
function status(s:string){$('editStatus').textContent=s}
function toggle(){lights=!lights;scene?.setLights(lights);$('light').textContent=lights?'✧ 熄灭灯光':'✧ 点亮灯光'}
let scene:ReturnType<typeof createTreeScene>|undefined;try{scene=createTreeScene($('scene'),toggle)}catch{$('status').textContent='当前设备不支持3D渲染，仍可阅读贺卡。'}
function sync(){ $('voice').hidden=!(data.audio||data.speech);$('edit').hidden=readonly }
sync();
let restoring=true;const restore=async()=>{if(!readonly){let saved=await readSaved();if(!saved){try{const old=localStorage.getItem('christmas-draft');if(old)saved=clean(JSON.parse(old))}catch{}}if(saved){data=saved;draft=clean(data);sync()}}restoring=false};void restore();
$('light').onclick=toggle;
$('music').onclick=async()=>{try{if(music.playing){music.stop();$('music').textContent='♫ 平安夜'}else{await music.start();$('music').textContent='Ⅱ 暂停音乐'}}catch{$('status').textContent='音乐无法播放，请尝试浏览器。'}};
function show(gift:boolean){const el=$('modalBody');el.replaceChildren();const h=document.createElement('h2');h.textContent=gift?data.giftTitle:'致：'+data.recipient+' · '+data.title;el.append(h);const p=document.createElement('p');p.textContent=gift?data.giftMessage:data.message;el.append(p);if(gift)for(const src of data.images){const im=document.createElement('img');im.src=src;im.alt='专属礼物';el.append(im)}if(data.sender){const s=document.createElement('p');s.textContent='—— '+data.sender;el.append(s)}if(!gift&&(data.audio||data.speech)){const b=document.createElement('button');b.textContent='▶ 播放语音祝福';b.onclick=()=>$('voice').click();el.append(b)}$('modal').showModal()}
$('gift').onclick=()=>{scene?.burst();setTimeout(()=>{if(!$('modal').open)show(true)},600)};$('letter').onclick=()=>show(false);$('close').onclick=()=>$('modal').close();
function speak(text:string,done=()=>{}){if(!('speechSynthesis' in window)){status('当前浏览器不支持文字朗读');done();return}const u=new SpeechSynthesisUtterance(text);u.lang='zh-CN';u.rate=.86;u.onend=done;u.onerror=done;speechSynthesis.cancel();speechSynthesis.speak(u)}
function pauseVoice(){playingVoice?.pause();playingVoice=null;if('speechSynthesis'in window)speechSynthesis.cancel();$('voice').textContent='▶ 语音祝福'}
let voiceOn=false;function endVoice(){voiceOn=false;pauseVoice()}
$('voice').onclick=()=>{if(voiceOn){endVoice();return}if(music.playing){music.stop();$('music').textContent='♫ 平安夜'}voiceOn=true;$('voice').textContent='Ⅱ 停止语音';if(data.audio){playingVoice=new Audio(data.audio);playingVoice.onended=endVoice;playingVoice.onerror=endVoice;playingVoice.play().catch(endVoice)}else speak(data.speech,endVoice)};
function openEditor(){if(restoring)return;draft=clean(data);for(const k of fields)$(k).value=draft[k];refresh();$('editor').showModal()}
function collect(){for(const k of fields)draft[k]=$(k).value;return clean(draft)}
function refresh(){const p=$('imagePreview');p.replaceChildren();draft.images.forEach((src,i)=>{const b=document.createElement('button');b.type='button';b.textContent='删除图片 '+(i+1);b.onclick=()=>{draft.images.splice(i,1);refresh()};const im=document.createElement('img');im.src=src;im.alt='礼物图片';p.append(im,b)});$('audioPreview').hidden=!draft.audio;if(draft.audio)$('audioPreview').src=draft.audio;else $('audioPreview').removeAttribute('src')}
$('edit').onclick=openEditor;
function fileData(f:Blob):Promise<string>{return new Promise((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result));r.onerror=no;r.readAsDataURL(f)})}
async function compress(f:File){const b=await createImageBitmap(f);const scale=Math.min(1,1000/Math.max(b.width,b.height));const c=document.createElement('canvas');c.width=Math.max(1,Math.round(b.width*scale));c.height=Math.max(1,Math.round(b.height*scale));const ctx=c.getContext('2d')!;ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.drawImage(b,0,0,c.width,c.height);b.close();return c.toDataURL('image/jpeg',.8)}
$('images').onchange=async(e:any)=>{try{for(const f of Array.from(e.target.files) as File[]){if(draft.images.length>=3)break;if(!/^image\/(jpeg|png|webp)$/.test(f.type)||f.size>15*1024*1024)continue;draft.images.push(await compress(f))}refresh();status('已添加礼物图片')}catch{status('图片读取失败')}e.target.value=''};
$('clearImages').onclick=()=>{draft.images=[];refresh()};
$('audioFile').onchange=async(e:any)=>{const f=e.target.files[0];if(!f)return;if(!f.type.startsWith('audio/')||f.size>5*1024*1024){status('请选择5MB以内音频');return}draft.audio=await fileData(f);refresh();status('已添加音频');e.target.value=''};
$('clearAudio').onclick=()=>{draft.audio='';refresh()};
$('speakPreview').onclick=()=>speak($('speech').value);
function finishRecord(){clearTimeout(recordTimer);if(rec&&rec.state!=='inactive')rec.stop();stream?.getTracks().forEach(t=>t.stop());$('record').disabled=false;$('stop').disabled=true}
$('record').onclick=async()=>{try{if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw Error();stream=await navigator.mediaDevices.getUserMedia({audio:true});rec=new MediaRecorder(stream);const chunks:Blob[]=[];rec.ondataavailable=e=>chunks.push(e.data);rec.onstop=async()=>{const b=new Blob(chunks,{type:rec?.mimeType||'audio/webm'});if(b.size<=5*1024*1024){draft.audio=await fileData(b);refresh();status('录音已保存，可试听')}else status('录音太大，请重录')};rec.start();$('record').disabled=true;$('stop').disabled=false;status('正在录音，最长60秒');recordTimer=window.setTimeout(finishRecord,60000)}catch{stream?.getTracks().forEach(t=>t.stop());status('无法录音，请授权麦克风或上传音频')}};
$('stop').onclick=finishRecord;
$('editor').addEventListener('close',()=>{if(rec?.state==='recording')finishRecord();$('audioPreview').pause();if('speechSynthesis'in window)speechSynthesis.cancel()});
$('cancel').onclick=()=>$('editor').close();
$('preview').onclick=()=>{data=collect();sync();$('editor').close();show(false)};
$('save').onclick=async()=>{if(rec?.state==='recording'){status('请先停止录音并确认试听内容');return}data=collect();sync();try{await persist(data);try{localStorage.removeItem('christmas-draft')}catch{}$('editor').close();$('status').textContent='已保存，点击圣诞来信或拆开礼物查看';}catch{try{localStorage.setItem('christmas-draft',JSON.stringify(data));$('editor').close();$('status').textContent='已保存，点击圣诞来信查看'}catch{status('当前设备存储空间不足；本次编辑已生效，但刷新可能丢失。')}}};
