package com.shiguang.studio;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.database.Cursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;

import java.io.File;
import java.io.FileNotFoundException;

/**
 * 只读内容提供器：把应用内下载好的更新 APK 临时授权给系统安装器读取。
 * 只暴露 updates/gato-update.apk 这一个文件，不对外导出。
 */
public class UpdateProvider extends ContentProvider {
    public static final String AUTHORITY = "com.shiguang.studio.updates";

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        if (uri == null || !"update.apk".equals(uri.getLastPathSegment())) throw new FileNotFoundException("not found");
        if (getContext() == null) throw new FileNotFoundException("no context");
        File file = new File(getContext().getFilesDir(), "updates/gato-update.apk");
        if (!file.isFile()) throw new FileNotFoundException("apk missing");
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public String getType(Uri uri) {
        return "application/vnd.android.package-archive";
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        return null;
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
