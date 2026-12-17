import asyncio, pathlib, sys
from playwright.async_api import async_playwright

BASE = pathlib.Path('/home/claude/vid')
SRC  = BASE / 'slides' / 'src'
OUT  = BASE / 'slides' / 'png'
OUT.mkdir(parents=True, exist_ok=True)

ORDER = ['cover','problem','size','why-now','solution','how','market','model',
         'competition','validation','roadmap','close','status']

SHELL = """<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="../../fonts/local.css">
<link rel="stylesheet" href="../deck.css">
<style>
html,body{margin:0;padding:0;background:#FBFBFC;width:1920px;height:1080px;overflow:hidden}
section{width:1920px;height:1080px;position:relative;overflow:hidden}
section::after{display:none}
</style></head><body>__SLIDE__</body></html>"""

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--font-render-hinting=none'])
        pg = await b.new_page(viewport={'width':1920,'height':1080}, device_scale_factor=1)
        for name in ORDER:
            f = SRC / f'{name}.html'
            if not f.exists():
                print('missing', name); continue
            html = f.read_text()
            html = html.split('<aside>')[0] + '</section>' if '<aside>' in html else html
            tmp = SRC / '_render.html'
            tmp.write_text(SHELL.replace('__SLIDE__', html))
            await pg.goto(tmp.as_uri())
            await pg.wait_for_timeout(350)
            await pg.screenshot(path=str(OUT / f'{name}.png'))
            print('ok', name)
        tmp.unlink(missing_ok=True)
        await b.close()

asyncio.run(main())
