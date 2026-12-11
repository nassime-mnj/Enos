package com.nasko.app;

import android.app.Activity;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.StatFs;
import android.provider.Settings;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;

/**
 * Bouton « INSTALLER LA DERNIÈRE APK » (Réglages › Mise à jour) : sans passer par GitHub à la main.
 * Lit la pré-version publiée par la CI (mobile-test pour « Eto TEST », mobile-latest pour l'application signée), compare avec le commit
 * de cette APK (assets/build_info.txt), télécharge l'APK (reprise possible), vérifie son SHA-256 puis l'installe avec PackageInstaller.
 * Android refuse toute APK qui n'a pas la MÊME signature que l'application installée : rien d'autre ne peut passer par ici.
 */
final class ApkUpdate {
    static final String BASE = "https://github.com/" + WebUpdater.REPO + "/releases/download/";

    private final Activity act;
    private final SharedPreferences prefs;
    private final Updater updater;
    private final NativeHttp.Sink sink;
    private final String buildSha;
    private volatile boolean busy = false, cancel = false;

    ApkUpdate(Activity act, SharedPreferences prefs, Updater updater, NativeHttp.Sink sink) {
        this.act = act;
        this.prefs = prefs;
        this.updater = updater;
        this.sink = sink;
        String sha = "";
        try (InputStream in = act.getAssets().open("build_info.txt")) {
            String[] l = new String(readAll(in), "UTF-8").trim().split("\\s+");
            if (l.length >= 2 && l[1].matches("[0-9a-f]{40}")) sha = l[1];
        } catch (Exception ignored) { }
        buildSha = sha;
    }

    boolean test() { return act.getPackageName().endsWith(".test"); }
    String tag() { return test() ? "mobile-test" : "mobile-latest"; }
    String apkUrl() { return BASE + tag() + "/" + (test() ? "ENOS-test.apk" : "ENOS-release.apk"); }

    private void emit(long id, String evt, JSONObject j) { sink.emit(id, evt, j.toString()); }

    private static JSONObject state(String st, String msg) {
        JSONObject j = new JSONObject();
        try { j.put("state", st); j.put("msg", msg); } catch (Exception ignored) { }
        return j;
    }

    /** {state: new | same | error, msg, name, code, size, commit, local:{name, code, commit}, url, test} */
    void check(final long id) {
        new Thread(() -> {
            JSONObject r;
            try {
                r = compare(remote());
            } catch (Exception e) {
                r = state("error", "APK introuvable sur GitHub (" + e.getMessage() + "). Si la CI est en train de la construire, réessaie dans quelques minutes.");
            }
            emit(id, "apk", r);
        }).start();
    }

    private JSONObject remote() throws Exception {
        HttpURLConnection c = open(BASE + tag() + "/version.json");
        int code = c.getResponseCode();
        if (code != 200) throw new Exception("HTTP " + code);
        try (InputStream in = c.getInputStream()) {
            return new JSONObject(new String(readAll(in), "UTF-8"));
        }
    }

    private JSONObject compare(JSONObject v) throws Exception {
        long rc = v.optLong("versionCode", 0), lc = updater.installedCode();
        String commit = v.optString("commit", "");
        boolean newer = commit.matches("[0-9a-f]{40}") && !buildSha.isEmpty() ? (!commit.equals(buildSha) && rc >= lc) : rc > lc;
        JSONObject r = state(newer ? "new" : "same", "");
        r.put("name", v.optString("versionName", "?"));
        r.put("code", rc);
        r.put("size", v.optLong("size", 0));
        r.put("commit", commit);
        r.put("built", v.optString("built", ""));
        r.put("sha256", v.optString("sha256", ""));
        JSONObject loc = new JSONObject();
        loc.put("name", updater.installedName());
        loc.put("code", lc);
        loc.put("commit", buildSha);
        r.put("local", loc);
        r.put("url", apkUrl());
        r.put("test", test());
        return r;
    }

    void cancel() { cancel = true; }

