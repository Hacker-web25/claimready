import asyncio, pathlib, time, json
from playwright.async_api import async_playwright

BASE = pathlib.Path('/home/claude/vid')
APP  = (BASE / 'app' / 'index.html').as_uri()
RAW  = BASE / 'raw'
RAW.mkdir(exist_ok=True)
VP   = {'width': 1920, 'height': 1080}
offsets = {}

async def shot(b, name, body):
    d = RAW / name
    d.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    ctx = await b.new_context(viewport=VP, record_video_dir=str(d), record_video_size=VP)
    pg = await ctx.new_page()
    await pg.goto(APP)
    await pg.wait_for_timeout(900)
    off = await body(pg, t0)
    await pg.wait_for_timeout(700)
    await ctx.close()
    offsets[name] = off
    print('recorded', name, 'trim', round(off, 2))

async def run_check(pg):
    await pg.locator('button[data-act="run"]').first.click()
    await pg.wait_for_timeout(2600)

async def seg_a(pg, t0):
    await pg.wait_for_timeout(1400)
    await pg.locator('button[data-id="meera"]').click()
    await pg.wait_for_timeout(1700)
    await run_check(pg)
    await pg.wait_for_timeout(2600)
    for i in (2, 3):
        await pg.locator('.fd').nth(i - 1).click()
        await pg.wait_for_timeout(2500)
    await pg.locator('#res').evaluate("e => window.scrollTo({top: 620, behavior:'smooth'})")
    await pg.wait_for_timeout(3000)
    return 0.0

async def seg_b(pg, t0):
    await pg.locator('button[data-id="meera"]').click()
    await pg.wait_for_timeout(250)
    await run_check(pg)
    off = time.time() - t0
    await pg.wait_for_timeout(900)
    await pg.locator('.tab[data-tab="summary"]').click()
    await pg.wait_for_timeout(1600)
    await pg.locator('button[data-act="edit"]').click()
    await pg.wait_for_timeout(900)
    ta = pg.locator('#doc-edit')
    await ta.click()
    txt = await ta.input_value()
    idx = txt.index('Diagnosis:') + len('Diagnosis:')
    await ta.evaluate("(el, i) => { el.focus(); el.setSelectionRange(i, i); }", idx)
    await pg.keyboard.type(' Symptomatic cholelithiasis', delay=55)
    await pg.wait_for_timeout(1100)
    await pg.locator('button[data-act="done"]').click()
    await pg.wait_for_timeout(1200)
    await pg.locator('button[data-act="run"]').first.click()
    await pg.wait_for_timeout(4200)
    return off

async def seg_c(pg, t0):
    await pg.locator('button[data-id="sunita"]').click()
    await pg.wait_for_timeout(250)
    off = time.time() - t0
    await run_check(pg)
    await pg.wait_for_timeout(3400)
    await pg.locator('#res').evaluate("e => window.scrollTo({top: 420, behavior:'smooth'})")
    await pg.wait_for_timeout(2600)
    return off

async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(args=['--font-render-hinting=none','--force-color-profile=srgb'])
        await shot(b, 'b_fix',  seg_b)
        await shot(b, 'c_risk', seg_c)
        await b.close()
    (RAW / 'offsets.json').write_text(json.dumps(offsets))

asyncio.run(main())
