package com.abmedia.android;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.*;
import androidx.webkit.*;
import org.json.*;
import java.io.*;
import java.util.*;
import java.util.concurrent.*;

public class MainActivity extends Activity {
    static final String ORIGIN="https://appassets.androidplatform.net";
    static MainActivity current;
    private WebView web;
    private Cloud cloud;
    private TimelineController timeline;
    private final ExecutorService executor=Executors.newFixedThreadPool(5);
    @Override public void onCreate(Bundle state){super.onCreate(state);current=this;cloud=new Cloud(this);timeline=new TimelineController(this,cloud);web=new WebView(this);setContentView(web);web.setBackgroundColor(0xff121215);
        WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setMediaPlaybackRequiresUserGesture(true);
        WebViewAssetLoader loader=new WebViewAssetLoader.Builder().addPathHandler("/assets/",new WebViewAssetLoader.AssetsPathHandler(this)).build();
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req){Uri u=req.getUrl();if(!ORIGIN.equals(u.getScheme()+"://"+u.getHost()))return null;
                if(u.getPath()!=null&&u.getPath().startsWith("/timeline/")){WebResourceResponse image=timeline.image(u.getPath());return image!=null?image:new WebResourceResponse("text/plain","UTF-8",404,"Not Found",Collections.emptyMap(),new ByteArrayInputStream(new byte[0]));}
                if(u.getPath().equals("/web/lixian/master/")||u.getPath().equals("/")){try{Map<String,String> h=new HashMap<>();h.put("Content-Security-Policy","frame-src 'none'; object-src 'none'; base-uri 'self'");return new WebResourceResponse("text/html","UTF-8",200,"OK",h,getAssets().open("desktop.html"));}catch(IOException e){return null;}}
                return loader.shouldInterceptRequest(u);}
            @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest req){return !ORIGIN.equals(req.getUrl().getScheme()+"://"+req.getUrl().getHost());}
        });
        if(!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)){setContentView(new android.widget.TextView(this){{setText("请更新 Android System WebView 后重试");}});return;}
        WebViewCompat.addWebMessageListener(web,"ABNative",Collections.singleton(ORIGIN),(view,message,source,isMain,reply)->{if(!isMain)return;String data=message.getData();if(data==null||data.length()>24*1024*1024)return;executor.execute(()->handle(data,reply));});
        web.loadUrl(ORIGIN+"/web/lixian/master/");
    }
    private void handle(String raw,JavaScriptReplyProxy reply){JSONObject answer=new JSONObject();try{JSONObject msg=new JSONObject(raw);answer.put("id",msg.getString("id"));String action=msg.getString("action");JSONObject p=msg.optJSONObject("data");if(p==null)p=new JSONObject();
        if(action.equals("play")){JSONObject resolved=cloud.resolve(p);String filename=p.optString("fileName","");if(!filename.isEmpty()&&filename.length()<2048)resolved.put("title",filename);runOnUiThread(()->{Intent i=new Intent(this,PlayerActivity.class);i.putExtra("media",resolved.toString());startActivity(i);});answer.put("result",Cloud.obj("started",true));}
        else if(action.equals("subtitle/results")){JSONObject result=p;runOnUiThread(()->{if(PlayerActivity.current!=null)PlayerActivity.current.subtitleResults(result);});answer.put("result",Cloud.obj("ok",true));}
        else if(action.equals("metadata"))answer.put("response",cloud.metadata(p));
        else if(action.equals("metadata/config")){cloud.metadataSettings.load(p.getJSONObject("sources"),true);answer.put("result",Cloud.obj("ok",true));}
        else if(action.equals("metadata/test"))answer.put("result",cloud.testMetadata(p.getString("id")));
        else if(action.equals("timeline/start"))answer.put("result",timeline.start(p));
        else if(action.equals("timeline/status"))answer.put("result",timeline.status(p));
        else answer.put("result",cloud.action(action,p));
    }catch(Exception e){try{answer.put("id",new JSONObject(raw).optString("id"));answer.put("error",e.getMessage()==null?"操作失败":e.getMessage());}catch(Exception ignored){}}
        runOnUiThread(()->reply.postMessage(answer.toString()));
    }
    void searchSubtitles(String pick,String title,long duration){web.evaluateJavascript("window.ABSearchSubtitles && window.ABSearchSubtitles("+JSONObject.quote(pick)+","+JSONObject.quote(title)+","+duration+")",null);}
    void refreshPlayback(String pick,java.util.function.Consumer<JSONObject> done,Runnable failed){executor.execute(()->{try{JSONObject result=cloud.resolve(Cloud.obj("pickCode",pick));runOnUiThread(()->done.accept(result));}catch(Exception e){runOnUiThread(failed);}});}
    @Override public void onBackPressed(){if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();}
    @Override protected void onDestroy(){if(current==this)current=null;if(timeline!=null)timeline.close();executor.shutdownNow();if(web!=null)web.destroy();super.onDestroy();}
}
