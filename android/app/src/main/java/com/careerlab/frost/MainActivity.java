package com.careerlab.frost;

import android.Manifest;
import android.app.Activity;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import java.util.ArrayList;
import java.util.Locale;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.view.WindowManager;
import android.widget.FrameLayout;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.io.InputStream;
import java.io.ByteArrayOutputStream;
import org.json.JSONObject;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

public final class MainActivity extends Activity {
    private static final String HOST="appassets.androidplatform.net", BASE="https://"+HOST+"/assets/";
    // Pinned to the provisioned project; remote pages never load in the JavaScript bridge WebView.
    private static final String CLOUD_HOST="zlubntcgvebomrnaeode.supabase.co";
    private static final Set<String> ASSETS=new HashSet<>(Arrays.asList("index.html","app.js","data.js","daily.js","style.css","mobile.css","frost.png","app-icon.png","sync-core.js","cloud-config.js","cloud.js","mobile-experience.js","mobile-experience.css","course-data.js","academy.js","academy.css"));
    private WebView web;
    private ValueCallback<Uri[]> chooser;
    private String pendingBackup;
    private boolean pendingTest;
    private TextToSpeech teacher;
    private boolean teacherReady;
    private String speechRequest;
    private static final int SPEECH_INPUT=204;
    @Override public void onCreate(Bundle state){
        super.onCreate(state);
        ReminderReceiver.channel(this);
        teacher=new TextToSpeech(this,status->{
            if(status!=TextToSpeech.SUCCESS||teacher==null)return;
            int lang=teacher.setLanguage(new Locale("en","IN"));
            if(lang==TextToSpeech.LANG_MISSING_DATA||lang==TextToSpeech.LANG_NOT_SUPPORTED)lang=teacher.setLanguage(Locale.US);
            teacherReady=lang!=TextToSpeech.LANG_MISSING_DATA&&lang!=TextToSpeech.LANG_NOT_SUPPORTED;
            teacher.setSpeechRate(0.94f);
            teacher.setOnUtteranceProgressListener(new UtteranceProgressListener(){
                @Override public void onStart(String id){}
                @Override public void onDone(String id){reportTeacher(id,true);}
                @Override public void onError(String id){reportTeacher(id,false);}
            });
        });
        // The outer native container owns insets; padding a WebView does not
        // constrain its HTML viewport or position:fixed navigation reliably.
        getWindow().setStatusBarColor(0xFF101820);
        getWindow().setNavigationBarColor(0xFF101820);
        getWindow().setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE);
        FrameLayout root=new FrameLayout(this);
        root.setBackgroundColor(0xFF101820);
        web=new WebView(this);
        web.setBackgroundColor(0xFF101820);
        root.addView(web,new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT,FrameLayout.LayoutParams.MATCH_PARENT));
        if(Build.VERSION.SDK_INT>=30){
            getWindow().setDecorFitsSystemWindows(false);
            WindowInsetsController controller=getWindow().getInsetsController();
            if(controller!=null)controller.setSystemBarsAppearance(0,
                WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS|WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS);
            root.setOnApplyWindowInsetsListener((v,insets)->{
                android.graphics.Insets safe=insets.getInsets(
                    WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout()|WindowInsets.Type.ime());
                v.setPadding(safe.left,safe.top,safe.right,safe.bottom);
                return WindowInsets.CONSUMED;
            });
        }else{
            getWindow().getDecorView().setSystemUiVisibility(0);
        }
        setContentView(root);
        root.requestApplyInsets();
        WebSettings s=web.getSettings();
        s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);
        s.setAllowFileAccess(false);s.setAllowContentAccess(false);
        s.setJavaScriptCanOpenWindowsAutomatically(false);s.setSupportMultipleWindows(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new Bridge(),"FrostAndroid");
        web.setWebViewClient(new WebViewClient(){
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest req){
                Uri uri=req.getUrl();String path=uri.getPath();
                if(!CLOUD_HOST.isEmpty()&&"https".equals(uri.getScheme())&&CLOUD_HOST.equals(uri.getHost())&&path!=null&&(path.startsWith("/auth/v1/")||path.startsWith("/rest/v1/")||path.equals("/functions/v1/username-login")))return null;
                if("https".equals(uri.getScheme())&&HOST.equals(uri.getHost())&&path!=null&&path.startsWith("/assets/")){
                    String file=path.substring("/assets/".length());
                    if(ASSETS.contains(file))try{
                        String mime=file.endsWith(".html")?"text/html":file.endsWith(".js")?"application/javascript":file.endsWith(".css")?"text/css":"image/png";
                        return new WebResourceResponse(mime,file.endsWith(".png")?null:"UTF-8",getAssets().open(file));
                    }catch(IOException ignored){}
                }
                return new WebResourceResponse("text/plain","UTF-8",new ByteArrayInputStream(new byte[0]));
            }
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest req){
                Uri u=req.getUrl();
                if(HOST.equals(u.getHost())&&"https".equals(u.getScheme()))return false;
                if(req.isForMainFrame()&&req.hasGesture()&&("http".equals(u.getScheme())||"https".equals(u.getScheme())))try{startActivity(new Intent(Intent.ACTION_VIEW,u));}catch(Exception ignored){}
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient(){
            @Override public boolean onShowFileChooser(WebView v,ValueCallback<Uri[]> callback,FileChooserParams params){
                if(chooser!=null)chooser.onReceiveValue(null);
                chooser=callback;
                try{startActivityForResult(params.createIntent(),201);}catch(Exception e){chooser.onReceiveValue(null);chooser=null;}
                return true;
            }
        });
        web.loadUrl(BASE+"index.html");
        ReminderReceiver.schedule(this);
    }
    @Override protected void onResume(){super.onResume();if(web!=null)web.evaluateJavascript("if(typeof render==='function')render();if(window.FrostCloud)window.FrostCloud.sync();",null);}
    private void reportTeacher(String token, boolean success){
        runOnUiThread(()->{if(web!=null)web.evaluateJavascript("if(window.FrostAcademyNativeSpeech)window.FrostAcademyNativeSpeech("+JSONObject.quote(token)+","+success+")",null);});
    }
    private void reportTranscript(String token,String text,String error){
        if(token==null||web==null)return;
        web.evaluateJavascript("if(window.FrostAcademyNativeResult)window.FrostAcademyNativeResult("+JSONObject.quote(token)+","+JSONObject.quote(text)+","+JSONObject.quote(error)+")",null);
    }
    private void startVoiceInput(String token){
        if(speechRequest!=null){reportTranscript(token,"","Recognition already open. Finish it and try again.");return;}
        if(teacher!=null)teacher.stop();
        speechRequest=token;
        Intent i=new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE,"en-IN");
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1);
        i.putExtra(RecognizerIntent.EXTRA_PROMPT,"Answer Frost's question");
        try{startActivityForResult(i,SPEECH_INPUT);}catch(Exception e){
            speechRequest=null;reportTranscript(token,"","No speech recognition service is installed. You can type your answer.");
        }
    }
    @Override protected void onPause(){super.onPause();if(teacher!=null)teacher.stop();}
    @Override protected void onDestroy(){
        if(teacher!=null){teacher.stop();teacher.shutdown();teacher=null;}
        teacherReady=false;
        super.onDestroy();
    }
    private void permission(boolean test){
        if(Build.VERSION.SDK_INT>=33&&checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
            pendingTest=test;requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS},102);
        }else if(test){if(ReminderReceiver.canNotify(this))ReminderReceiver.send(this,true);else Toast.makeText(this,"Enable Career Lab notifications in Android settings.",Toast.LENGTH_LONG).show();}
    }
    @Override public void onRequestPermissionsResult(int code,String[] permissions,int[] results){
        super.onRequestPermissionsResult(code,permissions,results);
        if(code==102&&results.length>0&&results[0]==PackageManager.PERMISSION_GRANTED){ReminderReceiver.schedule(this);if(pendingTest)ReminderReceiver.send(this,true);}
        pendingTest=false;
    }
    private final class Bridge {
        @JavascriptInterface public void speak(String text,String token){
            if(text==null||token==null||token.length()>64)return;
            final String words=text.substring(0,Math.min(text.length(),3800));
            runOnUiThread(()->{
                if(!teacherReady||teacher==null){reportTeacher(token,false);return;}
                if(teacher.speak(words,TextToSpeech.QUEUE_FLUSH,null,token)==TextToSpeech.ERROR)reportTeacher(token,false);
            });
        }
        @JavascriptInterface public void stopSpeech(){runOnUiThread(()->{if(teacher!=null)teacher.stop();});}
        @JavascriptInterface public void listen(String token){
            if(token==null||!token.matches("[a-zA-Z0-9-]{1,64}"))return;
            runOnUiThread(()->startVoiceInput(token));
        }
        @JavascriptInterface public void configure(boolean enabled,int start,int end,String completed){
            if(completed==null||completed.length()>10)completed="";
            final String d=completed;runOnUiThread(()->ReminderReceiver.configure(MainActivity.this,enabled,start,end,d));
        }
        @JavascriptInterface public void requestPermission(){runOnUiThread(()->permission(false));}
        @JavascriptInterface public void testNotification(){runOnUiThread(()->permission(true));}
        @JavascriptInterface public void copy(String text){runOnUiThread(()->{getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("Career Lab",text));Toast.makeText(MainActivity.this,"Copied",Toast.LENGTH_SHORT).show();});}
        @JavascriptInterface public void importBackup(){runOnUiThread(()->{Intent i=new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("*/*").addCategory(Intent.CATEGORY_OPENABLE);startActivityForResult(i,203);});}
        @JavascriptInterface public void exportBackup(String json){
            if(json==null||json.length()>8_000_000)return;
            runOnUiThread(()->{pendingBackup=json;Intent i=new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("application/json").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_TITLE,"career-lab-backup.json");startActivityForResult(i,202);});
        }
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request==SPEECH_INPUT){
            String token=speechRequest;speechRequest=null;
            ArrayList<String> results=result==RESULT_OK&&data!=null?data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS):null;
            String answer=results!=null&&!results.isEmpty()?results.get(0):"";
            if(answer==null)answer="";
            answer=answer.substring(0,Math.min(answer.length(),10000));
            reportTranscript(token,answer,answer.isEmpty()?"No transcript received. Try again or type your answer.":"");
            return;
        }
        if(request==201&&chooser!=null){chooser.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result,data));chooser=null;}
        if(request==203&&result==RESULT_OK&&data!=null&&data.getData()!=null){
            try(InputStream in=getContentResolver().openInputStream(data.getData());ByteArrayOutputStream out=new ByteArrayOutputStream()){
                if(in==null)throw new IOException("No input");
                byte[] buffer=new byte[8192];int n;
                while((n=in.read(buffer))!=-1){out.write(buffer,0,n);if(out.size()>8_000_000)throw new IOException("Backup too large");}
                String json=new String(out.toByteArray(),StandardCharsets.UTF_8);
                web.evaluateJavascript("if(window.FrostCloud)window.FrostCloud.receiveBackup("+JSONObject.quote(json)+")",null);
            }catch(IOException e){Toast.makeText(this,"Could not read backup",Toast.LENGTH_LONG).show();}
        }
        if(request==202){if(result==RESULT_OK&&data!=null&&data.getData()!=null&&pendingBackup!=null)try(OutputStream out=getContentResolver().openOutputStream(data.getData())){
            if(out==null)throw new IOException("No output");out.write(pendingBackup.getBytes(StandardCharsets.UTF_8));Toast.makeText(this,"Backup saved",Toast.LENGTH_SHORT).show();
        }catch(IOException e){Toast.makeText(this,"Could not save backup",Toast.LENGTH_LONG).show();}pendingBackup=null;}
    }
}
