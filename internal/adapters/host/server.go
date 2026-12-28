//go:build server

package host

import (
	"context"
	"errors"
	"flag"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"path/filepath"
	"syscall"
	"time"

	"github.com/elcomware/verso/internal/domain/telemetry"
	"github.com/elcomware/verso/internal/ports/hosting"
)

func Run(services hosting.Services) error {
	h := runtimeHost{services}
	home, err := os.UserConfigDir()
	if err != nil {
		return err
	}
	data := flag.String("data", filepath.Join(home, "Elcomware", "SocialStudioWeb"), "local project directory")
	port := flag.Int("port", 7891, "local HTTP port")
	store := flag.String("project-store", h.Storage.DefaultStore(), "project storage (sqlite or postgres for isolated staging)")
	flag.Parse()
	return h.runServer(*data, *store, *port)
}

func (runtime runtimeHost) runServer(data, store string, port int) error {
	logs, err := runtime.OpenJournal(data, false)
	if err != nil {
		return err
	}
	defer logs.End()
	listener, err := net.Listen("tcp4", fmt.Sprintf("127.0.0.1:%d", port))
	if err != nil {
		logs.Record(telemetry.ListenFailed)
		return err
	}
	defer listener.Close()
	h, stop, err := runtime.serverStorage(data, store)
	if err != nil {
		logs.Record(telemetry.StorageFailed)
		return err
	}
	defer stop()
	addr := listener.Addr().String()
	srv := &http.Server{Addr: addr, Handler: localHandler(logs.Observe(h), listener.Addr().(*net.TCPAddr).Port), ReadHeaderTimeout: 5 * time.Second, ReadTimeout: 45 * time.Second, WriteTimeout: 60 * time.Second, IdleTimeout: 90 * time.Second}
	ctx, cancel := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer cancel()
	stopped := make(chan struct{})
	go func() {
		defer close(stopped)
		<-ctx.Done()
		c, done := context.WithTimeout(context.Background(), 5*time.Second)
		defer done()
		if err := srv.Shutdown(c); err != nil {
			logs.Record(telemetry.ShutdownFailed)
			_ = srv.Close()
		}
	}()
	logs.Record(telemetry.Ready)
	log.Printf("Elcomware Verso  •  http://%s", addr)
	if e := srv.Serve(listener); e != nil && !errors.Is(e, http.ErrServerClosed) {
		logs.Record(telemetry.RunFailed)
		cancel()
		<-stopped
		return e
	}
	// Serve returns when the listener closes. Drain requests before stopping the queue and database.
	<-stopped
	return nil
}
func localHandler(next http.Handler, port int) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		host, p, err := net.SplitHostPort(r.Host)
		if err != nil || p != fmt.Sprint(port) || (host != "localhost" && host != "127.0.0.1") || r.Header.Get("Origin") != "" && r.Header.Get("Origin") != "http://"+r.Host || r.Header.Get("Sec-Fetch-Site") == "cross-site" {
			http.Error(w, "Only same-origin local access is available in the alpha.", 403)
			return
		}
		w.Header().Set("Content-Security-Policy", "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; media-src blob:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'")
		w.Header().Set("X-Content-Type-Options", "nosniff")
		next.ServeHTTP(w, r)
	})
}
