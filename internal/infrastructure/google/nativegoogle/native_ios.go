//go:build !studio_no_google && ios && cgo && studiogoogle

package nativegoogle

/*
#cgo CFLAGS: -x objective-c -fobjc-arc -fblocks
#cgo LDFLAGS: -framework UIKit -framework Foundation -framework AuthenticationServices
#include <stdlib.h>
char *studioAppleClient(void);
void studioAppleOpen(const char *request, const char *url, const char *scheme);
void studioAppleCancel(const char *request);
*/
import "C"

import (
	"context"
	"strings"
	"unsafe"
)

func appleClient() string {
	id := C.studioAppleClient()
	if id == nil {
		return ""
	}
	defer C.free(unsafe.Pointer(id))
	return C.GoString(id)
}

func Enabled() bool { return clientPattern.MatchString(appleClient()) }

func Begin(wantDrive bool) (string, *Pending, error) {
	client := appleClient()
	if !clientPattern.MatchString(client) {
		return "", nil, errUnavailable
	}
	scheme := "com.googleusercontent.apps." + strings.TrimSuffix(client, ".apps.googleusercontent.com")
	redirect := scheme + ":/oauthredirect"
	verifier := randomURLToken()
	state, p, err := onDevice.start(func(ctx context.Context, request, callback, _ string) (Identity, error) {
		code, err := iosCode(callback, redirect, request)
		if err != nil {
			return Identity{}, err
		}
		return exchange(ctx, nil, client, "", redirect, verifier, code, wantDrive)
	})
	if err != nil {
		return "", nil, err
	}
	request := C.CString(state)
	address := C.CString(iosAuthorization(client, redirect, state, verifier, wantDrive))
	target := C.CString(scheme)
	defer C.free(unsafe.Pointer(request))
	defer C.free(unsafe.Pointer(address))
	defer C.free(unsafe.Pointer(target))
	C.studioAppleOpen(request, address, target)
	context.AfterFunc(p.ctx, func() {
		ref := C.CString(state)
		defer C.free(unsafe.Pointer(ref))
		C.studioAppleCancel(ref)
	})
	return "", p, nil
}

//export studioAppleResult
func studioAppleResult(id, callback *C.char) {
	onDevice.deliver(C.GoString(id), C.GoString(callback), "")
}
