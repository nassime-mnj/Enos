"""Luminosité des écrans (Windows) pour le tableau de bord, sans dépendance :

- écrans EXTERNES : DDC/CI (API « Monitor Configuration » de dxva2.dll, code VCP 0x10 = luminosité). L'option « DDC/CI » doit être
  activée dans le menu de l'écran (elle l'est par défaut sur la plupart des modèles) ;
- écran INTÉGRÉ d'un portable : WMI (root/wmi, WmiMonitorBrightness / WmiSetBrightness) via PowerShell.

Identifiants : "ddc:<n>" (ordre d'énumération Windows) et "wmi:<n>". Les lectures DDC sont lentes (~50 ms par écran) : la liste est mise
en cache quelques secondes ; une écriture met le cache à jour sans relire l'écran.
"""
import ctypes
import json
import logging
import subprocess
import sys
import threading
import time
from ctypes import wintypes

log = logging.getLogger("nasko.brightness")

VCP_BRIGHTNESS = 0x10
CACHE_TTL = 8.0
_lock = threading.Lock()
_cache = {"t": 0.0, "list": []}


class _PHYSICAL_MONITOR(ctypes.Structure):
    _fields_ = [("hPhysicalMonitor", wintypes.HANDLE), ("szPhysicalMonitorDescription", wintypes.WCHAR * 128)]


class _MONITORINFOEXW(ctypes.Structure):
    _fields_ = [("cbSize", wintypes.DWORD), ("rcMonitor", wintypes.RECT), ("rcWork", wintypes.RECT), ("dwFlags", wintypes.DWORD), ("szDevice", wintypes.WCHAR * 32)]


def _dxva():
    if sys.platform != "win32":
        return None, None
    try:
        return ctypes.WinDLL("dxva2"), ctypes.WinDLL("user32")
    except OSError:
        return None, None


def _physical_monitors():
    """[(handle, description, rect)] pour chaque écran physique. Les handles doivent être libérés par _release()."""
    dx, u32 = _dxva()
    if not dx:
        return []
    hmons = []
    PROC = ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HMONITOR, wintypes.HDC, ctypes.POINTER(wintypes.RECT), wintypes.LPARAM)
    u32.EnumDisplayMonitors(None, None, PROC(lambda h, dc, r, p: hmons.append(h) or True), 0)
    out = []
    for hm in hmons:
        info = _MONITORINFOEXW(); info.cbSize = ctypes.sizeof(info)
        u32.GetMonitorInfoW(hm, ctypes.byref(info))
        n = wintypes.DWORD()
        if not dx.GetNumberOfPhysicalMonitorsFromHMONITOR(hm, ctypes.byref(n)) or not n.value:
            continue
        arr = (_PHYSICAL_MONITOR * n.value)()
        if not dx.GetPhysicalMonitorsFromHMONITOR(hm, n.value, arr):
            continue
        r = info.rcMonitor
        for pm in arr:
            out.append((pm.hPhysicalMonitor, pm.szPhysicalMonitorDescription or "Écran", (r.left, r.top, r.right - r.left, r.bottom - r.top)))
    return out


def _release(mons):
    dx, _ = _dxva()
    if not dx:
        return
    for h, _d, _r in mons:
        try:
            dx.DestroyPhysicalMonitor(h)
        except Exception:                                            # noqa: BLE001
            pass


def _ddc_list():
    dx, _ = _dxva()
    mons = _physical_monitors()
    out = []
    try:
        for i, (h, desc, rect) in enumerate(mons):
            ctype, cur, mx = wintypes.DWORD(), wintypes.DWORD(), wintypes.DWORD()
            ok = dx.GetVCPFeatureAndVCPFeatureReply(h, VCP_BRIGHTNESS, ctypes.byref(ctype), ctypes.byref(cur), ctypes.byref(mx))
            name = desc if desc and desc != "Generic PnP Monitor" else "Écran %d" % (i + 1)
            item = {"id": "ddc:%d" % i, "name": name, "kind": "externe", "size": "%dx%d" % rect[2:], "x": rect[0], "ok": bool(ok and mx.value)}
            if item["ok"]:
                item.update(value=round(cur.value * 100 / mx.value), raw_max=mx.value)
            else:
                item.update(value=None, why="DDC/CI indisponible (à activer dans le menu de l'écran)")
            out.append(item)
    finally:
        _release(mons)
    return out


