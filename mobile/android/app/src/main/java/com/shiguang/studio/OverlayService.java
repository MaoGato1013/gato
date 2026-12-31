package com.shiguang.studio;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.widget.LinearLayout;
import android.widget.TextView;

/**
 * 悬浮图源：在抖音 / 小红书 / 相册等其它 App 上方显示一个小悬浮条，
 * 三个快捷入口（Gato / 抖音 / 小红书）方便来回切换；关闭按钮或通知可结束。
 */
public class OverlayService extends Service {
    public static final String ACTION_STOP = "com.shiguang.studio.ACTION_STOP_OVERLAY";
    private static final String CHANNEL_ID = "gato_overlay";
    private static final int NOTIFICATION_ID = 2001;
    private static final int OVERLAY_BG = 0xE61B1612;
    private static final int OVERLAY_TEXT = 0xFFF4EBDD;

    private WindowManager windowManager;
    private View overlayView;
    private WindowManager.LayoutParams layoutParams;

    @Override
    public void onCreate() {
        super.onCreate();
        startForegroundCompat();
        if (Build.VERSION.SDK_INT >= 23 && !Settings.canDrawOverlays(this)) {
            stopSelf();
            return;
        }
        windowManager = (WindowManager) getSystemService(WINDOW_SERVICE);
        overlayView = buildView();
        layoutParams = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.WRAP_CONTENT,
                WindowManager.LayoutParams.WRAP_CONTENT,
                Build.VERSION.SDK_INT >= 26 ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY : WindowManager.LayoutParams.TYPE_PHONE,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
                PixelFormat.TRANSLUCENT
        );
        layoutParams.gravity = Gravity.TOP | Gravity.START;
        layoutParams.x = dp(12);
        layoutParams.y = dp(280);
        makeDraggable(overlayView);
        try {
            windowManager.addView(overlayView, layoutParams);
        } catch (Exception e) {
            stopSelf();
        }
    }

    private void startForegroundCompat() {
        Intent openIntent = getPackageManager().getLaunchIntentForPackage(getPackageName());
        if (openIntent != null) {
            openIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        }
        PendingIntent pending = PendingIntent.getActivity(
                this, 0, openIntent == null ? new Intent() : openIntent,
                Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0
        );
        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel channel = new NotificationChannel(CHANNEL_ID, "Gato 悬浮窗", NotificationManager.IMPORTANCE_LOW);
                channel.setDescription("在其它应用上方显示 Gato / 抖音 / 小红书快捷入口");
                nm.createNotificationChannel(channel);
            }
            builder = new Notification.Builder(this, CHANNEL_ID);
        } else {
            builder = new Notification.Builder(this);
        }
        builder.setSmallIcon(R.mipmap.ic_launcher)
                .setContentTitle("Gato 悬浮窗已开启")
                .setContentText("切到抖音 / 小红书时可用；点通知回到 Gato 关闭")
                .setOngoing(true)
                .setContentIntent(pending);
        startForeground(NOTIFICATION_ID, builder.build());
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(TypedValue.COMPLEX_UNIT_DIP, value, getResources().getDisplayMetrics()));
    }

    private TextView makeButton(String label, View.OnClickListener click) {
        TextView button = new TextView(this);
        button.setText(label);
        button.setTextColor(OVERLAY_TEXT);
        button.setTextSize(TypedValue.COMPLEX_UNIT_SP, 12);
        button.setGravity(Gravity.CENTER);
        button.setPadding(dp(10), dp(6), dp(10), dp(6));
        button.setOnClickListener(click);
        return button;
    }

    private View buildView() {
        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setGravity(Gravity.CENTER_VERTICAL);
        GradientDrawable bg = new GradientDrawable();
        bg.setColor(OVERLAY_BG);
        bg.setCornerRadius(dp(24));
        row.setBackground(bg);
        row.setPadding(dp(5), dp(4), dp(5), dp(4));
        row.setElevation(dp(8));
        row.addView(makeButton("Gato", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openGato();
            }
        }));
        row.addView(makeButton("抖音", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openPackageOrUrl("com.ss.android.ugc.aweme", "https://www.douyin.com/");
            }
        }));
        row.addView(makeButton("小红书", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                openPackageOrUrl("com.xingin.xhs", "https://www.xiaohongshu.com/");
            }
        }));
        row.addView(makeButton("×", new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                stopSelf();
            }
        }));
        return row;
    }

    private void openGato() {
        try {
            Intent intent = getPackageManager().getLaunchIntentForPackage(getPackageName());
            if (intent != null) {
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
                startActivity(intent);
            }
        } catch (Exception ignored) {
            // ignore
        }
    }

    private void openPackageOrUrl(String packageName, String url) {
        try {
            Intent intent = getPackageManager().getLaunchIntentForPackage(packageName);
            if (intent == null) {
                intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            startActivity(intent);
        } catch (Exception e) {
            try {
                Intent fallback = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                fallback.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                startActivity(fallback);
            } catch (Exception ignored) {
                // 没有浏览器时忽略
            }
        }
    }

    private void makeDraggable(final View view) {
        view.setOnTouchListener(new View.OnTouchListener() {
            private int startX;
            private int startY;
            private float downX;
            private float downY;
            private boolean moved;

            @Override
            public boolean onTouch(View v, MotionEvent event) {
                switch (event.getAction()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = layoutParams.x;
                        startY = layoutParams.y;
                        downX = event.getRawX();
                        downY = event.getRawY();
                        moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = event.getRawX() - downX;
                        float dy = event.getRawY() - downY;
                        if (Math.abs(dx) > dp(4) || Math.abs(dy) > dp(4)) moved = true;
                        layoutParams.x = startX + (int) dx;
                        layoutParams.y = startY + (int) dy;
                        try {
                            if (windowManager != null && overlayView != null) windowManager.updateViewLayout(overlayView, layoutParams);
                        } catch (Exception ignored) {
                            // ignore
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!moved) v.performClick();
                        return true;
                    default:
                        return false;
                }
            }
        });
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopSelf();
            return START_NOT_STICKY;
        }
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        try {
            if (windowManager != null && overlayView != null) windowManager.removeView(overlayView);
        } catch (Exception ignored) {
            // ignore
        }
        overlayView = null;
        windowManager = null;
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
