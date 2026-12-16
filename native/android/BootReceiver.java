package com.darilaros.livin;
import android.content.*;import android.app.*;import org.json.*;
public class BootReceiver extends BroadcastReceiver {
 @Override public void onReceive(Context c,Intent i){if(Intent.ACTION_BOOT_COMPLETED.equals(i.getAction())||"android.intent.action.TIME_SET".equals(i.getAction())||"android.intent.action.TIMEZONE_CHANGED".equals(i.getAction())){try{JSONArray all=LivinAlarmPlugin.readAlarms(c);for(int n=0;n<all.length();n++){JSONObject a=all.getJSONObject(n);if(a.optBoolean("enabled",true)){long next=LivinAlarmPlugin.nextOccurrence(a,System.currentTimeMillis());a.put("nextAt",next);LivinAlarmPlugin.scheduleOne(c,a);}}LivinAlarmPlugin.writeAlarms(c,all);}catch(Exception e){android.util.Log.e("LIVIN","Alarm restore failed",e);}}}
}
