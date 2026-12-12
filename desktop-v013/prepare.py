from pathlib import Path
import json, base64, mimetypes, re
root=Path(__file__).resolve().parent
dist=root.parent/'master/115master-2.8.17/apps/monkey/android-dist'
assets={}
for p in dist.rglob('*'):
    if not p.is_file(): continue
    name=p.relative_to(dist).as_posix()
    data=p.read_bytes()
    if name=='android.html':
        name='desktop.html'
        data=data.replace(b'<head>',b'<head><script src="/assets/desktop-ui-v017.js"></script><meta name="referrer" content="no-referrer">').replace(b'AB Media Android',b'AB Media Desktop')
    if p.suffix in ('.js','.css','.html'):
        data=data.replace('AB Media Android 0.4 · 2.8.17'.encode(),b'AB Media Desktop 0.17').replace('AB Media Android'.encode(),b'AB Media Desktop').replace(b'AB MEDIA \xc2\xb7 ANDROID',b'AB MEDIA \xc2\xb7 DESKTOP')
        for old,new in [('#b6f508','#e36b96'),('#c6ff29','#f38eb2'),('#121215','#1a1018'),('#18181b','#281620'),('#0b0b0e','#160c13')]:
            data=re.sub(old.encode(),new.encode(),data,flags=re.I)
        data=re.sub(rb'182,\s*245,\s*8',b'227, 107, 150',data)
        data=re.sub(rb'182\s+245\s+8',b'227 107 150',data)
    mime={'.js':'text/javascript','.css':'text/css','.wasm':'application/wasm'}.get(p.suffix,mimetypes.guess_type(name)[0] or 'application/octet-stream')
    assets[name]={'type':mime,'data':base64.b64encode(data).decode()}
assets['assets/desktop-ui-v017.js']={'type':'text/javascript','data':base64.b64encode((root/'ui.js').read_bytes()).decode()}
(root/'frontend.json').write_text(json.dumps(assets,separators=(',',':')))
host=(root/'host-base.cjs').read_text()
features=(root/'desktop-features.cjs').read_text()
host=host.replace("path.join(root,'ABPlayer.exe')","process.env.AB_DESKTOP_EXE")
host=host.replace("path.join(root,'ABMount.exe'),[]","process.env.AB_DESKTOP_EXE,['--mount']")
host=host.replace("['ABMedia-Desktop-v07'","['ABMedia-Desktop-v012','ABMedia-Desktop-v07'")
features=features.replace("path.join(root,'ABPlayer.exe')","process.env.AB_DESKTOP_EXE")
old="try {await run(player,[request]);}catch(e){fs.rmSync(request,{force:true});throw e;}\n    return {started:true};"
assert old in features
features=features.replace(old,"let result;try{result=await playbackStreams.inspect(playbackStreams.register(sources,{...p,fileName:p.fileName||names.get(pick)}));}catch(e){fs.rmSync(request,{force:true});throw e;}playbackStreams.link(result.ticket,path.basename(request));return {started:true,request:path.basename(request),title:names.get(pick)||p.fileName||'115 原画',pick,start,...result};")
features=features.replace("case 'player/settings':", "case 'stream/close':playbackStreams.close(p.ticket,p.preserve===true);return {ok:true};\n        case 'player/path': {const file=String(p.path||'');if(!path.isAbsolute(file)||!fs.existsSync(file)||! /^(mpv|vlc|potplayer(mini)?(64)?|mpc-hc(64)?|mpc-be(64)?)\\.exe$/i.test(path.basename(file)))throw Error('请选择支持的播放器');settings.player=file;save();return getSettings();}\n        case 'player/settings':")
features=features.replace("case 'player/settings':","case 'stream/status':return playbackStreams.status(p.ticket);\n        case 'player/settings':")
host=host.replace("if(req.method!=='GET'){json(res,405,{});return;}","if(url.pathname.startsWith('/stream/')){if(await playbackStreams.serve(req,res,url))return;}if(req.method!=='GET'){json(res,405,{});return;}")
(root/'host.cjs').write_text(host.replace('const server=http.createServer',features+'\n'+(root/'stream.cjs').read_text()+'\nconst server=http.createServer'))
mount=(root/'DemoMount-base.cs').read_text().replace('static int Main()','internal static int Run()')
(root/'DemoMount.cs').write_text(mount)
player=(root/'NativePlayer-base.cs').read_text()
player=player.replace('Dock=DockStyle.Bottom,Height=103','Dock=DockStyle.Top,Height=49')
player=player.replace('Button(row,"播放 / 暂停",()=>Cmd("cycle","pause"));Button(row,"−10 秒",()=>Cmd("seek","-10","relative"));Button(row,"＋10 秒",()=>Cmd("seek","10","relative"));','Button(row,"‹ 返回影片库",()=>Close());')
player=player.replace('Button(row,"全屏",ToggleFull);','Button(row,"倍速 ▾",()=>Speed());')
player=player.replace('bottom.Controls.Add(row);bottom.Controls.Add(status);bottom.Controls.Add(seek);','status.Dock=DockStyle.None;status.Width=300;status.AutoEllipsis=true;row.Controls.Add(status);bottom.Controls.Add(row);')
player=player.replace('Opt("osc","no")','Opt("osc","yes");Opt("script-opts","osc-layout=bottombar,osc-seekbarstyle=bar,osc-hidetimeout=1500")')
player=player.replace('else if(e.KeyCode==Keys.Escape&&full)ToggleFull();','else if(e.KeyCode==Keys.Escape)Close();')
player=player.replace('    void ToggleFull(){','    void Speed(){var menu=new ContextMenuStrip();foreach(string speed in new[]{"0.5","0.75","1","1.25","1.5","2"})menu.Items.Add(speed+"×",null,(s,e)=>Cmd("set","speed",speed));menu.Closed+=(s,e)=>menu.Dispose();menu.Show(Cursor.Position);}\n    void ToggleFull(){')
(root/'NativePlayer.cs').write_text(player)