    /** Événements : prog {phase: dl | check | install, got, total} puis done {state: installing | perm | cancelled | error, msg}. */
    void install(final long id) {
        if (busy) { emit(id, "done", state("error", "Un téléchargement est déjà en cours.")); return; }
        if (!act.getPackageManager().canRequestPackageInstalls()) {
            act.runOnUiThread(() -> {
                try { act.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + act.getPackageName()))); } catch (Exception ignored) { }
            });
            emit(id, "done", state("perm", "Autorise Eto à installer des applications (une seule fois), reviens, puis retouche le bouton."));
            return;
        }
        busy = true;
        cancel = false;
        new Thread(() -> {
            File f = new File(act.getCacheDir(), "enos-update.apk");
            try {
                JSONObject v = remote();
                String sha = v.optString("sha256", "").toLowerCase();
                long size = v.optLong("size", 0);
                if (!sha.matches("[0-9a-f]{64}")) throw new Exception("empreinte absente de version.json");
                // reprise : le morceau déjà téléchargé ne sert que pour CETTE APK (même empreinte)
                if (!sha.equals(prefs.getString("apk_dl_sha", ""))) f.delete();
                prefs.edit().putString("apk_dl_sha", sha).apply();
                long have = f.isFile() ? f.length() : 0;
                if (size > 0 && have > size) { f.delete(); have = 0; }
                long free = new StatFs(act.getCacheDir().getPath()).getAvailableBytes();
                if (size > 0 && free < (size - have) + 60L * 1048576) {
                    throw new Exception("pas assez de place : il faut " + ((size - have) / 1048576 + 60) + " Mo libres, il en reste " + free / 1048576);
                }
                String got = download(id, f, have, size);
                if (got == null) { emit(id, "done", state("cancelled", "Téléchargement mis en pause : retouche le bouton pour reprendre.")); return; }
                if (!sha.equalsIgnoreCase(got)) {
                    f.delete();
                    prefs.edit().remove("apk_dl_sha").apply();
                    throw new Exception("empreinte incorrecte (une nouvelle APK vient peut-être d'être publiée) : réessaie");
                }
                JSONObject p = new JSONObject();
                p.put("phase", "install");
                emit(id, "prog", p);
                updater.install(f);
                f.delete();
                prefs.edit().remove("apk_dl_sha").apply();
                emit(id, "done", state("installing", "Android va te demander de confirmer la mise à jour. Eto redémarre ensuite."));
            } catch (Exception e) {
                emit(id, "done", state("error", "Installation impossible : " + e.getMessage()));
            } finally {
                busy = false;
            }
        }).start();
    }

    /** Télécharge (en reprenant à `have` octets si possible) et renvoie le SHA-256 du fichier complet ; null si annulé. */
    private String download(long id, File f, long have, long size) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        if (size > 0 && have == size) return hashFile(md, f);                   // déjà complet (essai précédent interrompu à l'installation)
        HttpURLConnection c = open(apkUrl());
        if (have > 0) c.setRequestProperty("Range", "bytes=" + have + "-");
        int code = c.getResponseCode();
        boolean append = have > 0 && code == 206;
        if (code != 200 && code != 206) throw new Exception("HTTP " + code);
        if (append) {
            feed(md, f);                                                         // empreinte de la partie déjà téléchargée
        } else {
            have = 0;
        }
        long total = size > 0 ? size : have + Math.max(0, c.getContentLengthLong());
        long got = have, last = 0;
        try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(f, append)) {
            byte[] b = new byte[1 << 16];
            int n;
            while ((n = in.read(b)) > 0) {
                if (cancel) return null;
                out.write(b, 0, n);
                md.update(b, 0, n);
                got += n;
                long now = System.currentTimeMillis();
                if (now - last > 400) {
                    last = now;
                    JSONObject p = new JSONObject();
                    p.put("phase", "dl");
                    p.put("got", got);
                    p.put("total", total);
                    emit(id, "prog", p);
                }
            }
        }
        if (size > 0 && got != size) throw new Exception("téléchargement incomplet (" + got / 1048576 + " / " + size / 1048576 + " Mo) : retouche le bouton pour reprendre");
        return hex(md);
    }

    private static void feed(MessageDigest md, File f) throws Exception {
        try (InputStream in = new FileInputStream(f)) {
            byte[] b = new byte[1 << 16];
            int n;
            while ((n = in.read(b)) > 0) md.update(b, 0, n);
        }
    }

    private static String hashFile(MessageDigest md, File f) throws Exception {
        feed(md, f);
        return hex(md);
    }

    private static String hex(MessageDigest md) {
        StringBuilder sb = new StringBuilder();
        for (byte x : md.digest()) sb.append(String.format("%02x", x & 0xff));
        return sb.toString();
    }

    /** GitHub répond par une redirection vers son stockage (https -> https : suivie automatiquement). Certificats du système uniquement. */
    private static HttpURLConnection open(String url) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
        c.setInstanceFollowRedirects(true);
        c.setConnectTimeout(15000);
        c.setReadTimeout(30000);
        c.setRequestProperty("User-Agent", "Eto-Android");
        c.setRequestProperty("Cache-Control", "no-cache");
        return c;
    }

    private static byte[] readAll(InputStream in) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        int n;
        while ((n = in.read(b)) > 0) bo.write(b, 0, n);
        return bo.toByteArray();
    }
}
