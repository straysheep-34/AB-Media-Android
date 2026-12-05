"""Package the compiled original UI for the native Android WebView."""
from pathlib import Path
import zipfile
import re

root = Path(__file__).resolve().parent
dist = root.parent / 'master/115master-2.8.17/apps/monkey/android-dist'
assets = root / 'app/src/main/assets'
with zipfile.ZipFile(root / 'frontend.zip', 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as archive:
    html = (dist / 'android.html').read_text().replace('<head>', '<head><script src="/assets/android-bridge.js"></script><meta name="referrer" content="no-referrer">').replace('#121215','#1A1018')
    archive.writestr('desktop.html', html)
    for p in (dist / 'assets').iterdir():
        data = p.read_bytes()
        if p.suffix in ('.js','.css','.html'):
            text = data.decode()
            text = re.sub(r'#b6f508', '#e36b96', text, flags=re.I)
            text = re.sub(r'#121215', '#1a1018', text, flags=re.I)
            text = re.sub(r'#18181b', '#281620', text, flags=re.I)
            text = re.sub(r'#0b0b0e', '#160c13', text, flags=re.I)
            text = re.sub(r'182,\s*245,\s*8', '227, 107, 150', text)
            text = re.sub(r'182\s+245\s+8', '227 107 150', text)
            if p.name.startswith('Login-'):
                text = text.replace('AB MEDIA · DESKTOP', 'AB MEDIA · ANDROID').replace('播放使用内置 MPV。','播放使用 Android 原生播放器。')
            data = text.encode()
        archive.writestr(p.name, data)
