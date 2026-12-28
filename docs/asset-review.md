# Private asset inventory · EW-044

All entries are on hold for external distribution. No brand, photo, font, codec or pack approval is recorded here.
Record the source, allowed uses, reviewer, date and evidence separately before including an asset in a release.
A collection’s plan rule controls in-app access only. It grants no distribution rights.

## Collections and sample

The image column follows each collection’s configured image pool. An individual template may use a subset.

| Collection | Access rule | Configured sources | Distribution |
| --- | --- | --- | --- |
| Hotel essentials | pack.Hotel essentials | haven.jpg, valley.jpg, catch.jpg | Hold |
| Studio collection | pack.Studio collection | chair.jpg, facade.jpg, clay.jpg | Hold |
| Campus life | pack.Campus life | speaker.jpg, facade.jpg, valley.jpg | Hold |
| Field to table | pack.Field to table | catch.jpg, valley.jpg, haven.jpg | Hold |
| The ritual | pack.The ritual | essence.jpg, clay.jpg, valley.jpg | Hold |
| Inside the studio | pack.Inside the studio | clay.jpg, chair.jpg, facade.jpg | Hold |
| Field report | pack.Field report | valley.jpg, speaker.jpg, facade.jpg | Hold |
| Learning together | pack.Learning together | speaker.jpg, clay.jpg, facade.jpg | Hold |
| Open house | pack.Open house | facade.jpg, haven.jpg, chair.jpg | Hold |
| Summit series | pack.Summit series | speaker.jpg, facade.jpg, chair.jpg | Hold |
| Trail journal | pack.Trail journal | valley.jpg, haven.jpg, catch.jpg | Hold |
| Design practice | pack.Design practice | facade.jpg, chair.jpg, haven.jpg | Hold |
| Product pulse | pack.Product pulse | technologyArt.ts | Hold |
| Sunday fellowship | pack.Summit series | facade.jpg, valley.jpg, haven.jpg | Hold |
| Business briefing | pack.Product pulse | chair.jpg, facade.jpg, catch.jpg | Hold |
| Coastal editorial | Free sample | haven.jpg, valley.jpg, catch.jpg, haven.jpg | Hold |

## Local source files

Paths are relative to frontend. The check compares public files with the built output byte for byte.
The three original video samples were rendered from code with no input footage, music or brand assets.
The generator uses Python, NumPy, Pillow and FFmpeg (libx264). The check verifies each lazy module against its built bytes.
The remaining rows identify source artwork before bundling. Review the [provider placements](provider-marks.md),
[catalogue proofs](pack-review.md) and [encoder decisions](desktop-encoder.md) separately.
This inventory excludes graphics embedded in application code, customer files, downloaded extras and platform binaries.
The private Elcomware pack and any distributed encoder require their own approval.

