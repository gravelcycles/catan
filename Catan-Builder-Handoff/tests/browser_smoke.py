"""Optional UI integration check. Run from the extracted project after building the HTML."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
fixture = root / 'fixtures' / 'illustrative-history.json'
with sync_playwright() as driver:
    browser = driver.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    page = browser.new_page(viewport={'width': 1260, 'height': 920})
    errors, external = [], []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.on('request', lambda r: external.append(r.url) if r.url.startswith(('http:', 'https:')) else None)
    page.set_default_timeout(30_000)
    page.goto((root / 'Catan-Replay-Lab.html').as_uri())
    for width in (1260, 390, 320):
        page.set_viewport_size({'width':width, 'height':930})
        page.click('nav [data-go="review"]')
        page.set_input_files('#replayFile', str(fixture))
        page.wait_for_selector('#loaded')
        assert '0 unexplained payout' in page.inner_text('#matchMeta')
        assert 'ILLUSTRATIVE' in page.inner_text('#historyKind')
        page.locator('#reviewAt').fill('12')
        assert 'roll 13' in page.inner_text('#lastRoll')
        page.click('#project')
        page.wait_for_selector('#raceOutput table')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        with page.expect_download() as trigger:
            page.click('#auditCSV')
        dl = trigger.value
        assert dl.suggested_filename == 'dice-audit.csv'
        assert len(dl.path().read_text().splitlines()) == 481
        page.click('#toEnd')
        assert not page.is_visible('#branchPanel')
        page.click('#toOpen')
        page.click('#sendForecast')
        page.wait_for_selector('#forecast')
        assert '23' in page.inner_text('#timeTable')
        page.click('nav [data-go="edit"]')
        page.click('#export')
        page.click('#import')
        page.wait_for_selector('#forecast')
        assert 'starting grants' in page.inner_text('#upstream')
        page.click('nav [data-go="review"]')
        page.click('#clearReplay')
        page.click('#sampleReplay')
        page.wait_for_selector('#loaded')
        if not page.is_visible('#pasteReplay'):
            page.click('#review details:first-of-type summary')
        page.fill('#pasteReplay', 'https://colonist.io/replay/example')
        page.click('#loadReplay')
        assert 'previous record' in page.inner_text('#replayMessage')
        page.fill('#pasteReplay', fixture.read_text())
        page.click('#loadReplay')
        assert 'Could not load' not in page.inner_text('#replayMessage')
        page.click('#clearReplay')
        assert not page.is_visible('#loaded')
        print('Passed at',width,'pixels')
    assert not errors, errors
    assert not external, external
    browser.close()
