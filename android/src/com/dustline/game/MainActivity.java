package com.dustline.game;

import android.app.Activity;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.media.AudioAttributes;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.View;
import android.view.WindowManager;
import android.view.Surface;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;

public class MainActivity extends Activity implements SensorEventListener {
  private WebView web;
  private SensorManager sensors;
  private Sensor sensor;
  private Vibrator vibrator;
  private volatile float tilt = -999f; // degrees, positive when the phone is turned clockwise

  /** Read once per frame by the game. */
  private final class Tilt {
    @JavascriptInterface public float angle() { return tilt; }
    /** One short pulse, amplitude 1 to 255. */
    /** Self-test results, for the developer log. */
    @JavascriptInterface public void note(String s) { android.util.Log.i("DustlineTest", s); }
    /** Signing in happens in the phone's browser, because Google does not allow it inside an app's own page. */
    @JavascriptInterface public void signIn(String challenge) {
      if (challenge == null || !challenge.matches("[a-f0-9]{64}")) return;
      outside(android.net.Uri.parse("https://dustline-three.vercel.app/?app=" + challenge));
    }
    /** SHA-256 in hex. */
    @JavascriptInterface public String hash(String s) {
      try {
        StringBuilder o = new StringBuilder();
        for (byte b : java.security.MessageDigest.getInstance("SHA-256").digest(s.getBytes(java.nio.charset.StandardCharsets.UTF_8))) o.append(String.format("%02x", b));
        return o.toString();
      } catch (java.security.NoSuchAlgorithmException x) { return ""; }
    }
    /** Ends any rumble at once. */
    @JavascriptInterface public void still() { if (vibrator != null) vibrator.cancel(); }
    @JavascriptInterface public boolean buzz(int ms, int amp) {
      if (vibrator == null || !vibrator.hasVibrator()) return false;
      int a = Math.max(1, Math.min(255, amp)), t = Math.max(10, Math.min(600, ms));
      // Phones that cannot vary strength get shorter pulses for lighter effects instead.
      VibrationEffect e = vibrator.hasAmplitudeControl() ? VibrationEffect.createOneShot(t, a)
          : VibrationEffect.createOneShot(Math.max(12, t * a / 255), VibrationEffect.DEFAULT_AMPLITUDE);
      try {
        // Say this is game output. Unlabelled short pulses count as touch feedback, which Android drops when that is off.
        if (Build.VERSION.SDK_INT >= 33) vibrator.vibrate(e, VibrationAttributes.createForUsage(VibrationAttributes.USAGE_MEDIA));
        else vibrator.vibrate(e, new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_GAME).build());
        return true;
      } catch (RuntimeException x) { android.util.Log.w("Dustline", "vibration refused", x); return false; }
    }
  }

  @Override public void onSensorChanged(SensorEvent e) {
    float x = e.values[0], y = e.values[1], z = e.values[2], m = (float) Math.sqrt(x * x + y * y + z * z);
    if (m < 1f) return;
    @SuppressWarnings("deprecation") int r = getWindowManager().getDefaultDisplay().getRotation();
    float across = r == Surface.ROTATION_90 ? -y : r == Surface.ROTATION_270 ? y : r == Surface.ROTATION_180 ? -x : x;
    float a = (float) Math.toDegrees(Math.asin(Math.max(-1f, Math.min(1f, -across / m))));
    // Plain accelerometers also feel bumps, so they are smoothed more.
    float k = sensor.getType() == Sensor.TYPE_GRAVITY ? 1f : 0.35f;
    tilt = tilt < -900f ? a : tilt + (a - tilt) * k;
  }
  private void outside(android.net.Uri u) {
    try { startActivity(new android.content.Intent(android.content.Intent.ACTION_VIEW, u).addCategory(android.content.Intent.CATEGORY_BROWSABLE)); }
    catch (android.content.ActivityNotFoundException x) { android.util.Log.w("Dustline", "no browser", x); }
  }
  /** The sign-in ticket in a dustline://signin link, or null. Anything that is not exactly a ticket is ignored. */
  private static String ticket(android.content.Intent i) {
    android.net.Uri u = i == null ? null : i.getData();
    if (u == null || !"dustline".equals(u.getScheme()) || !u.isHierarchical()) return null;
    String t = u.getQueryParameter("ticket");
    return t != null && t.matches("[a-f0-9]{48}") ? t : null;
  }
  @Override protected void onNewIntent(android.content.Intent i) {
    super.onNewIntent(i);
    String t = ticket(i);
    if (t != null) web.evaluateJavascript("window.dustlineTicket && dustlineTicket('" + t + "')", null);
  }
  @Override public void onAccuracyChanged(Sensor s, int a) {}

  @Override protected void onCreate(Bundle state) {
    super.onCreate(state);
    getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
    if (Build.VERSION.SDK_INT >= 28) {
      WindowManager.LayoutParams p = getWindow().getAttributes();
      p.layoutInDisplayCutoutMode = WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
      getWindow().setAttributes(p);
    }
    web = new WebView(this);
    web.setBackgroundColor(0xFFFFC52E);
    web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    web.setHapticFeedbackEnabled(false);
    // Script errors go to the developer log with their file and line; the page itself only sees "Script error." for local files.
    web.setWebChromeClient(new android.webkit.WebChromeClient() {
      @Override public boolean onConsoleMessage(android.webkit.ConsoleMessage m) {
        if (m.messageLevel() == android.webkit.ConsoleMessage.MessageLevel.ERROR) android.util.Log.e("DustlineTest", "CONSOLE " + m.message() + " @" + m.sourceId() + ":" + m.lineNumber());
        return true;
      }
    });
    // The game's own page stays here; every other address opens in the browser.
    web.setWebViewClient(new android.webkit.WebViewClient() {
      @Override public boolean shouldOverrideUrlLoading(WebView v, android.webkit.WebResourceRequest r) {
        String k = r.getUrl().getScheme();
        if ("https".equals(k)) outside(r.getUrl());
        return !"file".equals(k);
      }
    });
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setTextZoom(100);
    sensors = (SensorManager) getSystemService(SENSOR_SERVICE);
    sensor = sensors.getDefaultSensor(Sensor.TYPE_GRAVITY);
    if (sensor == null) sensor = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
    vibrator = Build.VERSION.SDK_INT >= 31 ? ((VibratorManager) getSystemService(VIBRATOR_MANAGER_SERVICE)).getDefaultVibrator() : (Vibrator) getSystemService(VIBRATOR_SERVICE);
    web.addJavascriptInterface(new Tilt(), "DustlineTilt");
    setContentView(web);
    if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
    // Development only: adb shell am start -n com.dustline.game/.MainActivity --ei selftest 20
    int test = getIntent().getIntExtra("selftest", 0);
    String t = state == null ? ticket(getIntent()) : null;
    web.loadUrl("file:///android_asset/index.html" + (t != null ? "#ticket=" + t : test > 0 ? "#selftest=" + Math.min(test, 120) : ""));
  }

  @SuppressWarnings("deprecation")
  private void immersive() {
    getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
      | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN);
  }
  @Override public void onWindowFocusChanged(boolean f) { super.onWindowFocusChanged(f); if (f) immersive(); }

  private void back() {
    web.evaluateJavascript("window.dustlineBack ? dustlineBack() : false", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
  }
  @Override public void onBackPressed() { back(); }
  @Override protected void onPause() { if (vibrator != null) vibrator.cancel(); sensors.unregisterListener(this); web.evaluateJavascript("window.dustlinePause && dustlinePause(true)", null); web.onPause(); super.onPause(); }
  @Override protected void onResume() { super.onResume(); if (sensor != null) sensors.registerListener(this, sensor, SensorManager.SENSOR_DELAY_GAME); web.onResume(); web.evaluateJavascript("window.dustlinePause && dustlinePause(false)", null); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
