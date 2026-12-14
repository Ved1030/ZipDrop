"""Build PDF-embeddable TTF copies of existing licensed editor WOFF2 faces.
No downloads; no Word assets are changed. Run using the existing backend venv.
"""
import json, pathlib, shutil, subprocess, types
from fontTools.ttLib import TTFont
from fontTools.ttLib import woff2
from fontTools.varLib.instancer import instantiateVariableFont
# The local venv lacks Python Brotli. Use Node's existing built-in decoder;
# FontTools still performs the standard WOFF2-to-SFNT table reconstruction.
if not woff2.haveBrotli:
    def decompress(data):
        return subprocess.run(['rtk','proxy','node','-e',"process.stdout.write(require('zlib').brotliDecompressSync(require('fs').readFileSync(0)))"],input=data,stdout=subprocess.PIPE,stderr=subprocess.PIPE,check=True).stdout
    woff2.brotli=types.SimpleNamespace(decompress=decompress)
    woff2.haveBrotli=True
root=pathlib.Path(__file__).resolve().parents[1]
dest=root/'public/fonts/pdf-editor'
dest.mkdir(parents=True,exist_ok=True)
records={}
for family in json.loads((root/'public/fonts/editor/manifest.json').read_text(encoding='utf8')):
    for bold in (False,True):
        for italic in (False,True):
            weight=700 if bold else 400
            choices=family['faces']
            face=next((f for f in choices if f['style']==('italic' if italic else 'normal') and (' ' in f['weight'] or int(f['weight'])==weight)),None)
            face=face or next((f for f in choices if f['style']=='normal' and (' ' in f['weight'] or int(f['weight'])==weight)),choices[0])
            name=f"{family['id']}-{weight}-{'italic' if face['style']=='italic' else 'normal'}.ttf"
            target=dest/name
            if not target.exists():
                font=TTFont(root/'public'/face['url'].lstrip('/'))
                if 'fvar' in font:
                    axes={a.axisTag:max(a.minValue,min(a.maxValue,weight if a.axisTag=='wght' else a.defaultValue)) for a in font['fvar'].axes}
                    instantiateVariableFont(font,axes,inplace=True)
                font.flavor=None
                font.save(target)
                font.close()
            records[f"{face['family']}:{str(bold).lower()}:{str(italic).lower()}"]={'url':'/fonts/pdf-editor/'+name,'style':face['style'],'weight':weight,'source':face['url'],'license':family['license'],'version':face['version']}
    for notice in (root/'public/fonts/editor'/family['id']).glob('*'):
        if notice.suffix.lower() in ('.txt','.md'):
            shutil.copy2(notice,dest/(family['id']+'-'+notice.name))
# Fontkit's short-loca subset writer assumes even glyph offsets. WOFF2 can
# legitimately reconstruct unpadded glyph records; normalize table padding.
for target in dest.glob('*.ttf'):
    font=TTFont(target)
    if 'glyf' in font:
        font['glyf'].padding=4
    font.save(target)
    font.close()
(dest/'manifest.json').write_text(json.dumps(records,indent=2),encoding='utf8')
print('PDF font assets:',len(list(dest.glob('*.ttf'))),'bytes:',sum(p.stat().st_size for p in dest.iterdir() if p.is_file()))
