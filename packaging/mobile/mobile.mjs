import { documents } from './documents.mjs'
// Adapt the pinned upstream shell. Fail explicitly if its contract changes.
import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs'
import { prepareGoogle } from './mobile-google.mjs'
import { goTags } from '../build/release.mjs'
const main = 'build/android/app/src/main/'
function change(file, from, to) {
  const src = readFileSync(file, 'utf8')
  const next = src.replace(from, to)
  if (next === src) throw new Error('Unexpected Wails template in ' + file + ' at ' + from)
  writeFileSync(file, next)
}
// macOS bundles ship icons.icns. Do not reference the upstream appicon
// catalog, which contains the default Wails artwork.
for (const file of ['Info.plist', 'Info.dev.plist']) {
  change('build/darwin/' + file, /<key>CFBundleIconName<\/key>\s*<string>appicon<\/string>/,
    '<key>CFBundleDisplayName</key>\n            <string>Verso</string>')
}
const gradle = 'build/android/app/build.gradle'
change(gradle, 'applicationId = "com.wails.app"', 'applicationId = "com.elcomware.socialstudio"')
change(gradle, 'versionCode = 1', 'versionCode = 12')
change(gradle, 'versionName = "1.0"', 'versionName = "1.0.0-alpha.12"')
// Wails 3.2.0's fat package normally builds arm64 and x86_64 only.
// A 64-bit SoC may run a 32-bit Android userspace. Include ARMv7 as well.
const androidTask = 'build/android/Taskfile.yml'
change(gradle, "abiFilters 'arm64-v8a', 'x86_64'",
  "abiFilters 'armeabi-v7a', 'arm64-v8a'")
change(gradle, "        doNotStrip '*/arm64-v8a/libwails.so'",
  "        doNotStrip '*/armeabi-v7a/libwails.so'\n        doNotStrip '*/arm64-v8a/libwails.so'")
change(androidTask, '          arm64)', `          arm|armeabi-v7a)
            export CC="$TOOLCHAIN/bin/armv7a-linux-androideabi{{.MIN_SDK}}-clang"
            export CXX="$TOOLCHAIN/bin/armv7a-linux-androideabi{{.MIN_SDK}}-clang++"
            export GOARCH=arm
            export GOARM=7
            JNI_DIR="armeabi-v7a"
            ;;
          arm64)`)
const x86Step = '      - task: compile:go:shared\n        vars:\n          ARCH: amd64'
// Ship one phone package with both Android ARM runtimes.
change(androidTask, new RegExp(x86Step, 'g'), x86Step.replace('ARCH: amd64', 'ARCH: arm'))
change(main + 'res/values/strings.xml', '>Wails App<', '>Verso<')
const manifest = main + 'AndroidManifest.xml'
change(manifest, 'android:allowBackup="true"', 'android:allowBackup="false" android:usesCleartextTraffic="false"')
change(manifest, / +<uses-permission android:name="android.permission.(?!INTERNET|ACCESS_NETWORK_STATE)[A-Z_]+" \/>\n/g, '')
// AndroidX Biometric contributes these permissions during manifest merging.
// Verso never invokes biometric authentication.
change(manifest, '    <application', `    <uses-permission android:name="android.permission.USE_BIOMETRIC" tools:node="remove" />
    <uses-permission android:name="android.permission.USE_FINGERPRINT" tools:node="remove" />

    <application`)
