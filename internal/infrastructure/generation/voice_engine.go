package generation

// The speech engine is sherpa-onnx 1.13.8, published by its authors on PyPI as
// prebuilt programs (Apache-2.0, with espeak-ng pronunciation code under
// GPL-3.0). Verso downloads it on request and runs it as a separate program.
// Do not move to 2.x without a French replacement: it dropped espeak-ng, which
// both the Piper voices and the French Kokoro voice need.
var speechPrograms = map[string][]download{
	"linux/amd64": {
		{URL: "https://files.pythonhosted.org/packages/bd/4b/21755f37fbdc8b5eb8a482f549f1d8f22e8b15d5c35f09848fa9ad3d0507/sherpa_onnx_bin-1.13.8-py3-none-manylinux2014_x86_64.whl", Size: 19121634, SHA: "cb835b6fd48a1d74809bf327b01515ec94c93428203c858885e9b09f3fe63227"},
		{URL: "https://files.pythonhosted.org/packages/b6/ca/e27c1fb5c54b181d4a5450f3d5c789d9da02eb42dc9b20cfdab5dda4c864/sherpa_onnx_core-1.13.8-py3-none-manylinux2014_x86_64.whl", Size: 10642497, SHA: "4da90acf435373d7b2ba9cc0be806e7e274d28f63f5780880b5dea6721626e36"},
	},
	"linux/arm64": {
		{URL: "https://files.pythonhosted.org/packages/fa/64/5ce93a8dd038bc98844e04f5272ffb4b99c896d8974c9b6eec002572c83a/sherpa_onnx_bin-1.13.8-py3-none-manylinux2014_aarch64.whl", Size: 17810761, SHA: "7529a3d1f7f1e9313a230238b2104cfb3648dec53612611513b9929d8810e510"},
		{URL: "https://files.pythonhosted.org/packages/9c/72/02227b14cd3fb3d504a8814ad144ed321a53331948c893821e02f4abb1d7/sherpa_onnx_core-1.13.8-py3-none-manylinux2014_aarch64.whl", Size: 13353426, SHA: "a51a03d55c376c32e15dd63ea852236042ba91a5cd73e253bbf7cf21f6582ba9"},
	},
	"windows/amd64": {
		{URL: "https://files.pythonhosted.org/packages/38/b9/ad8cd468f0adb37f2701c5067d5b19b141bf815c6434a8749b02d688f3b9/sherpa_onnx_bin-1.13.8-py3-none-win_amd64.whl", Size: 18148074, SHA: "9549d3c1a9ec325fb7315006407ffde5bdeee99f3625c03d0b7967009e869a9a"},
		{URL: "https://files.pythonhosted.org/packages/94/38/64356ad97f68fffcf01fe7545407ad18a2ea86c1ffae5b0950f7fac73638/sherpa_onnx_core-1.13.8-py3-none-win_amd64.whl", Size: 16903581, SHA: "5579e80196d516e6dae23c8f629292ce3142ab8869925d32b94612fd86f93733"},
	},
	"windows/arm64": {
		{URL: "https://files.pythonhosted.org/packages/4e/90/013b27fad04f84bd8d187b31d596ab24c263441d0592b04f1be9dd107073/sherpa_onnx_bin-1.13.8-py3-none-win_arm64.whl", Size: 17025846, SHA: "10d93c9314c1d0b1bb7347c74d3f1fca2efe8ca1565c21d41a399d9ee3cd9a42"},
		{URL: "https://files.pythonhosted.org/packages/e4/e0/236bde7b6b9909d2f7f4282b9e18f5fa8d64b841e63265b508a86c3687a8/sherpa_onnx_core-1.13.8-py3-none-win_arm64.whl", Size: 16067491, SHA: "85e9b12e9e985d73ad9165a1122c396e2c9384256a4023cd7cf9c91bc8d32073"},
	},
	"darwin/arm64": {
		{URL: "https://files.pythonhosted.org/packages/58/24/b9a697117d31b3f6be9994fa17770da93304f18b1fe1012c66c201bc013a/sherpa_onnx_bin-1.13.8-py3-none-macosx_11_0_arm64.whl", Size: 12250485, SHA: "1de610e19b5ea675e918bcdadbea19300c624a4695a1617251f4372e62fa4831"},
		{URL: "https://files.pythonhosted.org/packages/8c/2a/2a47b423fe009bbbcb6d7eed7bcba755d6f9ae923b5664c7208128c32d06/sherpa_onnx_core-1.13.8-py3-none-macosx_11_0_arm64.whl", Size: 9552498, SHA: "9312bbd46c93e31cecd3abda9cc8e71881d86cc3da3c35c7445ab04025b9fc3e"},
	},
	"darwin/amd64": {
		{URL: "https://files.pythonhosted.org/packages/96/2d/9cc1d292824b2750c84fa03c64491fa97aacbf29e9151ee79443da989c00/sherpa_onnx_bin-1.13.8-py3-none-macosx_10_15_x86_64.whl", Size: 13436469, SHA: "540e5343c3e68837cc5de300c81cdc21df38cecbec52279de2367aa804ac02df"},
		{URL: "https://files.pythonhosted.org/packages/17/2d/98e309811cff9fec48ae48a051b4caab44046755f6bc58daab0c475f40cb/sherpa_onnx_core-1.13.8-py3-none-macosx_10_15_x86_64.whl", Size: 10878335, SHA: "917422880287baa0f0ae1bd10d9528fa78af8cc7c233d2a953a185a4fe8d83f2"},
	},
}

// English and French pronunciation tables only, from the Piper 1.3.0 package.
var pronunciation = download{
	URL:  "https://files.pythonhosted.org/packages/2b/73/3d29175cfd93e791baaef3335819778d3f8c8898e2fe16cd0cc8b8163f84/piper_tts-1.3.0-cp39-abi3-manylinux_2_17_x86_64.manylinux2014_x86_64.manylinux_2_28_x86_64.whl",
	Size: 13836748, SHA: "234c25474655b26f3418b84522c815c43e9b1bc8a1fdb13c2b28514290c165f0",
}
