package com.dustline.game;

import android.app.Activity;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationEffect;
import android.os.Vibrator;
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
    @JavascriptInterface public void buzz(int ms, int amp) {
      if (vibrator == null || !vibrator.hasVibrator()) return;
      vibrator.vibrate(VibrationEffect.createOneShot(Math.max(10, Math.min(200, ms)), Math.max(1, Math.min(255, amp))));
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
    WebSettings s = web.getSettings();
    s.setJavaScriptEnabled(true);
    s.setDomStorageEnabled(true);
    s.setMediaPlaybackRequiresUserGesture(false);
    s.setTextZoom(100);
    sensors = (SensorManager) getSystemService(SENSOR_SERVICE);
    sensor = sensors.getDefaultSensor(Sensor.TYPE_GRAVITY);
    if (sensor == null) sensor = sensors.getDefaultSensor(Sensor.TYPE_ACCELEROMETER);
    vibrator = (Vibrator) getSystemService(VIBRATOR_SERVICE);
    web.addJavascriptInterface(new Tilt(), "DustlineTilt");
    setContentView(web);
    if (Build.VERSION.SDK_INT >= 33) getOnBackInvokedDispatcher().registerOnBackInvokedCallback(0, this::back);
    web.loadUrl("file:///android_asset/index.html");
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
  @Override protected void onPause() { sensors.unregisterListener(this); web.evaluateJavascript("window.dustlinePause && dustlinePause(true)", null); web.onPause(); super.onPause(); }
  @Override protected void onResume() { super.onResume(); if (sensor != null) sensors.registerListener(this, sensor, SensorManager.SENSOR_DELAY_GAME); web.onResume(); web.evaluateJavascript("window.dustlinePause && dustlinePause(false)", null); }
  @Override protected void onDestroy() { web.destroy(); super.onDestroy(); }
}