def _ps(cmd, timeout=8):
    r = subprocess.run(["powershell.exe", "-NoProfile", "-NonInteractive", "-Command", cmd], capture_output=True, text=True,
                       encoding="utf-8", errors="replace", timeout=timeout, creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    return r.returncode, r.stdout.strip()


def _wmi_list():
    if sys.platform != "win32":
        return []
    try:
        rc, out = _ps("Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightness -ErrorAction Stop | Select-Object CurrentBrightness,InstanceName | ConvertTo-Json -Compress")
    except (OSError, subprocess.TimeoutExpired):
        return []
    if rc or not out:
        return []                                                     # ordinateur de bureau : aucun écran intégré
    rows = json.loads(out)
    rows = rows if isinstance(rows, list) else [rows]
    return [{"id": "wmi:%d" % i, "name": "Écran intégré", "kind": "intégré", "ok": True, "value": int(r.get("CurrentBrightness") or 0)} for i, r in enumerate(rows)]


def screens(refresh=False):
    """Liste des écrans et de leur luminosité (0-100, None si non réglable)."""
    with _lock:
        if refresh or time.time() - _cache["t"] > CACHE_TTL:
            lst = []
            for fn in (_wmi_list, _ddc_list):
                try:
                    lst += fn()
                except Exception as e:                                # noqa: BLE001 — un écran récalcitrant ne doit pas masquer les autres
                    log.warning("luminosité (%s) : %s", fn.__name__, e)
            lst.sort(key=lambda s: (s["kind"] != "intégré", s.get("x", 0)))
            _cache.update(t=time.time(), list=lst)
        return [dict(s) for s in _cache["list"]]


def set_brightness(screen_id, value):
    """Règle un écran ("ddc:0", "wmi:0") ou tous ("all") à `value` %. Retourne la liste à jour."""
    value = max(0, min(100, int(round(value))))
    targets = [s for s in screens() if s["ok"] and (screen_id == "all" or s["id"] == screen_id)]
    if not targets:
        raise ValueError("écran introuvable ou non réglable : %s" % screen_id)
    errors = []
    ddc = [s for s in targets if s["id"].startswith("ddc:")]
    if ddc:
        dx, _ = _dxva()
        mons = _physical_monitors()
        try:
            for s in ddc:
                i = int(s["id"][4:])
                if i >= len(mons) or not dx.SetVCPFeature(mons[i][0], VCP_BRIGHTNESS, round(value * s.get("raw_max", 100) / 100)):
                    errors.append(s["name"])
        finally:
            _release(mons)
    if any(s["id"].startswith("wmi:") for s in targets):
        rc, _ = _ps("Get-CimInstance -Namespace root/wmi -ClassName WmiMonitorBrightnessMethods | Invoke-CimMethod -MethodName WmiSetBrightness -Arguments @{Timeout=0; Brightness=[byte]%d} | Out-Null" % value)
        if rc:
            errors.append("Écran intégré")
    with _lock:                                                       # pas de relecture DDC (lente) : on met le cache à jour directement
        for s in _cache["list"]:
            if s in targets or any(t["id"] == s["id"] for t in targets):
                if s["name"] not in errors:
                    s["value"] = value
    if errors and len(errors) == len(targets):
        raise RuntimeError("l'écran a refusé la commande : " + ", ".join(errors))
    return screens()


if __name__ == "__main__":                                            # diagnostic : py nasko_brightness.py
    print(json.dumps(screens(refresh=True), ensure_ascii=False, indent=2))
