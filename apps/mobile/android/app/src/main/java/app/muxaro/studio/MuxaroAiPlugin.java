package app.muxaro.studio;

import android.Manifest;
import android.app.ActivityManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.util.Base64;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.BufferedReader;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.ArrayList;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(
    name = "MuxaroAi",
    permissions = {
        @Permission(strings = { Manifest.permission.RECORD_AUDIO }, alias = "microphone")
    }
)
public class MuxaroAiPlugin extends Plugin {
    private static final String PREFS_NAME = "muxaro_ai_prefs";
    private static final String KEYSTORE_ALIAS = "muxaro_byok_aes_v1";
    private TextToSpeech tts;
    private volatile boolean ttsReady = false;
    private SpeechRecognizer speechRecognizer;
    private volatile boolean isListening = false;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final ExecutorService networkExecutor = Executors.newCachedThreadPool();
    private final ConcurrentHashMap<String, PluginCall> pendingSpeakCalls = new ConcurrentHashMap<>();
    private final ConcurrentHashMap<String, AtomicBoolean> activeStreams = new ConcurrentHashMap<>();
    private AudioFocusRequest focusRequest;

    @Override
    public void load() {
        super.load();
        try {
            tts = new TextToSpeech(getContext(), status -> {
                if (status == TextToSpeech.SUCCESS) {
                    int langStatus = tts.setLanguage(Locale.getDefault());
                    if (langStatus == TextToSpeech.LANG_MISSING_DATA || langStatus == TextToSpeech.LANG_NOT_SUPPORTED) {
                        langStatus = tts.setLanguage(Locale.US);
                    }
                    ttsReady = langStatus != TextToSpeech.LANG_MISSING_DATA
                            && langStatus != TextToSpeech.LANG_NOT_SUPPORTED;
                    if (Build.VERSION.SDK_INT >= 21) {
                        tts.setAudioAttributes(
                            new AudioAttributes.Builder()
                                .setUsage(AudioAttributes.USAGE_ASSISTANT)
                                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                                .build()
                        );
                    }
                    tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                        @Override
                        public void onStart(String utteranceId) {
                            JSObject ev = new JSObject();
                            ev.put("state", "start");
                            ev.put("utteranceId", utteranceId);
                            notifyListeners("ttsState", ev);
                        }

                        @Override
                        public void onDone(String utteranceId) {
                            abandonAudioFocus();
                            JSObject ev = new JSObject();
                            ev.put("state", "done");
                            ev.put("utteranceId", utteranceId);
                            notifyListeners("ttsState", ev);
                            PluginCall call = utteranceId != null ? pendingSpeakCalls.remove(utteranceId) : null;
                            if (call != null) {
                                JSObject res = new JSObject();
                                res.put("completed", true);
                                call.resolve(res);
                            }
                        }

                        @Override
                        public void onError(String utteranceId) {
                            abandonAudioFocus();
                            JSObject ev = new JSObject();
                            ev.put("state", "error");
                            ev.put("utteranceId", utteranceId);
                            notifyListeners("ttsState", ev);
                            PluginCall call = utteranceId != null ? pendingSpeakCalls.remove(utteranceId) : null;
                            if (call != null) {
                                JSObject res = new JSObject();
                                res.put("completed", false);
                                call.resolve(res);
                            }
                        }
                    });
                } else {
                    ttsReady = false;
                }
            });
        } catch (Throwable ignored) {
            ttsReady = false;
        }
    }

    @Override
    protected void handleOnDestroy() {
        destroyRecognizerOnUi();
        resolveAllPendingSpeakCalls(false);
        abandonAudioFocus();
        if (tts != null) {
            try {
                tts.stop();
                tts.shutdown();
            } catch (Throwable ignored) {}
            tts = null;
        }
        networkExecutor.shutdownNow();
        super.handleOnDestroy();
    }

    private void resolveAllPendingSpeakCalls(boolean completed) {
        for (Map.Entry<String, PluginCall> entry : pendingSpeakCalls.entrySet()) {
            PluginCall c = pendingSpeakCalls.remove(entry.getKey());
            if (c != null) {
                JSObject res = new JSObject();
                res.put("completed", completed);
                res.put("stopped", true);
                c.resolve(res);
            }
        }
    }

    private void requestAudioFocus() {
        try {
            AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            if (Build.VERSION.SDK_INT >= 26) {
                AudioAttributes attrs = new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_ASSISTANT)
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                    .build();
                focusRequest = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK)
                    .setAudioAttributes(attrs)
                    .setAcceptsDelayedFocusGain(false)
                    .build();
                am.requestAudioFocus(focusRequest);
            } else {
                am.requestAudioFocus(null, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN_TRANSIENT_MAY_DUCK);
            }
        } catch (Throwable ignored) {}
    }

    private void abandonAudioFocus() {
        try {
            AudioManager am = (AudioManager) getContext().getSystemService(Context.AUDIO_SERVICE);
            if (am == null) return;
            if (Build.VERSION.SDK_INT >= 26 && focusRequest != null) {
                am.abandonAudioFocusRequest(focusRequest);
                focusRequest = null;
            }
        } catch (Throwable ignored) {}
    }

    private void destroyRecognizerOnUi() {
        mainHandler.post(() -> {
            isListening = false;
            if (speechRecognizer != null) {
                try {
                    speechRecognizer.cancel();
                    speechRecognizer.destroy();
                } catch (Throwable ignored) {}
                speechRecognizer = null;
            }
        });
    }

    private SecretKey getOrCreateKeystoreAesKey() throws Exception {
        KeyStore ks = KeyStore.getInstance("AndroidKeyStore");
        ks.load(null);
        if (ks.containsAlias(KEYSTORE_ALIAS)) {
            return ((KeyStore.SecretKeyEntry) ks.getEntry(KEYSTORE_ALIAS, null)).getSecretKey();
        }
        KeyGenerator kg = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        kg.init(
            new KeyGenParameterSpec.Builder(
                KEYSTORE_ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
            )
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256)
                .build()
        );
        return kg.generateKey();
    }

    private String readDecryptedByokKey(SharedPreferences prefs) {
        try {
            String encB64 = prefs.getString("byok_key_enc", "");
            String ivB64 = prefs.getString("byok_key_iv", "");
            if (encB64 != null && !encB64.isEmpty() && ivB64 != null && !ivB64.isEmpty()) {
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                GCMParameterSpec spec = new GCMParameterSpec(128, Base64.decode(ivB64, Base64.NO_WRAP));
                cipher.init(Cipher.DECRYPT_MODE, getOrCreateKeystoreAesKey(), spec);
                byte[] plain = cipher.doFinal(Base64.decode(encB64, Base64.NO_WRAP));
                return new String(plain, StandardCharsets.UTF_8);
            }
            // Migrate legacy plaintext key if present
            String legacy = prefs.getString("byok_key", "");
            if (legacy != null && !legacy.trim().isEmpty()) {
                writeEncryptedByokKey(prefs, prefs.getString("byok_provider", "gemini"), legacy.trim());
                return legacy.trim();
            }
        } catch (Throwable ignored) {}
        return "";
    }

    private void writeEncryptedByokKey(SharedPreferences prefs, String provider, String cleanKey) {
        SharedPreferences.Editor ed = prefs.edit();
        ed.remove("byok_key");
        if (cleanKey == null || cleanKey.trim().isEmpty()) {
            ed.remove("byok_key_enc");
            ed.remove("byok_key_iv");
        } else {
            ed.putString("byok_provider", provider);
            try {
                Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
                cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKeystoreAesKey());
                byte[] iv = cipher.getIV();
                byte[] enc = cipher.doFinal(cleanKey.trim().getBytes(StandardCharsets.UTF_8));
                ed.putString("byok_key_enc", Base64.encodeToString(enc, Base64.NO_WRAP));
                ed.putString("byok_key_iv", Base64.encodeToString(iv, Base64.NO_WRAP));
            } catch (Throwable ex) {
                ed.putString("byok_key", cleanKey.trim());
            }
        }
        ed.apply();
    }

    private boolean isPrivateOrLoopbackHost(String host) {
        if (host == null) return false;
        String h = host.trim().toLowerCase(Locale.US);
        if ("localhost".equals(h) || "127.0.0.1".equals(h) || "::1".equals(h) || h.endsWith(".local")) {
            return true;
        }
        try {
            InetAddress addr = InetAddress.getByName(h);
            return addr.isLoopbackAddress() || addr.isSiteLocalAddress() || addr.isLinkLocalAddress();
        } catch (Throwable ignored) {
            return false;
        }
    }

    private void assertPermittedLocalOrHttpsUrl(String rawUrl) throws Exception {
        URI uri = URI.create(rawUrl);
        String scheme = uri.getScheme() != null ? uri.getScheme().toLowerCase(Locale.US) : "";
        String host = uri.getHost();
        if (host == null || host.trim().isEmpty()) {
            throw new IllegalArgumentException("Invalid endpoint URL.");
        }
        if ("https".equals(scheme)) {
            return;
        }
        if ("http".equals(scheme) && isPrivateOrLoopbackHost(host)) {
            return;
        }
        throw new SecurityException("Cleartext HTTP is permitted only for local/LAN PC addresses (192.168.x.x / 10.x.x.x / localhost).");
    }

    @PluginMethod
    public void getCapabilities(PluginCall call) {
        JSObject ret = new JSObject();
        Context ctx = getContext();
        ret.put("ttsReady", ttsReady);
        ret.put("slmReady", false);
        ret.put("recommendedMaxParams", "1.5B");

        boolean speechAvail = false;
        boolean onDeviceAvail = false;
        try {
            speechAvail = SpeechRecognizer.isRecognitionAvailable(ctx);
            if (Build.VERSION.SDK_INT >= 31) {
                onDeviceAvail = SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx);
            }
        } catch (Throwable ignored) {}
        ret.put("speechRecognizerAvailable", speechAvail);
        ret.put("onDeviceSttAvailable", onDeviceAvail);
        ret.put(
            "micPermissionGranted",
            ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        );

        SharedPreferences prefs = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String key = readDecryptedByokKey(prefs);
        String provider = prefs.getString("byok_provider", "gemini");
        ret.put("byokConfigured", key != null && !key.isEmpty());
        ret.put("byokProvider", provider);

        try {
            ActivityManager am = (ActivityManager) ctx.getSystemService(Context.ACTIVITY_SERVICE);
            if (am != null) {
                ActivityManager.MemoryInfo mi = new ActivityManager.MemoryInfo();
                am.getMemoryInfo(mi);
                ret.put("totalRamMb", Math.round(mi.totalMem / (1024f * 1024f)));
            }
        } catch (Throwable ignored) {}

        call.resolve(ret);
    }

    @PluginMethod
    public void getByokKey(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String key = readDecryptedByokKey(prefs);
        String provider = prefs.getString("byok_provider", "gemini");
        JSObject ret = new JSObject();
        ret.put("configured", key != null && !key.isEmpty());
        ret.put("provider", provider);
        ret.put("apiKey", key != null ? key : "");
        call.resolve(ret);
    }

    @PluginMethod
    public void localHttpRequest(PluginCall call) {
        String rawUrl = call.getString("url", "");
        String method = call.getString("method", "GET");
        String bodyStr = call.getString("body", null);
        JSObject headersObj = call.getObject("headers", new JSObject());
        int timeoutMs = call.getInt("timeoutMs", 4500);

        networkExecutor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                assertPermittedLocalOrHttpsUrl(rawUrl);
                URL url = new URL(rawUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod(method != null ? method.toUpperCase(Locale.US) : "GET");
                conn.setConnectTimeout(Math.max(800, timeoutMs));
                conn.setReadTimeout(Math.max(1500, timeoutMs));
                if (headersObj != null) {
                    Iterator<String> keys = headersObj.keys();
                    while (keys.hasNext()) {
                        String k = keys.next();
                        String v = headersObj.optString(k, "");
                        if (!v.isEmpty()) conn.setRequestProperty(k, v);
                    }
                }
                if (bodyStr != null && ("POST".equalsIgnoreCase(method) || "PUT".equalsIgnoreCase(method))) {
                    conn.setDoOutput(true);
                    byte[] payload = bodyStr.getBytes(StandardCharsets.UTF_8);
                    try (OutputStream os = conn.getOutputStream()) {
                        os.write(payload);
                    }
                }
                int code = conn.getResponseCode();
                InputStream is = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
                StringBuilder sb = new StringBuilder();
                if (is != null) {
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                        String line;
                        while ((line = br.readLine()) != null) {
                            sb.append(line).append('\n');
                            if (sb.length() > 512 * 1024) break;
                        }
                    }
                }
                JSObject ret = new JSObject();
                ret.put("status", code);
                ret.put("ok", code >= 200 && code < 300);
                ret.put("body", sb.toString());
                call.resolve(ret);
            } catch (Throwable ex) {
                call.reject(ex.getMessage() != null ? ex.getMessage() : "Local network request failed.");
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void streamLocalHttpChat(PluginCall call) {
        String rawUrl = call.getString("url", "");
        String bodyStr = call.getString("body", "{}");
        JSObject headersObj = call.getObject("headers", new JSObject());
        String streamId = call.getString("streamId", UUID.randomUUID().toString());
        int timeoutMs = call.getInt("timeoutMs", 45000);

        AtomicBoolean cancelled = new AtomicBoolean(false);
        activeStreams.put(streamId, cancelled);

        JSObject started = new JSObject();
        started.put("streamId", streamId);
        call.resolve(started);

        networkExecutor.execute(() -> {
            HttpURLConnection conn = null;
            try {
                assertPermittedLocalOrHttpsUrl(rawUrl);
                URL url = new URL(rawUrl);
                conn = (HttpURLConnection) url.openConnection();
                conn.setRequestMethod("POST");
                conn.setConnectTimeout(5000);
                conn.setReadTimeout(Math.max(5000, timeoutMs));
                conn.setRequestProperty("Content-Type", "application/json");
                conn.setRequestProperty("Accept", "text/event-stream, application/json");
                if (headersObj != null) {
                    Iterator<String> keys = headersObj.keys();
                    while (keys.hasNext()) {
                        String k = keys.next();
                        String v = headersObj.optString(k, "");
                        if (!v.isEmpty()) conn.setRequestProperty(k, v);
                    }
                }
                conn.setDoOutput(true);
                byte[] payload = (bodyStr != null ? bodyStr : "{}").getBytes(StandardCharsets.UTF_8);
                try (OutputStream os = conn.getOutputStream()) {
                    os.write(payload);
                }
                int code = conn.getResponseCode();
                InputStream is = code >= 400 ? conn.getErrorStream() : conn.getInputStream();
                if (code >= 400) {
                    String errBody = "";
                    if (is != null) {
                        try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                            errBody = br.readLine();
                        }
                    }
                    JSObject ev = new JSObject();
                    ev.put("streamId", streamId);
                    ev.put("status", code);
                    ev.put("done", true);
                    ev.put("error", errBody != null && !errBody.isEmpty() ? errBody : ("HTTP " + code));
                    notifyListeners("localAiStreamChunk", ev);
                    return;
                }
                if (is != null) {
                    try (BufferedReader br = new BufferedReader(new InputStreamReader(is, StandardCharsets.UTF_8))) {
                        String line;
                        while (!cancelled.get() && (line = br.readLine()) != null) {
                            JSObject ev = new JSObject();
                            ev.put("streamId", streamId);
                            ev.put("line", line);
                            ev.put("done", false);
                            notifyListeners("localAiStreamChunk", ev);
                        }
                    }
                }
                JSObject doneEv = new JSObject();
                doneEv.put("streamId", streamId);
                doneEv.put("status", code);
                doneEv.put("done", true);
                notifyListeners("localAiStreamChunk", doneEv);
            } catch (Throwable ex) {
                JSObject errEv = new JSObject();
                errEv.put("streamId", streamId);
                errEv.put("done", true);
                errEv.put("error", ex.getMessage() != null ? ex.getMessage() : "LAN stream interrupted.");
                notifyListeners("localAiStreamChunk", errEv);
            } finally {
                activeStreams.remove(streamId);
                if (conn != null) conn.disconnect();
            }
        });
    }

    @PluginMethod
    public void cancelLocalHttpStream(PluginCall call) {
        String streamId = call.getString("streamId", "");
        AtomicBoolean flag = activeStreams.remove(streamId);
        if (flag != null) flag.set(true);
        call.resolve();
    }

    @PluginMethod
    public void startNativeListening(PluginCall call) {
        if (getPermissionState("microphone") != PermissionState.GRANTED) {
            requestPermissionForAlias("microphone", call, "micPermissionCallback");
            return;
        }
        launchRecognizer(call);
    }

    @PermissionCallback
    private void micPermissionCallback(PluginCall call) {
        if (getPermissionState("microphone") == PermissionState.GRANTED) {
            launchRecognizer(call);
        } else {
            call.reject("Microphone access was denied. Enable Microphone permission in Android App Settings.");
        }
    }

    private void launchRecognizer(PluginCall call) {
        String languageTag = call.getString("language", Locale.getDefault().toLanguageTag());
        boolean preferOffline = call.getBoolean("preferOffline", true);

        mainHandler.post(() -> {
            try {
                if (speechRecognizer != null) {
                    speechRecognizer.cancel();
                    speechRecognizer.destroy();
                    speechRecognizer = null;
                }

                Context ctx = getContext();
                boolean usedOnDeviceApi = false;
                if (Build.VERSION.SDK_INT >= 31 && SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx)) {
                    speechRecognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx);
                    usedOnDeviceApi = true;
                } else if (SpeechRecognizer.isRecognitionAvailable(ctx)) {
                    speechRecognizer = SpeechRecognizer.createSpeechRecognizer(ctx);
                } else {
                    call.reject("No speech recognition engine available on this Android device.");
                    return;
                }

                speechRecognizer.setRecognitionListener(new RecognitionListener() {
                    @Override public void onReadyForSpeech(Bundle params) {
                        JSObject ev = new JSObject();
                        ev.put("state", "listening");
                        notifyListeners("voiceState", ev);
                    }
                    @Override public void onBeginningOfSpeech() {}
                    @Override public void onRmsChanged(float rmsdB) {
                        float norm = Math.max(0f, Math.min(1f, (rmsdB + 2f) / 12f));
                        JSObject ev = new JSObject();
                        ev.put("level", norm);
                        notifyListeners("voiceLevel", ev);
                    }
                    @Override public void onBufferReceived(byte[] buffer) {}
                    @Override public void onEndOfSpeech() {
                        JSObject ev = new JSObject();
                        ev.put("state", "transcribing");
                        notifyListeners("voiceState", ev);
                    }
                    @Override public void onError(int error) {
                        isListening = false;
                        JSObject ev = new JSObject();
                        ev.put("code", error);
                        ev.put("message", mapRecognizerError(error));
                        notifyListeners("voiceError", ev);
                    }
                    @Override public void onResults(Bundle results) {
                        isListening = false;
                        ArrayList<String> matches = results != null ? results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                        String text = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
                        JSObject ev = new JSObject();
                        ev.put("text", text != null ? text : "");
                        notifyListeners("voiceFinal", ev);
                    }
                    @Override public void onPartialResults(Bundle partialResults) {
                        ArrayList<String> matches = partialResults != null ? partialResults.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION) : null;
                        String text = (matches != null && !matches.isEmpty()) ? matches.get(0) : "";
                        if (text != null && !text.isEmpty()) {
                            JSObject ev = new JSObject();
                            ev.put("text", text);
                            notifyListeners("voicePartial", ev);
                        }
                    }
                    @Override public void onEvent(int eventType, Bundle params) {}
                });

                Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
                intent.putExtra(RecognizerIntent.EXTRA_LANGUAGE, languageTag);
                intent.putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true);
                intent.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
                if (preferOffline) {
                    intent.putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
                }

                isListening = true;
                speechRecognizer.startListening(intent);

                JSObject res = new JSObject();
                res.put("started", true);
                res.put("onDevice", usedOnDeviceApi);
                call.resolve(res);
            } catch (Throwable ex) {
                isListening = false;
                call.reject(ex.getMessage() != null ? ex.getMessage() : "Unable to start Android speech recognition.");
            }
        });
    }

    @PluginMethod
    public void stopNativeListening(PluginCall call) {
        mainHandler.post(() -> {
            isListening = false;
            if (speechRecognizer != null) {
                try {
                    speechRecognizer.stopListening();
                } catch (Throwable ignored) {}
            }
            call.resolve();
        });
    }

    private String mapRecognizerError(int error) {
        switch (error) {
            case SpeechRecognizer.ERROR_AUDIO:
                return "Audio recording failed on microphone.";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS:
                return "Microphone permission is required for Voice mode.";
            case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED:
            case SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE:
                return "Offline speech language pack is not installed in Android System Settings.";
            case SpeechRecognizer.ERROR_NO_MATCH:
            case SpeechRecognizer.ERROR_SPEECH_TIMEOUT:
                return "No speech detected — tap the mic and speak clearly.";
            case SpeechRecognizer.ERROR_NETWORK:
            case SpeechRecognizer.ERROR_NETWORK_TIMEOUT:
                return "Speech recognition needs network or Google On-Device Speech pack in Android Settings.";
            default:
                return "Speech recognition paused (" + error + ").";
        }
    }

    @PluginMethod
    public void speakText(PluginCall call) {
        String text = call.getString("text", "");
        Float rate = call.getFloat("rate", 1.04f);
        boolean append = Boolean.TRUE.equals(call.getBoolean("append", false));
        if (text == null || text.trim().isEmpty()) {
            call.reject("Text is required");
            return;
        }
        if (tts == null || !ttsReady) {
            call.reject("Android TTS engine is not ready yet.");
            return;
        }
        requestAudioFocus();
        tts.setSpeechRate(rate != null ? rate : 1.04f);
        String clean = text.length() > 3800 ? text.substring(0, 3800) : text;
        int queueMode = append ? TextToSpeech.QUEUE_ADD : TextToSpeech.QUEUE_FLUSH;
        if (!append) {
            resolveAllPendingSpeakCalls(false);
        }
        String uttId = "muxaro_" + System.currentTimeMillis() + "_" + UUID.randomUUID().toString().substring(0, 6);
        pendingSpeakCalls.put(uttId, call);
        int status = tts.speak(clean, queueMode, null, uttId);
        if (status == TextToSpeech.ERROR) {
            pendingSpeakCalls.remove(uttId);
            abandonAudioFocus();
            call.reject("Failed to enqueue Android TTS speech.");
        }
    }

    @PluginMethod
    public void stopSpeaking(PluginCall call) {
        if (tts != null) {
            tts.stop();
        }
        abandonAudioFocus();
        resolveAllPendingSpeakCalls(false);
        JSObject ev = new JSObject();
        ev.put("state", "stopped");
        notifyListeners("ttsState", ev);
        call.resolve();
    }

    @PluginMethod
    public void saveByokKey(PluginCall call) {
        String provider = call.getString("provider", "gemini");
        String apiKey = call.getString("apiKey", "");
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        writeEncryptedByokKey(prefs, provider != null ? provider : "gemini", apiKey != null ? apiKey : "");
        call.resolve();
    }

    @PluginMethod
    public void clearByokKey(PluginCall call) {
        SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        writeEncryptedByokKey(prefs, "gemini", "");
        call.resolve();
    }
}
