// Keep prepare and the iOS device/simulator tasks on the same catalog.
// Supplying -icon explicitly makes Wails fail if the opaque source is missing.
import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
import { goTags } from './release.mjs'

const dir = 'build/ios/xcode/'
execFileSync('wails3', ['ios', 'xcode:gen', '-outdir', 'build/ios/xcode',
  '-config', 'build/config.yml', '-icon', 'build/ios/icon.png'], { stdio: 'inherit' })

const icons = dir + 'main/Assets.xcassets/AppIcon.appiconset/'
const { images } = JSON.parse(readFileSync(icons + 'Contents.json', 'utf8'))
for (const item of images) {
  const data = readFileSync(icons + item.filename)
  const size = parseFloat(item.scale) * parseFloat(item.size)
  assert.equal(data.readUInt32BE(16), size, item.filename)
  assert.equal(data.readUInt32BE(20), size, item.filename)
  assert.equal(data[25], 2, item.filename + ' must be opaque RGB')
}

// Wails 3.2 creates the catalog and storyboard on disk but omits the
// resources build phase from the project used when opening Xcode directly.
const project = dir + 'main.xcodeproj/project.pbxproj'
let src = readFileSync(project, 'utf8')
assert(!src.includes('PBXResourcesBuildPhase'), 'Review updated Xcode resource generation')
function edit(from, to) {
  assert(src.includes(from), 'Unexpected Wails Xcode template at ' + from)
  src = src.replaceAll(from, to)
}
edit('/* Begin PBXBuildFile section */', `/* Begin PBXBuildFile section */
    A50000000000000000000001 = {isa = PBXBuildFile; fileRef = A50000000000000000000003; };
    A50000000000000000000002 = {isa = PBXBuildFile; fileRef = A50000000000000000000004; };`)
edit('/* Begin PBXFileReference section */', `/* Begin PBXFileReference section */
    A50000000000000000000003 = {isa = PBXFileReference; lastKnownFileType = folder.assetcatalog; path = Assets.xcassets; sourceTree = "<group>"; };
    A50000000000000000000004 = {isa = PBXFileReference; lastKnownFileType = file.storyboard; path = LaunchScreen.storyboard; sourceTree = "<group>"; };`)
edit('/* Info.plist */,', `/* Info.plist */,
        A50000000000000000000003, A50000000000000000000004,`)
edit('/* End PBXNativeTarget section */', `/* End PBXNativeTarget section */
    A50000000000000000000005 = {
        isa = PBXResourcesBuildPhase;
        buildActionMask = 2147483647;
        files = (A50000000000000000000001, A50000000000000000000002,);
        runOnlyForDeploymentPostprocessing = 0;
    };`)
edit('/* Sources */,', '/* Sources */, A50000000000000000000005 /* Resources */,')
edit('INFOPLIST_FILE = main/Info.plist;', 'INFOPLIST_FILE = main/Info.plist; ASSETCATALOG_COMPILER_APPICON_NAME = AppIcon;')
// Match the command-line host when a developer opens the generated project.
const origin = process.env.STUDIO_ACCOUNT_URL || ''
if (origin && (!/^https:\/\/[A-Za-z0-9.-]+(:\d{1,5})?(\/[A-Za-z0-9._/-]*)?$/.test(origin) || origin.includes('..'))) throw Error('Invalid public account origin')
const excluded = goTags()
const tags = ['production', 'ios', ...excluded]
if (process.env.STUDIO_COMMERCIAL === 'true') tags.push('commercial')
if (readFileSync('build/ios/Info.plist', 'utf8').includes('<key>StudioGoogleClientID</key>')) {
  assert(!excluded.includes('studio_no_google'), 'Regenerate mobile assets after changing the feature selection')
  tags.push('studiogoogle')
  edit('"-ObjC",', '"-ObjC", "-framework", "AuthenticationServices",')
}
const link = origin ? ' -ldflags=-X=main.accountURL=' + origin : ''
edit('go build -buildmode=c-archive', 'go build -tags=' + tags.join(',') + link + ' -buildmode=c-archive')
writeFileSync(project, src)

// Use the same privacy descriptions and product identity as the CLI bundle.
const plist = readFileSync('build/ios/Info.plist', 'utf8')
assert(plist.includes('<string>social-studio</string>'))
writeFileSync(dir + 'main/Info.plist', plist.replace('<string>social-studio</string>', '<string>$(EXECUTABLE_NAME)</string>'))
