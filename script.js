(() => {
  'use strict';
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const $ = id => document.getElementById(id);
  const W = canvas.width, H = canvas.height, TAU = Math.PI * 2;
  const specs = [
    {id:'reactor',name:'CORE REACTOR',icon:'✳',x:220,y:150,color:'#ffae6d'},
    {id:'comms',name:'COMMS ARRAY',icon:'⌁',x:733,y:150,color:'#71d6ff'},
    {id:'life',name:'LIFE SUPPORT',icon:'❋',x:220,y:390,color:'#80e5bd'},
    {id:'nav',name:'NAVIGATION',icon:'◇',x:733,y:390,color:'#b39bff'}
  ];
  const stations = [
    {x:220,y:150,w:100,h:66}, {x:733,y:150,w:100,h:66},
    {x:220,y:390,w:100,h:66}, {x:733,y:390,w:100,h:66}
  ];
  const walls = [
    {x:420,y:100,w:120,h:14},{x:420,y:426,w:120,h:14},
    {x:391,y:191,w:14,h:56},{x:555,y:191,w:14,h:56},
    {x:391,y:294,w:14,h:56},{x:555,y:294,w:14,h:56},
    {x:462,y:202,w:15,h:136},{x:483,y:202,w:15,h:136}
  ];
  let level='calm', repairs=[], energy=8, oxygen=100, score=0, timeLeft=0, running=true, generatorUsed=false;
  let player={x:480,y:372,r:12,speed:175,face:0};
  const generator={x:480,y:397};
  const oxygenStation={x:480,y:164};
  let keys=new Set(), hazards=[], elapsed=0, last=performance.now(), toastTimeout, sparkles=[], hitCooldown=0;
  const starfield=Array.from({length:120},()=>({x:Math.random()*W,y:Math.random()*H,r:Math.random()*1.4+.25,a:Math.random()*.55+.15,p:Math.random()*TAU}));
  function makePips(){const el=$('energy-pips');el.innerHTML='';for(let i=0;i<8;i++){const p=document.createElement('i');if(i>=energy)p.className='empty';el.appendChild(p)}}
  function renderSystems(){const list=$('systems-list');list.innerHTML='';specs.forEach((s,i)=>{const row=document.createElement('div');row.className='system-row'+(repairs[i]?' done':'');row.innerHTML=`<span class="system-icon">${repairs[i]?'✓':s.icon}</span><span>${s.name}</span><span class="system-state">${repairs[i]?'ONLINE':'OFFLINE'}</span>`;list.appendChild(row)});$('system-state').textContent=`${specs.length-repairs.filter(Boolean).length} OFFLINE`}
  function updateHUD(){const count=repairs.filter(Boolean).length;$('repair-count').textContent=`${count} / 4`;$('progress-fill').style.width=`${count*25}%`;$('score').textContent=String(score).padStart(4,'0');$('energy').innerHTML=`${String(energy).padStart(2,'0')} <i>UNITS</i>`;$('oxygen-value').textContent=`${Math.ceil(oxygen)}%`;$('oxygen-fill').style.width=`${oxygen}%`;$('oxygen-fill').classList.toggle('low-oxygen',oxygen<=25);$('oxygen-note').textContent=oxygen<99?'VISIT THE OXYGEN STATION TO REFILL':'OXYGEN STATION CAN REFILL';makePips();renderSystems();$('timer').textContent=formatTime(timeLeft)}
  function formatTime(t){t=Math.max(0,Math.ceil(t));return `${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`}
  function toast(msg){const el=$('toast');el.textContent=msg;el.classList.add('show');clearTimeout(toastTimeout);toastTimeout=setTimeout(()=>el.classList.remove('show'),1550)}
  function setLevel(next){level=next;repairs=[false,false,false,false];energy=next==='calm'?8:4;oxygen=100;generatorUsed=false;score=0;running=true;elapsed=0;hitCooldown=0;timeLeft=next==='calm'?25:50;player={x:480,y:372,r:12,speed:next==='calm'?185:175,face:0};hazards=[];$('end-overlay').classList.add('hidden');$('mission-name').textContent=next==='calm'?'First Contact':'Red Alert';$('mission-desc').textContent=next==='calm'?'Learn the station and keep your oxygen topped up at the refill dock.':'Restore 4 systems in 50 seconds. Refill oxygen at the station; the auxiliary generator restores 2 energy cells once.';$('objective-text').textContent='Restore all 4 systems';$('scene-label').textContent=next==='calm'?'NOVA STATION · HABITAT RING':'NOVA STATION · EMERGENCY SECTOR';$('timer-caption').textContent='TIME TO FAILURE';$('timer').textContent=formatTime(timeLeft);$('scene-controls').innerHTML=next==='calm'?'WASD / ARROW KEYS <span>·</span> MOVE <span>·</span> E / SPACE <span>·</span> REPAIR / O₂':'MOVE <span>·</span> E / SPACE <span>·</span> REPAIR / REFILL';document.querySelectorAll('.level-tab').forEach(b=>{const active=b.dataset.level===next;b.classList.toggle('active',active);b.setAttribute('aria-selected',String(active))});if(next==='emergency'){hazards=[{x:480,y:270,angle:0,r:12,phase:0},{x:480,y:270,angle:Math.PI,r:9,phase:2.1}]}updateHUD()}
  function circleRect(cx,cy,r,rect){const px=Math.max(rect.x,Math.min(cx,rect.x+rect.w)),py=Math.max(rect.y,Math.min(cy,rect.y+rect.h));return (cx-px)**2+(cy-py)**2<r*r}
  function canMove(x,y){if(x<40||x>W-40||y<55||y>H-45)return false;for(const w of walls)if(circleRect(x,y,player.r+1,w))return false;return true}
  function move(dt){if(!running)return;let dx=(keys.has('ArrowRight')||keys.has('d')?1:0)-(keys.has('ArrowLeft')||keys.has('a')?1:0),dy=(keys.has('ArrowDown')||keys.has('s')?1:0)-(keys.has('ArrowUp')||keys.has('w')?1:0);if(dx||dy){const len=Math.hypot(dx,dy);dx/=len;dy/=len;player.face=Math.atan2(dy,dx);const nx=player.x+dx*player.speed*dt,ny=player.y+dy*player.speed*dt;if(canMove(nx,player.y))player.x=nx;if(canMove(player.x,ny))player.y=ny}}
  function repair(){if(!running)return;if(Math.hypot(oxygenStation.x-player.x,oxygenStation.y-player.y)<60&&oxygen<99.9){oxygen=100;updateHUD();toast('Oxygen restored to 100%');return}if(level==='emergency'&&!generatorUsed&&Math.hypot(generator.x-player.x,generator.y-player.y)<62){generatorUsed=true;const gained=Math.min(2,6-energy);energy+=gained;score+=50;updateHUD();toast(`Aux generator charged · +${gained} energy`);return}let near=-1,dist=Infinity;specs.forEach((s,i)=>{const d=Math.hypot(s.x-player.x,s.y-player.y);if(!repairs[i]&&d<dist){dist=d;near=i}});if(near<0||dist>67){toast('Move closer to a flashing system');return}if(energy<=0){toast('No energy cells left — restart the mission');return}repairs[near]=true;energy--;score+=level==='emergency'?250:200;const s=specs[near];for(let i=0;i<18;i++)sparkles.push({x:s.x,y:s.y,vx:(Math.random()-.5)*150,vy:(Math.random()-.5)*150,life:.7,color:s.color});updateHUD();toast(`${s.name} restored · +${level==='emergency'?250:200} pts`);if(repairs.every(Boolean))finish(true)}
  function finish(win,reason='time'){running=false;const overlay=$('end-overlay');overlay.classList.remove('hidden');$('end-symbol').textContent=win?'✦':'×';$('end-symbol').style.color=win?'#83e6c1':'#ff7182';$('end-kicker').textContent=win?'MISSION COMPLETE':reason==='oxygen'?'OXYGEN DEPLETED':'SIGNAL LOST';$('end-kicker').style.color=win?'#83e6c1':'#ff8792';$('end-title').textContent=win?'Outpost secured.':reason==='oxygen'?'Oxygen ran out.':'The station went dark.';const count=repairs.filter(Boolean).length;$('end-copy').textContent=win?`All systems are online. You scored ${score} points with ${energy} energy cell${energy===1?'':'s'} remaining. The crew is coming home.`:reason==='oxygen'?`Your oxygen reached zero. You restored ${count} of 4 systems and earned ${score} points.`:`You restored ${count} of 4 systems and earned ${score} points. Every second counts out here.`;$('play-again').textContent=win?'PLAY AGAIN ↗':'TRY AGAIN ↗'}
  function drawStarfield(t){for(const s of starfield){const a=s.a*(.7+.3*Math.sin(t*.0006+s.p));ctx.fillStyle=`rgba(174,220,255,${a})`;ctx.beginPath();ctx.arc(s.x,s.y,s.r,0,TAU);ctx.fill()}const clouds=[{x:95,y:282,r:155,c:'rgba(25,112,230,.22)'},{x:852,y:268,r:170,c:'rgba(22,188,238,.18)'},{x:488,y:70,r:125,c:'rgba(70,83,255,.16)'}];for(const n of clouds){const g=ctx.createRadialGradient(n.x,n.y,0,n.x,n.y,n.r);g.addColorStop(0,n.c);g.addColorStop(.55,'rgba(31,72,166,.08)');g.addColorStop(1,'rgba(24,55,120,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(n.x,n.y,n.r,0,TAU);ctx.fill()}}
  function drawRoom(){const floor=ctx.createLinearGradient(45,55,915,485);floor.addColorStop(0,'#0d1b35');floor.addColorStop(.48,'#101d39');floor.addColorStop(1,'#0a1730');ctx.fillStyle=floor;ctx.fillRect(45,55,870,430);const glowL=ctx.createRadialGradient(125,270,8,125,270,310);glowL.addColorStop(0,'rgba(24,115,229,.13)');glowL.addColorStop(1,'rgba(14,56,124,0)');ctx.fillStyle=glowL;ctx.fillRect(45,55,870,430);const glowR=ctx.createRadialGradient(850,260,8,850,260,270);glowR.addColorStop(0,'rgba(0,184,231,.1)');glowR.addColorStop(1,'rgba(0,64,128,0)');ctx.fillStyle=glowR;ctx.fillRect(45,55,870,430);ctx.shadowColor='#2478ae';ctx.shadowBlur=12;ctx.strokeStyle='#285078';ctx.lineWidth=2;ctx.strokeRect(45,55,870,430);ctx.shadowBlur=0;ctx.strokeStyle='rgba(72,148,205,.19)';ctx.lineWidth=1;for(let x=65;x<915;x+=25){ctx.beginPath();ctx.moveTo(x,58);ctx.lineTo(x,482);ctx.stroke()}for(let y=75;y<485;y+=25){ctx.beginPath();ctx.moveTo(48,y);ctx.lineTo(912,y);ctx.stroke()}ctx.fillStyle='rgba(58,123,190,.12)';ctx.fillRect(410,162,140,214);ctx.strokeStyle='rgba(84,161,221,.3)';ctx.strokeRect(410,162,140,214);ctx.fillStyle='#121e31';for(const w of walls){ctx.fillRect(w.x,w.y,w.w,w.h);ctx.strokeStyle='#345174';ctx.strokeRect(w.x,w.y,w.w,w.h);ctx.fillStyle='#4e729b';if(w.w>w.h){ctx.fillRect(w.x+8,w.y+3,w.w-16,2)}else{ctx.fillRect(w.x+3,w.y+7,2,w.h-14)}ctx.fillStyle='#121e31'}
    // Hull access and airlock
    ctx.strokeStyle='#4c617c';ctx.lineWidth=2;ctx.beginPath();ctx.arc(480,55,17,Math.PI,TAU);ctx.stroke();ctx.fillStyle='#15233a';ctx.fillRect(457,55,46,12);ctx.fillStyle='#6885a4';ctx.fillRect(472,60,16,2);
    // Floor markings
    ctx.strokeStyle='rgba(85,120,158,.25)';ctx.setLineDash([4,7]);ctx.beginPath();ctx.moveTo(105,270);ctx.lineTo(855,270);ctx.moveTo(480,125);ctx.lineTo(480,420);ctx.stroke();ctx.setLineDash([]);ctx.fillStyle='#40516b';ctx.font='8px DM Mono,monospace';ctx.fillText('HABITAT RING  /  DECK 04',67,75);ctx.fillText('AIRLOCK  →',444,48)}
  function drawSolarWings(t){
    for(const x of [62,814]){
      const y=168,w=84,h=205;
      ctx.fillStyle='#101d31';ctx.strokeStyle='#456080';ctx.lineWidth=2;
      ctx.beginPath();ctx.roundRect(x,y,w,h,5);ctx.fill();ctx.stroke();
      const pulse=.55+.2*Math.sin(t*.002);
      ctx.fillStyle=`rgba(67,155,207,${pulse})`;
      for(let row=0;row<4;row++)for(let col=0;col<2;col++){
        const px=x+8+col*35,py=y+9+row*47;
        ctx.fillRect(px,py,31,41);
        ctx.strokeStyle='rgba(169,221,255,.4)';ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(px+15.5,py);ctx.lineTo(px+15.5,py+41);ctx.moveTo(px,py+20.5);ctx.lineTo(px+31,py+20.5);ctx.stroke();
      }
      ctx.strokeStyle='#87d8eb';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x<480?x+w:x,y+h/2);ctx.lineTo(x<480?156:804,y+h/2);ctx.stroke();
      ctx.fillStyle='#83e6c1';ctx.shadowColor='#83e6c1';ctx.shadowBlur=8;ctx.beginPath();ctx.arc(x<480?156:804,y+h/2,3,0,TAU);ctx.fill();ctx.shadowBlur=0;
      ctx.fillStyle='#7089a8';ctx.font='7px DM Mono,monospace';ctx.textAlign='center';ctx.fillText('SOLAR ARRAY',x+w/2,y+h+13);
    }
    ctx.textAlign='left';
  }
  function drawHabitatRing(t){
    ctx.save();
    ctx.strokeStyle='rgba(80,174,207,.32)';ctx.lineWidth=6;
    ctx.beginPath();ctx.ellipse(480,270,265,145,0,0,TAU);ctx.stroke();
    ctx.strokeStyle='rgba(124,212,231,.55)';ctx.lineWidth=1.5;ctx.setLineDash([13,7]);
    ctx.beginPath();ctx.ellipse(480,270,265,145,0,0,TAU);ctx.stroke();ctx.setLineDash([]);
    ctx.strokeStyle='rgba(117,194,226,.35)';ctx.lineWidth=2;
    for(const s of specs){ctx.beginPath();ctx.moveTo(480,270);ctx.lineTo(s.x,s.y);ctx.stroke()}
    for(let i=0;i<16;i++){
      const a=i*TAU/16+t*.00012,x=480+Math.cos(a)*265,y=270+Math.sin(a)*145;
      const active=(i+Math.floor(t/500))%4===0;
      ctx.fillStyle=active?'#83e6c1':'#41617e';ctx.shadowColor=active?'#83e6c1':'transparent';ctx.shadowBlur=active?8:0;
      ctx.beginPath();ctx.arc(x,y,active?3:2,0,TAU);ctx.fill();
    }
    const pulse=.65+.35*Math.sin(t*.003);
    ctx.fillStyle='#101e34';ctx.strokeStyle=`rgba(98,228,237,${pulse})`;ctx.lineWidth=2;ctx.shadowColor='#62e4ed';ctx.shadowBlur=14;
    ctx.beginPath();for(let i=0;i<6;i++){const a=-Math.PI/2+i*TAU/6,x=480+Math.cos(a)*25,y=270+Math.sin(a)*25;i?ctx.lineTo(x,y):ctx.moveTo(x,y)}ctx.closePath();ctx.fill();ctx.stroke();
    ctx.shadowBlur=0;ctx.fillStyle='#83e6c1';ctx.beginPath();ctx.arc(480,270,5,0,TAU);ctx.fill();
    ctx.fillStyle='#9cc2d8';ctx.font='7px DM Mono,monospace';ctx.textAlign='center';ctx.fillText('STATION HUB',480,304);
    ctx.restore();
  }
  function drawStation(s,i,t){const done=repairs[i],pulse=.5+.5*Math.sin(t*.004+i);ctx.save();ctx.translate(s.x,s.y);const col=done?'#75e4bc':s.color;if(!done){ctx.globalAlpha=.08+.06*pulse;ctx.fillStyle=col;ctx.beginPath();ctx.arc(0,0,74+5*pulse,0,TAU);ctx.fill();ctx.globalAlpha=1}ctx.fillStyle=done?'#102b2b':'#172338';ctx.strokeStyle=done?'#397d69':col+'77';ctx.lineWidth=1.5;ctx.beginPath();ctx.roundRect(-50,-33,100,66,8);ctx.fill();ctx.stroke();ctx.fillStyle='#0a1322';ctx.beginPath();ctx.roundRect(-39,-21,78,42,5);ctx.fill();ctx.strokeStyle=done?'#55b998':col+'55';ctx.stroke();ctx.fillStyle=col;ctx.globalAlpha=done?1:.6+.4*pulse;ctx.font='20px sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(done?'✓':s.icon,0,0);ctx.globalAlpha=1;ctx.fillStyle=done?'#79d5b1':'#b4c3d9';ctx.font='7px DM Mono,monospace';ctx.fillText(s.name,0,50);if(!done){ctx.strokeStyle=col;ctx.globalAlpha=.5+.5*pulse;ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,0,43+2*pulse,0,TAU);ctx.stroke();ctx.globalAlpha=1}ctx.restore()}
  function drawPlayer(t){ctx.save();ctx.translate(player.x,player.y);const bob=Math.sin(t*.009)*1.2;ctx.fillStyle='rgba(0,0,0,.4)';ctx.beginPath();ctx.ellipse(0,13,14,6,0,0,TAU);ctx.fill();ctx.shadowColor='#72e5ec';ctx.shadowBlur=13;ctx.font='25px "Segoe UI Emoji", "Apple Color Emoji", sans-serif';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText('🧑‍🚀',0,bob);ctx.shadowBlur=0;ctx.strokeStyle='#d2fbff';ctx.lineWidth=1.4;ctx.beginPath();ctx.moveTo(Math.cos(player.face)*12,Math.sin(player.face)*12);ctx.lineTo(Math.cos(player.face)*18,Math.sin(player.face)*18);ctx.stroke();ctx.fillStyle='#c4f7f3';ctx.beginPath();ctx.arc(Math.cos(player.face)*18,Math.sin(player.face)*18,2,0,TAU);ctx.fill();ctx.restore()}
  function drawOxygenStation(t){const x=oxygenStation.x,y=oxygenStation.y,pulse=.65+.35*Math.sin(t*.005);ctx.save();ctx.translate(x,y);ctx.fillStyle='rgba(0,0,0,.32)';ctx.beginPath();ctx.ellipse(0,13,27,8,0,0,TAU);ctx.fill();ctx.strokeStyle='#4de5ff';ctx.fillStyle='#10263b';ctx.lineWidth=2;ctx.shadowColor='#36dfff';ctx.shadowBlur=14*pulse;ctx.beginPath();ctx.roundRect(-24,-19,48,35,7);ctx.fill();ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle='#8cf6ff';ctx.globalAlpha=.55+.4*pulse;ctx.beginPath();ctx.arc(0,-2,9,0,TAU);ctx.fill();ctx.globalAlpha=1;ctx.strokeStyle='#d2fbff';ctx.lineWidth=1.5;ctx.beginPath();ctx.arc(0,-2,14,-Math.PI*.82,Math.PI*.82);ctx.stroke();ctx.fillStyle='#a5eeff';ctx.font='7px DM Mono,monospace';ctx.textAlign='center';ctx.fillText('OXYGEN REFILL',0,29);ctx.restore()}
  function drawGenerator(t){const x=generator.x,y=generator.y,pulse=.6+.4*Math.sin(t*.006);ctx.save();ctx.translate(x,y);ctx.fillStyle='rgba(0,0,0,.35)';ctx.beginPath();ctx.ellipse(0,12,28,9,0,0,TAU);ctx.fill();ctx.fillStyle=generatorUsed?'#11252d':'#102538';ctx.strokeStyle=generatorUsed?'#426579':'#62e4ed';ctx.lineWidth=2;ctx.shadowColor='#62e4ed';ctx.shadowBlur=generatorUsed?4:12*pulse;ctx.beginPath();ctx.roundRect(-23,-18,46,34,7);ctx.fill();ctx.stroke();ctx.shadowBlur=0;ctx.fillStyle=generatorUsed?'#526c7b':'#85edf0';ctx.globalAlpha=generatorUsed?.45:.7+.3*pulse;ctx.beginPath();ctx.arc(0,-2,8,0,TAU);ctx.fill();ctx.globalAlpha=1;ctx.strokeStyle='#c9ffff';ctx.lineWidth=1;ctx.beginPath();ctx.arc(0,-2,13,-Math.PI*.85,Math.PI*.85);ctx.stroke();ctx.fillStyle=generatorUsed?'#71849b':'#bdfcff';ctx.font='7px DM Mono,monospace';ctx.textAlign='center';ctx.fillText(generatorUsed?'AUX GENERATOR · USED':'AUX ENERGY GENERATOR',0,29);ctx.restore()}
  function drawHazards(t){hazards.forEach((h,i)=>{const a=t*.0009*(i%2?-.8:1)+h.phase;const x=480+Math.cos(a)*(i?155:208),y=270+Math.sin(a)*(i?100:155);h.x=x;h.y=y;const g=ctx.createRadialGradient(x,y,2,x,y,25);g.addColorStop(0,'rgba(255,83,111,.28)');g.addColorStop(1,'rgba(255,83,111,0)');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,25,0,TAU);ctx.fill();ctx.strokeStyle='#ff6077';ctx.lineWidth=2;ctx.beginPath();ctx.arc(x,y,h.r,0,TAU);ctx.stroke();ctx.fillStyle='#ff93a0';ctx.beginPath();ctx.arc(x,y,3,0,TAU);ctx.fill();if(hitCooldown<=0&&Math.hypot(player.x-x,player.y-y)<h.r+player.r){hitCooldown=1.1;player.x=480;player.y=372;energy=Math.max(0,energy-1);score=Math.max(0,score-50);updateHUD();toast('Hazard impact · −1 energy · repositioned')}})}
  function draw(t){ctx.clearRect(0,0,W,H);drawStarfield(t);drawRoom();if(level==='calm'){drawHabitatRing(t);drawSolarWings(t)}stations.forEach((s,i)=>drawStation(s,i,t));drawOxygenStation(t);if(level==='emergency'){drawGenerator(t);if(running)drawHazards(t)}sparkles=sparkles.filter(p=>p.life>0);sparkles.forEach(p=>{p.x+=p.vx*.016;p.y+=p.vy*.016;p.life-=.016;ctx.globalAlpha=Math.max(0,p.life);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,2,2)});ctx.globalAlpha=1;drawPlayer(t);if(running){let prompt='';if(Math.hypot(oxygenStation.x-player.x,oxygenStation.y-player.y)<70&&oxygen<99.9)prompt='E  REFILL O₂';else if(level==='emergency'&&!generatorUsed&&Math.hypot(generator.x-player.x,generator.y-player.y)<70)prompt='E  CHARGE +2';else{const nearest=specs.find((s,i)=>!repairs[i]&&Math.hypot(s.x-player.x,s.y-player.y)<67);if(nearest)prompt='E  REPAIR'}if(prompt){ctx.fillStyle='#d8f8f4';ctx.font='9px DM Mono,monospace';ctx.textAlign='center';ctx.fillText(prompt,player.x,player.y-27)}}}
  function loop(now){const dt=Math.min(.04,(now-last)/1000);last=now;elapsed+=dt;hitCooldown=Math.max(0,hitCooldown-dt);if(running){move(dt);const previousOxygen=oxygen;oxygen=Math.max(0,oxygen-dt*(level==='calm'?3:2.4));timeLeft-=dt;if(oxygen<=0){updateHUD();finish(false,'oxygen')}else if(timeLeft<=0){timeLeft=0;updateHUD();finish(false)}else if(Math.floor(timeLeft)!==Math.floor(timeLeft+dt)||Math.ceil(oxygen)!==Math.ceil(previousOxygen))updateHUD()}draw(now);requestAnimationFrame(loop)}
  window.addEventListener('keydown',e=>{const k=e.key.length===1?e.key.toLowerCase():e.key;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(k))e.preventDefault();keys.add(k);if((k==='e'||k===' ')&&!e.repeat)repair()});window.addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));window.addEventListener('blur',()=>keys.clear());document.querySelectorAll('.level-tab').forEach(b=>b.addEventListener('click',()=>setLevel(b.dataset.level)));$('restart').addEventListener('click',()=>setLevel(level));$('play-again').addEventListener('click',()=>setLevel(level));canvas.addEventListener('click',e=>{const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height;if(level==='calm'){player.x=x;player.y=y}});
  setLevel('calm');requestAnimationFrame(loop);
})();
