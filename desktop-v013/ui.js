(() => {
  const send=message=>window.chrome?.webview?.postMessage(message);
  const original=window.fetch.bind(window);
  window.fetch=async(input,init)=>{
    const url=new URL(typeof input==='string'||input instanceof URL?input:input.url,location.href);
    if(url.origin!==location.origin||url.pathname!=='/api/play'||!init?.body)return original(input,init);
    const video=JSON.parse(init.body);
    if(window.ABSearchSubtitles&&video.pickCode)void window.ABSearchSubtitles(video.pickCode,video.fileName||'',0);
    const response=await original(input,{...init,body:JSON.stringify({...video,playerMode:'internal'})});
    if(response.ok){const result=await response.clone().json();if(result.request)send('play:'+result.request);}
    return response;
  };
  window.addEventListener('DOMContentLoaded',()=>{
    const panel=document.createElement('div');
    const make=(label,action)=>{
      const b=document.createElement('button');b.textContent=label;b.style.cssText='background:#352433;color:#fff;border:1px solid #78546b;border-radius:8px;padding:8px 12px;cursor:pointer';b.onclick=action;return b;
    };
    const settings=document.createElement('dialog');
    settings.style.cssText='margin:auto;background:#271c26;color:#fff;border-radius:16px;border:1px solid #67475a;padding:24px;width:min(420px,90vw)';
    const heading=document.createElement('h2');heading.textContent='桌面播放设置';heading.style.cssText='font-size:20px;margin-bottom:16px';
    const row=document.createElement('div');row.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
    row.append(make('全屏模式',()=>{send('window:full');settings.close();}),make('窗口模式',()=>{send('window:normal');settings.close();}),make('选择 mpv 解码库',()=>send('mpv:select')),make('关闭',()=>settings.close()));
    settings.append(heading,row);
    panel.append(make('播放设置',()=>settings.showModal()),make('退出',()=>{if(confirm('关闭 AB Media？'))send('exit');}));
    function attach(){
      if(!settings.isConnected)document.body.append(settings);
      const mount=[...document.querySelectorAll('aside button')].find(b=>b.textContent.trim()==='挂载目录');
      const target=mount?.parentElement;
      if(target&&target.getBoundingClientRect().width>0){
        if(panel.parentElement!==target){panel.style.cssText='display:flex;gap:8px;flex-wrap:wrap';target.append(panel);}
      }else if(!panel.isConnected||panel.parentElement!==document.body){
        panel.style.cssText='position:fixed;left:12px;bottom:14px;z-index:9999;display:flex;gap:8px;flex-wrap:wrap';
        document.body.append(panel);
      }
    }
    attach();new MutationObserver(attach).observe(document.documentElement,{childList:true,subtree:true});
  });
})();
