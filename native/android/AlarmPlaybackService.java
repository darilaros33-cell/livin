package com.darilaros.livin;
import android.app.*;import android.content.*;import android.media.*;import android.net.Uri;import android.os.*;import androidx.core.app.NotificationCompat;
public class AlarmPlaybackService extends Service {
 private MediaPlayer player;private Handler handler;private static final String CHANNEL="livin_alarm";
 @Override public void onCreate(){super.onCreate();handler=new Handler(Looper.getMainLooper());if(Build.VERSION.SDK_INT>=26){NotificationChannel c=new NotificationChannel(CHANNEL,"LIVIN alarms",NotificationManager.IMPORTANCE_HIGH);c.setDescription("Active alarm playback");((NotificationManager)getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(c);}}
 @Override public int onStartCommand(Intent intent,int flags,int startId){
  if(intent!=null&&"com.darilaros.livin.STOP_PLAYBACK".equals(intent.getAction())){stopSelf();return START_NOT_STICKY;}
  String label=intent==null?"Alarm":intent.getStringExtra("label");String uri=intent==null?"":intent.getStringExtra("soundUri");String alarmId=intent==null?"":intent.getStringExtra("alarmId");
  Intent stop=new Intent(this,AlarmReceiver.class).setAction(AlarmReceiver.STOP).putExtra("alarmId",alarmId);
  PendingIntent pi=PendingIntent.getBroadcast(this,alarmId.hashCode()^0x4c4956,stop,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
  Notification n=new NotificationCompat.Builder(this,CHANNEL).setSmallIcon(android.R.drawable.ic_lock_idle_alarm).setContentTitle(label==null?"LIVIN alarm":label).setContentText("Alarm is ringing").setPriority(NotificationCompat.PRIORITY_MAX).setCategory(NotificationCompat.CATEGORY_ALARM).setOngoing(true).addAction(android.R.drawable.ic_media_pause,"Stop",pi).build();
  startForeground(4401,n);
  if(player!=null){try{if(player.isPlaying())player.stop();}catch(Exception ignored){}player.release();player=null;}
  try{Uri sound=uri==null||uri.isEmpty()?RingtoneManager.getDefaultUri(RingtoneManager.TYPE_ALARM):Uri.parse(uri);if(sound!=null){player=new MediaPlayer();player.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_MUSIC).build());player.setWakeMode(this,PowerManager.PARTIAL_WAKE_LOCK);player.setDataSource(this,sound);player.setLooping(true);player.prepare();player.start();}}
  catch(Exception e){android.util.Log.e("LIVIN","Alarm sound failed",e);}
  handler.removeCallbacksAndMessages(null);handler.postDelayed(()->stopSelf(),60_000L);return START_NOT_STICKY;
 }
 @Override public void onDestroy(){if(handler!=null)handler.removeCallbacksAndMessages(null);if(player!=null){try{if(player.isPlaying())player.stop();}catch(Exception ignored){}player.release();player=null;}stopForeground(true);super.onDestroy();}
 @Override public IBinder onBind(Intent i){return null;}
}
