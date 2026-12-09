"""Exercise only the Android pilot launcher. No CRM account or writes are used."""
import subprocess
import time
import xml.etree.ElementTree as ET

PACKAGE = "bd.winstone.sales.pilot"
ACTIVITY = PACKAGE + "/bd.winstone.sales.SalesActivity"

def adb(*args):
    return subprocess.check_output(["adb", *args], encoding="utf-8")

def wait_for_text(label):
    for _ in range(12):
        adb("shell", "uiautomator", "dump", "/sdcard/winstone-window.xml")
        tree = ET.fromstring(adb("exec-out", "cat", "/sdcard/winstone-window.xml"))
        if any(node.get("text") == label for node in tree.iter()):
            return
        time.sleep(0.5)
    raise AssertionError(f"Missing visible UI text: {label}")

adb("install", "-r", "android-pilot/app/build/outputs/apk/debug/app-debug.apk")
adb("shell", "am", "start", "-W", "-n", ACTIVITY)
wait_for_text("আজকের কাজ")
adb("shell", "am", "force-stop", PACKAGE)
adb("shell", "am", "start", "-W", "-n", ACTIVITY, "-a", "android.intent.action.SEND",
    "-t", "text/plain", "--es", "android.intent.extra.TEXT", "today")
wait_for_text("Winstone ওয়ার্কস্পেসে এই পেজ খুলবেন?")
adb("shell", "input", "keyevent", "4")
wait_for_text("Winstone Sales")
adb("shell", "am", "force-stop", PACKAGE)
adb("shell", "am", "start", "-W", "-n", ACTIVITY, "-a", "android.intent.action.SEND",
    "-t", "text/plain", "--es", "android.intent.extra.TEXT", "unsupported")
wait_for_text("কমান্ড বেছে নিন")
