package com.synowski.bintoro;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioPlaybackCaptureConfiguration;
import android.media.AudioRecord;
import android.media.projection.MediaProjection;
import android.media.projection.MediaProjectionManager;
import android.os.Build;
import android.os.Process;
import android.util.Base64;

import androidx.activity.result.ActivityResult;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "BintoroAudioCapture")
public class BintoroAudioCapturePlugin extends Plugin {

    private static final int SAMPLE_RATE = 48000;
    private static final int CHUNK_FRAMES = 960; // 20 ms stereo PCM16

    private MediaProjectionManager projectionManager;
    private MediaProjection mediaProjection;
    private AudioRecord audioRecord;
    private Thread captureThread;
    private final AtomicBoolean running = new AtomicBoolean(false);
    private PluginCall pendingStartCall;

    @Override
    public void load() {
        Context ctx = getContext();
        projectionManager = (MediaProjectionManager) ctx.getSystemService(Context.MEDIA_PROJECTION_SERVICE);
    }

    @PluginMethod
    public void startSystemLoopback(PluginCall call) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("AudioPlaybackCapture membutuhkan Android 10 (API 29) atau lebih baru.");
            return;
        }
        if (running.get()) {
            JSObject res = new JSObject();
            res.put("status", "already_running");
            call.resolve(res);
            return;
        }
        if (projectionManager == null) {
            call.reject("MediaProjectionManager tidak tersedia.");
            return;
        }
        pendingStartCall = call;
        Intent captureIntent = projectionManager.createScreenCaptureIntent();
        startActivityForResult(call, captureIntent, "onProjectionResult");
    }

    @ActivityCallback
    private void onProjectionResult(PluginCall call, ActivityResult result) {
        PluginCall targetCall = (call != null) ? call : pendingStartCall;
        pendingStartCall = null;

        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            if (targetCall != null) {
                targetCall.reject("Izin MediaProjection dibatalkan.");
            }
            emitError("permission_denied");
            return;
        }

        try {
            mediaProjection = projectionManager.getMediaProjection(result.getResultCode(), result.getData());
            startCaptureLoop();
            if (targetCall != null) {
                JSObject res = new JSObject();
                res.put("status", "started");
                targetCall.resolve(res);
            }
        } catch (Exception e) {
            stopCaptureInternal("start_failed");
            if (targetCall != null) {
                targetCall.reject("Gagal memulai loopback: " + e.getMessage());
            }
            emitError(e.getMessage());
        }
    }

    private void startCaptureLoop() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q || mediaProjection == null) return;

        AudioPlaybackCaptureConfiguration config =
                new AudioPlaybackCaptureConfiguration.Builder(mediaProjection)
                        .addMatchingUsage(AudioAttributes.USAGE_MEDIA)
                        .addMatchingUsage(AudioAttributes.USAGE_GAME)
                        .excludeUid(Process.myUid()) // Anti-loopback: abaikan audio APK sendiri
                        .build();

        AudioFormat format = new AudioFormat.Builder()
                .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                .setSampleRate(SAMPLE_RATE)
                .setChannelMask(AudioFormat.CHANNEL_IN_STEREO)
                .build();

        int minBuf = AudioRecord.getMinBufferSize(
                SAMPLE_RATE,
                AudioFormat.CHANNEL_IN_STEREO,
                AudioFormat.ENCODING_PCM_16BIT
        );
        int bufSize = Math.max(minBuf, CHUNK_FRAMES * 4 * 2);

        audioRecord = new AudioRecord.Builder()
                .setAudioFormat(format)
                .setBufferSizeInBytes(bufSize)
                .setAudioPlaybackCaptureConfig(config)
                .build();

        audioRecord.startRecording();
        running.set(true);

        JSObject started = new JSObject();
        started.put("sampleRate", SAMPLE_RATE);
        notifyListeners("captureStarted", started);

        captureThread = new Thread(() -> {
            byte[] pcmBytes = new byte[CHUNK_FRAMES * 4];
            ByteBuffer bb = ByteBuffer.wrap(pcmBytes).order(ByteOrder.LITTLE_ENDIAN);

            while (running.get() && audioRecord != null) {
                int read = audioRecord.read(pcmBytes, 0, pcmBytes.length);
                if (read > 0) {
                    String b64 = Base64.encodeToString(pcmBytes, 0, read, Base64.NO_WRAP);
                    JSObject payload = new JSObject();
                    payload.put("pcmBase64", b64);
                    payload.put("sampleRate", SAMPLE_RATE);
                    notifyListeners("pcmChunk", payload);
                } else if (read < 0) {
                    emitError("audio_record_read_" + read);
                    break;
                }
            }
        }, "BintoroLoopbackCapture");
        captureThread.setDaemon(true);
        captureThread.start();
    }

    @PluginMethod
    public void stopSystemLoopback(PluginCall call) {
        stopCaptureInternal("stopped_by_user");
        if (call != null) {
            JSObject res = new JSObject();
            res.put("status", "stopped");
            call.resolve(res);
        }
    }

    private void stopCaptureInternal(String reason) {
        running.set(false);
        if (captureThread != null) {
            try {
                captureThread.join(300);
            } catch (InterruptedException ignored) {}
            captureThread = null;
        }
        if (audioRecord != null) {
            try {
                audioRecord.stop();
                audioRecord.release();
            } catch (Exception ignored) {}
            audioRecord = null;
        }
        if (mediaProjection != null) {
            try {
                mediaProjection.stop();
            } catch (Exception ignored) {}
            mediaProjection = null;
        }
        JSObject payload = new JSObject();
        payload.put("reason", reason);
        notifyListeners("captureStopped", payload);
    }

    private void emitError(String reason) {
        JSObject payload = new JSObject();
        payload.put("reason", reason != null ? reason : "unknown");
        notifyListeners("captureError", payload);
    }

    @Override
    protected void handleOnDestroy() {
        stopCaptureInternal("activity_destroyed");
        super.handleOnDestroy();
    }
}
