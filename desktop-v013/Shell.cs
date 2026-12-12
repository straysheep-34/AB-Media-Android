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
        ApplyWindow();
        Shown+=async(_,__)=>{try{await Start();}catch(Exception e){MessageBox.Show(e.Message,"AB Media");Close();}};
        FormClosed+=(_,__)=>{CloseVideo();if(host!=null&&!host.HasExited){host.Kill(true);host.Dispose();}};
    }
    void ApplyWindow(bool persist=true){
        if(full){FormBorderStyle=FormBorderStyle.None;WindowState=FormWindowState.Normal;Bounds=Screen.FromControl(this).Bounds;}
        else{FormBorderStyle=FormBorderStyle.Sizable;WindowState=FormWindowState.Normal;Size=new Size(1280,800);CenterToScreen();}
        if(persist)File.WriteAllText(Path.Combine(Root,"window-mode.txt"),full?"full":"window");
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
        if(message=="window:state"){browser.CoreWebView2.PostWebMessageAsJson(System.Text.Json.JsonSerializer.Serialize(new{type="windowState",fullscreen=webPlayback?previousFull:full}));return;}
        if(message=="window:full"){full=true;ApplyWindow();return;}
        if(message=="window:normal"){full=false;ApplyWindow();return;}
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
