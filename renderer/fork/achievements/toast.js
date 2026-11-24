'use strict';
try {
 const data = JSON.parse(decodeURIComponent(location.hash.slice(1)));
 const settings = data.settings || {}, body = document.body;
 if (data.sessionSummary) {
  body.classList.add(['playnite','xbox','compact'].includes(settings.toastStyle) ? settings.toastStyle : 'playnite', 'session-summary');
  if (/^#[0-9a-f]{6}$/i.test(settings.toastAccent||'')) body.style.setProperty('--accent',settings.toastAccent);
  document.documentElement.style.zoom=String(Math.max(.75,Math.min(1.5,Number(settings.toastScale||100)/100)));
  document.getElementById('label').textContent='Sessão encerrada';
  document.getElementById('name').textContent=String(data.title||'Jogo');
  document.getElementById('description').textContent=`Tempo: ${data.durationText||'0m'}  ·  Conquistas: ${data.achievementsText||'0'}  ·  Capturas: ${data.capturesText||'0'}`;
  document.getElementById('game').textContent='Resumo salvo na Central de Notificações';
  document.getElementById('rarity').textContent='';
  const sym=document.getElementById('symbol');
  if(sym) sym.innerHTML='<rect x="3" y="6" width="18" height="12" rx="4"/><path d="M8 10v4M6 12h4"/><circle cx="15.5" cy="11" r="1" fill="currentColor"/><circle cx="17.5" cy="13" r="1" fill="currentColor"/>';
  if (/^bsfile:/.test(data.icon||'')) {
   const icon=document.getElementById('icon'); icon.onload=()=>{icon.style.display='block';if(sym)sym.style.display='none';}; icon.src=data.icon;
  }
 } else if (data.generic) {
  body.classList.add(['playnite','xbox','compact'].includes(settings.toastStyle) ? settings.toastStyle : 'playnite', 'generic-notif');
  if (/^#[0-9a-f]{6}$/i.test(settings.toastAccent||'')) body.style.setProperty('--accent',settings.toastAccent);
  document.documentElement.style.zoom=String(Math.max(.75,Math.min(1.5,Number(settings.toastScale||100)/100)));
  document.getElementById('label').textContent=String(data.title||'Orbitals');
  document.getElementById('name').textContent=String(data.name||'Notificação');
  document.getElementById('description').textContent=String(data.description||'');
  document.getElementById('game').textContent='';
  document.getElementById('rarity').textContent='';
  const sym=document.getElementById('symbol');
  if(sym) sym.innerHTML='<path d="M6 16V11a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20a2 2 0 0 0 4 0"/>';
  if (/^bsfile:/.test(data.icon||'')) {
   const icon=document.getElementById('icon'); icon.onload=()=>{icon.style.display='block';if(sym)sym.style.display='none';}; icon.src=data.icon;
  }
 } else {
 const rare = data.rarity != null && data.rarity < 10, ultra = data.rarity != null && data.rarity < 5;
 body.classList.add(['playnite','xbox','compact'].includes(settings.toastStyle) ? settings.toastStyle : 'playnite');
 body.classList.toggle('complete', !!data.complete); body.classList.toggle('rare', !data.complete && rare); body.classList.toggle('ultra', !data.complete && ultra);
 body.classList.toggle('hide-game',settings.toastGameName===false); body.classList.toggle('hide-description',settings.toastDescription===false); body.classList.toggle('hide-rarity',settings.toastRarity===false);
 if (/^#[0-9a-f]{6}$/i.test(settings.toastAccent||'')) body.style.setProperty('--accent',settings.toastAccent);
 document.documentElement.style.zoom=String(Math.max(.75,Math.min(1.5,Number(settings.toastScale||100)/100)));
 document.getElementById('name').textContent=data.complete?'Todas as conquistas desbloqueadas':String(data.name||'Conquista');
 document.getElementById('description').textContent=data.complete?'Você conquistou tudo. Parabéns por essa jornada.':String(data.description||'');
 document.getElementById('game').textContent=String(data.title||'');
 document.getElementById('rarity').textContent=data.rarity==null?'':`${Number(data.rarity).toLocaleString('pt-BR')}%`;
 document.getElementById('label').textContent=data.complete?'Jogo 100% concluído':ultra?'Conquista ultrarrara desbloqueada':rare?'Conquista rara desbloqueada':'Conquista desbloqueada';
 if (/^(bsfile:|https:\/\/(?:shared\.cloudflare\.steamstatic\.com|cdn\.cloudflare\.steamstatic\.com|media\.retroachievements\.org)\/)/.test(data.icon||'')) {
  const icon=document.getElementById('icon'); icon.onload=()=>{icon.style.display='block';document.getElementById('symbol').style.display='none';}; icon.src=data.icon;
 }
 const tier=data.complete?'Capstone':ultra?'Ultra-Rare':rare?'Rare':data.rarity!=null&&data.rarity<50?'Uncommon':'Common';
 const sound=new URL('sounds/'+tier+'.wav',location.href).href;
 if(settings.toastSound) {
  const audio=new Audio(sound); audio.volume=Math.max(0,Math.min(1,Number(settings.toastVolume||0)/100));
  setTimeout(()=>audio.play().catch(error=>console.warn('[fork:achievement-toast] Audio:',error.message)),450);
 }
 }
} catch(error){console.warn('[fork:achievement-toast]',error.message);}
