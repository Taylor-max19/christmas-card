import {createTreeScene} from './components/card/treeScene';
import {MusicBox} from './lib/card/musicBox';
import QRCode from 'qrcode';
const $=(id:string)=>document.getElementById(id) as any;
const defaults={recipient:'特别的你',title:'圣诞快乐',message:'愿这个冬天温暖而浪漫，愿所有遗憾都成为过去，所有美好都如约而至。愿你眼里有光，心中有爱，新的一年，万事胜意。',sender:'',giftTitle:'好运降临',giftMessage:'愿你所求皆如愿，所行皆坦途。',speech:'',images:[] as string[],audio:''};
type Card=typeof defaults;
const fields=['recipient','title','message','sender','giftTitle','giftMessage','speech'] as const;
const clean=(x:any):Card=>{const c={...defaults};for(const k of fields)if(typeof x?.[k]==='string')c[k]=x[k].slice(0,3000);c.images=Array.isArray(x?.images)?x.images.filter((s:any)=>typeof s==='string'&&/^data:image\/(png|jpeg|webp);base64,/.test(s)).slice(0,3):[];c.audio=typeof x?.audio==='string'&&/^data:audio\/[\w.+-]+(?:;codecs=[\w.-]+)?;base64,/.test(x.audio)?x.audio:'';return c};
let embedded:any=null;try{embedded=JSON.parse(document.getElementById('card-data')?.textContent||'null')}catch{}
let linked:any=null;try{if(location.hash.startsWith('#card='))linked=JSON.parse(decodeURIComponent(location.hash.slice(6)))}catch{}
const readonly=!!(embedded||linked);
let data=clean(embedded||linked||defaults),draft=clean(data),lights=true;
const music=new MusicBox();let playingVoice:HTMLAudioElement|null=null,rec:MediaRecorder|null=null,stream:MediaStream|null=null,recordTimer:number=0;
function status(s:string){$('editStatus').textContent=s}
function toggle(){lights=!lights;scene?.setLights(lights);$('light').textContent=lights?'✧ 熄灭灯光':'✧ 点亮灯光'}
let scene:ReturnType<typeof createTreeScene>|undefined;try{scene=createTreeScene($('scene'),toggle)}catch{$('status').textContent='当前设备不支持3D渲染，仍可阅读贺卡。'}
function sync(){ $('voice').hidden=!(data.audio||data.speech);$('edit').hidden=readonly }
sync();
$('light').onclick=toggle;
$('music').onclick=async()=>{try{if(music.playing){music.stop();$('music').textContent='♫ 平安夜'}else{await music.start();$('music').textContent='Ⅱ 暂停音乐'}}catch{$('status').textContent='音乐无法播放，请尝试浏览器。'}};
function show(gift:boolean){const el=$('modalBody');el.replaceChildren();const h=document.createElement('h2');h.textContent=gift?data.giftTitle:'致：'+data.recipient+' · '+data.title;el.append(h);const p=document.createElement('p');p.textContent=gift?data.giftMessage:data.message;el.append(p);if(gift)for(const src of data.images){const im=document.createElement('img');im.src=src;im.alt='专属礼物';el.append(im)}if(data.sender){const s=document.createElement('p');s.textContent='—— '+data.sender;el.append(s)}$('modal').showModal()}
$('gift').onclick=()=>{scene?.burst();setTimeout(()=>{if(!$('modal').open)show(true)},600)};$('letter').onclick=()=>show(false);$('close').onclick=()=>$('modal').close();
function speak(text:string,done=()=>{}){if(!('speechSynthesis' in window)){status('当前浏览器不支持文字朗读');done();return}const u=new SpeechSynthesisUtterance(text);u.lang='zh-CN';u.rate=.86;u.onend=done;u.onerror=done;speechSynthesis.cancel();speechSynthesis.speak(u)}
function pauseVoice(){playingVoice?.pause();playingVoice=null;if('speechSynthesis'in window)speechSynthesis.cancel();$('voice').textContent='▶ 语音祝福'}
let voiceOn=false;function endVoice(){voiceOn=false;pauseVoice()}
$('voice').onclick=()=>{if(voiceOn){endVoice();return}if(music.playing){music.stop();$('music').textContent='♫ 平安夜'}voiceOn=true;$('voice').textContent='Ⅱ 停止语音';if(data.audio){playingVoice=new Audio(data.audio);playingVoice.onended=endVoice;playingVoice.onerror=endVoice;playingVoice.play().catch(endVoice)}else speak(data.speech,endVoice)};
function openEditor(){draft=clean(data);try{const saved=localStorage.getItem('christmas-draft');if(saved)draft=clean(JSON.parse(saved))}catch{}for(const k of fields)$(k).value=draft[k];refresh();$('editor').showModal()}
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
$('save').onclick=()=>{data=collect();sync();try{localStorage.setItem('christmas-draft',JSON.stringify(data));status('草稿已保存到此设备')}catch{status('存储空间不足，请导出完整贺卡')}};
$('share').onclick=async()=>{const d=collect();if(d.images.length||d.audio){status('含图片或录音的贺卡请导出完整文件并部署，文字链接无法携带这些媒体。');return}const url=new URL(location.href);url.hash='card='+encodeURIComponent(JSON.stringify(d));$('shareUrl').value=url.href;$('shareResult').hidden=false;try{const canvas=document.createElement('canvas');await QRCode.toCanvas(canvas,url.href,{width:300,margin:3,errorCorrectionLevel:'L'});$('qr').replaceChildren(canvas);status('已生成文字贺卡链接及二维码')}catch{$('qr').replaceChildren();status('文字过长，二维码无法容纳；可复制链接。')}};
$('copy').onclick=async()=>{try{await navigator.clipboard.writeText($('shareUrl').value);status('已复制')}catch{$('shareUrl').select();status('请选择并手动复制链接')}};
$('export').onclick=async()=>{try{const d=collect();const res=await fetch(new URL('./',location.href));if(!res.ok)throw Error();let html=await res.text();const payload=JSON.stringify(d).replace(/</g,'\\u003c');html=html.replace('</body>','<script type="application/json" id="card-data">'+payload+'</script></body>');const base=new URL('./',location.href);html=html.replace('<head>','<head><base href="'+base.href+'">');const b=new Blob([html],{type:'text/html;charset=utf-8'});const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='christmas-personal.html';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),5000);status('已导出含图片与语音的HTML。将文件上传至网页托管服务后即可为该网址生成二维码；需要联网加载原站资源。')}catch{status('导出失败，请检查网页是否已上线。')}};
