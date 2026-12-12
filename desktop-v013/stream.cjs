// The proxy only accepts tickets created from resolved 115 playback addresses.
const playbackStreams = (() => {
  const sessions=new Map();
  function register(sources,p){
    const ticket=crypto.randomBytes(18).toString('hex');
    const session={urls:new Map(),reverse:new Map(),updated:Date.now(),request:null};
    for(const [key,item] of sessions)if(Date.now()-item.updated>6*3600000||sessions.size>=8)close(key);
    sessions.set(ticket,session);
    function add(raw){
      const url=new URL(raw);
      if(!['http:','https:'].includes(url.protocol)||url.username||url.password)throw Error('不支持该视频地址');
      if(session.reverse.has(url.href))return session.reverse.get(url.href);
      if(session.urls.size>=16000)throw Error('播放列表过长');
      const id=crypto.randomBytes(12).toString('hex');
      session.urls.set(id,url);session.reverse.set(url.href,id);
      return id;
    }
    session.add=add;
    const ext=String(p.fileName||'').split('.').pop().toLowerCase();
    const mapped=[];
    for(const source of sources){
      try{
        const u=new URL(source.Url);
        const hls=/\.m3u8(?:$|[?#])/i.test(u.href);
        const pathExt=u.pathname.split('.').pop().toLowerCase();
        const extension=hls?'m3u8':source.Label==='原画'&&/^[a-z0-9]{2,5}$/.test(ext)?ext:['mp4','mkv','avi','mov','webm','ts','m2ts','flv','rmvb','wmv','m4v'].includes(pathExt)?pathExt:'mp4';
        mapped.push({name:source.Label,url:origin+'/stream/'+ticket+'/'+add(u.href)+'/'+(hls?'index.m3u8':'video.'+extension),type:hls?'hls':'auto',extension,quality:mapped.length,displayQuality:source.Label});
      }catch{}
    }
    if(!mapped.length){close(ticket);throw Error('115 未返回可识别的 HTTP(S) 原画地址');}
    return {ticket,sources:mapped};
  }
  function close(ticket,preserve=false){
    const s=sessions.get(ticket);
    if(s?.request&&!preserve)fs.rmSync(path.join(root,s.request),{force:true});
    sessions.delete(ticket);
  }
  function findSource(address){
    const m=/\/stream\/([a-f0-9]{36})\/([a-f0-9]{24})\//.exec(address);
    return m?{session:sessions.get(m[1]),id:m[2]}:{};
  }
  async function upstream(source,method,headers,signal){
    let target=source,response;
    for(let i=0;i<5;i++){
      response=await desktopFeatures.request(target,{method,headers,signal});
      if(response.status<300||response.status>=400||!response.headers.has('location'))return {target,response};
      void response.body?.cancel().catch(()=>{});
      target=new URL(response.headers.get('location'),target);
      if(!['http:','https:'].includes(target.protocol)||target.username||target.password)throw Error('视频重定向无效');
    }
    throw Error('视频重定向次数过多');
  }
  async function inspect(result){
    // Probe the first bytes, using exactly the user-agent that works with MPV.
    // Do not download an entire original or expose the signed upstream URL.
    await Promise.all(result.sources.slice(0,4).map(async item=>{
      const {session,id}=findSource(item.url);
      let reader;
      try{
        const {target,response}=await upstream(session.urls.get(id),'GET',{'User-Agent':'ABMediaDemo/1.0','Accept-Encoding':'identity','Accept':'*/*',Range:'bytes=0-4095'},AbortSignal.timeout(9000));
        const type=response.headers.get('content-type')||'';
        item.diagnostic={status:response.status,type,range:response.headers.get('content-range')||'',protocol:target.protocol};
        session.diagnostic=item.diagnostic;
        if(!response.ok){void response.body?.cancel().catch(()=>{});return;}
        reader=response.body?.getReader();
        const read=reader?await reader.read():null;
        const bytes=Buffer.from(read?.value||[]);
        let ext=item.extension;
        if(/mpegurl/i.test(type)||bytes.subarray(0,64).toString().includes('#EXTM3U'))ext='m3u8';
        else if(bytes.length>=4&&bytes.readUInt32BE(0)===0x1a45dfa3)ext=/webm/i.test(type)||bytes.subarray(0,4096).includes(Buffer.from('webm'))?'webm':'mkv';
        else if(bytes.subarray(0,4).toString()==='RIFF'&&bytes.subarray(8,12).toString()==='AVI ')ext='avi';
        else if(bytes.subarray(4,8).toString()==='ftyp'||/video\/mp4/i.test(type))ext='mp4';
        else if(/matroska/i.test(type))ext='mkv';
        item.extension=ext;item.type=ext==='m3u8'?'hls':'auto';
        item.url=item.url.replace(/\/[^/]+$/,'/video.'+ext);
      }catch(e){item.diagnostic={error:e.code||e.name||'NetworkError'};if(session)session.diagnostic=item.diagnostic;}
      finally{if(reader)void reader.cancel().catch(()=>{});}
    }));
    // Keep original source order among usable streams, allowing a valid fallback
    // when 115 advertises a quality whose URL is rejected.
    const usable=result.sources.filter(s=>s.diagnostic?.status>=200&&s.diagnostic?.status<300);
    if(usable.length)result.sources=usable;
    result.sources.forEach((s,i)=>s.quality=i);
    return result;
  }
  async function serve(req,res,url){
    const m=/^\/stream\/([a-f0-9]{36})\/([a-f0-9]{24})(?:\/[^/]+)?$/.exec(url.pathname);
    if(!m)return false;
    const ticket=m[1],session=sessions.get(ticket),source=session?.urls.get(m[2]);
    if(!source||!['GET','HEAD'].includes(req.method)){res.writeHead(404);res.end();return true;}
    session.updated=Date.now();
    const controller=new AbortController();
    const onClose=()=>controller.abort();
    res.once('close',onClose);
    const timer=setTimeout(()=>controller.abort(),20000);
    try{
      const headers={'User-Agent':'ABMediaDemo/1.0','Accept-Encoding':'identity','Accept':'*/*'};
      if(typeof req.headers.range==='string'&&/^bytes=\d*-\d*(?:,\d*-\d*)*$/.test(req.headers.range))headers.Range=req.headers.range;
      const {target,response}=await upstream(source,req.method,headers,controller.signal);
      clearTimeout(timer);
      let type=response.headers.get('content-type')||'application/octet-stream';
      const mediaExt=url.pathname.split('.').pop().toLowerCase();
      const mime={mp4:'video/mp4',m4v:'video/mp4',mkv:'video/x-matroska',avi:'video/x-msvideo',webm:'video/webm',mov:'video/quicktime',ts:'video/mp2t'};
      if(response.ok&&/octet-stream/i.test(type)&&mime[mediaExt])type=mime[mediaExt];
      session.diagnostic={status:response.status,type,range:response.headers.get('content-range')||'',protocol:target.protocol};
      const hls=/mpegurl/i.test(type)||/\.m3u8$/i.test(target.pathname);
      if(hls&&response.ok&&req.method==='GET'){
        let length=0,parts=[];
        for await(const chunk of response.body){length+=chunk.length;if(length>4*1024*1024)throw Error('播放列表过大');parts.push(chunk);}
        const map=raw=>'/stream/'+ticket+'/'+session.add(new URL(raw,target).href)+'/part';
        const manifest=Buffer.concat(parts).toString('utf8').split(/\r?\n/).map(line=>{
          if(!line.trim())return line;
          if(line.startsWith('#'))return line.replace(/URI="([^"]+)"/g,(_,uri)=>'URI="'+map(uri)+'"');
          return map(line.trim());
        }).join('\n');
        res.writeHead(200,{'Content-Type':'application/vnd.apple.mpegurl','Cache-Control':'no-store'});res.end(manifest);return true;
      }
      const outgoing={'Content-Type':type,'Cache-Control':'no-store'};
      for(const key of ['content-length','content-range','accept-ranges'])if(response.headers.has(key))outgoing[key]=response.headers.get(key);
      res.writeHead(response.status,outgoing);
      if(response.body)await require('node:stream/promises').pipeline(require('node:stream').Readable.fromWeb(response.body),res);
      else res.end();
    }catch(e){if(!controller.signal.aborted)session.diagnostic={error:e.code||e.name||'NetworkError'};if(!res.headersSent){res.writeHead(502);res.end('Media unavailable');}else res.destroy();}
    finally{clearTimeout(timer);res.removeListener('close',onClose);}
    return true;
  }
  return {register,inspect,serve,close,status(ticket){return sessions.get(ticket)?.diagnostic||{};},link(ticket,request){const s=sessions.get(ticket);if(s)s.request=request;}};
})();
