//go:build !android && !server

package host

import "github.com/ebitengine/purego"

// Wails skips gtk_window_set_title on frameless WebViews. GTK then uses
// the GLib application name, which defaults to the program ID. Keep that ID
// for desktop grouping and WebKit profile storage.
func setDesktopDisplayName(title string) {
	lib, err := purego.Dlopen("libglib-2.0.so.0", purego.RTLD_LAZY|purego.RTLD_LOCAL)
	if err != nil {
		return
	}
	defer purego.Dlclose(lib)
	fn, err := purego.Dlsym(lib, "g_set_application_name")
	if err != nil {
		return
	}
	var setName func(string)
	purego.RegisterFunc(&setName, fn)
	setName(title)
}
