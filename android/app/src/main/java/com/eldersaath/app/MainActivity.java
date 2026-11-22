package com.eldersaath.app;

import com.getcapacitor.BridgeActivity;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.view.WindowManager;
import android.os.Build;
import android.util.Log;
import org.json.JSONObject;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        // Register custom local plugins
        registerPlugin(PermissionsPlugin.class);
        registerPlugin(AlarmSyncPlugin.class);
        
        super.onCreate(savedInstanceState);
        
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1) {
            setShowWhenLocked(true);
            setTurnScreenOn(true);
        } else {
            getWindow().addFlags(
                WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED |
                WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON |
                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
            );
        }
    }

    @Override
    public void onResume() {
        super.onResume();
        checkAndLaunchNextOpenAwareness();
    }

    private void checkAndLaunchNextOpenAwareness() {
        try {
            SharedPreferences prefs = getSharedPreferences("ElderSaathAlarms", Context.MODE_PRIVATE);
            String pendingJson = prefs.getString("pending_next_open_awareness_notice", null);
            if (pendingJson != null && !pendingJson.trim().isEmpty()) {
                prefs.edit().remove("pending_next_open_awareness_notice").apply();
                JSONObject obj = new JSONObject(pendingJson);
                Intent noticeIntent = new Intent(this, AlarmActivity.class);
                noticeIntent.putExtra("isAwarenessNotice", true);
                noticeIntent.putExtra("type", "POPUP_NOTICE");
                noticeIntent.putExtra("label", obj.optString("title", "Health & Wellness Awareness"));
                noticeIntent.putExtra("body", obj.optString("message", ""));
                noticeIntent.putExtra("specialNoticeType", obj.optString("noticeType", "TEXT"));
                noticeIntent.putExtra("specialNoticeText", obj.optString("message", ""));
                noticeIntent.putExtra("specialNoticeAudioUrl", obj.optString("mediaUrl", ""));
                noticeIntent.putExtra("triggerNonce", System.currentTimeMillis());
                noticeIntent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
                startActivity(noticeIntent);
                Log.i("MainActivity", "Launched next-open awareness notice on app resume/phone open!");
            }
        } catch (Exception e) {
            Log.w("MainActivity", "Error launching next open awareness", e);
        }
    }

    @Override
    public void onBackPressed() {
        if (getBridge() != null && getBridge().getWebView() != null && getBridge().getWebView().canGoBack()) {
            getBridge().getWebView().goBack();
        } else {
            super.onBackPressed();
        }
    }
}
