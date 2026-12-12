from pathlib import Path
import json, base64, zipfile, mimetypes
root=Path(__file__).resolve().parent
with zipfile.ZipFile(root/'AB-Media-Android-v0.7.apk') as apk:
    assets={}
    for name in apk.namelist():
        if not name.startswith('assets/') or name.count('/')!=1 or name.endswith(('android-bridge.js','/')): continue
        data=apk.read(name)
        if name=='assets/desktop.html':
            name='desktop.html'
            data=data.replace(b'/assets/android-bridge.js',b'/assets/desktop-ui.js').replace(b'AB Media Android',b'AB Media Desktop')
        assets[name]={'type':mimetypes.guess_type(name)[0] or 'application/octet-stream','data':base64.b64encode(data).decode()}
    assets['assets/desktop-ui.js']={'type':'text/javascript','data':base64.b64encode((root/'ui.js').read_bytes()).decode()}
    (root/'frontend.json').write_text(json.dumps(assets,separators=(',',':')))
host=(root/'host-base.cjs').read_text()
features=(root/'desktop-features.cjs').read_text()
host=host.replace("path.join(root,'ABPlayer.exe')","process.env.AB_DESKTOP_EXE")
host=host.replace("path.join(root,'ABMount.exe'),[]","process.env.AB_DESKTOP_EXE,['--mount']")
host=host.replace("['ABMedia-Desktop-v07'","['ABMedia-Desktop-v012','ABMedia-Desktop-v07'")
features=features.replace("path.join(root,'ABPlayer.exe')","process.env.AB_DESKTOP_EXE")
old="try {await run(player,[request]);}catch(e){fs.rmSync(request,{force:true});throw e;}\n    return {started:true};"
assert old in features
features=features.replace(old,"return {started:true,request:path.basename(request)};")
(root/'host.cjs').write_text(host.replace('const server=http.createServer',features+'\nconst server=http.createServer'))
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
