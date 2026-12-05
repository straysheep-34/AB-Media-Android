package com.abmedia.android;

import android.content.Context;
import android.content.SharedPreferences;
import org.json.*;
import java.io.IOException;
import java.net.*;
import java.util.*;

/** User-selected public metadata endpoints. No cloud authorization is used here. */
final class MetadataSettings {
    private static final Map<String,String> DEFAULTS=new LinkedHashMap<>();
    static {DEFAULTS.put("AVMOO","avmoo.shop");DEFAULTS.put("JavLibrary","www.javlibrary.com");DEFAULTS.put("JavBus","www.javbus.com");DEFAULTS.put("JavDB","javdb.com");DEFAULTS.put("MissAV","missav.ws");DEFAULTS.put("Jav321","jp.jav321.com");DEFAULTS.put("AVBASE","www.avbase.net");DEFAULTS.put("MGStage","www.mgstage.com");DEFAULTS.put("FD2PPV","fd2ppv.cc");DEFAULTS.put("FC2Official","adult.contents.fc2.com");DEFAULTS.put("FANZA","api.video.dmm.co.jp");DEFAULTS.put("AVDB","avdbapi.com");}
    private final SharedPreferences prefs;private volatile Map<String,String> overrides=Collections.emptyMap();
    MetadataSettings(Context c){prefs=c.getSharedPreferences("metadata_sources",Context.MODE_PRIVATE);try{load(new JSONObject(prefs.getString("urls","{}")),false);}catch(Exception ignored){}}
    private static String canonical(String host){return host.toLowerCase(Locale.ROOT).replaceFirst("^www\\.","");}
    private static String validate(String input)throws Exception{URL u=new URL(input);String host=u.getHost().toLowerCase(Locale.ROOT);if(!"https".equals(u.getProtocol())||u.getUserInfo()!=null||u.getPort()!=-1||!host.matches("[a-z0-9-]+(?:\\.[a-z0-9-]+)+")||host.matches("[0-9.]+")||u.getQuery()!=null||u.getRef()!=null||(!u.getPath().isEmpty()&&!u.getPath().equals("/")))throw new IOException("请填写公开 HTTPS 网站域名，不含路径或账号信息");return host;}
    synchronized void load(JSONObject entries,boolean save)throws Exception{Map<String,String> out=new HashMap<>();JSONObject stored=new JSONObject();for(Map.Entry<String,String> def:DEFAULTS.entrySet()){JSONObject item=entries.optJSONObject(def.getKey());if(item==null)continue;String host=validate(item.optString("url","https://"+def.getValue()));if(!host.equals(def.getValue()))out.put(def.getKey(),host);stored.put(def.getKey(),Cloud.obj("url","https://"+host));}overrides=Collections.unmodifiableMap(out);if(save)prefs.edit().putString("urls",stored.toString()).apply();}
    URL rewrite(URL original)throws Exception{for(Map.Entry<String,String> e:DEFAULTS.entrySet()){if(canonical(original.getHost()).equals(canonical(e.getValue()))){String host=overrides.get(e.getKey());if(host!=null){checkPublic(host);return new URL("https",host,original.getFile());}break;}}return original;}
    boolean permits(String host)throws Exception{if(!overrides.containsValue(host))return false;checkPublic(host);return true;}
    URL testUrl(String id)throws Exception{String host=overrides.getOrDefault(id,DEFAULTS.get(id));if(host==null)throw new IOException("未知刮削源");checkPublic(host);return new URL("https://"+host+"/");}
    private static void checkPublic(String host)throws Exception{for(InetAddress a:InetAddress.getAllByName(host)){byte[] b=a.getAddress();boolean reserved=a.isAnyLocalAddress()||a.isLoopbackAddress()||a.isLinkLocalAddress()||a.isSiteLocalAddress()||a.isMulticastAddress();if(b.length==4){int x=b[0]&255,y=b[1]&255;reserved|=x==0||x==10||x==127||x>=224||(x==100&&y>=64&&y<=127)||(x==169&&y==254)||(x==172&&y>=16&&y<=31)||(x==192&&y==168)||(x==198&&(y==18||y==19));}else if(b.length==16){reserved|=(b[0]&0xfe)==0xfc;}if(reserved)throw new IOException("刮削源必须指向公开网络");}}
}
