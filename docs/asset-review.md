# Private asset inventory · EW-044

All entries are on hold for external distribution. No brand, photo, font, codec or pack approval is recorded here.
Record the source, allowed uses, reviewer, date and evidence separately before including an asset in a release.
A collection’s plan rule controls in-app access only. It grants no distribution rights.

## Landing page samples · 29 December 2026

Private review only. The seven JPEGs in `frontend/src/features/workspace/showcase` come from Verso's editor and native project renderer. The three workspace views show a demo text, Indigo Wave and The Moon That Almost Missed Class. The four square designs use sample copy in Coral Noir and Violet Grid. The second Violet Grid design reuses an Indigo Wave portrait. Verify the underlying images, type, marks, hand asset and artwork before external release. The examples do not change the editable originals.

## Indigo Wave · 28 December 2026

Private design review only. All four original photographs were generated
for this project with OpenAI image generation. The people, school identity
and event details are illustrative. The supplied reference was viewed for
composition only. No screenshot pixels are distributed. The colour fields,
text, shapes and masks are editable. Existing bundled font terms apply.

| Original under frontend/src/features/creative/assets | Source size | Used on | Distribution |
| --- | --- | --- | --- |
| english-listening.jpg | 619 × 619 | Cover | Hold |
| english-goals.jpg | 619 × 619 | Page 2 | Hold |
| english-conversation.jpg | 1254 × 1254 | Pages 3 and 4 | Hold |
| english-progress.jpg | 619 × 619 | Page 5 | Hold |

