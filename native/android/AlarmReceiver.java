package com.darilaros.livin;
import android.content.*;import android.app.*;import android.os.*;import org.json.*;
public class AlarmReceiver extends BroadcastReceiver {
 public static final String RING="com.darilaros.livin.ALARM_RING",RING_CYCLE="com.darilaros.livin.ALARM_RING_CYCLE",STOP="com.darilaros.livin.ALARM_STOP";
 @Override public void onReceive(Context c,Intent in){
  String id=in.getStringExtra("alarmId");if(id==null)return;
  if(STOP.equals(in.getAction())){cancelCycle(c,id);clearActiveCycle(c,id);c.stopService(new Intent(c,AlarmPlaybackService.class));return;}
  try{
   long now=System.currentTimeMillis();boolean cycle=RING_CYCLE.equals(in.getAction());JSONObject alarm=null;JSONArray all=LivinAlarmPlugin.readAlarms(c);
   for(int i=0;i<all.length();i++){JSONObject a=all.getJSONObject(i);if(id.equals(a.optString("id"))&&(a.optBoolean("enabled",true)||(cycle&&a.optLong("activeCycleEndAt",0)>now))){alarm=a;break;}}
   if(alarm==null)return;
   long end=in.getLongExtra("alarmEndAt",0);if(end==0){end=now+60L*60L*1000L;alarm.put("activeCycleEndAt",end);saveAlarm(c,all,alarm);}
   if(cycle&&now>=end){clearActiveCycle(c,id);cancelCycle(c,id);return;}
   Intent service=new Intent(c,AlarmPlaybackService.class).putExtra("alarmId",id).putExtra("soundUri",alarm.optString("soundUri","")).putExtra("label",alarm.optString("label","Alarm"));
   if(Build.VERSION.SDK_INT>=26)c.startForegroundService(service);else c.startService(service);
   long next=now+6L*60L*1000L;if(next<end)scheduleRing(c,id,next,end);
   if(RING.equals(in.getAction()))scheduleNextOccurrence(c,alarm,now);
   if(cycle&&now>=end)clearActiveCycle(c,id);
  }catch(Exception e){android.util.Log.e("LIVIN","Alarm receiver failed",e);}
 }
 static void saveAlarm(Context c,JSONArray all,JSONObject alarm){try{JSONArray out=new JSONArray();for(int i=0;i<all.length();i++){JSONObject x=all.getJSONObject(i);if(x.optString("id").equals(alarm.optString("id")))x=alarm;out.put(x);}LivinAlarmPlugin.writeAlarms(c,out);}catch(Exception ignored){}}
 static void clearActiveCycle(Context c,String id){try{JSONArray all=LivinAlarmPlugin.readAlarms(c);for(int i=0;i<all.length();i++){JSONObject a=all.getJSONObject(i);if(id.equals(a.optString("id")))a.put("activeCycleEndAt",0);}LivinAlarmPlugin.writeAlarms(c,all);}catch(Exception ignored){}}
 static void scheduleRing(Context c,String id,long at,long end){
  Intent i=new Intent(c,AlarmReceiver.class).setAction(RING_CYCLE).putExtra("alarmId",id).putExtra("alarmEndAt",end);
  PendingIntent p=PendingIntent.getBroadcast(c,id.hashCode()^0xA11A,i,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);if(Build.VERSION.SDK_INT>=23)am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,p);else am.setExact(AlarmManager.RTC_WAKEUP,at,p);
 }
 static void cancelCycle(Context c,String id){
  Intent i=new Intent(c,AlarmReceiver.class).setAction(RING_CYCLE).putExtra("alarmId",id);
  PendingIntent p=PendingIntent.getBroadcast(c,id.hashCode()^0xA11A,i,PendingIntent.FLAG_NO_CREATE|PendingIntent.FLAG_IMMUTABLE);
  if(p!=null){((AlarmManager)c.getSystemService(Context.ALARM_SERVICE)).cancel(p);p.cancel();}
 }
 static void scheduleNextOccurrence(Context c,JSONObject a,long now){
  try{JSONArray days=a.optJSONArray("repeatDays");if(days==null||days.length()==0)a.put("enabled",false);else a.put("nextAt",LivinAlarmPlugin.nextOccurrence(a,now+1000));
   JSONArray all=LivinAlarmPlugin.readAlarms(c),out=new JSONArray();for(int i=0;i<all.length();i++){JSONObject x=all.getJSONObject(i);if(x.optString("id").equals(a.optString("id")))x=a;out.put(x);}LivinAlarmPlugin.writeAlarms(c,out);if(a.optBoolean("enabled",false))LivinAlarmPlugin.scheduleOne(c,a);
  }catch(Exception e){android.util.Log.e("LIVIN","Could not schedule next alarm",e);}
 }
}
