//go:build !studio_no_google && android && cgo

package nativegoogle

/*
#include <stdlib.h>
#include <jni.h>

static JavaVM *studioVM(JNIEnv* env) {
 JavaVM *vm = NULL;
 return (*env)->GetJavaVM(env, &vm) == JNI_OK ? vm : NULL;
}
static jclass studioGlobal(JNIEnv *env, jclass cls) {
 return (*env)->NewGlobalRef(env, cls);
}
static const char *studioChars(JNIEnv *env, jstring s) {
 if (!s || (*env)->GetStringUTFLength(env, s) > 4096) return NULL;
 return (*env)->GetStringUTFChars(env, s, NULL);
}
static void studioRelease(JNIEnv *env, jstring s, const char *chars) {
 (*env)->ReleaseStringUTFChars(env, s, chars);
}
static int studioRequest(JavaVM *vm, jclass cls, const char *id, jint drive) {
 JNIEnv *env = NULL;
 jint status = (*vm)->GetEnv(vm, (void**)&env, JNI_VERSION_1_6);
 if (status == JNI_EDETACHED) {
  if ((*vm)->AttachCurrentThread(vm, &env, NULL) != JNI_OK) return 0;
 } else if (status != JNI_OK) return 0;
 jmethodID launch = (*env)->GetStaticMethodID(env, cls,
   id ? "request" : "signedOut", id ? "(Ljava/lang/String;Z)V" : "()V");
 jstring req = launch && id ? (*env)->NewStringUTF(env, id) : NULL;
 if (!id && launch) {
  (*env)->CallStaticVoidMethod(env, cls, launch);
 } else if (req) {
  (*env)->CallStaticVoidMethod(env, cls, launch, req, (jboolean)drive);
  (*env)->DeleteLocalRef(env, req);
 }
 int ok = (id == NULL || req != NULL) && !(*env)->ExceptionCheck(env);
 if (!ok) (*env)->ExceptionClear(env);
 if (status == JNI_EDETACHED) (*vm)->DetachCurrentThread(vm);
 return ok;
}
*/
import "C"

import (
	"sync"
	"unsafe"
)

// One global class reference for the life of the VM. The Java side holds
// only a weak reference to the active UI and clears it on destruction.
var androidBinding struct {
	sync.RWMutex
	vm  *C.JavaVM
	cls C.jclass
}

//export Java_com_wails_app_StudioGoogle_install
func Java_com_wails_app_StudioGoogle_install(env *C.JNIEnv, cls C.jclass) {
	androidBinding.Lock()
	defer androidBinding.Unlock()
	if androidBinding.vm == nil {
		androidBinding.vm = C.studioVM(env)
		androidBinding.cls = C.studioGlobal(env, cls)
	}
}

//export Java_com_wails_app_StudioGoogle_complete
func Java_com_wails_app_StudioGoogle_complete(env *C.JNIEnv, cls C.jclass, id, token, email C.jstring) {
	read := func(s C.jstring) string {
		chars := C.studioChars(env, s)
		if chars == nil {
			return ""
		}
		defer C.studioRelease(env, s, chars)
		return C.GoString(chars)
	}
	onDevice.deliver(read(id), read(token), read(email))
}

func Enabled() bool {
	androidBinding.RLock()
	defer androidBinding.RUnlock()
	return androidBinding.vm != nil && androidBinding.cls != 0
}

func Begin(wantDrive bool) (string, *Pending, error) {
	if !Enabled() {
		return "", nil, errUnavailable
	}
	request, p, err := onDevice.start(androidAccount(wantDrive, nil))
	if err != nil {
		return "", nil, err
	}
	id := C.CString(request)
	defer C.free(unsafe.Pointer(id))
	var drive C.jint
	if wantDrive {
		drive = 1
	}
	if C.studioRequest(androidBinding.vm, androidBinding.cls, id, drive) == 0 {
		p.Cancel()
		return "", nil, errUnavailable
	}
	return "", p, nil
}

// SignedOut queues a best-effort Credential Manager reset on Android's UI
// thread. The local profile and its in-memory grant have already been closed.
func SignedOut() {
	if Enabled() {
		C.studioRequest(androidBinding.vm, androidBinding.cls, nil, 0)
	}
}
