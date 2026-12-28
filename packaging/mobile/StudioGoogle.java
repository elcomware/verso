package com.wails.app;

import android.accounts.Account;
import android.app.Activity;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;

import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.core.content.ContextCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialException;

import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.Scope;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

import java.lang.ref.WeakReference;
import java.util.ArrayList;
import java.util.List;

// Native only. Never register this object as a WebView JavaScript interface.
final class StudioGoogle {
    private static final String DRIVE = "https://www.googleapis.com/auth/drive.file";
    private static final String EMAIL = "https://www.googleapis.com/auth/userinfo.email";
    private static WeakReference<StudioGoogle> current = new WeakReference<>(null);
    private static native void install();
    private static native void complete(String id, String token, String email);

    private final MainActivity activity;
    private final ActivityResultLauncher<IntentSenderRequest> consent;
    private CancellationSignal signal;
    private String pending;
    private String account;
    private boolean drive;

    StudioGoogle(MainActivity owner) {
        activity = owner;
        consent = owner.registerForActivityResult(
                new ActivityResultContracts.StartIntentSenderForResult(), result -> {
                    if (pending == null || account == null) return;
                    if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
                        finish(null);
                        return;
                    }
                    try {
                        authorized(Identity.getAuthorizationClient(owner)
                                .getAuthorizationResultFromIntent(result.getData()));
                    } catch (Exception e) {
                        finish(null);
                    }
                });
        current = new WeakReference<>(this);
        install();
    }

    // Called from the Go account bridge. All UI and callback state belongs to
    // the main thread. A later activity cannot inherit an earlier request.
    private static void request(String id, boolean drive) {
        new Handler(Looper.getMainLooper()).post(() -> {
            StudioGoogle active = current.get();
            if (active == null || active.pending != null || active.activity.isFinishing()
                    || active.activity.isDestroyed()) {
                complete(id, null, null);
                return;
            }
            active.selectAccount(id, drive);
        });
    }

    private static void signedOut() {
        new Handler(Looper.getMainLooper()).post(() -> {
            StudioGoogle active = current.get();
            if (active == null) return;
            try {
                CredentialManager.create(active.activity).clearCredentialStateAsync(
                        new ClearCredentialStateRequest(), null,
                        ContextCompat.getMainExecutor(active.activity),
                        new CredentialManagerCallback<Void, ClearCredentialException>() {
                            @Override public void onResult(Void ignored) {}
                            @Override public void onError(ClearCredentialException ignored) {}
                        });
            } catch (RuntimeException ignored) {
                // The profile has been closed even if Play services is offline.
            }
        });
    }

    private void selectAccount(String id, boolean wantDrive) {
        pending = id;
        drive = wantDrive;
        signal = new CancellationSignal();
        try {
            GetSignInWithGoogleOption option = new GetSignInWithGoogleOption.Builder(
                    BuildConfig.STUDIO_GOOGLE_WEB_ID).setNonce(id).build();
            GetCredentialRequest request = new GetCredentialRequest.Builder()
                    .addCredentialOption(option).build();
            CredentialManager.create(activity).getCredentialAsync(activity, request, signal,
                    ContextCompat.getMainExecutor(activity),
                    new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override public void onError(GetCredentialException e) {
                            if (id.equals(pending)) finish(null);
                        }
                        @Override public void onResult(GetCredentialResponse result) {
                            if (!id.equals(pending)) return;
                            try {
                                Credential credential = result.getCredential();
                                if (!GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
                                        .equals(credential.getType())) {
                                    finish(null);
                                    return;
                                }
                                // The account is a hint, never proof of identity. We do not
                                // decode or accept a client-supplied profile or ID token.
                                account = GoogleIdTokenCredential.createFrom(
                                        credential.getData()).getId();
                                authorize(id);
                            } catch (Exception e) {
                                finish(null);
                            }
                        }
                    });
        } catch (RuntimeException e) {
            finish(null);
        }
    }

    private void authorize(String id) {
        List<Scope> scopes = new ArrayList<>();
        scopes.add(new Scope("openid"));
        scopes.add(new Scope(EMAIL));
        if (drive) scopes.add(new Scope(DRIVE));
        AuthorizationRequest request = AuthorizationRequest.builder()
                .setAccount(new Account(account, "com.google"))
                .setOptOutIncludingGrantedScopes(true)
                .setRequestedScopes(scopes).build();
        Identity.getAuthorizationClient(activity).authorize(request)
                .addOnFailureListener(e -> { if (id.equals(pending)) finish(null); })
                .addOnCanceledListener(() -> { if (id.equals(pending)) finish(null); })
                .addOnSuccessListener(result -> {
                    if (!id.equals(pending)) return;
                    try {
                        if (result.hasResolution()) {
                            consent.launch(new IntentSenderRequest.Builder(
                                    result.getPendingIntent()).build());
                        } else {
                            authorized(result);
                        }
                    } catch (RuntimeException e) {
                        finish(null);
                    }
                });
    }

    private void authorized(AuthorizationResult result) {
        List<String> granted = result.getGrantedScopes();
        boolean ok = granted.contains("openid") &&
                (granted.contains(EMAIL) || granted.contains("email")) &&
                granted.contains(DRIVE) == drive;
        for (String scope : granted) {
            if (!scope.equals("openid") && !scope.equals(EMAIL) &&
                    !scope.equals("email") && !scope.equals(DRIVE)) ok = false;
        }
        finish(ok ? result.getAccessToken() : null);
    }

    private void finish(String token) {
        if (pending == null) return;
        String id = pending;
        String hint = account;
        pending = null;
        account = null;
        complete(id, token, hint);
    }

    void close() {
        if (current.get() == this) current.clear();
        finish(null);
        if (signal != null) signal.cancel();
    }
}
