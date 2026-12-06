package com.nasko.app;

import android.content.Context;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;

import java.util.Locale;

/**
 * Voix du SYSTÈME Android (TextToSpeech), en français : voix de secours quand aucune voix enregistrée ou générée n'est disponible
 * (cours vidéo « Exam de C » sans clé ElevenLabs : le WebView Android n'a pas de speechSynthesis). Gratuite, hors ligne si le téléphone a la voix française.
 * Événements vers le JavaScript par le même canal que les appels HTTP : ENOS.native._cb(id, "end" | "error", "").
 */
final class SysTts {
    private final Context ctx;
    private final NativeHttp.Sink sink;
    private TextToSpeech tts;
    private volatile int state = 0;                 // 0 jamais lancé · 1 démarrage · 2 prêt · -1 indisponible (pas de moteur ou pas de voix française)

    SysTts(Context ctx, NativeHttp.Sink sink) {
        this.ctx = ctx.getApplicationContext();
        this.sink = sink;
    }

    /** lance le moteur (asynchrone) ; renvoie l'état courant */
    synchronized int state() {
        if (state == 0) {
            state = 1;
            try {
                tts = new TextToSpeech(ctx, new TextToSpeech.OnInitListener() {
                    @Override
                    public void onInit(int status) {
                        if (status != TextToSpeech.SUCCESS) { state = -1; return; }
                        int r = tts.setLanguage(Locale.FRANCE);
                        if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) r = tts.setLanguage(Locale.FRENCH);
                        if (r == TextToSpeech.LANG_MISSING_DATA || r == TextToSpeech.LANG_NOT_SUPPORTED) { state = -1; return; }
                        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                            @Override public void onStart(String id) { }
                            @Override public void onDone(String id) { fire(id, "end"); }
                            @Override public void onError(String id) { fire(id, "error"); }
                            @Override public void onStop(String id, boolean interrupted) { fire(id, "end"); }
                        });
                        state = 2;
                    }
                });
            } catch (Exception e) {
                state = -1;
            }
        }
        return state;
    }

    private void fire(String id, String evt) {
        try { sink.emit(Long.parseLong(id), evt, ""); } catch (NumberFormatException e) { /* identifiant étranger */ }
    }

    boolean speak(long id, String text, float rate) {
        if (state() != 2 || text == null) return false;
        tts.setSpeechRate(Math.max(0.5f, Math.min(2.5f, rate)));
        return tts.speak(text, TextToSpeech.QUEUE_FLUSH, new Bundle(), String.valueOf(id)) == TextToSpeech.SUCCESS;
    }

    void stop() {
        if (tts != null && state == 2) tts.stop();
    }

    synchronized void shutdown() {
        if (tts != null) { try { tts.shutdown(); } catch (Exception e) { /* déjà arrêté */ } }
        tts = null;
        state = 0;
    }
}
