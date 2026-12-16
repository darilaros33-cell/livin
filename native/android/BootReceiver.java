package com.darilaros.livin;
import android.content.*;import org.json.*;
public class BootReceiver extends BroadcastReceiver {
 @Override public void onReceive(Context c,Intent i){
  if(Intent.ACTION_BOOT_COMPLETED.equals(i.getAction())||"android.intent.action.TIME_SET".equals(i.getAction())||"android.intent.action.TIMEZONE_CHANGED".equals(i.getAction())){
   try{JSONArray all=LivinAlarmPlugin.readAlarms(c);long now=System.currentTimeMillis();
    for(int n=0;n<all.length();n++){JSONObject a=all.getJSONObject(n);if(!a.optBoolean("enabled",true))continue;JSONArray days=a.optJSONArray("repeatDays");
     if((days==null||days.length()==0)&&a.optLong("nextAt",0)>0&&a.optLong("nextAt",0)<=now){a.put("enabled",false);continue;}
     long next=LivinAlarmPlugin.nextOccurrence(a,now);a.put("nextAt",next);LivinAlarmPlugin.scheduleOne(c,a);
    }LivinAlarmPlugin.writeAlarms(c,all);
   }catch(Exception e){android.util.Log.e("LIVIN","Alarm restore failed",e);}
  }
 }
}
