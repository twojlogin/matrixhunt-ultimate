(function(){
function escapeHtml(value){return String(value==null?'':value).replace(/[&<>"']/g,function(character){
return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[character]})}
if(location.protocol==='file:'){
var launchNotice=document.createElement('div');
launchNotice.setAttribute('role','alert');
launchNotice.style.cssText='position:fixed;top:12px;left:12px;right:12px;z-index:10001;padding:12px 16px;border:2px solid #e8e8e8;background:#111;color:#fff;font: bold 14px/1.5 sans-serif;text-align:center';
launchNotice.textContent='Tryb lokalnego pliku: nawigacja i linki są zablokowane. Uruchom MatrixHunt przez serwer aplikacji, aby korzystać bezpiecznie ze wszystkich funkcji.';
document.body.appendChild(launchNotice);
document.addEventListener('click',function(event){
var link=event.target&&event.target.closest?event.target.closest('a[href]'):null;
if(!link)return;
event.preventDefault();
event.stopImmediatePropagation();
launchNotice.hidden=false;
},true);
}
// Matrix rain
var c=document.getElementById('matrix-bg'),ctx=c.getContext('2d');
function resizeCanvas(){c.width=window.innerWidth;c.height=window.innerHeight}
resizeCanvas();window.addEventListener('resize',resizeCanvas);
var cols=Math.floor(c.width/14),drops=[];for(var i=0;i<cols;i++)drops[i]=Math.random()*-100;
function drawMatrix(){if(window.mhTheme&&!window.mhTheme.isMatrix()){requestAnimationFrame(drawMatrix);return;}
ctx.fillStyle='rgba(0,0,0,0.05)';ctx.fillRect(0,0,c.width,c.height);ctx.fillStyle='#0f0';ctx.font='14px Courier New';
for(var i=0;i<drops.length;i++){var t=Math.random()*127>10?String.fromCharCode(32+Math.floor(Math.random()*94)):String.fromCharCode(0x30A0+Math.floor(Math.random()*96));
ctx.fillText(t,i*14,drops[i]*14);if(drops[i]*14>c.height&&Math.random()>0.975)drops[i]=0;drops[i]++}
requestAnimationFrame(drawMatrix)}drawMatrix();

// Tabs
var tabs=document.querySelectorAll('.tab'),panels=document.querySelectorAll('.panel');
tabs.forEach(function(t){t.addEventListener('click',function(){tabs.forEach(function(x){x.classList.remove('active')});
panels.forEach(function(x){x.classList.remove('active')});t.classList.add('active');
document.getElementById('panel-'+t.dataset.tab).classList.add('active')})});

// ==================== GAMEPAD ====================
var padNames=['A','B','X','Y','LB','RB','BACK','START','LS','RS','DPAD-U','DPAD-D','DPAD-L','DPAD-R','HOME','SHARE','PS','Touchpad'];
var padBtns=document.getElementById('pad-buttons');
padNames.forEach(function(n,i){var d=document.createElement('div');d.className='btn-pad';d.id='pb-'+i;d.textContent=n;padBtns.appendChild(d)});

var gamepadConnected=false,gamepadIndex=-1,padCal={left:{x:0,y:0},right:{x:0,y:0}},lastPadId=null;
function getPad(){var gps=navigator.getGamepads?navigator.getGamepads():[];for(var i=0;i<gps.length;i++){if(gps[i])return gps[i]}return null}
function padStatus(m){var el=document.getElementById('pad-status');if(el)el.textContent=m}
function updateSticks(gp){gp=gp||getPad();if(!gp)return;
var lx=gp.axes[0]||0,ly=gp.axes[1]||0,rx=gp.axes[2]||0,ry=gp.axes[3]||0;
document.getElementById('lx-val').textContent=lx.toFixed(3);
document.getElementById('ly-val').textContent=ly.toFixed(3);
document.getElementById('rx-val').textContent=rx.toFixed(3);
document.getElementById('ry-val').textContent=ry.toFixed(3);
document.getElementById('lstick-dot').style.left=(75+lx*60)+'px';
document.getElementById('lstick-dot').style.top=(75+ly*60)+'px';
document.getElementById('rstick-dot').style.left=(75+rx*60)+'px';
document.getElementById('rstick-dot').style.top=(75+ry*60)+'px';
var l2=gp.buttons[6]?(gp.buttons[6].value||0):0;
var r2=gp.buttons[7]?(gp.buttons[7].value||0):0;
document.getElementById('l2-val').textContent=(l2*100).toFixed(0)+'%';
document.getElementById('r2-val').textContent=(r2*100).toFixed(0)+'%';
document.getElementById('l2-fill').style.width=(l2*100)+'%';
document.getElementById('r2-fill').style.width=(r2*100)+'%';
gp.buttons.forEach(function(b,i){if(i<padNames.length){var el=document.getElementById('pb-'+i);if(el){if(b.pressed||b.value>0.5)el.classList.add('lit');else el.classList.remove('lit')}}})}

window.addEventListener('gamepadconnected',function(e){gamepadConnected=true;gamepadIndex=e.gamepad.index;lastPadId=e.gamepad.id;padStatus('GAMEPAD connected: '+e.gamepad.id)});
window.addEventListener('gamepaddisconnected',function(){gamepadConnected=false;gamepadIndex=-1;lastPadId=null;padStatus('No gamepad detected — naciśnij dowolny przycisk na padzie. (Linux: sudo usermod -aG input $USER, potem wyloguj/zaloguj)')});

document.getElementById('vibrate-btn').addEventListener('click',function(){var gp=getPad();if(gp&&gp.vibrate){var v=gp.vibrate(1.0,1.0,500);
document.getElementById('vibrate-status').textContent='Vibrating...';setTimeout(function(){document.getElementById('vibrate-status').textContent='Done'},600)}
else{document.getElementById('vibrate-status').textContent='No vibration support'}});

function detectDrift(){var gp=getPad();if(!gp)return 'NO DATA';
var lx=gp.axes[0]||0,ly=gp.axes[1]||0,rx=gp.axes[2]||0,ry=gp.axes[3]||0;
var d=Math.sqrt(lx*lx+ly*ly+rx*rx+ry*ry);
if(d>0.02)return 'DRIFT DETECTED ('+d.toFixed(4)+')';return 'CENTERED'}

document.getElementById('cal-save').addEventListener('click',function(){var gp=getPad();
var cal={left:{x:gp?(gp.axes[0]||0):0,y:gp?(gp.axes[1]||0):0},right:{x:gp?(gp.axes[2]||0):0,y:gp?(gp.axes[3]||0):0},timestamp:Date.now()};
localStorage.setItem('mh_pad_calibrate',JSON.stringify(cal));alert('Calibration saved')});
document.getElementById('cal-load').addEventListener('click',function(){var d=localStorage.getItem('mh_pad_calibrate');
if(d){try{padCal=JSON.parse(d);alert('Calibration loaded from '+new Date(padCal.timestamp).toLocaleString())}catch(e){alert('Invalid data')}}
else{alert('No calibration data found')}});
document.getElementById('cal-reset').addEventListener('click',function(){localStorage.removeItem('mh_pad_calibrate');padCal={left:{x:0,y:0},right:{x:0,y:0}};alert('Calibration reset')});
document.getElementById('cal-view').addEventListener('click',function(){var el=document.getElementById('cal-data');
var d=localStorage.getItem('mh_pad_calibrate');el.textContent=d?JSON.stringify(JSON.parse(d),null,2):'No data';el.style.display=el.style.display==='none'?'block':'none'});
setInterval(function(){document.getElementById('drift-status').textContent='DRIFT: '+detectDrift()},200);

// ==================== MICROPHONE ====================
var micStream=null,micCtx=null,micSource=null,micAnalyser=null,micDest=null,echoMode=false,peakVal=-Infinity;
function enumerateMics(){navigator.mediaDevices.getUserMedia({audio:true}).then(function(s){s.getTracks().forEach(function(t){t.stop()});
return navigator.mediaDevices.enumerateDevices()}).then(function(devs){var sel=document.getElementById('mic-select');sel.innerHTML='';
devs.forEach(function(d,i){if(d.kind==='audioinput'){var o=document.createElement('option');o.value=d.deviceId;o.textContent=d.label||('Mic '+(i+1));sel.appendChild(o)}})}).catch(function(){})}
enumerateMics();document.getElementById('mic-refresh').addEventListener('click',enumerateMics);

document.getElementById('mic-start').addEventListener('click',function(){
var devId=document.getElementById('mic-select').value;
navigator.mediaDevices.getUserMedia({audio:{deviceId:devId?{exact:devId}:undefined,echoCancellation:false}}).then(function(s){
micStream=s;micCtx=new(window.AudioContext||window.webkitAudioContext)();
micSource=micCtx.createMediaStreamSource(s);micAnalyser=micCtx.createAnalyser();micAnalyser.fftSize=2048;
micDest=micCtx.createMediaStreamDestination();
if(echoMode){micSource.connect(micAnalyser);micSource.connect(micDest);var o=new Audio();o.srcObject=micDest.stream;o.play()}
else{micSource.connect(micAnalyser)}
document.getElementById('mic-start').disabled=true;document.getElementById('mic-stop').disabled=false;
requestAnimationFrame(drawWaveform)}).catch(function(e){alert('Mic error: '+e.message)})});

document.getElementById('mic-stop').addEventListener('click',function(){if(micStream)micStream.getTracks().forEach(function(t){t.stop()});
if(micCtx)micCtx.close();micStream=null;micCtx=null;document.getElementById('mic-start').disabled=false;
document.getElementById('mic-stop').disabled=true;document.getElementById('echo-indicator').classList.remove('on')});

document.getElementById('mic-echo').addEventListener('click',function(){echoMode=!echoMode;document.getElementById('echo-indicator').classList.toggle('on',echoMode);
if(micStream){document.getElementById('mic-stop').click();setTimeout(function(){document.getElementById('mic-start').click()},100)}});

document.getElementById('peak-reset').addEventListener('click',function(){peakVal=-Infinity;document.getElementById('peak-level').textContent='-∞ dB';document.getElementById('peak-hold').textContent='-∞ dB'});

var waveCtx=document.getElementById('waveform-canvas').getContext('2d');
function drawWaveform(){if(!micAnalyser)return;requestAnimationFrame(drawWaveform);
var buf=new Uint8Array(micAnalyser.frequencyBinCount);micAnalyser.getByteTimeDomainData(buf);
var rms=0,peak=0;for(var i=0;i<buf.length;i++){var v=(buf[i]-128)/128;rms+=v*v;if(Math.abs(v)>peak)peak=Math.abs(v)}
rms=Math.sqrt(rms/buf.length);var db=rms>0?20*Math.log10(rms):-Infinity;var pdb=peak>0?20*Math.log10(peak):-Infinity;
document.getElementById('db-display').textContent=db>-100?db.toFixed(1)+' dB':'-∞ dB';
document.getElementById('vu-fill').style.width=db>-100?Math.min(100,db+100)+'%':'0%';
if(pdb>peakVal){peakVal=pdb;document.getElementById('peak-level').textContent=pdb>-100?pdb.toFixed(1)+' dB':'-∞ dB';
document.getElementById('peak-hold').textContent=pdb>-100?pdb.toFixed(1)+' dB':'-∞ dB'}
var cv=document.getElementById('waveform-canvas');var cx=cv.getContext('2d');
cx.fillStyle='#000';cx.fillRect(0,0,cv.width,cv.height);
cx.strokeStyle='#0f0';cx.lineWidth=1;cx.beginPath();
var sw=cv.width/buf.length;for(var i=0;i<buf.length;i++){var x=i*sw;var y=buf[i]/256*cv.height;
if(i===0)cx.moveTo(x,y);else cx.lineTo(x,y)}cx.stroke()} 

// ==================== AUDIO ====================
var audioCtx=null,oscNode=null,oscGain=null;
document.getElementById('freq-slider').addEventListener('input',function(){document.getElementById('freq-display').textContent=this.value+' Hz';
if(oscNode){oscNode.frequency.setValueAtTime(parseInt(this.value),audioCtx.currentTime)}});

document.getElementById('osc-start').addEventListener('click',function(){
if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();
oscNode=audioCtx.createOscillator();oscGain=audioCtx.createGain();oscGain.gain.value=0.3;
oscNode.frequency.value=parseInt(document.getElementById('freq-slider').value);
oscNode.type='sine';oscNode.connect(oscGain);oscGain.connect(audioCtx.destination);oscNode.start();
document.getElementById('osc-start').disabled=true});
document.getElementById('osc-stop').addEventListener('click',function(){if(oscNode){oscNode.stop();oscNode.disconnect();oscNode=null;document.getElementById('osc-start').disabled=false}});

function setChannel(mode){if(!oscGain)return;oscGain.disconnect();
if(mode==='left'){var lc=audioCtx.createChannelSplitter(2);var lm=audioCtx.createGain();lc.connect(lm,0);oscNode.connect(lc);lm.connect(audioCtx.destination)}
else if(mode==='right'){var rc=audioCtx.createChannelSplitter(2);var rm=audioCtx.createGain();rc.connect(rm,1);oscNode.connect(rc);rm.connect(audioCtx.destination)}
else{oscNode.connect(oscGain);oscGain.connect(audioCtx.destination)}}
document.getElementById('ch-both').addEventListener('click',function(){setChannel('both')});
document.getElementById('ch-left').addEventListener('click',function(){setChannel('left')});
document.getElementById('ch-right').addEventListener('click',function(){setChannel('right')});

document.getElementById('bass-pulse').addEventListener('click',function(){if(!audioCtx)audioCtx=new(window.AudioContext||window.webkitAudioContext)();
var o=audioCtx.createOscillator();var g=audioCtx.createGain();o.type='sine';o.frequency.value=40;
g.gain.setValueAtTime(0.5,audioCtx.currentTime);g.gain.exponentialRampToValueAtTime(0.01,audioCtx.currentTime+0.8);
o.connect(g);g.connect(audioCtx.destination);o.start();o.stop(audioCtx.currentTime+0.8);
document.getElementById('bass-freq').textContent='40 Hz PULSING';
setTimeout(function(){document.getElementById('bass-freq').textContent='OFF'},800)});

// ==================== KEYBOARD ====================
var kbRows=[['`','1','2','3','4','5','6','7','8','9','0','-','=','Bksp'],
['Tab','Q','W','E','R','T','Y','U','I','O','P','[',']','\\'],
['Caps','A','S','D','F','G','H','J','K','L',';',"'",'Enter'],
['LShift','Z','X','C','V','B','N','M',',','.','/','RShift'],
['LCtrl','Win','Alt','Space','Alt','Fn','Menu','RCtrl']];
var pressedKeys={},rolloverMax=0;
var kbLayout=document.getElementById('keyboard-layout');
kbRows.forEach(function(row){var rowDiv=document.createElement('div');rowDiv.style.display='flex';rowDiv.style.gap='3px';
row.forEach(function(k){var d=document.createElement('div');d.className='key-box';
if(k==='Space')d.classList.add('space');else if(k.length>3)d.classList.add('wide');
d.textContent=k.length>3?k.substring(0,3):k;d.dataset.key=k;rowDiv.appendChild(d)});kbLayout.appendChild(rowDiv)});

var keyMap={Backquote:'`',Digit1:'1',Digit2:'2',Digit3:'3',Digit4:'4',Digit5:'5',Digit6:'6',Digit7:'7',Digit8:'8',Digit9:'9',Digit0:'0',Minus:'-',Equal:'=',
KeyQ:'Q',KeyW:'W',KeyE:'E',KeyR:'R',KeyT:'T',KeyY:'Y',KeyU:'U',KeyI:'I',KeyO:'O',KeyP:'P',BracketLeft:'[',BracketRight:']',Backslash:'\\',
KeyA:'A',KeyS:'S',KeyD:'D',KeyF:'F',KeyG:'G',KeyH:'H',KeyJ:'J',KeyK:'K',KeyL:'L',Semicolon:";",Quote:"'",
KeyZ:'Z',KeyX:'X',KeyC:'C',KeyV:'V',KeyB:'B',KeyN:'N',KeyM:'M',Comma:',',Period:'.',Slash:'/',
Space:'Space',Tab:'Tab',CapsLock:'Caps',ShiftLeft:'LShift',ShiftRight:'RShift',ControlLeft:'LCtrl',ControlRight:'RCtrl',
AltLeft:'Alt',AltRight:'Alt',MetaLeft:'Win',MetaRight:'Fn',ContextMenu:'Menu',Backspace:'Bksp',Enter:'Enter'};

function highlightKey(code,down){var name=keyMap[code];if(!name)return;
var els=kbLayout.querySelectorAll('.key-box');els.forEach(function(el){if(el.dataset.key===name){if(down)el.classList.add('pressed');else el.classList.remove('pressed')}})}

document.addEventListener('keydown',function(e){if(pressedKeys[e.code])return;pressedKeys[e.code]=true;
highlightKey(e.code,true);var count=Object.keys(pressedKeys).length;if(count>rolloverMax)rolloverMax=count;
document.getElementById('kb-rollover').textContent=count;
document.getElementById('kb-max-rollover').textContent=rolloverMax;
document.getElementById('kb-last-key').textContent=e.key;
document.getElementById('kb-last-code').textContent=e.code;
document.getElementById('kb-last-keycode').textContent=e.keyCode;
document.getElementById('kb-active-keys').textContent=Object.keys(pressedKeys).map(function(c){return keyMap[c]||c}).join(', ');e.preventDefault()});
document.addEventListener('keyup',function(e){delete pressedKeys[e.code];highlightKey(e.code,false);
document.getElementById('kb-rollover').textContent=Object.keys(pressedKeys).length;
document.getElementById('kb-active-keys').textContent=Object.keys(pressedKeys).map(function(c){return keyMap[c]||c}).join(', ')||'-'});

// ==================== MOUSE ====================
var mouseData={x:0,y:0,scrollUp:0,scrollDown:0,clickLeft:0,clickMiddle:0,clickRight:0,times:[]};
document.getElementById('mouse-test-area').addEventListener('mousemove',function(e){mouseData.x=e.clientX;mouseData.y=e.clientY;
document.getElementById('mouse-x').textContent=e.clientX;document.getElementById('mouse-y').textContent=e.clientY;
var now=performance.now();mouseData.times.push(now);if(mouseData.times.length>100)mouseData.times.shift();
if(mouseData.times.length>2){var first=mouseData.times[0],last=mouseData.times[mouseData.times.length-1];
var rate=1000*(mouseData.times.length-1)/(last-first);document.getElementById('poll-rate').textContent=Math.round(rate)+' Hz'}});
document.getElementById('mouse-test-area').addEventListener('wheel',function(e){e.preventDefault();
if(e.deltaY<0){mouseData.scrollUp++;document.getElementById('scroll-up').textContent=mouseData.scrollUp}
else{mouseData.scrollDown++;document.getElementById('scroll-down').textContent=mouseData.scrollDown}});
document.getElementById('mouse-test-area').addEventListener('mousedown',function(e){
if(e.button===0){mouseData.clickLeft++;document.getElementById('click-left').textContent=mouseData.clickLeft}
else if(e.button===1){mouseData.clickMiddle++;document.getElementById('click-middle').textContent=mouseData.clickMiddle}
else if(e.button===2){mouseData.clickRight++;document.getElementById('click-right').textContent=mouseData.clickRight}});
document.getElementById('mouse-reset').addEventListener('click',function(){mouseData={x:0,y:0,scrollUp:0,scrollDown:0,clickLeft:0,clickMiddle:0,clickRight:0,times:[]};
['scroll-up','scroll-down','click-left','click-middle','click-right','mouse-x','mouse-y'].forEach(function(id){document.getElementById(id).textContent='0'});
document.getElementById('poll-rate').textContent='-'});
document.addEventListener('contextmenu',function(e){if(e.target.closest('.scroll-area'))e.preventDefault()});

// ==================== DISPLAY ====================
var pixelColors=['#f00','#0f0','#00f','#fff','#000'],pixelIdx=0,pixelActive=false;
document.getElementById('pixel-start').addEventListener('click',function(){pixelIdx=0;pixelActive=true;
var el=document.getElementById('dead-pixel-overlay');
if(!el){el=document.createElement('div');el.className='pixel-test';el.id='dead-pixel-overlay';document.body.appendChild(el)}
el.style.display='flex';el.style.background=pixelColors[pixelIdx];
el.innerHTML='<div class="dead-pixel-msg">COLOR: '+pixelIdx+' / 5<br>CLICK TO ADVANCE<br>Click again to EXIT on black</div>';
document.getElementById('pixel-start').style.display='none';document.getElementById('pixel-stop').style.display='inline-block'});
document.addEventListener('click',function(e){var el=document.getElementById('dead-pixel-overlay');
if(el&&el.style.display==='flex'){pixelIdx++;if(pixelIdx>=pixelColors.length){el.style.display='none';pixelActive=false;
document.getElementById('pixel-start').style.display='inline-block';document.getElementById('pixel-stop').style.display='none';return}
el.style.background=pixelColors[pixelIdx];el.innerHTML='<div class="dead-pixel-msg">COLOR: '+pixelIdx+' / 5<br>CLICK TO ADVANCE</div>'}});
document.getElementById('pixel-stop').addEventListener('click',function(){var el=document.getElementById('dead-pixel-overlay');
if(el){el.style.display='none';pixelActive=false;document.getElementById('pixel-start').style.display='inline-block';document.getElementById('pixel-stop').style.display='none'}});

var rrAnimId=null,rrStart=0,rrCount=0;
function rrFrame(){rrCount++;var now=performance.now();if(now-rrStart>=1000){
document.getElementById('rr-result').textContent=rrCount+' Hz';
document.getElementById('rr-frames').textContent='('+(rrCount*1000/rrCount).toFixed(2)+'ms per frame)';
rrCount=0;rrStart=now}rrAnimId=requestAnimationFrame(rrFrame)}
document.getElementById('rr-start').addEventListener('click',function(){rrCount=0;rrStart=performance.now();
rrAnimId=requestAnimationFrame(rrFrame);this.disabled=true;document.getElementById('rr-stop').disabled=false});
document.getElementById('rr-stop').addEventListener('click',function(){if(rrAnimId)cancelAnimationFrame(rrAnimId);rrAnimId=null;
document.getElementById('rr-start').disabled=false;this.disabled=true});

(function(){var di=document.getElementById('display-info');var info=[
['Resolution',screen.width+' x '+screen.height],
['Available',screen.availWidth+' x '+screen.availHeight],
['Color Depth',screen.colorDepth+'-bit'],
['Pixel Ratio',window.devicePixelRatio],
['Orientation',screen.orientation?screen.orientation.type:'N/A'],
['Fullscreen',document.fullscreenEnabled?'Supported':'Not supported']
];info.forEach(function(r){di.innerHTML+='<div class="info-row"><span class="label">'+escapeHtml(r[0])+'</span><span class="val">'+escapeHtml(r[1])+'</span></div>'})})();

// ==================== SYSTEM ====================
(function(){var si=document.getElementById('system-info');
var ua=navigator.userAgent;var info=[];
info.push(['User Agent',ua]);
info.push(['Browser',navigator.userAgent]);
info.push(['Platform',navigator.platform]);
info.push(['Language',navigator.language]);
info.push(['Cookies Enabled',navigator.cookieEnabled?'Yes':'No']);
info.push(['Online',navigator.onLine?'Yes':'No']);
info.push(['CPU Cores',navigator.hardwareConcurrency||'N/A']);
info.push(['Device Memory',navigator.deviceMemory?navigator.deviceMemory+' GB':'N/A (Chrome only)']);
info.push(['Max Touch Points',navigator.maxTouchPoints]);
info.push(['Do Not Track',navigator.doNotTrack==='1'?'Yes':'No (or not supported)']);
info.push(['Pointer Events',window.PointerEvent?'Supported':'Not supported']);
info.push(['Gamepad API',navigator.getGamepads?'Supported':'Not supported']);
var mem=performance.memory;
if(mem){info.push(['Heap Size',Math.round(mem.jsHeapSizeLimit/1048576)+' MB']);info.push(['Used',Math.round(mem.usedJSHeapSize/1048576)+' MB']);}
info.push(['localStorage',function(){try{localStorage.setItem('_t','1');localStorage.removeItem('_t');return 'Available'}catch(e){return 'Blocked'}}()]); 
info.push(['sessionStorage',function(){try{sessionStorage.setItem('_t','1');sessionStorage.removeItem('_t');return 'Available'}catch(e){return 'Blocked'}}()]);
info.push(['WebGL',function(){try{var c=document.createElement('canvas');var gl=c.getContext('webgl')||c.getContext('experimental-webgl');
if(!gl)return 'Not supported';return gl.getParameter(gl.RENDERER)}catch(e){return 'Not supported'}}()]);
if(navigator.getBattery){navigator.getBattery().then(function(b){
info.push(['Battery',Math.round(b.level*100)+'% ('+(b.charging?'Charging':'Discharging')+')'])}).catch(function(){})}
info.push(['Service Worker','serviceWorker' in navigator?'Supported':'Not supported']);
info.push(['WebSocket',typeof WebSocket!=='undefined'?'Supported':'Not supported']);
info.push(['Web Worker',typeof Worker!=='undefined'?'Supported':'Not supported']);
info.push(['IndexedDB',window.indexedDB?'Supported':'Not supported']);
info.push(['Fetch API',typeof fetch!=='undefined'?'Supported':'Not supported']);
info.push(['MediaDevices',navigator.mediaDevices?'Supported':'Not supported']);
info.push(['WebRTC',window.RTCPeerConnection?'Supported':'Not supported']);
info.push(['Web Audio',window.AudioContext||window.webkitAudioContext?'Supported':'Not supported']);
info.push(['CSS Grid',CSS.supports('display','grid')?'Supported':'Not supported']);
info.push(['Flexbox',CSS.supports('display','flex')?'Supported':'Not supported']);
info.forEach(function(r){si.innerHTML+='<div class="info-row"><span class="label">'+escapeHtml(r[0])+'</span><span class="val">'+escapeHtml(r[1])+'</span></div>'})})();

// ==================== DRIVERS ====================
(function(){var dc=document.getElementById('driver-cards');
var drivers=[
{name:'Xbox One Controller',platform:'Windows / Xbox',desc:'Official Xbox One controllers work natively on Windows 10/11 via USB or Bluetooth. No additional drivers needed. Xbox Accessories app available for firmware updates.',link:'https://support.xbox.com/en-US/help/hardware-network/controller/xbox-wireless-controller-on-windows'},
{name:'Xbox 360 Controller',platform:'Windows',desc:'Xbox 360 controllers require Microsoft Xbox 360 Controller driver, included in Windows 7+. For older systems, download from Microsoft. Wired via USB, wireless via Xbox 360 Wireless Adapter.',link:'https://support.microsoft.com/en-us/windows/connect-an-xbox-wireless-controller-to-your-pc-0a24d48e-3b69-0e33-4560-057e6b3d0f6a'},
{name:'DS4Windows',platform:'Windows',desc:'Third-party open-source tool that makes DualShock 4 (PS4) and DualSense (PS5) controllers appear as Xbox 360 controllers. Supports custom profiles, lightbar, touchpad, gyroscope, and macros.',link:'https://ds4-windows.com'},
{name:'DSX (PS5 DualSense)',platform:'Windows',desc:'Purpose-built tool for PlayStation 5 DualSense controller support on PC. Features adaptive triggers, haptic feedback, motion controls, and LED customization. Free and premium editions available.',link:'https://www.psxhax.com/threads/dsx-ultimate-ps5-dualsense-xbox-switch-pro-controller-support.12345/'},
{name:'Switch Pro on Steam',platform:'Windows / macOS / Linux',desc:'Nintendo Switch Pro Controller supported natively by Steam Input. Enable in Steam > Settings > Controller. Supports gyro aiming, NFC (amiibo), and HD Rumble via Steam Input API.',link:'https://partner.steamgames.com/doc/features/steam_controller'},
{name:'Generic HID Gamepad',platform:'Universal',desc:'Most generic USB gamepads use HID (Human Interface Device) standard. OS provides basic support. For full button mapping, tools like Steam Input, AntiMicroX, or JoyToKey can remap buttons to keyboard/mouse inputs.',link:'https://github.com/AntiMicroX/antimicrox'},
{name:'Linux xpadneo (Xbox One/Series BT)',platform:'Linux',desc:'xpadneo to zaawansowany sterownik DKMS dla kontrolerów Xbox One/Series po Bluetooth. Dla wielu innych padów działa standardowy xpad/hid-generic; do testu użyj jstest-gui/evtest.',link:'https://github.com/atar-axis/xpadneo'},
{name:'macOS MFi / Steam',platform:'macOS',desc:'MFi controllers (Made for iPhone/iPad/iPod) work on macOS Monterey+. PS4/PS5 and Xbox controllers pair via Bluetooth. Steam provides additional controller configuration on macOS.',link:'https://support.apple.com/en-us/102379'}
];
drivers.forEach(function(d){dc.innerHTML+='<div class="driver-card"><div><span class="tag">'+escapeHtml(d.platform)+'</span></div><h4>'+escapeHtml(d.name)+'</h4><p>'+escapeHtml(d.desc)+'</p><a href="'+escapeHtml(d.link)+'" target="_blank" rel="noopener">View Details →</a></div>'})})();

// Gamepad polling — świadomie bez czekania na event: przeglądarka pokazuje
// pad dopiero po naciśnięciu przycisku, więc pokazujemy stan i wykrywamy sami.
setInterval(function(){var gp=getPad();if(gp){if(gp.id!==lastPadId){lastPadId=gp.id;padStatus('GAMEPAD: '+gp.id)}gamepadConnected=true;updateSticks(gp)}else if(gamepadConnected||lastPadId){gamepadConnected=false;lastPadId=null;padStatus('No gamepad detected — naciśnij dowolny przycisk na padzie. (Linux: sudo usermod -aG input $USER, potem wyloguj/zaloguj)')}},50);
})();
