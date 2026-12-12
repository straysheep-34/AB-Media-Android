// The proxy only accepts tickets created from resolved 115 playback addresses.
const playbackStreams = (() => {
  const sessions=new Map();
  function register(sources,p){
    const ticket=crypto.randomBytes(18).toString('hex');
    const session={urls:new Map(),reverse:new Map(),updated:Date.now(),request:null};
    for(const [key,item] of sessions)if(Date.now()-item.updated>6*3600000||sessions.size>=8)sessions.delete(key);
    sessions.set(ticket,session);
    function add(raw){
      const url=new URL(raw);
      if(url.protocol!=='https:'||url.username||url.password||url.port)throw Error('不支持该视频地址');
      if(session.reverse.has(url.href))return session.reverse.get(url.href);
      if(session.urls.size>=16000)throw Error('播放列表过长');
      const id=crypto.randomBytes(12).toString('hex');
      session.urls.set(id,url);session.reverse.set(url.href,id);
      return id;
    }
    session.add=add;
    const ext=String(p.fileName||'').split('.').pop().toLowerCase();
    return {ticket,sources:sources.map((source,i)=>{
      const u=new URL(source.Url),hls=/\.m3u8(?:$|\?)/i.test(u.href);
      const extension=hls?'m3u8':source.Label==='原画'&&/^[a-z0-9]{2,5}$/.test(ext)?ext:'mp4';
      return {name:source.Label,url:'/stream/'+ticket+'/'+add(u.href)+'/'+(hls?'index.m3u8':'video.'+extension),type:hls?'hls':'auto',extension,quality:i,displayQuality:source.Label};
    })};
  }
  function close(ticket,preserve=false){
    const s=sessions.get(ticket);
    if(s?.request&&!preserve)fs.rmSync(path.join(root,s.request),{force:true});
    sessions.delete(ticket);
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
      let target=source,response;
      const headers={'User-Agent':'ABMediaDemo/1.0','Accept-Encoding':'identity'};
      if(typeof req.headers.range==='string'&&/^bytes=\d*-\d*(?:,\d*-\d*)*$/.test(req.headers.range))headers.Range=req.headers.range;
      for(let i=0;i<5;i++){
        response=await desktopFeatures.request(target,{method:req.method,headers,signal:controller.signal});
        if(response.status<300||response.status>=400||!response.headers.has('location'))break;
        void response.body?.cancel().catch(()=>{});
        target=new URL(response.headers.get('location'),target);
        if(target.protocol!=='https:'||target.username||target.password||target.port)throw Error('视频重定向无效');
      }
      clearTimeout(timer);
      const type=response.headers.get('content-type')||'application/octet-stream';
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
    }catch(e){if(!res.headersSent){res.writeHead(502);res.end('Media unavailable');}else res.destroy();}
    finally{clearTimeout(timer);res.removeListener('close',onClose);}
    return true;
  }
  return {register,serve,close,link(ticket,request){const s=sessions.get(ticket);if(s)s.request=request;}};
})();
