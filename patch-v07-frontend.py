from pathlib import Path
import shutil

root = Path('master/115master-2.8.17/apps/monkey/src/pages/library')
p = root / 'detail.vue'
s = p.read_text()
assert s.count('<DetailMarkersAndGallery') == 1
s = s.replace('<DetailMarkersAndGallery', '<DetailTimeline :active-file="activeFile" @play-at="playAt" />\n\n        <DetailMarkersAndGallery', 1)
marker = "import DetailActorsRow from './components/detail/DetailActorsRow.vue'"
assert marker in s
s = s.replace(marker, marker + "\nimport DetailTimeline from './components/detail/DetailTimeline.vue'", 1)
p.write_text(s)
shutil.copyfile(Path(__file__).with_name('DetailTimeline.vue'), root / 'components/detail/DetailTimeline.vue')
