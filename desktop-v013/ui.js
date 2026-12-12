(() => {
  const original=window.fetch.bind(window);
  window.fetch=async(input,init)=>{
    const url=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href);
    if(url.origin!==location.origin||url.pathname!=='/api/play'||!init?.body)return original(input,init);
    const video=JSON.parse(init.body);
    const external=localStorage.getItem('ab.desktop.useExternal')==='true';
    if(external&&window.ABSearchSubtitles&&video.pickCode)void window.ABSearchSubtitles(video.pickCode,video.fileName||'',0);
    const response=await original(input,{...init,body:JSON.stringify({...video,playerMode:external?'external':'internal',searching:external})});
    if(response.ok&&!external){
      const result=await response.clone().json();
      if(result.ticket)window.dispatchEvent(new CustomEvent('ab:desktop-play',{detail:result}));
    }
    return response;
  };
})();
