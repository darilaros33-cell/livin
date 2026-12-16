package com.darilaros.livin;

import android.app.AlarmManager;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import android.database.Cursor;
import android.media.RingtoneManager;
import android.media.Ringtone;
import android.content.SharedPreferences;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;
import org.json.*;
import java.util.*;

@CapacitorPlugin(name = "LivinAlarm")
public class LivinAlarmPlugin extends Plugin {
  private static final String PREFS = "livin_native_alarms";
  private static final String KEY = "alarms";

  @PluginMethod public void canScheduleExactAlarms(PluginCall call) {
    AlarmManager am = (AlarmManager)getContext().getSystemService(Context.ALARM_SERVICE);
    boolean allowed = Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms();
    JSObject out = new JSObject(); out.put("allowed", allowed); call.resolve(out);
  }

  @PluginMethod public void requestExactAlarmAccess(PluginCall call) {
    if (Build.VERSION.SDK_INT < 31) { JSObject o=new JSObject();o.put("allowed",true);call.resolve(o);return; }
    AlarmManager am=(AlarmManager)getContext().getSystemService(Context.ALARM_SERVICE);
    if(am.canScheduleExactAlarms()){JSObject o=new JSObject();o.put("allowed",true);call.resolve(o);return;}
    try { Intent i=new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM, Uri.parse("package:"+getContext().getPackageName())); startActivityForResult(call,i,"exactAccessResult"); }
    catch(Exception e){call.reject("Could not open exact alarm access settings",e);}
  }
  @ActivityCallback private void exactAccessResult(PluginCall call, ActivityResult result) {
    if(call==null)return; AlarmManager am=(AlarmManager)getContext().getSystemService(Context.ALARM_SERVICE);
    JSObject o=new JSObject();o.put("allowed",Build.VERSION.SDK_INT<31||am.canScheduleExactAlarms());call.resolve(o);
  }

  @PluginMethod public void listSounds(PluginCall call) {
    JSArray sounds=new JSArray();
    String[] names={"Classic Bell","Digital Beep","Gentle Rise","Morning Birds","Deep Alarm","Radar","Piano Wake","Classic Clock","Energetic","Aurora"};
    for(int i=0;i<names.length;i++){JSObject item=new JSObject();item.put("title",names[i]);item.put("uri","android.resource://"+getContext().getPackageName()+"/raw/livin_alarm_"+String.format(java.util.Locale.US,"%02d",i+1));sounds.put(item);}
    JSObject o=new JSObject();o.put("sounds",sounds);call.resolve(o);
  }

