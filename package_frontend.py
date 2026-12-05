"""Package the compiled original UI for the native Android WebView."""
from pathlib import Path
import zipfile

root = Path(__file__).resolve().parent
dist = root.parent / 'master/115master-2.8.17/apps/monkey/android-dist'
assets = root / 'app/src/main/assets'
with zipfile.ZipFile(root / 'frontend.zip', 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    html = (dist / 'android.html').read_text().replace('<head>', '<head><script src="/assets/android-bridge.js"></script><meta name="referrer" content="no-referrer">')
    archive.writestr('desktop.html', html)
    for p in (dist / 'assets').iterdir():
        data = p.read_bytes()
        if p.name.startswith('Login-'):
            data = data.decode().replace('AB MEDIA · DESKTOP', 'AB MEDIA · ANDROID').replace('播放使用内置 MPV。','播放使用 Android 原生播放器。').encode()
        archive.writestr(p.name, data)
