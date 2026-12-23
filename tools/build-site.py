"""Builds the `docs/` folder that GitHub Pages serves, from the atlas page.
The source page has no <html>/<head>/<body> (the artifact viewer wants it that way); this wraps it in a full document.
Usage: python3 tools/build-site.py"""
import os, re, shutil
root = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
src = open(os.path.join(root, 'atlas-muscular.html'), encoding='utf-8').read()
i = src.index('</style>') + len('</style>')
head, body = src[:i], src[i:].strip()
head = re.sub(r'<meta name="claude:[^>]*>\n?', '', head).strip()
RESET = ('<style>:root{color-scheme:light;padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px)}'
         'body{margin:0;font:14px system-ui,-apple-system,"Segoe UI",sans-serif}img{max-width:100%}[hidden]{display:none!important}</style>')
doc = ('<!doctype html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n'
       '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n'
       '<meta name="description" content="Atlas 3D de ejercicios de fuerza: qué músculos trabaja cada uno, con la evidencia citada.">\n'
       + RESET + '\n' + head + '\n</head>\n<body>\n' + body + '\n</body>\n</html>\n')
out = os.path.join(root, 'docs')
shutil.rmtree(out, ignore_errors=True); os.makedirs(os.path.join(out, 'atlas'))
open(os.path.join(out, 'index.html'), 'w', encoding='utf-8').write(doc)
for f in re.findall(r'<script src="atlas/([\w-]+\.js)"', src):   # whatever the page loads
    shutil.copy(os.path.join(root, 'atlas', f), os.path.join(out, 'atlas', f))
open(os.path.join(out, '.nojekyll'), 'w').close()   # GitHub Pages serves the files as they are
print('docs/ ready:', sorted(os.listdir(out)), sorted(os.listdir(os.path.join(out, 'atlas'))))
