package com.darilaros.livin;
import android.content.*;import android.app.*;import android.os.*;import org.json.*;import java.util.*;
public class AlarmReceiver extends BroadcastReceiver {
 public static final String RING="com.darilaros.livin.ALARM_RING",STOP="com.darilaros.livin.ALARM_STOP";
 @Override public void onReceive(Context c,Intent in){
  String id=in.getStringExtra("alarmId"); if(id==null)return;
  if(STOP.equals(in.getAction())){c.stopService(new Intent(c,AlarmPlaybackService.class));return;}
  try{
   JSONObject alarm=null;JSONArray all=LivinAlarmPlugin.readAlarms(c);
   for(int i=0;i<all.length();i++){JSONObject a=all.getJSONObject(i);if(id.equals(a.optString("id"))&&a.optBoolean("enabled",true)){alarm=a;break;}}
   if(alarm==null)return;
   long now=System.currentTimeMillis(),end=in.getLongExtra("alarmEndAt",0); if(end==0)end=now+60L*60L*1000L;
   Intent service=new Intent(c,AlarmPlaybackService.class).putExtra("alarmId",id).putExtra("soundUri",alarm.optString("soundUri","")).putExtra("label",alarm.optString("label","Alarm"));
   if(Build.VERSION.SDK_INT>=26)c.startForegroundService(service);else c.startService(service);
   scheduleStop(c,id,now+60_000L);
   long next=now+6L*60L*1000L;
   if(next<end)scheduleRing(c,id,next,end);
   scheduleNextOccurrence(c,alarm,now);
  }catch(Exception e){android.util.Log.e("LIVIN","Alarm receiver failed",e);}
 }
 static void scheduleRing(Context c,String id,long at,long end){Intent i=new Intent(c,AlarmReceiver.class).setAction(RING).putExtra("alarmId",id).putExtra("alarmEndAt",end);PendingIntent p=PendingIntent.getBroadcast(c,id.hashCode(),i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);if(Build.VERSION.SDK_INT>=23)am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,p);else am.setExact(AlarmManager.RTC_WAKEUP,at,p);}
 static void scheduleStop(Context c,String id,long at){Intent i=new Intent(c,AlarmReceiver.class).setAction(STOP).putExtra("alarmId",id);PendingIntent p=PendingIntent.getBroadcast(c,id.hashCode()^0x55aa,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);if(Build.VERSION.SDK_INT>=23)am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,p);else am.setExact(AlarmManager.RTC_WAKEUP,at,p);}
 static void scheduleNextOccurrence(Context c,JSONObject a,long now){
  try{JSONArray days=a.optJSONArray("repeatDays");if(days==null||days.length()==0){a.put("enabled",false);}else{long next=LivinAlarmPlugin.nextOccurrence(a,now+1000);a.put("nextAt",next);}JSONArray all=LivinAlarmPlugin.readAlarms(c),out=new JSONArray();for(int i=0;i<all.length();i++){JSONObject x=all.getJSONObject(i);if(x.optString("id").equals(a.optString("id")))x=a;out.put(x);}LivinAlarmPlugin.writeAlarms(c,out);if(a.optBoolean("enabled",false))LivinAlarmPlugin.scheduleOne(c,a);}catch(Exception e){android.util.Log.e("LIVIN","Could not schedule next alarm",e);}
 }
}
