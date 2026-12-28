//go:build !studio_no_google && ios && cgo && studiogoogle

#import <AuthenticationServices/AuthenticationServices.h>
#import <UIKit/UIKit.h>
#import <string.h>

extern void studioAppleResult(char *id, char *callback);

@interface StudioAuthorization : NSObject <ASWebAuthenticationPresentationContextProviding>
@property(nonatomic, strong) UIWindow *window;
@property(nonatomic, strong) NSString *request;
@property(nonatomic, strong) ASWebAuthenticationSession *session;
@end

@implementation StudioAuthorization
- (ASPresentationAnchor)presentationAnchorForWebAuthenticationSession:(ASWebAuthenticationSession *)session {
    return self.window;
}
@end

// This reference is accessed only on the main queue. AuthenticationServices
// owns presentation and handles the custom callback without a WebView.
static StudioAuthorization *current;

char *studioAppleClient(void) {
    @autoreleasepool {
        NSString *client = [NSBundle.mainBundle objectForInfoDictionaryKey:@"StudioGoogleClientID"];
        return [client isKindOfClass:NSString.class] ? strdup(client.UTF8String) : NULL;
    }
}

void studioAppleOpen(const char *request, const char *url, const char *scheme) {
    @autoreleasepool {
        NSString *identifier = [NSString stringWithUTF8String:request];
        NSString *callback = [NSString stringWithUTF8String:scheme];
        NSURL *target = [NSURL URLWithString:[NSString stringWithUTF8String:url]];
        dispatch_async(dispatch_get_main_queue(), ^{
            UIWindow *anchor = nil;
            for (UIScene *scene in UIApplication.sharedApplication.connectedScenes) {
                if (scene.activationState != UISceneActivationStateForegroundActive ||
                    ![scene isKindOfClass:UIWindowScene.class]) continue;
                anchor = ((UIWindowScene *)scene).keyWindow;
                if (anchor) break;
            }
            if (!anchor || !target || current) {
                studioAppleResult((char *)identifier.UTF8String, NULL);
                return;
            }
            current = [StudioAuthorization new];
            current.window = anchor;
            current.request = identifier;
            current.session = [[ASWebAuthenticationSession alloc]
                initWithURL:target callbackURLScheme:callback
                completionHandler:^(NSURL *result, NSError *error) {
                    dispatch_async(dispatch_get_main_queue(), ^{
                        if (![current.request isEqualToString:identifier]) return;
                        current = nil;
                        studioAppleResult((char *)identifier.UTF8String,
                            error ? NULL : (char *)result.absoluteString.UTF8String);
                    });
                }];
            current.session.presentationContextProvider = current;
            if (![current.session start]) {
                current = nil;
                studioAppleResult((char *)identifier.UTF8String, NULL);
            }
        });
    }
}

void studioAppleCancel(const char *request) {
    @autoreleasepool {
        NSString *identifier = [NSString stringWithUTF8String:request];
        dispatch_async(dispatch_get_main_queue(), ^{
            if (![current.request isEqualToString:identifier]) return;
            [current.session cancel];
            current = nil;
        });
    }
}
