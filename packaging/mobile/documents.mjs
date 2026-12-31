// Register Open With, never a system-wide default. Mobile providers give us
// temporary read access; stage only a bounded private copy, never a raw URI.
export function documents(change) {
  const formats = [
    ['verso', 'project', 'Editor'],
    ['versopack', 'pack', 'Viewer'],
  ]
  const types = formats
    .map(
      ([ext, kind]) => `<dict>
    <key>UTTypeIdentifier</key><string>com.elcomware.verso.${kind}</string>
    <key>UTTypeConformsTo</key><array><string>public.data</string></array>
    <key>UTTypeTagSpecification</key><dict>
      <key>public.filename-extension</key><array><string>${ext}</string></array>
      <key>public.mime-type</key><string>application/vnd.verso.${kind}+zip</string>
    </dict></dict>`,
    )
    .join('')
  const docs = formats
    .map(
      ([ext, kind, role]) => `<dict>
    <key>CFBundleTypeName</key><string>Verso ${ext.toUpperCase()}</string>
    <key>CFBundleTypeRole</key><string>${role}</string>
    <key>LSHandlerRank</key><string>Alternate</string>
    <key>LSItemContentTypes</key><array><string>com.elcomware.verso.${kind}</string></array></dict>`,
    )
    .join('')
  for (const os of ['darwin', 'ios'])
    for (const file of ['Info.plist', 'Info.dev.plist']) {
      const path = 'build/' + os + '/' + file
      change(
        path,
        '<dict>',
        `<dict>
    <key>UTExportedTypeDeclarations</key><array>${types}</array>
    <key>CFBundleDocumentTypes</key><array>${docs}</array>`,
      )
      if (os === 'ios')
        change(path, '<string>WailsSceneDelegate</string>', '<string>VersoSceneDelegate</string>')
    }
  change(
    'build/ios/main.m',
    '#include <stdio.h>',
    `#include <stdio.h>
@interface WailsSceneDelegate : UIResponder <UIWindowSceneDelegate>
@end
@interface VersoSceneDelegate : WailsSceneDelegate
@end
@implementation VersoSceneDelegate
- (void)scene:(UIScene *)scene willConnectToSession:(UISceneSession *)session options:(UISceneConnectionOptions *)options {
    [super scene:scene willConnectToSession:session options:options];
    [self scene:scene openURLContexts:options.URLContexts];
}
- (void)scene:(UIScene *)scene openURLContexts:(NSSet<UIOpenURLContext *> *)contexts {
    NSURL *url = contexts.anyObject.URL;
    NSString *ext = url.pathExtension.lowercaseString;
    if (!url.isFileURL || !([ext isEqualToString:@"verso"] || [ext isEqualToString:@"versopack"])) return;
    BOOL scoped = [url startAccessingSecurityScopedResource];
    NSFileManager *fm = NSFileManager.defaultManager;
    NSDictionary *attr = [fm attributesOfItemAtPath:url.path error:nil];
    if ([attr.fileType isEqualToString:NSFileTypeRegular] && attr.fileSize <= 268435456) {
        NSURL *root = [fm URLForDirectory:NSApplicationSupportDirectory inDomain:NSUserDomainMask appropriateForURL:nil create:YES error:nil];
        NSURL *temp = [root URLByAppendingPathComponent:NSUUID.UUID.UUIDString];
        NSURL *dest = [root URLByAppendingPathComponent:[@"verso-incoming" stringByAppendingPathExtension:ext]];
        if ([fm copyItemAtURL:url toURL:temp error:nil] && ![fm moveItemAtURL:temp toURL:dest error:nil])
            [fm removeItemAtURL:temp error:nil];
    }
    if (scoped) [url stopAccessingSecurityScopedResource];
}
@end`,
  )
  const root = 'build/android/app/src/main/'
  change(
    root + 'AndroidManifest.xml',
    '</intent-filter>',
    `</intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <data android:scheme="content" android:mimeType="application/vnd.verso.project+zip" />
                <data android:scheme="content" android:mimeType="application/vnd.verso.pack+zip" />
            </intent-filter>`,
  )
  const activity = root + 'java/com/wails/app/MainActivity.java'
  change(
    activity,
    'super.onCreate(savedInstanceState);',
    `super.onCreate(savedInstanceState);
        if (savedInstanceState == null) receiveDocument(getIntent());`,
  )
  change(
    activity,
    'private WebView webView;',
    `private WebView webView;
    @Override protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        receiveDocument(intent);
    }
    private void receiveDocument(Intent intent) {
        if (!Intent.ACTION_VIEW.equals(intent.getAction())) return;
        Uri uri = intent.getData();
        if (uri == null || !"content".equals(uri.getScheme()) || (getPackageName()+".fileprovider").equals(uri.getAuthority())) return;
        new Thread(() -> {
            java.io.File tmp = null;
            try (android.database.Cursor c = getContentResolver().query(uri, new String[]{android.provider.OpenableColumns.DISPLAY_NAME}, null, null, null)) {
                if (c == null || !c.moveToFirst() || c.isNull(0)) return;
                String name = c.getString(0).toLowerCase(java.util.Locale.ROOT);
                if (!name.endsWith(".verso") && !name.endsWith(".versopack")) return;
                java.io.File dest = new java.io.File(getFilesDir(), "verso-incoming"+name.substring(name.lastIndexOf('.')));
                tmp = java.io.File.createTempFile("incoming-", ".tmp",getFilesDir());
                try(java.io.InputStream src=getContentResolver().openInputStream(uri);
                    java.io.OutputStream out=new java.io.FileOutputStream(tmp)) {
                    if (src == null) return;
                    byte[] bytes=new byte[65536];
                    int count, total=0;
                    while ((count=src.read(bytes))!=-1) {
                        total+=count;
                        if(total>268435456) throw new java.io.IOException();
                        out.write(bytes,0,count);
                    }
                }
                if(dest.exists() || !tmp.renameTo(dest))throw new java.io.IOException();
                runOnUiThread(() -> {if(webView!=null)webView.evaluateJavascript("dispatchEvent(new Event('verso-incoming'))",null);});
            } catch (Exception err) {
                runOnUiThread(() -> android.widget.Toast.makeText(this,"Cannot open / Ouverture impossible",android.widget.Toast.LENGTH_LONG).show());
            } finally {if(tmp!=null)tmp.delete();}
        }).start();
    }`,
  )
}
