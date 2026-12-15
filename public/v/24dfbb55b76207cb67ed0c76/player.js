'use strict';
(async function () {
  const $ = id => document.getElementById(id);
  const keyText = location.hash.slice(1);
  if (!/^[a-zA-Z0-9_-]{43}$/.test(keyText)) {
    $('fallback').hidden = false;
    return;
  }
  if (!window.crypto?.subtle) {
    $('fallback').textContent = 'Please open the complete link in Safari, Chrome or Firefox over HTTPS.';
    $('fallback').hidden = false;
    return;
  }
  const keyBytes = Uint8Array.from(atob(keyText.replace(/-/g,'+').replace(/_/g,'/')+'='), c => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw',keyBytes,'AES-GCM',false,['decrypt']);
  $('review').hidden = false;
  let active, camera = matchMedia('(max-width: 700px)').matches ? 'right' : 'both';
  const loops = new Map();
  let pos=0, frameId=0, nextTime=0, playing=false, clip, request, url;
  const screen=$('screen'), deck=$('deck'), track=$('track'), msg=$('msg');
  const setPressed=(el,state) => el.setAttribute('aria-pressed',String(state));
  function view() {
    $('cameras').hidden=active!=='a';
    screen.dataset.view=active==='a'?camera:'slow';
    document.querySelectorAll('[data-camera]').forEach(b=>setPressed(b,camera===b.dataset.camera));
  }
  document.querySelectorAll('[data-camera]').forEach(b=>b.onclick=()=>{camera=b.dataset.camera;view();});
  function status(value) {
    msg.textContent=value;
    msg.hidden=!value;
  }
  function paint(i) {
    const count=clip.delays.length;
    pos=(i+count)%count;
    clip.draw(pos);
    track.value=pos;
    $('counter').textContent='Frame '+(pos+1)+' / '+count;
  }
  function tick(now) {
    if(!playing) return;
    if(now>=nextTime) {
      paint(pos+1);
      nextTime=Math.max(now-8,nextTime)+clip.delays[pos];
    }
    frameId=requestAnimationFrame(tick);
  }
  function play(on) {
    cancelAnimationFrame(frameId);
    playing=on && !!clip;
    $('play').textContent=playing?'Pause':'Play';
    if(playing) {
      nextTime=performance.now()+clip.delays[pos];
      frameId=requestAnimationFrame(tick);
    }
  }
  const step=delta=>{play(false);paint(pos+delta);};
  $('play').onclick=()=>play(!playing);
  $('prev').onclick=()=>step(-1);
  $('next').onclick=()=>step(1);
  track.oninput=()=>{play(false);paint(Number(track.value));};
  screen.onclick=()=>{if(clip)play(!playing);};
  document.addEventListener('keydown',event=>{
    if(!clip||event.target===track||event.target.matches('button,a')) return;
    if(event.key==='ArrowLeft') step(-1);
    else if(event.key==='ArrowRight') step(1);
    else if(event.code==='Space') play(!playing);
    else return;
    event.preventDefault();
  });
  async function unlock(file,signal) {
    const result=await fetch(file,{signal,credentials:'omit',referrerPolicy:'no-referrer'});
    if(!result.ok) throw new Error('network');
    const raw=new Uint8Array(await result.arrayBuffer());
    return crypto.subtle.decrypt({name:'AES-GCM',iv:raw.subarray(0,12),additionalData:new TextEncoder().encode(file)},key,raw.subarray(12));
  }
  async function load(name,original=false) {
    play(false);
    request?.abort();
    request=new AbortController();
    const signal=request.signal;
    clip=null;
    active=name;
    screen.replaceChildren();
    screen.hidden=deck.hidden=$('save').hidden=$('retry').hidden=true;
    if(url) {URL.revokeObjectURL(url);url=null;$('save').removeAttribute('href');}
    view();
    setPressed($('slow'),name==='b');
    setPressed($('town'),name==='a');
    const originalSize=name==='a'?'25.4 MB':'3.6 MB';
    const size=original?originalSize:(name==='a'?'2.7 MB':'1.9 MB');
    $('original').textContent=original?'Back to frame controls':'Load original GIF · '+originalSize;
    $('original').onclick=()=>load(name,!original);
    status('Loading '+size+' …');
    $('retry').onclick=()=>load(name,original);
    try {
      if(original) {
        const data=await unlock(name+'1.bin',signal);
        if(signal.aborted) return;
        const img=new Image();
        url=URL.createObjectURL(new Blob([data],{type:'image/gif'}));
        img.alt=name==='a'?'East steps in both town cameras':'East steps in slow motion';
        img.src=url;
        $('save').href=url;
        $('save').download=name==='a'?'east-steps.gif':'east-steps-slow.gif';
        $('save').hidden=false;
        screen.append(img);
      } else {
        if(!('DecompressionStream' in window)) {
          status('This browser can play the original GIF. Use the link below.');
          return;
        }
        if(!loops.has(name)) {
          const canvas=document.createElement('canvas');
          canvas.setAttribute('role','img');
          canvas.setAttribute('aria-label',name==='a'?'East steps in town':'East steps in slow motion');
          const data=await unlock(name+'0.bin',signal);
          if(signal.aborted) return;
          const decoded=await decodeLoop(data,canvas);
          if(signal.aborted) return;
          loops.set(name,{...decoded,canvas});
        }
        clip=loops.get(name);
        screen.append(clip.canvas);
        deck.hidden=false;
        track.max=clip.delays.length-1;
        paint(0);
        play(!matchMedia('(prefers-reduced-motion: reduce)').matches);
      }
      screen.hidden=false;
      status('');
    } catch(error) {
      if(signal.aborted) return;
      status(error.name==='OperationError'?'Unable to unlock. Open the full link, including everything after #.':'Couldn’t load this loop. Retry when your connection improves.');
      $('retry').hidden=false;
    }
  }
  $('town').onclick=()=>load('a');
  $('slow').onclick=()=>load('b');
  await load(new URLSearchParams(location.search).get('view')==='town'?'a':'b');
})();
