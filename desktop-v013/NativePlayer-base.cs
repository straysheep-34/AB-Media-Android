using System;
using System.Collections.Generic;
using System.Drawing;
using System.Globalization;
using System.Runtime.InteropServices;
using System.Text;
using System.Windows.Forms;
using System.IO;
using System.Threading;
using System.Web.Script.Serialization;

internal sealed class MediaSource {
    public string Url, Label;
    public MediaSource(){}
    public MediaSource(string url,string label){Url=url;Label=label;}
}
internal sealed class NativePlayer:Form {
    const string Dll="libmpv-2.dll";
    [DllImport(Dll,CallingConvention=CallingConvention.Cdecl)] static extern IntPtr mpv_create();
    [DllImport(Dll,CallingConvention=CallingConvention.Cdecl)] static extern int mpv_initialize(IntPtr m);
    [DllImport(Dll,CallingConvention=CallingConvention.Cdecl)] static extern void mpv_terminate_destroy(IntPtr m);
    [DllImport(Dll,CallingConvention=CallingConvention.Cdecl)] static extern int mpv_set_option_string(IntPtr m,string name,string value);
    [DllImport(Dll,CallingConvention=CallingConvention.Cdecl)] static extern int mpv_command(IntPtr m,IntPtr args);
    [DllImport(Dll,CallingConvention=CallingConvention.Cdecl)] static extern IntPtr mpv_get_property_string(IntPtr m,string name);
    [DllImport(Dll,CallingConvention=CallingConvention.Cdecl)] static extern void mpv_free(IntPtr p);
    [DllImport(Dll,CallingConvention=CallingConvention.Cdecl)] static extern IntPtr mpv_wait_event(IntPtr m,double timeout);
    [DllImport(Dll,CallingConvention=CallingConvention.Cdecl)] static extern IntPtr mpv_error_string(int code);
    [StructLayout(LayoutKind.Sequential)] struct Event {public int Id,Error;public ulong Reply;public IntPtr Data;}
    readonly Panel canvas=new Panel{Dock=DockStyle.Fill,BackColor=Color.Black};
    readonly TrackBar seek=new TrackBar{Dock=DockStyle.Top,Minimum=0,Maximum=1000,TickStyle=TickStyle.None,Height=28};
    readonly Label status=new Label{Dock=DockStyle.Bottom,Height=23,ForeColor=Color.White,Padding=new Padding(6,2,0,0)};
    readonly ComboBox quality=new ComboBox{DropDownStyle=ComboBoxStyle.DropDownList,Width=110};
    readonly System.Windows.Forms.Timer timer=new System.Windows.Forms.Timer{Interval=180}; readonly List<MediaSource> sources;
    IntPtr player;bool dragging,updating,full,failed;double duration;
    readonly string subtitleFile;
    bool autoAttached, manualSubtitle;
    public sealed class Subtitle {public string Path {get;set;} public string Label {get;set;} public string Source {get;set;}}
    public NativePlayer(string title,List<MediaSource> list,double startTime=0,string subtitles=null){
        subtitleFile=subtitles;
        sources=list;Text="AB Media  ·  "+title;Size=new Size(1180,760);MinimumSize=new Size(680,420);StartPosition=FormStartPosition.CenterScreen;BackColor=Color.FromArgb(17,15,20);ForeColor=Color.White;Font=new Font("Segoe UI",10);KeyPreview=true;
        var bottom=new Panel{Dock=DockStyle.Bottom,Height=103,BackColor=Color.FromArgb(34,25,37)};var row=new FlowLayoutPanel{Dock=DockStyle.Fill,WrapContents=true,Padding=new Padding(10,1,10,0)};
        Button(row,"播放 / 暂停",()=>Cmd("cycle","pause"));Button(row,"−10 秒",()=>Cmd("seek","-10","relative"));Button(row,"＋10 秒",()=>Cmd("seek","10","relative"));Button(row,"音轨 ▾",()=>Tracks(false));Button(row,"字幕 ▾",()=>Tracks(true));Button(row,"全屏",ToggleFull);
        foreach(var s in list)quality.Items.Add(s.Label);quality.SelectedIndex=0;quality.SelectedIndexChanged+=(s,e)=>{if(player!=IntPtr.Zero)Switch(quality.SelectedIndex);};row.Controls.Add(quality);
        var vol=new TrackBar{Minimum=0,Maximum=100,Value=85,Width=92,TickStyle=TickStyle.None};vol.Scroll+=(s,e)=>Cmd("set","volume",vol.Value.ToString());row.Controls.Add(vol);
        bottom.Controls.Add(row);bottom.Controls.Add(status);bottom.Controls.Add(seek);Controls.Add(canvas);Controls.Add(bottom);
        seek.MouseDown+=(s,e)=>dragging=true;seek.MouseUp+=(s,e)=>{dragging=false;Seek();};seek.Scroll+=(s,e)=>{if(!dragging&&!updating)Seek();};
        KeyDown+=(s,e)=>{if(e.KeyCode==Keys.Space){Cmd("cycle","pause");e.Handled=true;}else if(e.KeyCode==Keys.Escape&&full)ToggleFull();else if(e.KeyCode==Keys.Left)Cmd("seek","-10","relative");else if(e.KeyCode==Keys.Right)Cmd("seek","10","relative");};
        Shown+=(s,e)=>{try{player=mpv_create();if(player==IntPtr.Zero)throw new Exception("mpv_create 失败");Opt("config","no");Opt("wid",canvas.Handle.ToInt64().ToString(CultureInfo.InvariantCulture));Opt("hwdec","auto-safe");Opt("user-agent","ABMediaDemo/1.0");Opt("keep-open","yes");Opt("volume","85");Opt("osc","no");Opt("input-default-bindings","yes");Opt("vo","gpu");if(startTime>0)Opt("start",startTime.ToString(CultureInfo.InvariantCulture));int rc=mpv_initialize(player);if(rc<0)throw new Exception(Error(rc));Switch(0);timer.Start();}catch(Exception ex){failed=true;status.Text="播放器初始化失败: "+ex.Message;}};
        timer.Tick+=(s,e)=>{Tick();if(!manualSubtitle&&!autoAttached&&duration>0){var tracks=Online();if(tracks.Length>0)autoAttached=Attach(tracks[0].Path);}};FormClosed+=(s,e)=>{timer.Stop();if(player!=IntPtr.Zero){mpv_terminate_destroy(player);player=IntPtr.Zero;}timer.Dispose();};
    }
    void Button(FlowLayoutPanel panel,string title,Action action){var b=new Button{Text=title,AutoSize=true,Height=31,FlatStyle=FlatStyle.Flat,ForeColor=Color.White,BackColor=Color.FromArgb(68,46,64)};b.FlatAppearance.BorderSize=0;b.Click+=(s,e)=>action();panel.Controls.Add(b);}
    Subtitle[] Online(){try{if(subtitleFile!=null&&File.Exists(subtitleFile))return new JavaScriptSerializer().Deserialize<Subtitle[]>(File.ReadAllText(subtitleFile))??new Subtitle[0];}catch(IOException){}catch(ArgumentException){}catch(InvalidOperationException){}return new Subtitle[0];}
    bool Attach(string file){return File.Exists(file)&&Command(player,"sub-add",file,"select")>=0;}
    void Tracks(bool subtitle){
        var menu=new ContextMenuStrip();
        string prop=subtitle?"sid":"aid";
        Action<string> choose=id=>{if(subtitle)manualSubtitle=true;Cmd("set",prop,id);};
        menu.Items.Add("自动",null,(s,e)=>choose("auto"));
        if(subtitle)menu.Items.Add("关闭字幕",null,(s,e)=>choose("no"));
        for(int i=0;i<Math.Min(128,Num("track-list/count"));i++){
            string prefix="track-list/"+i+"/";
            if(Prop(prefix+"type")!=(subtitle?"sub":"audio"))continue;
            string id=Prop(prefix+"id");
            string label=(Prop(prefix+"lang")+" "+Prop(prefix+"title")+" "+Prop(prefix+"codec")).Trim();
            var item=menu.Items.Add((subtitle?"字幕 ":"音轨 ")+id+(label.Length>0?" · "+label:""),null,(s,e)=>choose(id)) as ToolStripMenuItem;
            item.Checked=Prop(prop)==id;
        }
        if(subtitle){
            menu.Items.Add(new ToolStripSeparator());
            var online=Online();
            if(online.Length==0)menu.Items.Add("暂无在线字幕").Enabled=false;
            foreach(var track in online) menu.Items.Add(track.Source+" · "+track.Label,null,(s,e)=>{manualSubtitle=true;Attach(track.Path);});
            menu.Items.Add("加载本地字幕…",null,(s,e)=>{using(var dialog=new OpenFileDialog{Filter="字幕|*.srt;*.ass;*.ssa;*.vtt;*.sub|所有文件|*.*"})if(dialog.ShowDialog(this)==DialogResult.OK){manualSubtitle=true;Attach(dialog.FileName);}});
        }
        menu.Closed+=(s,e)=>menu.Dispose();
        menu.Show(Cursor.Position);
    }
    static string Error(int n){return Marshal.PtrToStringAnsi(mpv_error_string(n))??("MPV 错误 "+n);}
    void Opt(string n,string v){int rc=mpv_set_option_string(player,n,v);if(rc<0&&n=="wid")throw new Exception(Error(rc));}
    void Cmd(params string[] args){if(player==IntPtr.Zero||failed)return;int rc=Command(player,args);if(rc<0)status.Text=Error(rc);}
    static int Command(IntPtr handle,params string[] args){IntPtr arr=Marshal.AllocHGlobal((args.Length+1)*IntPtr.Size);var ptrs=new List<IntPtr>();try{for(int i=0;i<args.Length;i++){byte[] b=Encoding.UTF8.GetBytes(args[i]+"\0");IntPtr p=Marshal.AllocHGlobal(b.Length);ptrs.Add(p);Marshal.Copy(b,0,p,b.Length);Marshal.WriteIntPtr(arr,i*IntPtr.Size,p);}Marshal.WriteIntPtr(arr,args.Length*IntPtr.Size,IntPtr.Zero);return mpv_command(handle,arr);}finally{foreach(var p in ptrs)Marshal.FreeHGlobal(p);Marshal.FreeHGlobal(arr);}}
    string Prop(string name){return Property(player,name);}
    static string Property(IntPtr handle,string name){
        if(handle==IntPtr.Zero)return "";
        var p=mpv_get_property_string(handle,name);if(p==IntPtr.Zero)return "";
        try{int n=0;while(Marshal.ReadByte(p,n)!=0)n++;var b=new byte[n];Marshal.Copy(p,b,0,n);return Encoding.UTF8.GetString(b);}finally{mpv_free(p);}
    }
    double Num(string name){double v;return Double.TryParse(Prop(name),NumberStyles.Float,CultureInfo.InvariantCulture,out v)&&!Double.IsNaN(v)&&!Double.IsInfinity(v)?v:0;}
    void Switch(int i){duration=0;autoAttached=false;manualSubtitle=false;status.Text="正在加载…";Cmd("loadfile",sources[i].Url,"replace");}
    void Seek(){if(duration>0)Cmd("seek",(seek.Value*duration/1000).ToString(CultureInfo.InvariantCulture),"absolute");}
    void Tick(){if(player==IntPtr.Zero||failed)return;for(int i=0;i<64;i++){IntPtr ptr=mpv_wait_event(player,0);if(ptr==IntPtr.Zero)break;var e=(Event)Marshal.PtrToStructure(ptr,typeof(Event));if(e.Id==0)break;if(e.Id==7&&e.Data!=IntPtr.Zero&&Marshal.ReadInt32(e.Data)==4){status.Text="播放失败: "+Error(Marshal.ReadInt32(e.Data,4))+"；请尝试其他清晰度";return;}}
        duration=Num("duration");double pos=Num("time-pos");if(duration>0){updating=true;if(!dragging)seek.Value=(int)Math.Max(0,Math.Min(1000,pos/duration*1000));updating=false;status.Text=TimeSpan.FromSeconds(pos).ToString(@"hh\:mm\:ss")+" / "+TimeSpan.FromSeconds(duration).ToString(@"hh\:mm\:ss")+"   "+Prop("video-codec")+"   "+Prop("height")+"p";}}
    void ToggleFull(){full=!full;FormBorderStyle=full?FormBorderStyle.None:FormBorderStyle.Sizable;WindowState=full?FormWindowState.Maximized:FormWindowState.Normal;}
    public sealed class CaptureRequest {public string[] Urls {get;set;} public string Directory {get;set;} public int Count {get;set;}}
    static double ReadNumber(IntPtr handle,string key){double value;return Double.TryParse(Property(handle,key),NumberStyles.Float,CultureInfo.InvariantCulture,out value)?value:-1;}
    static bool WaitFor(Func<bool> test,int ms){var clock=System.Diagnostics.Stopwatch.StartNew();while(clock.ElapsedMilliseconds<ms){if(test())return true;Thread.Sleep(65);}return false;}
    public static void Capture(string path){
        var request=new JavaScriptSerializer().Deserialize<CaptureRequest>(File.ReadAllText(path));
        if(Array.IndexOf(new[]{4,6,8,12},request.Count)<0||request.Urls==null)throw new ArgumentException();
        foreach(string url in request.Urls){
            var handle=mpv_create();if(handle==IntPtr.Zero)continue;
            try{
                foreach(string setting in new[]{"config=no","vo=null","ao=null","aid=no","sid=no","pause=yes","keep-open=yes","cache=no","network-timeout=12","user-agent=ABMediaDemo/1.0","screenshot-format=jpg","screenshot-jpeg-quality=80","vf=scale=480:-2"}){
                    int equals=setting.IndexOf('=');mpv_set_option_string(handle,setting.Substring(0,equals),setting.Substring(equals+1));
                }
                if(mpv_initialize(handle)<0||Command(handle,"loadfile",url)<0||!WaitFor(()=>ReadNumber(handle,"duration")>0,22000))continue;
                double duration=ReadNumber(handle,"duration");
                File.WriteAllText(Path.Combine(request.Directory,"duration"),duration.ToString(CultureInfo.InvariantCulture));
                for(int i=0;i<request.Count;i++){
                    string file=Path.Combine(request.Directory,i+".jpg");if(File.Exists(file))continue;
                    double time=duration*(.2+.6*i/request.Count);
                    string seek=time.ToString("0.000",CultureInfo.InvariantCulture);
                    bool exact=Command(handle,"seek",seek,"absolute+exact")>=0&&WaitFor(()=>Property(handle,"seeking")=="no"&&Math.Abs(ReadNumber(handle,"time-pos")-time)<1.2,6500);
                    if(!exact&&(Command(handle,"seek",seek,"absolute+keyframes")<0||!WaitFor(()=>Property(handle,"seeking")=="no"&&Math.Abs(ReadNumber(handle,"time-pos")-time)<15,5500)))continue;
                    string temp=file+".tmp";
                    if(Command(handle,"screenshot-to-file",temp,"video")>=0&&File.Exists(temp)&&new FileInfo(temp).Length>0)File.Move(temp,file);
                }
            } finally{mpv_terminate_destroy(handle);}
            if(Directory.GetFiles(request.Directory,"*.jpg").Length>=request.Count)return;
        }
        if(Directory.GetFiles(request.Directory,"*.jpg").Length==0)throw new IOException("无法解码截图");
    }
}
