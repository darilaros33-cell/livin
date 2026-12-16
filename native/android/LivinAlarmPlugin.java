package com.darilaros.livin;

import android.app.AlarmManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.database.Cursor;
import android.media.RingtoneManager;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import org.json.*;

@CapacitorPlugin(name = "LivinAlarm")
public class LivinAlarmPlugin extends Plugin {
  private static final String PREFS = "livin_native_alarms";
  private static final String KEY = "alarms";

  @PluginMethod public void canScheduleExactAlarms(PluginCall call) {
    AlarmManager am=(AlarmManager)getContext().getSystemService(Context.ALARM_SERVICE);
    JSObject out=new JSObject();out.put("allowed",Build.VERSION.SDK_INT<31||am.canScheduleExactAlarms());call.resolve(out);
  }
  @PluginMethod public void requestExactAlarmAccess(PluginCall call) {
    if(Build.VERSION.SDK_INT<31){JSObject o=new JSObject();o.put("allowed",true);call.resolve(o);return;}
    AlarmManager am=(AlarmManager)getContext().getSystemService(Context.ALARM_SERVICE);
    if(am.canScheduleExactAlarms()){JSObject o=new JSObject();o.put("allowed",true);call.resolve(o);return;}
    try{Intent i=new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM,Uri.parse("package:"+getContext().getPackageName()));startActivityForResult(call,i,"exactAccessResult");}
    catch(Exception e){call.reject("Could not open exact alarm access settings",e);}
  }
  @ActivityCallback private void exactAccessResult(PluginCall call,ActivityResult result){
    if(call==null)return;AlarmManager am=(AlarmManager)getContext().getSystemService(Context.ALARM_SERVICE);
    JSObject o=new JSObject();o.put("allowed",Build.VERSION.SDK_INT<31||am.canScheduleExactAlarms());call.resolve(o);
  }
  @PluginMethod public void listSounds(PluginCall call){
    JSArray sounds=new JSArray();String[] names={"Classic Bell","Digital Beep","Gentle Rise","Morning Birds","Deep Alarm","Radar","Piano Wake","Classic Clock","Energetic","Aurora"};
    for(int i=0;i<names.length;i++){JSObject item=new JSObject();item.put("title",names[i]);item.put("uri","android.resource://"+getContext().getPackageName()+"/raw/livin_alarm_"+String.format(java.util.Locale.US,"%02d",i+1));sounds.put(item);}
    JSObject out=new JSObject();out.put("sounds",sounds);call.resolve(out);
  }
  @PluginMethod public void pickAudio(PluginCall call){
    Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT);i.addCategory(Intent.CATEGORY_OPENABLE);i.setType("audio/*");i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION|Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);startActivityForResult(call,i,"audioPicked");
  }
  @ActivityCallback private void audioPicked(PluginCall call,ActivityResult result){
    if(call==null)return;
    if(result.getResultCode()!=android.app.Activity.RESULT_OK||result.getData()==null||result.getData().getData()==null){JSObject o=new JSObject();o.put("cancelled",true);call.resolve(o);return;}
    Uri uri=result.getData().getData();try{getContext().getContentResolver().takePersistableUriPermission(uri,Intent.FLAG_GRANT_READ_URI_PERMISSION);}catch(Exception ignored){}
    JSObject o=new JSObject();o.put("cancelled",false);o.put("uri",uri.toString());o.put("name",uri.getLastPathSegment());call.resolve(o);
  }
  @PluginMethod public void getAlarms(PluginCall call){
    try{JSArray alarms=new JSArray();JSONArray stored=readAlarms();for(int i=0;i<stored.length();i++)alarms.put(new JSObject(stored.getJSONObject(i).toString()));JSObject o=new JSObject();o.put("alarms",alarms);call.resolve(o);}catch(Exception e){call.reject("Could not read saved alarms",e);}
  }
  @PluginMethod public void saveAlarm(PluginCall call){
    JSObject alarm=call.getObject("alarm");if(alarm==null){call.reject("Alarm data is missing");return;}
    try{JSONArray all=readAlarms(),next=new JSONArray();String id=alarm.getString("id");for(int i=0;i<all.length();i++){JSONObject a=all.getJSONObject(i);if(!id.equals(a.optString("id")))next.put(a);}next.put(new JSONObject(alarm.toString()));writeAlarms(getContext(),next);scheduleOne(getContext(),new JSONObject(alarm.toString()));JSObject o=new JSObject();o.put("saved",true);call.resolve(o);}
    catch(Exception e){call.reject("Could not save alarm",e);}
  }
  @PluginMethod public void syncAlarms(PluginCall call){
    try{JSONArray incoming=new JSONArray(call.getArray("alarms").toString());cancelAll(getContext());writeAlarms(getContext(),incoming);for(int i=0;i<incoming.length();i++)scheduleOne(getContext(),incoming.getJSONObject(i));JSObject o=new JSObject();o.put("synced",true);call.resolve(o);}
    catch(Exception e){call.reject("Could not sync alarms",e);}
  }
  @PluginMethod public void deleteAlarm(PluginCall call){
    String id=call.getString("id");try{JSONArray all=readAlarms(),next=new JSONArray();for(int i=0;i<all.length();i++){JSONObject a=all.getJSONObject(i);if(!id.equals(a.optString("id")))next.put(a);}writeAlarms(getContext(),next);cancel(getContext(),id);JSObject o=new JSObject();o.put("deleted",true);call.resolve(o);}
    catch(Exception e){call.reject("Could not delete alarm",e);}
  }
  @PluginMethod public void openAppSettings(PluginCall call){
    try{Intent i=new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,Uri.parse("package:"+getContext().getPackageName()));i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);getContext().startActivity(i);call.resolve();}
    catch(Exception e){call.reject("Could not open Android app settings",e);}
  }
  static JSONArray readAlarms(Context c){try{return new JSONArray(c.getSharedPreferences(PREFS,0).getString(KEY,"[]"));}catch(Exception e){return new JSONArray();}}
  private JSONArray readAlarms(){return readAlarms(getContext());}
  static void writeAlarms(Context c,JSONArray a){c.getSharedPreferences(PREFS,0).edit().putString(KEY,a.toString()).apply();}
  static long nextOccurrence(JSONObject a,long now){
    try{String[] p=a.optString("time","07:00").split(":");java.util.Calendar c=java.util.Calendar.getInstance();c.setTimeInMillis(now);c.set(java.util.Calendar.HOUR_OF_DAY,Integer.parseInt(p[0]));c.set(java.util.Calendar.MINUTE,Integer.parseInt(p[1]));c.set(java.util.Calendar.SECOND,0);c.set(java.util.Calendar.MILLISECOND,0);JSONArray days=a.optJSONArray("repeatDays");
      if(days==null||days.length()==0){if(c.getTimeInMillis()<=now)c.add(java.util.Calendar.DATE,1);return c.getTimeInMillis();}
      for(int d=0;d<8;d++){int dow=c.get(java.util.Calendar.DAY_OF_WEEK)-1;boolean match=false;for(int j=0;j<days.length();j++)if(days.optInt(j,-1)==dow)match=true;if(match&&c.getTimeInMillis()>now)return c.getTimeInMillis();c.add(java.util.Calendar.DATE,1);}
    }catch(Exception ignored){}return 0;
  }
  static void scheduleOne(Context c,JSONObject a){
    try{if(!a.optBoolean("enabled",true))return;long at=a.optLong("nextAt",0);if(at<=System.currentTimeMillis())at=nextOccurrence(a,System.currentTimeMillis());if(at<=0)return;
      Intent i=new Intent(c,AlarmReceiver.class).setAction(AlarmReceiver.RING).putExtra("alarmId",a.optString("id"));
      android.app.PendingIntent pi=android.app.PendingIntent.getBroadcast(c,a.optString("id").hashCode(),i,android.app.PendingIntent.FLAG_UPDATE_CURRENT|android.app.PendingIntent.FLAG_IMMUTABLE);
      AlarmManager am=(AlarmManager)c.getSystemService(Context.ALARM_SERVICE);if(Build.VERSION.SDK_INT>=23)am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,at,pi);else am.setExact(AlarmManager.RTC_WAKEUP,at,pi);
    }catch(SecurityException e){throw e;}catch(Exception e){android.util.Log.e("LIVIN","Alarm schedule failed",e);}
  }
  static void cancel(Context c,String id){
    for(String action:new String[]{AlarmReceiver.RING,AlarmReceiver.RING_CYCLE}){Intent i=new Intent(c,AlarmReceiver.class).setAction(action).putExtra("alarmId",id);int requestCode=AlarmReceiver.RING_CYCLE.equals(action)?(id.hashCode()^0xA11A):id.hashCode();android.app.PendingIntent pi=android.app.PendingIntent.getBroadcast(c,requestCode,i,android.app.PendingIntent.FLAG_NO_CREATE|android.app.PendingIntent.FLAG_IMMUTABLE);if(pi!=null){((AlarmManager)c.getSystemService(Context.ALARM_SERVICE)).cancel(pi);pi.cancel();}}
  }
  static void cancelAll(Context c){JSONArray all=readAlarms(c);for(int i=0;i<all.length();i++)cancel(c,all.optJSONObject(i).optString("id"));}
}
