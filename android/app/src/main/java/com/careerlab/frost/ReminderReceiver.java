package com.careerlab.frost;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.BitmapFactory;
import android.os.Build;
import java.time.LocalDate;
import java.time.ZonedDateTime;

public final class ReminderReceiver extends BroadcastReceiver {
    static final String PREFS = "frost_reminders", CHANNEL="daily_learning", ACTION="com.careerlab.frost.REMIND";
    static final int ALARM=71, NOTIFICATION=72;
    static SharedPreferences prefs(Context c){return c.getSharedPreferences(PREFS, Context.MODE_PRIVATE);}
    static PendingIntent alarmIntent(Context c){
        return PendingIntent.getBroadcast(c,ALARM,new Intent(c,ReminderReceiver.class).setAction(ACTION),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
    }
    static void channel(Context c){
        NotificationManager n=c.getSystemService(NotificationManager.class);
        NotificationChannel ch=new NotificationChannel(CHANNEL,"Frost learning reminders",NotificationManager.IMPORTANCE_DEFAULT);
        ch.setDescription("Hourly reminders until you reach your daily learning goal.");
        n.createNotificationChannel(ch);
    }
    static boolean canNotify(Context c){
        return (Build.VERSION.SDK_INT<33||c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)==PackageManager.PERMISSION_GRANTED)&&c.getSystemService(NotificationManager.class).areNotificationsEnabled();
    }
    static void configure(Context c,boolean enabled,int start,int end,String completed){
        start=Math.max(0,Math.min(23,start));end=Math.max(start,Math.min(23,end));
        SharedPreferences p=prefs(c);
        String day=LocalDate.now().toString();
        String old=p.getString("completed","");
        // A completed day stays completed even when another tab reports outdated progress.
        if(day.equals(old)&&!day.equals(completed))completed=old;
        boolean changed=enabled!=p.getBoolean("enabled",false)||start!=p.getInt("start",8)||end!=p.getInt("end",23)||!completed.equals(old);
        p.edit().putBoolean("enabled",enabled).putInt("start",start).putInt("end",end).putString("completed",completed).apply();
        if(day.equals(completed)||!enabled)c.getSystemService(NotificationManager.class).cancel(NOTIFICATION);
        if(changed||!p.getBoolean("scheduled",false))schedule(c);
    }
    static void schedule(Context c){
        SharedPreferences p=prefs(c);AlarmManager am=c.getSystemService(AlarmManager.class);PendingIntent pi=alarmIntent(c);am.cancel(pi);
        if(!p.getBoolean("enabled",false)){p.edit().putBoolean("scheduled",false).apply();return;}
        ZonedDateTime now=ZonedDateTime.now(),next=now.plusHours(1).withMinute(0).withSecond(0).withNano(0);
        int start=p.getInt("start",8),end=p.getInt("end",23);
        if(now.toLocalDate().toString().equals(p.getString("completed","")))next=now.plusDays(1).withHour(start).withMinute(0).withSecond(0).withNano(0);
        else if(next.getHour()<start)next=next.withHour(start);
        else if(next.getHour()>end)next=next.plusDays(1).withHour(start);
        // Inexact alarm supports doze without requiring exact alarm privileges.
        am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,next.toInstant().toEpochMilli(),pi);
        p.edit().putBoolean("scheduled",true).apply();
    }
    static void send(Context c,boolean test){
        if(!canNotify(c))return;
        channel(c);int h=ZonedDateTime.now().getHour();String message=test?"Frost is ready! Your reminder is working.":h>=22?"Almost midnight! Finish your daily goal to keep the streak alive.":h>=18?"Evening check-in. Frost is waiting for your next lesson!":"Keep your GenAI streak going with a quick learning session.";
        PendingIntent open=PendingIntent.getActivity(c,0,new Intent(c,MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP|Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);
        Notification n=new Notification.Builder(c,CHANNEL).setContentTitle("Frost • Career Lab").setContentText(message).setStyle(new Notification.BigTextStyle().bigText(message)).setSmallIcon(R.drawable.ic_notification).setLargeIcon(BitmapFactory.decodeResource(c.getResources(),R.drawable.frost)).setContentIntent(open).setAutoCancel(true).setOnlyAlertOnce(false).build();
        c.getSystemService(NotificationManager.class).notify(NOTIFICATION,n);
    }
    @Override public void onReceive(Context c,Intent i){
        if(ACTION.equals(i.getAction())){
            SharedPreferences p=prefs(c);int hour=ZonedDateTime.now().getHour();
            if(p.getBoolean("enabled",false)&&!LocalDate.now().toString().equals(p.getString("completed",""))&&hour>=p.getInt("start",8)&&hour<=p.getInt("end",23))send(c,false);
        }
        schedule(c);
    }
}
