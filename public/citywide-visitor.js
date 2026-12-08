(function(){
'use strict';
if(window.top!==window.self||/^\/(admin|provider|dashboard)([/.]|$)/i.test(location.pathname))return;
try{
const now=Date.now(),key='cw_visitor_session';
const previous=JSON.parse(sessionStorage.getItem(key)||'null');
if(previous&&now-previous.at<1800000){previous.at=now;sessionStorage.setItem(key,JSON.stringify(previous));return;}
const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),x=>x.toString(16).padStart(2,'0')).join('');
fetch('/api/visitor-alert',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({id}),keepalive:true}).then(r=>{if(r.ok)sessionStorage.setItem(key,JSON.stringify({id,at:now}));}).catch(()=>{});
}catch(_){}
})();
