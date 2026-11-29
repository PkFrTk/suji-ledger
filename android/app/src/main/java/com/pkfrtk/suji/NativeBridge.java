package com.pkfrtk.suji;

import android.app.Activity;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.webkit.JavascriptInterface;

import java.io.File;
import java.io.FileOutputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.Scanner;

/**
 * WebView 与网页应用之间的原生桥：
 *  - saveFile：把导出的 JSON / CSV / ICS 写到系统"下载"目录（Android 10+ 走 MediaStore，无需存储权限）
 *  - writeAutoBackup / readAutoBackup：每次改动自动写一份私有备份，用于数据恢复
 */
public class NativeBridge {

    private final Activity activity;

    NativeBridge(Activity activity) {
        this.activity = activity;
    }

    @JavascriptInterface
    public String saveFile(String fileName, String mimeType, String base64) {
        try {
            byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
            return saveToDownloads(fileName, mimeType, bytes);
        } catch (Exception e) {
            return null;
        }
    }

    private String saveToDownloads(String fileName, String mimeType, byte[] bytes) throws Exception {
        String safeName = (fileName == null || fileName.trim().isEmpty()) ? "suji-export" : fileName;
        safeName = safeName.replaceAll("[\\\\/:*?\"<>|]", "_");
        String mime = (mimeType == null || mimeType.trim().isEmpty()) ? "application/octet-stream" : mimeType;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, safeName);
            values.put(MediaStore.Downloads.MIME_TYPE, mime);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            values.put(MediaStore.Downloads.IS_PENDING, 1);
            Uri uri = activity.getContentResolver().insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
            if (uri == null) {
                return null;
            }
            try (OutputStream out = activity.getContentResolver().openOutputStream(uri)) {
                if (out == null) {
                    return null;
                }
                out.write(bytes);
                out.flush();
            }
            ContentValues done = new ContentValues();
            done.put(MediaStore.Downloads.IS_PENDING, 0);
            activity.getContentResolver().update(uri, done, null, null);
            return "下载/" + safeName;
        }

        // Android 8/9：写入应用专属目录（无需运行时权限）
        File dir = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS);
        if (dir == null) {
            dir = activity.getFilesDir();
        }
        if (!dir.exists() && !dir.mkdirs()) {
            return null;
        }
        File target = new File(dir, safeName);
        try (FileOutputStream fos = new FileOutputStream(target)) {
            fos.write(bytes);
        }
        return target.getAbsolutePath();
    }

    @JavascriptInterface
    public void writeAutoBackup(String json) {
        if (json == null) {
            return;
        }
        try (FileOutputStream fos = new FileOutputStream(new File(activity.getFilesDir(), "suji-autobackup.json"))) {
            fos.write(json.getBytes(StandardCharsets.UTF_8));
        } catch (Exception ignored) {
            // 自动备份失败不应影响主流程
        }
    }

    @JavascriptInterface
    public String readAutoBackup() {
        File file = new File(activity.getFilesDir(), "suji-autobackup.json");
        if (!file.exists()) {
            return null;
        }
        try (Scanner scanner = new Scanner(file, StandardCharsets.UTF_8.name()).useDelimiter("\\A")) {
            return scanner.hasNext() ? scanner.next() : null;
        } catch (Exception e) {
            return null;
        }
    }

    @JavascriptInterface
    public String getVersionName() {
        return BuildConfig.VERSION_NAME;
    }

    @JavascriptInterface
    public boolean isNative() {
        return true;
    }
}
