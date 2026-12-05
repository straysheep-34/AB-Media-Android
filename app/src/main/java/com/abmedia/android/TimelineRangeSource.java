package com.abmedia.android;

import android.media.MediaDataSource;
import java.io.*;
import java.net.*;
import java.util.*;
import java.util.regex.*;

/** Bounded random access to the authorized original; never downloads the entire movie. */
final class TimelineRangeSource extends MediaDataSource {
    private static final int BLOCK=512*1024;
    private static final long BUDGET=192L*1024*1024;
    private URL url;private long length=-1,received=0;private volatile boolean closed;
    private final Map<Long,byte[]> blocks=new LinkedHashMap<Long,byte[]>(16,.75f,true){@Override protected boolean removeEldestEntry(Map.Entry<Long,byte[]> e){return size()>12;}};
    TimelineRangeSource(String address)throws IOException{url=new URL(address);if(!"https".equals(url.getProtocol())||url.getUserInfo()!=null)throw new IOException("Invalid media URL");}
    private byte[] block(long start)throws IOException{
        if(closed||Thread.currentThread().isInterrupted())throw new InterruptedIOException();
        byte[] cached=blocks.get(start);if(cached!=null)return cached;
        if(length>=0&&start>=length)return new byte[0];
        long end=start+BLOCK-1;if(length>=0)end=Math.min(end,length-1);
        if(received+end-start+1>BUDGET)throw new IOException("Screenshot transfer limit");
        for(int redirect=0;redirect<5;redirect++){
            HttpURLConnection c=(HttpURLConnection)url.openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(12000);c.setReadTimeout(15000);c.setRequestProperty("User-Agent",Cloud.PLAYBACK_USER_AGENT);c.setRequestProperty("Accept-Encoding","identity");c.setRequestProperty("Range","bytes="+start+"-"+end);
            try{
                int code=c.getResponseCode();if(code>=300&&code<400){String location=c.getHeaderField("Location");if(location==null)throw new IOException("Missing redirect");URL next=new URL(url,location);if(!"https".equals(next.getProtocol())||next.getUserInfo()!=null)throw new IOException("Invalid redirect");url=next;continue;}
                if(code!=206)throw new IOException("Original does not support range access: HTTP "+code);
                String range=c.getHeaderField("Content-Range");Matcher m=Pattern.compile("bytes (\\d+)-(\\d+)/(\\d+)",Pattern.CASE_INSENSITIVE).matcher(range==null?"":range);
                if(!m.matches()||Long.parseLong(m.group(1))!=start)throw new IOException("Invalid Content-Range");
                long last=Long.parseLong(m.group(2)),total=Long.parseLong(m.group(3));if(last<start||last>end||total<=last||(length>=0&&total!=length))throw new IOException("Invalid range length");length=total;
                byte[] out=new byte[(int)(last-start+1)];try(InputStream in=c.getInputStream()){int off=0;while(off<out.length){if(closed||Thread.currentThread().isInterrupted())throw new InterruptedIOException();int n=in.read(out,off,out.length-off);if(n<0)throw new EOFException();off+=n;received+=n;}}
                blocks.put(start,out);return out;
            }finally{c.disconnect();}
        }
        throw new IOException("Too many redirects");
    }
    @Override public synchronized long getSize()throws IOException{if(length<0)block(0);return length;}
    @Override public synchronized int readAt(long position,byte[] buffer,int offset,int size)throws IOException{if(size==0)return 0;if(position<0)throw new IOException("Invalid position");if(position>=getSize())return -1;long start=position/BLOCK*BLOCK;byte[] b=block(start);int within=(int)(position-start);int n=Math.min(size,b.length-within);if(n<=0)return -1;System.arraycopy(b,within,buffer,offset,n);return n;}
    @Override public void close(){closed=true;}
}