| Source | Purpose or notice | SHA-256 |
| --- | --- | --- |
| `public/fonts/BarlowCondensed_700Bold.ttf` | [barlow-condensed-OFL.txt](../frontend/public/fonts/barlow-condensed-OFL.txt) | `53550669f93c07de6221e051905462f862066459eb50148268b5628104a58a30` |
| `public/fonts/BarlowCondensed_700Bold_Italic.ttf` | [barlow-condensed-OFL.txt](../frontend/public/fonts/barlow-condensed-OFL.txt) | `3219b6922fc6d3ff63f553450b8c06902afbffe50174b51cbda8cd9790ab94a2` |
| `public/fonts/BodoniModa_400Regular.ttf` | [bodoni-moda-OFL.txt](../frontend/public/fonts/bodoni-moda-OFL.txt) | `dbaeda699ab78fd9f1012b0ed4ecf9a223432a7baf359489525b083c44c512e7` |
| `public/fonts/CormorantGaramond_400Regular.ttf` | [cormorant-garamond-OFL.txt](../frontend/public/fonts/cormorant-garamond-OFL.txt) | `7b99138ffa3baab8616d8491dc6d75961c5ae568b206c5031fbc7bb127385428` |
| `public/fonts/CormorantGaramond_400Regular_Italic.ttf` | [cormorant-garamond-OFL.txt](../frontend/public/fonts/cormorant-garamond-OFL.txt) | `64af109bd58506885c366991e35904180112c7e3359bd9ad9945202bfeb949d3` |
| `public/fonts/DMMono_400Regular.ttf` | [dm-mono-OFL.txt](../frontend/public/fonts/dm-mono-OFL.txt) | `f98ada968dc3b6b2c08d3f5caaf266977df0bfe0929372b93df5a06cf2ace450` |
| `public/fonts/DMSans_400Regular.ttf` | [dm-sans-OFL.txt](../frontend/public/fonts/dm-sans-OFL.txt) | `20ccb90498d8ca511bb0be31a74eccd5f29fbe1161852ef72781b703929e98ec` |
| `public/fonts/DMSans_700Bold.ttf` | [dm-sans-OFL.txt](../frontend/public/fonts/dm-sans-OFL.txt) | `3764a2ce62fa95596c3315c1a0ca379e7cf827ed397c97fc036925b9b20b74dc` |
| `public/fonts/GoogleSans_Login.ttf` | [google-sans-OFL.txt](../frontend/public/fonts/google-sans-OFL.txt) | `3b9f12012e00baaacc3fafadef70cb34a980727f70c77ac74d5bbb327afce498` |
| `public/fonts/Inter_400Regular.ttf` | [inter-OFL.txt](../frontend/public/fonts/inter-OFL.txt) | `a414b48aa577ef2c62ebb135341ddeef33ee26a4f5dc9f787f93c1aab08ebb50` |
| `public/fonts/Inter_700Bold.ttf` | [inter-OFL.txt](../frontend/public/fonts/inter-OFL.txt) | `fbe825cbfc749317f57a1433d3905aa9d3f388732fd29b8e8a36f34845e3bc3e` |
| `public/fonts/LiberationSerif-Regular.ttf` | [liberation-OFL.txt](../frontend/public/fonts/liberation-OFL.txt) | `9caef765d2e891c10dd73658894f01e660fe0c1c83e0bda7d6edf561d8f623d4` |
| `public/fonts/Montserrat_400Regular.ttf` | [montserrat-OFL.txt](../frontend/public/fonts/montserrat-OFL.txt) | `ef9cf99f0175bef530b88934bd904fcf56f773cec6fd4dfb8ccaf7ce2bbd395e` |
| `public/fonts/Montserrat_700Bold.ttf` | [montserrat-OFL.txt](../frontend/public/fonts/montserrat-OFL.txt) | `7fa93d7daa5c2f881a6727229c211782de6b76008fbd6346b3d7664e8fc83f43` |
| `public/fonts/barlow-condensed-OFL.txt` | Notice | `186d750eb496a4c17a76385f82be6aea2ac1cf2de074a811d63786cf374ea73f` |
| `public/fonts/bodoni-moda-OFL.txt` | Notice | `931dfe2e0cd3c9443295f5c1d754b8a8403bf060df50c1d5900267ade83d0046` |
| `public/fonts/cormorant-garamond-OFL.txt` | Notice | `60700d351cac4650c51f3f9db318d2a420f8b45052dba2715eb5fec41f0f6956` |
| `public/fonts/dm-mono-OFL.txt` | Notice | `2bada5ea45c3c63b7f1ea1f88ce9672c9e4f0c42b2c3b7378949084fe55a3066` |
| `public/fonts/dm-sans-OFL.txt` | Notice | `9af36190332437f5ecd09974de43c1f7c77a310a996cdd8ceb25628b458840e1` |
| `public/fonts/google-sans-OFL.txt` | Notice | `54c290753de0b8a368e9438005a69b878596e24d902dbbc0ff300291d6db2389` |
| `public/fonts/inter-OFL.txt` | Notice | `5b9321a4298cfeb6b34354164a1c3afc3db114569984c502b9b35d988fd58c57` |
| `public/fonts/liberation-OFL.txt` | Notice | `f32df582a2aab128c07b2f7e36e7b928dc5f6bd82657b905c04f91459f9e5cf9` |
| `public/fonts/montserrat-OFL.txt` | Notice | `8b7141c03fa4f8d44e6345d5d4931709290f0f67875e452e95ac1fd3a027802e` |
| `public/fonts/studio-variable-OFL.txt` | Notice | `5fe92ca8b92ede0724df0cc1cda0ca65dbd1b879e6cc20354b8a75c759b5ba3f` |
| `public/icon.png` | Verso interface | `68516861127794a18e51a15564e93e82bb3679422c3e95f59266d712cd33abc5` |
| `public/provider-notices.txt` | Notice | `1dc7b0c51a6396bdfa0c74811d7009577f43fae737926c714aae381be6a1cea7` |
| `public/studio.svg` | Verso interface | `8a6c5992571d263d9b029ccd686f4b62cd43456b7c7804559d3bd761a912fc93` |
| `public/studio/arch.jpg` | Verso sample | `eb03ae5e24fd9a01c9203d8da1aff3ea53a40fc97190479de02e9938128603a3` |
| `public/studio/audio.jpg` | Verso sample | `f72cae395ff6694083b7b81d7437f1466610ca1c709eeba29759349c705a01d2` |
| `public/studio/hero.jpg` | Verso sample | `7ad3a324df90a40bb6532ffac0404fda1a1831d42f0a997a0f9695dcc70bb405` |
| `public/studio/jazz.jpg` | Verso sample | `8b084bfeedb3279d83b46095e33cbeec9ff21835f9a0baba38f564c5bd2f46b6` |
| `public/studio/petal.jpg` | Verso sample | `01d180842d70212b36933e9504901a7cd256608a944fafb99367b18662a43b48` |
| `public/studio/run.jpg` | Verso sample | `beb7e0f15441716a7c1f78062bd349171a5c773f5969a586b8fc6d315b2629ea` |
| `public/studio/veil.jpg` | Verso sample | `0a791038cd8b3baaf9de576188cba990ef389dc703db4e95c74b084ee677b449` |
| `node_modules/@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2` | [studio-variable-OFL.txt](../frontend/public/fonts/studio-variable-OFL.txt) | `64e0cfdfd2d6a58119d28f5ca308da6bef3bc42efad1f11d22db6b54a69eda2c` |
| `node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2` | [studio-variable-OFL.txt](../frontend/public/fonts/studio-variable-OFL.txt) | `cd094dbd6cee4699482f29076813a29f1c804b9d71b3847ded2fa8529291afc0` |
| `node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2` | [studio-variable-OFL.txt](../frontend/public/fonts/studio-variable-OFL.txt) | `8f0d4877beac82c6ff9ebc3ea7192e5e711aec7dd6dce36fb82f1461544c4a46` |
| `node_modules/@fontsource-variable/playfair-display/files/playfair-display-latin-wght-normal.woff2` | [studio-variable-OFL.txt](../frontend/public/fonts/studio-variable-OFL.txt) | `2908b60721776f651b0b9908182b34189d618fae6d1c5b08bb81a91bb7204f6b` |
| `node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2` | [studio-variable-OFL.txt](../frontend/public/fonts/studio-variable-OFL.txt) | `c30bc6cc905be1746eb304524379c51ce0469e18e65ff848a4ed0826b8bfc88e` |
| `src/pro/technologyArt.ts` | Generated dashboard drawing | `59351fe1bad5bf47dadac4a74b1a2dcc610a7fbfb541d04dc9ed79320edc1363` |
| `../packaging/video-samples.py` | Original silent clip generator | `f0c0e781f0bf46381518f85a10ab224678230d40c8bb32ca1211fd9e4424f7f5` |
| `src/features/video/samples/crossing.ts` | Original silent MP4 · [generator](../packaging/video-samples.py) | `0f1ec9e691f0cfcc6358c5cc5df8fc2b8d921e9557bc415d5946a1b4a71c6a63` |
| `src/features/video/samples/orbit.ts` | Original silent MP4 · [generator](../packaging/video-samples.py) | `45bc773f7563478ee2226dbdd1dadcde59e29b8c67801714a6440102645a56fc` |
| `src/features/video/samples/relay.ts` | Original silent MP4 · [generator](../packaging/video-samples.py) | `f3485923c24c485a8616c7302936c07cd90ceb2cb784c7a5a284bf82904a03f0` |
| `src/pro/marks/bluesky.svg` | Interface mark | `8dbb105da9c40ea99e165f7eb0be49c616d87b6be43510851df58500116c432f` |
| `src/pro/marks/drive.svg` | Interface mark | `1a8134c0aff57dcaffef7d6c9baab7587fdcd8d999f2c3b45e9647a196b7237e` |
| `src/pro/marks/facebook.png` | Interface mark | `4665b963cbe0d74bf03f5120ae003dc6d3dd565440cf5f66b334e888af9138c8` |
| `src/pro/marks/google.svg` | Interface mark | `a60266dab17c1c00981c7077fa025aa84c92782e0657ca2f78b7f70cbb8d5a56` |
| `src/pro/marks/instagram.png` | Interface mark | `44a93d273c92f7869e3322debe54e5bac40618c91aca7242ad9756bcda9c18a1` |
| `src/pro/marks/linkedin.svg` | Interface mark | `e14ad9c44fe2388edfd215688583a79a1c27148116191b5e73a85d96b5edc673` |
| `src/pro/marks/mastodon.svg` | Interface mark | `e6fa1009ba95f1d100fe7da1c1186d0a308a3d112193edb09ef07ed641fee920` |
| `src/pro/marks/threads.png` | Interface mark | `be64d6dae8c4f9e8e185acff11bab5af9ed9bce8967b5e5b786349e0f20a3012` |
| `src/photographs/catch.jpg` | Catalogue photograph | `2d87770b4ce917f9d63aaeb79b69ebcb75424967c12a9a8f5d515f4c03cce2a4` |
| `src/photographs/chair.jpg` | Catalogue photograph | `4a6d87ba0e42a567fb86ea3d30816a98e9676dda5150fbb60b93f887a4e8298b` |
| `src/photographs/clay.jpg` | Catalogue photograph | `507473502d0924e6c310efba11fb044bd239aeb744627f18d41c7b4287a0bc24` |
| `src/photographs/essence.jpg` | Catalogue photograph | `4381135260ee6d32484ea588e3124edcb35610065eb0fc955163bf2a375b3c81` |
| `src/photographs/facade.jpg` | Catalogue photograph | `d20a9f14989365c04f6efb9ee23ceffdf41a00449dfdcba280d0543b902a4c42` |
| `src/photographs/haven.jpg` | Catalogue photograph | `46de13625892169a52d2793769c2003535eb57275eebd8d3f94c3daefb6aef3b` |
| `src/photographs/speaker.jpg` | Catalogue photograph | `040c670d4468aa98426c03dd81d4ad3c22d0c0d5aba0a7ae0859d700da228619` |
| `src/photographs/valley.jpg` | Catalogue photograph | `fd75ca563444ba5d63027dd87a5c7b05fe78f3e8dd90170697e4ba1ca30a2843` |

After building the full editor, run `node frontend/assetReview.mjs --check` from the repository root.
Use `--write` to refresh after inspecting a deliberate asset change. Regeneration leaves all holds in place.
