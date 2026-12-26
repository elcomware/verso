// Adapt the pinned upstream shell. Fail explicitly if its contract changes.
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs'
const main = 'build/android/app/src/main/'
function change(file, from, to) {
  const src = readFileSync(file, 'utf8')
  const next = src.replace(from, to)
  if (next === src) throw new Error('Unexpected Wails template in ' + file + ' at ' + from)
  writeFileSync(file, next)
}
const gradle = 'build/android/app/build.gradle'
change(gradle, 'applicationId = "com.wails.app"', 'applicationId = "com.elcomware.socialstudio"')
change(gradle, 'versionName = "1.0"', 'versionName = "1.0.0-alpha.1"')
change(main + 'res/values/strings.xml', '>Wails App<', '>Social Studio<')
const manifest = main + 'AndroidManifest.xml'
change(manifest, 'android:allowBackup="true"', 'android:allowBackup="false" android:usesCleartextTraffic="false"')
change(manifest, / +<uses-permission android:name="android.permission.(?!INTERNET|ACCESS_NETWORK_STATE)[A-Z_]+" \/>\n/g, '')
change(manifest, /    <queries>[\s\S]*?<\/queries>\n/, '')
change(manifest, /        <service[\s\S]*?\/>\n/, '')
change(main + 'res/xml/file_paths.xml', '</paths>', '    <files-path name="studio_exports" path="exports/" />\n</paths>')
// Keep the upstream Java namespace: the Wails Go JNI entry points require it.
// The public app ID, provider authority and user-facing name are independent.
change(main + 'java/com/wails/app/WailsBridge.java',
  'String url = opts.optString("url", "");',
  `String url = opts.optString("url", "");
                if (url.startsWith("file:")) {
                    java.io.File payload = new java.io.File(new java.net.URI(url));
                    java.io.File allowed = new java.io.File(activity.getFilesDir(), "exports");
                    if (!payload.getCanonicalPath().startsWith(allowed.getCanonicalPath() + "/") || !payload.isFile()) return;
                    Uri file = androidx.core.content.FileProvider.getUriForFile(activity,
                            activity.getPackageName() + ".fileprovider", payload);
                    Intent intent = new Intent(Intent.ACTION_SEND);
                    intent.setType(opts.optString("mime", "application/octet-stream"));
                    intent.putExtra(Intent.EXTRA_STREAM, file);
                    intent.setClipData(ClipData.newRawUri(payload.getName(), file));
                    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    activity.startActivity(Intent.createChooser(intent, "Share design"));
                    return;
                }`)
for (const [density, size] of [['mdpi',48],['hdpi',72],['xhdpi',96],['xxhdpi',144],['xxxhdpi',192]]) {
  for (const suffix of ['', '_round']) {
    copyFileSync('build/icons/'+size+'x'+size+'.png', main+'res/mipmap-'+density+'/ic_launcher'+suffix+'.png')
  }
}

// Wails generates a launch storyboard and references it in the app plist.
// Its CLI bundle task needs the compiled resource before the signing step.
change('build/ios/Taskfile.yml', '        # Sign the bundle.',
  `        xcrun ibtool --compile "$PWD/{{.BIN_DIR}}/{{.APP_NAME}}-ios.app/LaunchScreen.storyboardc" \\
          --target-device iphone --target-device ipad --minimum-deployment-target "{{.MIN_IOS_VERSION}}" \\
          "$PWD/build/ios/xcode/main/LaunchScreen.storyboard"
        # Sign the bundle.`)
change('build/ios/Info.plist', '    <key>CFBundleExecutable</key>',
  `    <key>NSCameraUsageDescription</key>
    <string>Take a photo to add to your design.</string>
    <key>NSPhotoLibraryUsageDescription</key>
    <string>Select an image to add to your design.</string>
    <key>CFBundleExecutable</key>`)