The media catalogue uses four WebP previews. The five separate slide
previews are navigation images. The library creates editable copies from
the JSON recipe and original JPEGs. Confirm rights and the product decision
before commercial redistribution.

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
| Sunday fellowship | pack.Sunday fellowship | facade.jpg, valley.jpg, haven.jpg | Hold |
| Business briefing | pack.Business briefing | chair.jpg, facade.jpg, catch.jpg | Hold |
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
| `public/studio/arch.jpg` | Verso sample | `eb03ae5e24fd9a01c9203d8da1aff3ea53a40fc97190479de02e9938128603a3` |
| `public/studio/audio.jpg` | Verso sample | `f72cae395ff6694083b7b81d7437f1466610ca1c709eeba29759349c705a01d2` |
| `public/studio/hero.jpg` | Verso sample | `7ad3a324df90a40bb6532ffac0404fda1a1831d42f0a997a0f9695dcc70bb405` |
| `public/studio/jazz.jpg` | Verso sample | `8b084bfeedb3279d83b46095e33cbeec9ff21835f9a0baba38f564c5bd2f46b6` |
| `public/studio/petal.jpg` | Verso sample | `01d180842d70212b36933e9504901a7cd256608a944fafb99367b18662a43b48` |
| `public/studio/run.jpg` | Verso sample | `beb7e0f15441716a7c1f78062bd349171a5c773f5969a586b8fc6d315b2629ea` |
| `public/studio/veil.jpg` | Verso sample | `0a791038cd8b3baaf9de576188cba990ef389dc703db4e95c74b084ee677b449` |
| `public/verso.svg` | Verso interface | `8a6c5992571d263d9b029ccd686f4b62cd43456b7c7804559d3bd761a912fc93` |
| `node_modules/@fontsource-variable/caveat/files/caveat-latin-wght-normal.woff2` | [studio-variable-OFL.txt](../frontend/public/fonts/studio-variable-OFL.txt) | `64e0cfdfd2d6a58119d28f5ca308da6bef3bc42efad1f11d22db6b54a69eda2c` |
| `node_modules/@fontsource-variable/fraunces/files/fraunces-latin-wght-normal.woff2` | [studio-variable-OFL.txt](../frontend/public/fonts/studio-variable-OFL.txt) | `cd094dbd6cee4699482f29076813a29f1c804b9d71b3847ded2fa8529291afc0` |
| `node_modules/@fontsource-variable/manrope/files/manrope-latin-wght-normal.woff2` | [studio-variable-OFL.txt](../frontend/public/fonts/studio-variable-OFL.txt) | `8f0d4877beac82c6ff9ebc3ea7192e5e711aec7dd6dce36fb82f1461544c4a46` |
| `node_modules/@fontsource-variable/playfair-display/files/playfair-display-latin-wght-normal.woff2` | [studio-variable-OFL.txt](../frontend/public/fonts/studio-variable-OFL.txt) | `2908b60721776f651b0b9908182b34189d618fae6d1c5b08bb81a91bb7204f6b` |
| `node_modules/@fontsource-variable/space-grotesk/files/space-grotesk-latin-wght-normal.woff2` | [studio-variable-OFL.txt](../frontend/public/fonts/studio-variable-OFL.txt) | `c30bc6cc905be1746eb304524379c51ce0469e18e65ff848a4ed0826b8bfc88e` |
| `src/features/packs/plates/architecture-world.jpg` | Generated editorial image · private review | `f9bdba482097f156e949ff0ddeb7e440e0d8ef46669b87bda370c4bdd492d9cf` |
| `src/features/packs/plates/architecture.jpg` | Generated editorial image · private review | `75d63fd70a766767c6768e5ee0001cf16d4fbcb3d6af87abae3b423a059b70c0` |
| `src/features/packs/plates/commerce-world.jpg` | Generated editorial image · private review | `638d4c071289b7d1c1c9769af77f0fd73927cbf1f3c4fd3dabfdca5774ec02c6` |
| `src/features/packs/plates/commerce.jpg` | Generated editorial image · private review | `8ddaaa7e207ad635662befa56f83eadaa220c5443126c1e424e322076f91fb0f` |
| `src/features/packs/plates/craft-world.jpg` | Generated editorial image · private review | `a99c42374f7ed57a1633b1939d43061f1219ef6f1fb75f093589a15000e83d43` |
| `src/features/packs/plates/craft.jpg` | Generated editorial image · private review | `d168c084c8179ab1ce05c8b07bc9531ff3a404dd8856770e47369c8b3abde18b` |
| `src/features/packs/plates/education-world.jpg` | Generated editorial image · private review | `2c60b2daf854709da98b191ed2623e03ea009b82b97f0cf9cfbbe5a4d0f97853` |
| `src/features/packs/plates/education.jpg` | Generated editorial image · private review | `8b00f9dc5ed3d37dff2518ba3b704e1ebd4b4f3af7eb47f826df619911255c49` |
| `src/features/packs/plates/enterprise-world.jpg` | Generated editorial image · private review | `9223c1b05212471b51a56aaebc59aa2d4d1cc670ac645da00659aec893d93856` |
| `src/features/packs/plates/enterprise.jpg` | Generated editorial image · private review | `285b7938a7cfec463fea770463f99734ccd0f6eda99de074c46e0b02eb2001b1` |
| `src/features/packs/plates/faith-world.jpg` | Generated editorial image · private review | `6244325ea8fd1d49f49e8718a37cd6a8cee9d4553395770a6c0674165a4729a8` |
| `src/features/packs/plates/faith.jpg` | Generated editorial image · private review | `30bd1bfd047bb04d8020d738f861655e46a8e9ca575d4d6bd8e2fe06e8955105` |
| `src/features/packs/plates/hotel-world.jpg` | Generated editorial image · private review | `cccc5efec3e1ac0af4de81342266a2da51bbc680372ab9093dad24ddf0d96d81` |
| `src/features/packs/plates/hotel.jpg` | Generated editorial image · private review | `95fdccca22167174eb994f1021cc59d2157316f867ab553869e248d4e1fec3f8` |
| `src/features/packs/plates/ngo-world.jpg` | Generated editorial image · private review | `18eb3d91c520026a540e0eeab603f693d58d7ebf227f4a4089110a06425b4799` |
| `src/features/packs/plates/ngo.jpg` | Generated editorial image · private review | `ce43ff7deeda9df1b787fc8d64c03e2464cd096b5d678097422fb72381b64670` |
| `src/features/packs/plates/property-world.jpg` | Generated editorial image · private review | `9ac05494656cc6172a3fca9957d8e994dd7605e03d88bbc3d05b21d5e2b5ce42` |
| `src/features/packs/plates/property.jpg` | Generated editorial image · private review | `2dc2d1eba190218e4051a234dc89a90abc2083a8feac8da483e0b724454ac7b0` |
| `src/features/packs/plates/restaurant-world.jpg` | Generated editorial image · private review | `3757e3991cfcaa76a45e38e4cc61bae756f6f6509c227d5d3e3cd8b90156f7a0` |
| `src/features/packs/plates/restaurant.jpg` | Generated editorial image · private review | `b5d9c7e5524edc430d9bf203faed78449416248a12728a74cd5da1d27942f067` |
| `src/features/packs/plates/school-world.jpg` | Generated editorial image · private review | `3121b902ce0dc83f56e4cd4f76c85764fc4b45cb5401d297e1c01702a1843cce` |
| `src/features/packs/plates/school.jpg` | Generated editorial image · private review | `fe23d455c79aa7a69498673618347b37b58f9e2824821dca6731cdad17d02c15` |
| `src/features/packs/plates/skincare-world.jpg` | Generated editorial image · private review | `aae0fda023cc3ab71f5c0589b675ac9a8933990ff316feef1de6f9add6ff263f` |
| `src/features/packs/plates/skincare.jpg` | Generated editorial image · private review | `2b4ce63a36dd68a46b818490ab1dd4a2dbae5ebc1969104af8e976c672b8d63b` |
| `src/features/packs/plates/software-world.jpg` | Generated editorial image · private review | `4aeb8cc0882441d8c8664cc71d59de9b22c8fec6417bf61a0484bec054ea6760` |
| `src/features/packs/plates/software.jpg` | Generated editorial image · private review | `dc88f8e8286572400ed93562dd8f7dafba7343d3744600824b14be617e627ce2` |
| `src/features/packs/plates/summit-world.jpg` | Generated editorial image · private review | `83c0463568aacfa09e23ba6c7c4972d3cc7dcc77d9144284d8c64d42003d2f11` |
| `src/features/packs/plates/summit.jpg` | Generated editorial image · private review | `9f5d8516802a09cd0311e13899d93214f6af3768cc83f148cc22dd9650680dc9` |
| `src/features/packs/plates/travel-world.jpg` | Generated editorial image · private review | `d2497a403b04739a45508d6501f5faaf044b23a599e7a93e495298f26d0d9db2` |
| `src/features/packs/plates/travel.jpg` | Generated editorial image · private review | `8db406861e7c73f66de289618aea0580e1fb146a1998c381027bc64c6590a1b4` |
| `src/features/layers/elements/catalog.ts` | Industry Library 01 · 150 vector elements | `a6ac4ad8b6345f49bdcb90a3240e8451c45715a92deeef59eb943ca3a941ee3d` |
| `src/features/layers/elements/illustrations.ts` | Original editable vector artwork · private review | `79665b44e3da618387cde471a236a520676fe29aa6ced57ba09b2be25bc4565e` |
| `src/features/layers/elements/carouselArt.ts` | Original editable vector artwork · private review | `088db023f1d4668a163d42874c73b15f09f6c8979dcb25a8b97d57a862a94b08` |
| `src/features/layers/elements/posterArt.ts` | Original editable vector artwork · private review | `fa4d74b075fe7b505870299e7c2af8c82917b6e10af9546c503ae37798526595` |
| `src/features/layers/elements/infographicArt.ts` | Original editable vector artwork · private review | `227344b22c0d5a40c5d54f95ba4fb017abf6bc99834cfb7c64b01f12c1d21b80` |
| `src/features/packs/motifs/library.ts` | Industry Library 01 · 15 editable motifs | `8a89d6059875a124c55b38d349754b02f71f57c386fa9bed4d0060ac7f09b594` |
| `src/features/catalog/technologyArt.ts` | Generated dashboard drawing | `59351fe1bad5bf47dadac4a74b1a2dcc610a7fbfb541d04dc9ed79320edc1363` |
| `../packaging/assets/video-samples.py` | Original silent clip generator | `09bd8171a9a5667f5a35aa3321361bebdd77b8c571040d6a47f309c2e0433c28` |
| `src/features/video/samples/crossing.ts` | Original silent MP4 · [generator](../packaging/assets/video-samples.py) | `06ce969640debe686529021dc22d86ba779d76e1f26027cbeea6f2d4c6cba840` |
| `src/features/video/samples/orbit.ts` | Original silent MP4 · [generator](../packaging/assets/video-samples.py) | `c561b72b70b3dcdd1a372193106d2aa3057736c7844e1666ffd418f23c36ae2c` |
| `src/features/video/samples/relay.ts` | Original silent MP4 · [generator](../packaging/assets/video-samples.py) | `f30ad94eb5f6ffc0d921eef57ecdd89519bfa178a6c5be2bf57e37db9a203887` |
| `src/ui/marks/bluesky.svg` | Interface mark | `8dbb105da9c40ea99e165f7eb0be49c616d87b6be43510851df58500116c432f` |
| `src/ui/marks/drive.svg` | Interface mark | `1a8134c0aff57dcaffef7d6c9baab7587fdcd8d999f2c3b45e9647a196b7237e` |
| `src/ui/marks/facebook.png` | Interface mark | `4665b963cbe0d74bf03f5120ae003dc6d3dd565440cf5f66b334e888af9138c8` |
| `src/ui/marks/google.svg` | Interface mark | `a60266dab17c1c00981c7077fa025aa84c92782e0657ca2f78b7f70cbb8d5a56` |
| `src/ui/marks/instagram.png` | Interface mark | `44a93d273c92f7869e3322debe54e5bac40618c91aca7242ad9756bcda9c18a1` |
| `src/ui/marks/linkedin.svg` | Interface mark | `e14ad9c44fe2388edfd215688583a79a1c27148116191b5e73a85d96b5edc673` |
| `src/ui/marks/mastodon.svg` | Interface mark | `e6fa1009ba95f1d100fe7da1c1186d0a308a3d112193edb09ef07ed641fee920` |
| `src/ui/marks/threads.png` | Interface mark | `be64d6dae8c4f9e8e185acff11bab5af9ed9bce8967b5e5b786349e0f20a3012` |
| `src/features/media/photographs/catch.jpg` | Catalogue photograph | `2d87770b4ce917f9d63aaeb79b69ebcb75424967c12a9a8f5d515f4c03cce2a4` |
| `src/features/media/photographs/chair.jpg` | Catalogue photograph | `4a6d87ba0e42a567fb86ea3d30816a98e9676dda5150fbb60b93f887a4e8298b` |
| `src/features/media/photographs/clay.jpg` | Catalogue photograph | `507473502d0924e6c310efba11fb044bd239aeb744627f18d41c7b4287a0bc24` |
| `src/features/media/photographs/essence.jpg` | Catalogue photograph | `4381135260ee6d32484ea588e3124edcb35610065eb0fc955163bf2a375b3c81` |
| `src/features/media/photographs/facade.jpg` | Catalogue photograph | `d20a9f14989365c04f6efb9ee23ceffdf41a00449dfdcba280d0543b902a4c42` |
| `src/features/media/photographs/haven.jpg` | Catalogue photograph | `46de13625892169a52d2793769c2003535eb57275eebd8d3f94c3daefb6aef3b` |
| `src/features/media/photographs/speaker.jpg` | Catalogue photograph | `040c670d4468aa98426c03dd81d4ad3c22d0c0d5aba0a7ae0859d700da228619` |
| `src/features/media/photographs/valley.jpg` | Catalogue photograph | `fd75ca563444ba5d63027dd87a5c7b05fe78f3e8dd90170697e4ba1ca30a2843` |

After building the full editor, run `node frontend/tooling/assetReview.mjs --check` from the repository root.
Use `--write` to refresh after inspecting a deliberate asset change. Regeneration leaves all holds in place.
