// Command accounts serves the shared identity API behind a TLS reverse proxy.
package main

import (
	"github.com/elcomware/verso/internal/adapters/accounthost"
	"log"
)

func main() {
	if err := accounthost.Run(); err != nil {
		log.Fatal(err)
	}
}
