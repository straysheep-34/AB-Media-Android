package com.abmedia.android;

import android.content.Context;
import android.webkit.WebResourceResponse;
import org.json.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;
import java.util.regex.*;

/** One active detail preview job, independent of playback and the WebView request pool. */
final class TimelineController {
    private final Context context;private final Cloud cloud;
    private final ThreadPoolExecutor worker=new ThreadPoolExecutor(1,1,0L,TimeUnit.MILLISECONDS,new LinkedBlockingQueue<>());
    private Job current;
    private static final class Job {final String pick;final int count;volatile String state="loading",error="";Future<?> future;Job(String p,int c){pick=p;count=c;}}
    TimelineController(Context c,Cloud cloud){this.context=c.getApplicationContext();this.cloud=cloud;}
    static int count(JSONObject p){int n=p.optInt("count",6);return n==4||n==6||n==8||n==12?n:6;}
    synchronized JSONObject start(JSONObject p)throws Exception{
        String pick=p.optString("pickCode");int count=count(p);File dir=TimelineFrames.directory(context,pick,count);
        if(TimelineFrames.complete(dir,count)&&TimelineFrames.cachedDuration(dir,0)>0)return snapshot(pick,count);
        if(current!=null&&current.pick.equals(pick)&&current.count==count&&"loading".equals(current.state))return snapshot(pick,count);
        cancelCurrent();Job j=new Job(pick,count);current=j;
        j.future=worker.submit(()->{try{String url=cloud.originalUrl(pick);if(Thread.currentThread().isInterrupted())return;TimelineFrames.generate(context,pick,url,count,0);j.state=TimelineFrames.complete(dir,count)?"ready":"partial";if("partial".equals(j.state))j.error="部分时间点无法解码，可重试剩余截图";}catch(Exception e){j.state="error";j.error="原画暂时无法取帧（网络随机读取或视频格式不支持），可重试";}});
        return snapshot(pick,count);
    }
    synchronized JSONObject status(JSONObject p){return snapshot(p.optString("pickCode"),count(p));}
    private JSONObject snapshot(String pick,int count){File dir=TimelineFrames.directory(context,pick,count);long duration=TimelineFrames.cachedDuration(dir,0);JSONArray frames=new JSONArray();if(duration>0)for(int i=0;i<count;i++)if(TimelineFrames.image(dir,i).length()>0)frames.put(Cloud.obj("index",i,"seconds",TimelineFrames.time(duration,count,i)/1000.0,"url","/timeline/"+pick+"/"+count+"/"+i+".webp"));String state=frames.length()==count?"ready":"idle",error="";if(current!=null&&current.pick.equals(pick)&&current.count==count&&!"ready".equals(state)){state=current.state;error=current.error;}return Cloud.obj("state",state,"frames",frames,"error",error,"count",count);}
    WebResourceResponse image(String path){Matcher m=Pattern.compile("^/timeline/([A-Za-z0-9_-]{1,128})/(4|6|8|12)/([0-9]{1,2})\\.webp$").matcher(path);if(!m.matches())return null;try{int count=Integer.parseInt(m.group(2)),i=Integer.parseInt(m.group(3));if(i>=count)return null;File f=TimelineFrames.image(TimelineFrames.directory(context,m.group(1),count),i);if(!f.isFile()||f.length()==0)return null;return new WebResourceResponse("image/webp",null,200,"OK",Collections.singletonMap("Cache-Control","no-store"),new FileInputStream(f));}catch(IOException e){return null;}}
    private void cancelCurrent(){if(current!=null&&current.future!=null){current.future.cancel(true);worker.purge();}}
    synchronized void close(){cancelCurrent();worker.shutdownNow();}
}
