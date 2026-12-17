import asyncio, pathlib
from playwright.async_api import async_playwright
OUT = pathlib.Path('/home/claude/vid/slides/png'); OUT.mkdir(parents=True, exist_ok=True)
CAPS = {
 'cap_check': 'Live prototype \u00b7 the check reads the policy, the bill and the discharge summary',
 'cap_fix':   'The diagnosis is added at the desk \u00b7 the claim is checked again',
 'cap_risk':  'A knee replacement inside the waiting period \u00b7 flagged before discharge, not after',
}
SHELL = """<!DOCTYPE html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="../../fonts/local.css">
<style>html,body{margin:0;width:1920px;height:1080px;background:transparent}
.bar{position:absolute;left:0;right:0;bottom:0;height:150px;
background:linear-gradient(0deg,rgba(4,6,12,.92),rgba(4,6,12,.72) 55%,rgba(4,6,12,0))}
.t{position:absolute;left:64px;bottom:52px;font-family:'Manrope',sans-serif;font-weight:600;
font-size:34px;letter-spacing:-.2px;color:#EAF0FB;text-shadow:0 2px 14px rgba(0,0,0,.6)}
.d{position:absolute;left:64px;bottom:108px;width:52px;height:4px;border-radius:2px;background:#7C9CFF;
box-shadow:0 0 16px rgba(124,156,255,.8)}</style></head>
<body><div class="bar"></div><div class="d"></div><div class="t">__T__</div></body></html>"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(); pg = await b.new_page(viewport={'width':1920,'height':1080})
        tmp = OUT.parent / 'src' / '_cap.html'
        for k, v in CAPS.items():
            tmp.write_text(SHELL.replace('__T__', v))
            await pg.goto(tmp.as_uri()); await pg.wait_for_timeout(300)
            await pg.screenshot(path=str(OUT / f'{k}.png'), omit_background=True)
            print('ok', k)
        tmp.unlink(missing_ok=True); await b.close()
asyncio.run(main())
