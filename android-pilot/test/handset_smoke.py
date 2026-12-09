"""Exercise the Android app on an emulator. No CRM account is used and nothing is written."""
import subprocess
import time
import xml.etree.ElementTree as ET

PACKAGE = "space.trendflux.winflux"
ACTIVITY = PACKAGE + "/bd.winstone.sales.SalesActivity"

def adb(*args):
    return subprocess.check_output(["adb", *args], encoding="utf-8")

def screen():
    adb("shell", "uiautomator", "dump", "/sdcard/winflux-window.xml")
    return list(ET.fromstring(adb("exec-out", "cat", "/sdcard/winflux-window.xml")).iter())

def wait_for(found, what, seconds=20):
    deadline = time.time() + seconds
    while time.time() < deadline:
        try:
            if any(found(node) for node in screen()):
                return
        except (subprocess.CalledProcessError, ET.ParseError):
            pass
        time.sleep(1)
    raise AssertionError(f"Missing on screen: {what}")

def wait_for_text(label, seconds=20):
    wait_for(lambda n: label in (n.get("text") or "") or label in (n.get("content-desc") or ""),
             label, seconds)

def in_our_app():
    shown = adb("shell", "dumpsys", "activity", "activities")
    resumed = [line for line in shown.splitlines() if "ResumedActivity" in line]
    assert resumed and all(PACKAGE in line for line in resumed), f"Left the app: {resumed}"

adb("install", "-r", "android-pilot/app/build/outputs/apk/debug/app-debug.apk")
granted = adb("shell", "dumpsys", "package", PACKAGE)
for sensitive in ("READ_CALL_LOG", "READ_CONTACTS", "RECORD_AUDIO", "ACCESS_FINE_LOCATION", "READ_PHONE_STATE"):
    assert sensitive not in granted, f"Unexpected permission: {sensitive}"

# 1. The site shows inside the app, and a signed-out phone lands on the sign-in page.
adb("shell", "am", "start", "-W", "-n", ACTIVITY)
wait_for(lambda n: n.get("class") == "android.webkit.WebView" and n.get("package") == PACKAGE,
         "the in-app page view")
wait_for_text("Employee ID", 120)
in_our_app()

# 2. A shared command asks before opening a page; an unknown one offers the list.
adb("shell", "am", "force-stop", PACKAGE)
adb("shell", "am", "start", "-W", "-n", ACTIVITY, "-a", "android.intent.action.SEND",
    "-t", "text/plain", "--es", "android.intent.extra.TEXT", "today")
wait_for_text("WinFlux-এ এই পেজ খুলবেন?")
adb("shell", "input", "keyevent", "4")
adb("shell", "am", "force-stop", PACKAGE)
adb("shell", "am", "start", "-W", "-n", ACTIVITY, "-a", "android.intent.action.SEND",
    "-t", "text/plain", "--es", "android.intent.extra.TEXT", "unsupported")
wait_for_text("কমান্ড বেছে নিন")
in_our_app()
