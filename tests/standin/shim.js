(function(){
  const f=window.fetch;window.fetch=function(u,o){const s=String(u&&u.url||u);const i=s.indexOf('/rest/v1/');if(i>0)return f.call(window,'/__db/'+s.slice(i+9),o);return f.apply(window,arguments)};
  /* the click check listens from outside, from before the page's first line */
  try{if(parent!==window&&parent.DARAK_ARM)parent.DARAK_ARM(window)}catch(e){}
  /* the room, between two tabs of this browser */
  window.WebSocket=function(url){const w=this;w.readyState=0;let ch=null;w.send=function(m){const d=JSON.parse(m);if(d.event==='phx_join'){ch=new BroadcastChannel(d.topic);ch.onmessage=e=>w.onmessage&&w.onmessage({data:e.data});setTimeout(()=>w.onmessage({data:JSON.stringify({topic:d.topic,event:'phx_reply',payload:{status:'ok'}})}),30);return;}if(d.event==='broadcast'&&ch)ch.postMessage(JSON.stringify({topic:d.topic,event:'broadcast',payload:d.payload}));};w.close=function(){w.readyState=3;ch&&ch.close();w.onclose&&w.onclose();};setTimeout(()=>{w.readyState=1;w.onopen&&w.onopen();},30);};
  window.WebSocket.OPEN=1;
  /* a camera that is a moving square, and a microphone that is a tone */
  const md=navigator.mediaDevices; if(!md)return;
  const guest=/join/.test(location.pathname); let ac=null;
  md.getUserMedia=async function(c){const st=new MediaStream(); if(c.video){const back=JSON.stringify(c.video).indexOf('environment')>0,cv=document.createElement('canvas');cv.width=back?540:960;cv.height=back?960:540;const x=cv.getContext('2d');let i=0;setInterval(()=>{i++;x.fillStyle=back?'#1f5f3f':guest?'#254a86':'#7a4a1c';x.fillRect(0,0,cv.width,cv.height);x.fillStyle='#fff';x.fillRect(40+(i*6)%(cv.width-120),60,60,60);x.font='60px sans-serif';x.fillText((guest?'CLIENT ':'TEAM ')+(back?'back ':'front ')+i,40,300);},50);st.addTrack(cv.captureStream(20).getVideoTracks()[0]);}
    if(c.audio){ac=ac||new AudioContext();const o=ac.createOscillator(),g=ac.createGain(),d=ac.createMediaStreamDestination();o.frequency.value=guest?660:330;g.gain.value=.1;o.connect(g).connect(d);o.start();st.addTrack(d.stream.getAudioTracks()[0]);} return st;};
  md.enumerateDevices=async()=>[{kind:'videoinput',deviceId:'a'},{kind:'videoinput',deviceId:'b'},{kind:'audioinput',deviceId:'c'}];
})();
