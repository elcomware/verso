package accounthost

import (
	"os"
	"testing"

	"github.com/elcomware/verso/internal/testsupport/google"
)

// Only the executable built by go test -c can select this local provider.
func TestMain(m *testing.M) {
	if os.Getenv("STUDIO_TEST_GOOGLE") == "local-fixture" && os.Getenv("STUDIO_FREEMIUS_SANDBOX") == "true" {
		testgoogle.Install()
		for name, value := range map[string]string{"CLIENT_ID": testgoogle.ClientID, "CLIENT_SECRET": testgoogle.Secret, "CALLBACK": testgoogle.Callback} {
			if err := os.Setenv("STUDIO_ACCOUNTS_GOOGLE_"+name, value); err != nil {
				panic(err)
			}
		}
		if err := Run(); err != nil {
			panic(err)
		}
		return
	}
	os.Exit(m.Run())
}
