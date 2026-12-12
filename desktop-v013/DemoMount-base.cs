// Extracted from the working ABMediaDemo.cs List/Request/Call/Play implementation.
// A private stdin/stdout process interface keeps the original mount independent of the UI.
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;

internal static class DemoMount {
    const string API="https://proapi.115.com";
    static readonly JavaScriptSerializer Json=new JavaScriptSerializer{MaxJsonLength=Int32.MaxValue};
    static string Enc(string s){return Uri.EscapeDataString(s??"");}
    static string FormData(params string[] pairs){var a=new List<string>();for(int i=0;i<pairs.Length;i+=2)a.Add(Enc(pairs[i])+"="+Enc(pairs[i+1]));return String.Join("&",a);}
    static Dictionary<string,object> Obj(object o){return (Dictionary<string,object>)o;}
    static string Val(Dictionary<string,object> d,string k){object o;return d.TryGetValue(k,out o)&&o!=null?Convert.ToString(o):"";}
    static object Get(Dictionary<string,object> d,string k){object o;return d.TryGetValue(k,out o)?o:null;}
    static byte[] Request(string url,string body=null,string token=null){using(var w=new WebClient()){w.Encoding=Encoding.UTF8;w.Headers[HttpRequestHeader.UserAgent]="ABMediaDemo/1.0";if(!String.IsNullOrEmpty(token))w.Headers[HttpRequestHeader.Authorization]="Bearer "+token;if(body==null)return w.DownloadData(url);w.Headers[HttpRequestHeader.ContentType]="application/x-www-form-urlencoded";return w.UploadData(url,"POST",Encoding.UTF8.GetBytes(body));}}
    static Dictionary<string,object> Call(string url,string body=null,string token=null){var d=Obj(Json.DeserializeObject(Encoding.UTF8.GetString(Request(url,body,token))));string st=Val(d,"state"),code=Val(d,"code");if((st!="True"&&st!="1")||(code!=""&&code!="0"))throw new Exception("115 返回错误 "+code+" "+Val(d,"message"));return d;}
    static object List(string id,string access){var result=new List<object>();int offset=0;while(true){var d=Call(API+"/open/ufile/files?"+FormData("cid",id,"offset",offset.ToString(),"limit","100","show_dir","1","stdir","1","cur","1"),null,access);if(Val(d,"cid")!=id)throw new Exception("旧 Demo 目录校验失败：请求 "+id+"，返回 "+Val(d,"cid"));var arr=Get(d,"data") as object[];if(arr==null||arr.Length==0)break;foreach(var x in arr){var f=Obj(x);long size;Int64.TryParse(Val(f,"fs"),out size);result.Add(new {Id=Val(f,"fid"),Parent=Val(f,"pid"),Name=Val(f,"fn"),Pick=Val(f,"pc"),Size=size,Folder=Val(f,"fc")=="0",Duration=Val(f,"play_long"),Modified=Val(f,"upt"),Star=Val(f,"ism"),Video=Val(f,"isv"),Hash=Val(f,"sha1"),Labels=Get(f,"fl")});}offset+=arr.Length;int total;Int32.TryParse(Val(d,"count"),out total);if(offset>=total)break;Thread.Sleep(300);}return new {items=result};}
    static string MediaUrl(string s){if(s.StartsWith("//"))s="https:"+s;Uri u;return Uri.TryCreate(s,UriKind.Absolute,out u)&&(u.Scheme=="http"||u.Scheme=="https")?s:null;}
    static object Resolve(string pick,string access,bool originalOnly){var choices=new List<Dictionary<string,string>>();try{var data=Obj(Get(Call(API+"/open/ufile/downurl",FormData("pick_code",pick),access),"data"));foreach(var item in data.Values){var value=Get(Obj(item),"url");var nested=value as Dictionary<string,object>;var url=MediaUrl(nested==null?Convert.ToString(value):Val(nested,"url"));if(url!=null){choices.Add(new Dictionary<string,string>{{"Url",url},{"Label","原画"}});break;}}}catch{}if(originalOnly)return new {sources=choices};try{var data=Obj(Get(Call(API+"/open/video/play?"+FormData("pick_code",pick),null,access),"data"));var sources=Get(data,"video_url") as object[];if(sources!=null)foreach(var item in sources){var d=Obj(item);var url=MediaUrl(Val(d,"url"));if(url!=null&&!choices.Any(x=>x["Url"]==url))choices.Add(new Dictionary<string,string>{{"Url",url},{"Label",Val(d,"height")+"p 转码"}});}}catch{if(choices.Count==0)throw;}if(choices.Count==0)throw new Exception("115 未返回可用播放地址");return new {sources=choices};}
    static int Main(){Console.InputEncoding=Encoding.UTF8;Console.OutputEncoding=new UTF8Encoding(false);ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;try{var p=Obj(Json.DeserializeObject(Console.In.ReadToEnd()));string access=Val(p,"access"),action=Val(p,"action");if(String.IsNullOrEmpty(access))throw new Exception("请先登录115");object result;if(action=="list")result=List(Val(p,"cid"),access);else if(action=="resolve")result=Resolve(Val(p,"pick"),access,String.Equals(Val(p,"originalOnly"),"True",StringComparison.OrdinalIgnoreCase));else throw new Exception("未知挂载操作");Console.Write(Json.Serialize(result));return 0;}catch(Exception e){Console.Write(Json.Serialize(new {error=e.Message}));return 1;}}
}
