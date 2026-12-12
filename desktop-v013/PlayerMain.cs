using System;
using System.IO;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using System.Security.Cryptography;
using System.Text;

internal static class PlayerMain {
    public sealed class PlayerRequest { public PlayerRequest(){} public string Title {get;set;} public List<MediaSource> Sources {get;set;} public string Subtitles {get;set;} public double Start {get;set;} }
    [STAThread] static void Main(string[] args){if(args.Length==1&&args[0]=="--pick-player"){using(var dialog=new OpenFileDialog{Title="选择本地播放器",Filter="播放器程序|*.exe"}){if(dialog.ShowDialog()==DialogResult.OK){using(var output=new StreamWriter(Console.OpenStandardOutput(),new UTF8Encoding(false)))output.Write(dialog.FileName);}}return;}if(args.Length==2&&args[0]=="--capture"){try{NativePlayer.Capture(args[1]);}catch{Environment.ExitCode=1;}return;}if(args.Length==1&&(args[0]=="--session-protect"||args[0]=="--session-unprotect")){try{using(var input=Console.OpenStandardInput())using(var output=Console.OpenStandardOutput())using(var buffer=new MemoryStream()){input.CopyTo(buffer);byte[] result=args[0]=="--session-protect"?ProtectedData.Protect(buffer.ToArray(),null,DataProtectionScope.CurrentUser):ProtectedData.Unprotect(buffer.ToArray(),null,DataProtectionScope.CurrentUser);output.Write(result,0,result.Length);output.Flush();}return;}catch{Environment.ExitCode=1;return;}}try{if(args.Length!=1)throw new Exception("Missing playback request");string file=Path.GetFullPath(args[0]);if(!String.Equals(Path.GetDirectoryName(file),Path.GetDirectoryName(Application.ExecutablePath),StringComparison.OrdinalIgnoreCase)||!Path.GetFileName(file).StartsWith("play-")||Path.GetExtension(file)!=".json")throw new Exception("Invalid playback request");var request=new JavaScriptSerializer().Deserialize<PlayerRequest>(File.ReadAllText(file));File.Delete(file);if(request==null||request.Sources==null||request.Sources.Count==0)throw new Exception("No playable source");Application.EnableVisualStyles();Application.Run(new NativePlayer(request.Title,request.Sources,request.Start,request.Subtitles));}catch(Exception e){MessageBox.Show(e.Message,"AB Media · Player",MessageBoxButtons.OK,MessageBoxIcon.Error);}}
}
