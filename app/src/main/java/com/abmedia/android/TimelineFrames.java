package com.abmedia.android;

import android.content.Context;
import android.graphics.Bitmap;
import android.media.MediaMetadataRetriever;
import android.os.Build;
import java.io.*;
import java.util.*;

/** Local, small preview frames; uses the same authorized original as playback. */
final class TimelineFrames {
    static File directory(Context c,String pick,int count){
        if(!pick.matches("[A-Za-z0-9_-]{1,128}"))throw new IllegalArgumentException("Invalid media id");
        return new File(new File(c.getFilesDir(),"timeline-v1"),pick+"-"+count);
    }
    static long time(long duration,int count,int index){return duration/10*2 + (long)(duration*0.6*index/count);}
    static File image(File dir,int index){return new File(dir,index+".webp");}
    static boolean complete(File dir,int count){for(int i=0;i<count;i++)if(image(dir,i).length()==0)return false;return true;}
    static long generate(Context c,String pick,String url,int count,long duration)throws Exception{
        File dir=directory(c,pick,count);if(!dir.mkdirs()&&!dir.isDirectory())throw new IOException("无法创建截图缓存");
        MediaMetadataRetriever retriever=new MediaMetadataRetriever();
        TimelineRangeSource data=new TimelineRangeSource(url);
        try{
            data.getSize();retriever.setDataSource(data);
            String d=retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION);if(d!=null)duration=Long.parseLong(d);
            if(duration<=0)throw new IOException("无法读取视频时长");
            try(DataOutputStream out=new DataOutputStream(new FileOutputStream(new File(dir,"duration")))){out.writeLong(duration);}
            for(int i=0;i<count;i++){
                if(Thread.currentThread().isInterrupted())throw new InterruptedIOException();
                File target=image(dir,i);if(target.length()>0)continue;
                long micros=time(duration,count,i)*1000;
                Bitmap frame=Build.VERSION.SDK_INT>=27?retriever.getScaledFrameAtTime(micros,MediaMetadataRetriever.OPTION_CLOSEST_SYNC,480,270):retriever.getFrameAtTime(micros,MediaMetadataRetriever.OPTION_CLOSEST_SYNC);
                if(frame==null)continue;
                File tmp=File.createTempFile("frame-",".tmp",dir);
                try{Bitmap scaled=frame;if(frame.getWidth()>480||frame.getHeight()>270){float ratio=Math.min(480f/frame.getWidth(),270f/frame.getHeight());scaled=Bitmap.createScaledBitmap(frame,Math.max(1,Math.round(frame.getWidth()*ratio)),Math.max(1,Math.round(frame.getHeight()*ratio)),true);}
                    try(FileOutputStream out=new FileOutputStream(tmp)){if(!scaled.compress(Bitmap.CompressFormat.WEBP,80,out))throw new IOException("截图压缩失败");}finally{if(scaled!=frame)scaled.recycle();}
                    if(!tmp.renameTo(target))throw new IOException("截图保存失败");
                }finally{frame.recycle();tmp.delete();}
            }
            return duration;
        }finally{data.close();retriever.release();}
    }
    static long cachedDuration(File dir,long fallback){try(DataInputStream in=new DataInputStream(new FileInputStream(new File(dir,"duration")))){return in.readLong();}catch(IOException e){return fallback;}}
}