change(manifest, /    <queries>[\s\S]*?<\/queries>\n/, '')
change(manifest, /        <service[\s\S]*?\/>\n/, '')
change(main + 'res/xml/file_paths.xml', '</paths>', '    <files-path name="studio_exports" path="exports/" />\n</paths>')
// Returning null from a local path handler sends the WebView to the network.
// Keep a failed cold start local and make a retry possible without clearing data.
const retryPage = `<!doctype html><html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Verso</title>
<style>
body{margin:0;background:#f5f5f3;color:#073D34;font:16px/1.5 sans-serif}
main{max-width:28rem;margin:15vh auto;padding:24px}
h1{font-size:24px;line-height:1.2}
a{display:inline-block;padding:12px 20px;background:#073D34;color:white;border-radius:8px;text-decoration:none}
</style></head><body><main><strong>Verso</strong>
<h1>The editor couldn’t start</h1><p>Try opening it again. If this continues, share this screen with support.</p>
<a href="/">Try again</a><p>Local startup · SS-01</p></main></body></html>`
change(main + 'java/com/wails/app/WailsPathHandler.java',
  'return null; // Return null to let WebView handle 404',
  `boolean entry = "/index.html".equals(path) || "index.html".equals(path);
            String body = entry ? ${JSON.stringify(retryPage)} : "Local asset unavailable";
            return new WebResourceResponse(entry ? "text/html" : "text/plain", "UTF-8",
                    entry ? 503 : 404, entry ? "Service Unavailable" : "Not Found",
                    java.util.Collections.singletonMap("Cache-Control", "no-store"),
                    new ByteArrayInputStream(body.getBytes(java.nio.charset.StandardCharsets.UTF_8)));`)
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
// Older launchers read the PNGs above. Adaptive and themed launchers use
// the isolated foreground derived from that same source by icons.go.
change(main + 'res/values/colors.xml', /#3574D4|#2C5FB8|#1B2636/g, '#073D34')
const adaptive = main + 'res/mipmap-anydpi-v26/'
mkdirSync(adaptive, { recursive: true })
for (const suffix of ['', '_round']) {
  writeFileSync(adaptive + 'ic_launcher' + suffix + '.xml',
    `<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@color/wails_background" />
    <foreground android:drawable="@drawable/studio_foreground" />
    <monochrome android:drawable="@drawable/studio_foreground" />
</adaptive-icon>\n`)
}

// Request the opaque image explicitly on every regeneration. actool can
// emit loose icon PNGs as well as Assets.car. Copy both before signing.
const iosTask = 'build/ios/Taskfile.yml'
change(iosTask, '      - build/appicon.png', '      - build/ios/icon.png\n      - packaging/assets/icons.mjs')
change(iosTask, 'wails3 ios xcode:gen -outdir build/ios/xcode -config build/config.yml', 'node packaging/assets/icons.mjs')
change(iosTask, 'build/ios/xcode/project.pbxproj', 'build/ios/xcode/main.xcodeproj/project.pbxproj')
change(iosTask, /        if \[ -d "\$AC_IN" \]; then[\s\S]*?\n        fi\n/g,
  (block) => {
    const compile = block.slice(block.indexOf('          xcrun actool'), block.indexOf('          if [ -f "$TMP_AC/Assets.car"'))
    if (!compile.includes('--app-icon AppIcon') || !compile.includes('"$AC_IN"')) throw new Error('Unexpected actool command')
    return `        test -s "$AC_IN/AppIcon.appiconset/icon-1024.png"
        TMP_AC=$(mktemp -d)
${compile.trimEnd().replace(/^  /gm, '')}
        test -s "$TMP_AC/Assets.car"
        cp -R "$TMP_AC/." "$APP_BUNDLE/"
        rm -rf "$TMP_AC"
        /usr/libexec/PlistBuddy -c "Merge $APP_BUNDLE/assetcatalog_generated_info.plist" "$APP_BUNDLE/Info.plist"
        /usr/libexec/PlistBuddy -c 'Print :CFBundleIcons:CFBundlePrimaryIcon' "$APP_BUNDLE/Info.plist" >/dev/null
        rm "$APP_BUNDLE/assetcatalog_generated_info.plist"
`
  })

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

// Match the desktop build's optional shared account origin and edition in
// every mobile production task, including each architecture of a fat APK.
const origin = process.env.STUDIO_ACCOUNT_URL || ''
const commercial = process.env.STUDIO_COMMERCIAL === 'true'
if (origin && (!/^https:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[A-Za-z0-9._/-]*)?$/.test(origin) || origin.includes('..'))) {
  throw new Error('Invalid public account origin')
}
const excluded = goTags()
const production = commercial ? ['commercial', ...excluded] : excluded
for (const os of ['android', 'ios']) {
  const file = 'build/' + os + '/Taskfile.yml'
  if (production.length) change(file, new RegExp('-tags production,' + os + ' ', 'g'),
    '-tags production,' + os + ',' + production.join(',') + ' ')
  if (excluded.length) {
    change(file, new RegExp('-tags ' + os + ',debug ', 'g'), '-tags ' + os + ',debug,' + excluded.join(',') + ' ')
    if (os === 'android') change(file, "-f '-tags android'", "-f '-tags android," + excluded.join(',') + "'")
  }
  if (origin) change(file, /-ldflags="-w -s"/g, '-ldflags="-w -s -X main.accountURL=' + origin + '"')
}

// Apply optional direct Google clients after the base build settings.
prepareGoogle(change)
documents(change)
