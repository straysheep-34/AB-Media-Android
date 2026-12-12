using System;
using System.IO;
using System.Diagnostics;
using System.Drawing;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Threading.Tasks;
using System.Windows.Forms;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

internal sealed class Shell : Form {
    static readonly string Root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"ABMedia-Desktop-v013");
    static string Exe=>Environment.ProcessPath;
    static string MpvConfig=>Path.Combine(Root,"mpv-path.txt");
    readonly WebView2 browser=new WebView2{Dock=DockStyle.Fill};
    readonly Panel video=new Panel{Dock=DockStyle.Fill,BackColor=Color.Black,Visible=false};
    NativePlayer playback;
    Process host;
    bool full=true;
    bool previousFull=true;
    bool webPlayback=false;
    bool appliedFull=false;
    Rectangle normalBounds;
    const int GWL_STYLE=-16;
    const long WindowFrame=0x00CF0000L;
    const uint SWP_NOZORDER=0x0004, SWP_NOACTIVATE=0x0010, SWP_FRAMECHANGED=0x0020;
    [DllImport("user32.dll", EntryPoint="GetWindowLongPtrW", SetLastError=true)]
    static extern IntPtr GetWindowLongPtr(IntPtr hwnd,int index);
    [DllImport("user32.dll", EntryPoint="SetWindowLongPtrW", SetLastError=true)]
    static extern IntPtr SetWindowLongPtr(IntPtr hwnd,int index,IntPtr value);
    [DllImport("user32.dll", SetLastError=true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    static extern bool SetWindowPos(IntPtr hwnd,IntPtr insertAfter,int x,int y,int width,int height,uint flags);
    bool switchingWindow=false;
    const string Origin="http://127.0.0.1:53911";

    [STAThread] static int Main(string[] args) {
        Directory.CreateDirectory(Root);
        NativeLibrary.SetDllImportResolver(Assembly.GetExecutingAssembly(),(name,assembly,search)=>{
            if(name!="libmpv-2.dll")return IntPtr.Zero;
            string file=File.Exists(MpvConfig)?File.ReadAllText(MpvConfig).Trim():Path.Combine(AppContext.BaseDirectory,name);
            if(!File.Exists(file))throw new DllNotFoundException("Please select libmpv-2.dll in playback settings.");
            return NativeLibrary.Load(file);
        });
        if(args.Length==1&&args[0]=="--mount")return DemoMount.Run();
        if(args.Length==2&&args[0]=="--capture"){try{NativePlayer.Capture(args[1]);return 0;}catch{return 1;}}
        if(args.Length==1&&(args[0]=="--session-protect"||args[0]=="--session-unprotect")){
            try{using var input=Console.OpenStandardInput();using var output=Console.OpenStandardOutput();using var buffer=new MemoryStream();input.CopyTo(buffer);
                byte[] result=args[0]=="--session-protect"?ProtectedData.Protect(buffer.ToArray(),null,DataProtectionScope.CurrentUser):ProtectedData.Unprotect(buffer.ToArray(),null,DataProtectionScope.CurrentUser);
                output.Write(result,0,result.Length);return 0;}catch{return 1;}
        }
        ApplicationConfiguration.Initialize();
        Application.Run(new Shell());return 0;
    }
    Shell(){
        Text="AB Media";Size=new Size(1280,800);MinimumSize=new Size(750,480);StartPosition=FormStartPosition.CenterScreen;BackColor=Color.Black;
        Controls.Add(browser);Controls.Add(video);
        full=!File.Exists(Path.Combine(Root,"window-mode.txt"))||File.ReadAllText(Path.Combine(Root,"window-mode.txt"))!="window";
        Shown+=async(_,__)=>{try{ApplyWindow();await Start();}catch(Exception e){MessageBox.Show(e.Message,"AB Media");Close();}};
        FormClosed+=(_,__)=>{CloseVideo();if(host!=null&&!host.HasExited){host.Kill(true);host.Dispose();}};
    }
    void ApplyWindow(bool persist=true){
        // Keep the WinForms and WebView2 HWNDs alive across mode changes.
        if(appliedFull!=full){
            Rectangle target;
            var screen=Screen.FromControl(this);
            if(full){
                normalBounds=WindowState==FormWindowState.Normal?Bounds:RestoreBounds;
                if(WindowState!=FormWindowState.Normal)WindowState=FormWindowState.Normal;
                target=screen.Bounds;
            }else{
                var work=screen.WorkingArea;
                var saved=normalBounds;
                int w=Math.Min(work.Width,Math.Max(MinimumSize.Width,saved.Width));
                int h=Math.Min(work.Height,Math.Max(MinimumSize.Height,saved.Height));
                int x=Math.Clamp(saved.Left,work.Left,work.Right-w);
                int y=Math.Clamp(saved.Top,work.Top,work.Bottom-h);
                target=new Rectangle(x,y,w,h);
            }
            var hwnd=base.Handle;
            long style=GetWindowLongPtr(hwnd,GWL_STYLE).ToInt64();
            SetWindowLongPtr(hwnd,GWL_STYLE,new IntPtr(full?style&~WindowFrame:style|WindowFrame));
            if(!SetWindowPos(hwnd,IntPtr.Zero,target.X,target.Y,target.Width,target.Height,SWP_NOZORDER|SWP_NOACTIVATE|SWP_FRAMECHANGED))
                throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error());
            appliedFull=full;
        }
        if(persist)File.WriteAllText(Path.Combine(Root,"window-mode.txt"),full?"full":"window");
    }
    void SendWindowState(){
        browser.CoreWebView2?.PostWebMessageAsJson(System.Text.Json.JsonSerializer.Serialize(new{type="windowState",fullscreen=webPlayback?previousFull:full}));
    }
    void SwitchWindow(bool target){
        if(switchingWindow)return;
        switchingWindow=true;
        BeginInvoke((Action)(()=>{
            try{
                full=target;
                ApplyWindow();
                if(browser.Visible)browser.Focus();
            }catch(Exception e){
                full=appliedFull;
                MessageBox.Show(e.Message,"AB Media");
            }finally{
                switchingWindow=false;
                SendWindowState();
            }
        }));
    }
    static void ExtractText(string name){
        using var input=Assembly.GetExecutingAssembly().GetManifestResourceStream("ABMedia."+name)??Assembly.GetExecutingAssembly().GetManifestResourceStream("AB-Media-Desktop-v0.13."+name)??throw new IOException("Missing resource "+name);
        using var output=File.Create(Path.Combine(Root,name));input.CopyTo(output);
    }
    async Task Start(){
        ExtractText("host.cjs");ExtractText("frontend.json");
        string node=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"nodejs","node.exe");
        if(!File.Exists(node))throw new IOException("请先安装 Node.js 22 LTS x64（默认安装位置）。");
        var start=new ProcessStartInfo(node){WorkingDirectory=Root,UseShellExecute=false,CreateNoWindow=true,RedirectStandardOutput=true,RedirectStandardError=true};
        start.ArgumentList.Add(Path.Combine(Root,"host.cjs"));start.ArgumentList.Add("--test");
        start.Environment["AB_DESKTOP_EXE"]=Exe;start.Environment["AB_NATIVE_SHELL"]="1";
        host=Process.Start(start);
        var ready=host.StandardOutput.ReadLineAsync();
        if(await Task.WhenAny(ready,Task.Delay(12000))!=ready||!(await ready??"").Contains("ready"))throw new IOException("本地服务启动失败，请关闭旧版 AB Media 后重试。");
        host.BeginErrorReadLine();
        var env=await CoreWebView2Environment.CreateAsync(null,Path.Combine(Root,"webview-profile"));
        await browser.EnsureCoreWebView2Async(env);
        browser.CoreWebView2.NavigationStarting+=(_,e)=>{if(!e.Uri.StartsWith(Origin+"/",StringComparison.Ordinal))e.Cancel=true;};
        browser.CoreWebView2.NewWindowRequested+=(_,e)=>e.Handled=true;
        browser.CoreWebView2.Settings.AreDevToolsEnabled=false;
        browser.CoreWebView2.WebMessageReceived+=(_,e)=>{if(!e.Source.StartsWith(Origin+"/",StringComparison.Ordinal))return;try{Handle(e.TryGetWebMessageAsString());}catch(Exception error){MessageBox.Show(error.Message,"AB Media");}};
        browser.Source=new Uri(Origin+"/web/lixian/master/");
    }
    void Handle(string message){
        if(message=="window:state"){SendWindowState();return;}
        if(message=="window:full"){SwitchWindow(true);return;}
        if(message=="window:normal"){SwitchWindow(false);return;}
        if(message=="exit"){Close();return;}
        if(message=="player:open"){if(!webPlayback){previousFull=full;webPlayback=true;}full=true;ApplyWindow(false);return;}
        if(message=="player:close"){if(webPlayback){webPlayback=false;full=previousFull;ApplyWindow(false);}return;}
        if(message=="player:select"){
            using var dialog=new OpenFileDialog{Title="选择外部播放器",Filter="播放器应用|*.exe"};
            if(dialog.ShowDialog(this)==DialogResult.OK)browser.CoreWebView2.PostWebMessageAsJson(System.Text.Json.JsonSerializer.Serialize(new{type="playerSelected",path=dialog.FileName}));
            return;
        }
        if(message=="mpv:select"){using var dialog=new OpenFileDialog{Title="选择 libmpv-2.dll",Filter="libmpv-2.dll|libmpv-2.dll"};if(dialog.ShowDialog(this)==DialogResult.OK)File.WriteAllText(MpvConfig,dialog.FileName);return;}
        if(!message.StartsWith("play:"))return;
        string name=message.Substring(5);
        if(!System.Text.RegularExpressions.Regex.IsMatch(name,@"^play-[a-f0-9]{20}\.json$"))return;
        string requestFile=Path.Combine(Root,name);
        if(!File.Exists(requestFile))return;
        if(!File.Exists(MpvConfig)&&!File.Exists(Path.Combine(AppContext.BaseDirectory,"libmpv-2.dll"))){MessageBox.Show("先在播放设置中选择 libmpv-2.dll。");return;}
        var request=new JavaScriptSerializer().Deserialize<PlayerMain.PlayerRequest>(File.ReadAllText(requestFile));File.Delete(requestFile);
        CloseVideo();
        if(!webPlayback)previousFull=full;
        webPlayback=false;
        full=true;ApplyWindow(false);
        playback=new NativePlayer(request.Title,request.Sources,request.Start,request.Subtitles);
        playback.TopLevel=false;playback.FormBorderStyle=FormBorderStyle.None;playback.Dock=DockStyle.Fill;
        playback.FormClosed+=(_,__)=>{playback=null;video.Hide();browser.Show();browser.BringToFront();full=previousFull;ApplyWindow(false);};
        video.Controls.Add(playback);browser.Hide();video.Show();video.BringToFront();playback.Show();
    }
    void CloseVideo(){if(playback!=null){var old=playback;playback=null;old.Close();old.Dispose();}}
}
