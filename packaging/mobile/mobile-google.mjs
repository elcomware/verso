import { copyFileSync, rmSync } from 'node:fs'
import { goTags } from '../build/release.mjs'

// IDs are public configuration. Neither flow uses a web secret or a hosted
// callback. Keep all optional provider dependencies out of unconfigured apps.
function client(key) {
  const value = process.env[key] || ''
  if (value && !/^[A-Za-z0-9-]{1,180}\.apps\.googleusercontent\.com$/.test(value)) {
    throw Error('Invalid public OAuth client ID for ' + key)
  }
  return value
}

export function prepareGoogle(change) {
  const java = 'build/android/app/src/main/java/com/wails/app/'
  const activity = java + 'MainActivity.java'
  const target = java + 'StudioGoogle.java'
  rmSync(target, { force: true })
  // Clean generated Java on a subsequent reduced build even if client IDs
  // remain set on the packaging machine. Skip configuration entirely.
  if (goTags().includes('studio_no_google')) return
  const android = client('STUDIO_GOOGLE_ANDROID_WEB_CLIENT_ID')
  const ios = client('STUDIO_GOOGLE_IOS_CLIENT_ID')
  if (android) {
    change('build/android/app/build.gradle', '        versionCode = 12',
      `        buildConfigField "String", "STUDIO_GOOGLE_WEB_ID", '"${android}"'
        versionCode = 12`)
    change('build/android/app/build.gradle', 'dependencies {', `dependencies {
    implementation 'androidx.credentials:credentials:1.5.0'
    implementation 'androidx.credentials:credentials-play-services-auth:1.5.0'
    implementation 'com.google.android.libraries.identity.googleid:googleid:1.1.1'
    implementation 'com.google.android.gms:play-services-auth:21.4.0'`)
    copyFileSync('packaging/mobile/StudioGoogle.java', target)
    change(activity, 'public class MainActivity extends AppCompatActivity {',
      'public class MainActivity extends AppCompatActivity {\n    private StudioGoogle google;')
    change(activity, '        bridge.initialize();',
      '        google = new StudioGoogle(this);\n        bridge.initialize();')
    change(activity, '        super.onDestroy();',
      '        if (google != null) google.close();\n        super.onDestroy();')
  }
  if (ios) {
    const scheme = ios.split('.').reverse().join('.')
    change('build/ios/Info.plist', '    <key>CFBundleExecutable</key>', `    <key>StudioGoogleClientID</key>
    <string>${ios}</string>
    <key>CFBundleURLTypes</key>
    <array><dict>
        <key>CFBundleURLSchemes</key>
        <array><string>${scheme}</string></array>
    </dict></array>
    <key>CFBundleExecutable</key>`)
    change('build/ios/Taskfile.yml', /-tags production,ios/g, '-tags production,ios,studiogoogle')
    change('build/ios/Taskfile.yml', '-framework UIKit', '-framework UIKit -framework AuthenticationServices')
  }
}
