from playwright.sync_api import sync_playwright
from pathlib import Path
import re
import tempfile
import os
root=Path(__file__).resolve().parents[1]/'site'
src=(root/'index.html').read_text(encoding='utf-8')
# Inline the current files even when the production page versions its resource URLs.
src=re.sub(r'((?:src|href)="[^"?]+)\?v=[^"]*"', r'\1"', src)
src=src.replace('<link rel="stylesheet" href="styles.css">','<style>'+(root/'styles.css').read_text(encoding='utf-8')+'</style>')
src=src.replace('<link rel="stylesheet" href="sight.css">','<style>'+(root/'sight.css').read_text(encoding='utf-8')+'</style>')
src=src.replace('<link rel="stylesheet" href="singing.css">','<style>'+(root/'singing.css').read_text(encoding='utf-8')+'</style>')
src=src.replace('<link rel="stylesheet" href="harmony-practice.css">','<style>'+(root/'harmony-practice.css').read_text(encoding='utf-8')+'</style>')
src=src.replace('<link rel="stylesheet" href="theme.css">','<style>'+(root/'theme.css').read_text(encoding='utf-8')+'</style>')
src=src.replace('<link rel="stylesheet" href="splash.css">','<style>'+(root/'splash.css').read_text(encoding='utf-8')+'</style>')
src=src.replace('<link rel="manifest" href="manifest.webmanifest">','')
src=re.sub(r'<link rel="(?:icon|apple-touch-icon)"[^>]*>', '',src)
# This in-page test uses a memory adapter. IndexedDB persistence is separately
# covered by test_indexeddb.cjs and test_pwa_integration.py.
adapter='''<script>
const tdata = new Map();
window.IntervalPwaStorage={MELODY_KEY:'interval-trainer-review-melodic-v1',initialize:async()=>({available:true,migrated:false,
 getItem:k=>tdata.get(k)??null,
 setItem:(k,v)=>tdata.set(k,String(v)),removeItem:k=>tdata.delete(k),
 replaceBoth:async(s,r)=>{tdata.set('interval-trainer-settings',s);tdata.set('interval-trainer-review-v1',r)},
 flush:async()=>{}})};
</script>'''
for script in ('motion.js','logic.js','modules.js','assets/piano-samples.js','assets/melodic-recordings.js','review.js','statistics.js','audio.js','daily-tasks.js','pitch.js','singing.js','assets/harmony-songs.js','harmony-mix.js','harmony-practice.js'):
    src=src.replace(f'<script src="{script}"></script>',f'<script>\n{(root/script).read_text(encoding="utf-8")}\n</script>')
src=src.replace('<script src="storage.js"></script>', adapter)
src=src.replace('<script src="app.js"></script>',f'<script>\n{(root/"app.js").read_text(encoding="utf-8")}\n</script>')
src=src.replace('<script src="pwa-register.js"></script>','')
src=src.replace('<script src="splash.js" defer></script>','<script>\n'+(root/'splash.js').read_text(encoding='utf-8')+'\n</script>')
# This embedded-page test covers harmonic practice; notation has its own browser test.
for script in ('vendor/vexflow-loader.js','sight.js','staff-interval.js'):
    src=src.replace(f'<script src="{script}"></script>','')
screenshots=Path(tempfile.mkdtemp(prefix='tonaloom-ui-'))
with sync_playwright() as pw:
  chromium=os.environ.get('CHROMIUM_PATH') or ('/usr/bin/chromium' if Path('/usr/bin/chromium').exists() else None)
  browser=pw.chromium.launch(headless=True,executable_path=chromium,args=['--no-sandbox','--autoplay-policy=no-user-gesture-required'])
  for kind,viewport in [('phone',{'width':390,'height':844}),('tablet',{'width':900,'height':1000})]:
    page=browser.new_page(viewport=viewport)
    errors=[]
    page.on('pageerror',lambda x:errors.append(str(x)))
    page.set_content(src,wait_until='domcontentloaded',timeout=40000)
    page.wait_for_function('window.IntervalAppReady === true',timeout=15000)
    page.locator('#splash-screen').wait_for(state='detached',timeout=5000)
    assert page.evaluate('getComputedStyle(document.body).userSelect')=='none'
    assert page.evaluate('getComputedStyle(document.querySelector("#home-title")).userSelect')=='none'
    page.locator('#home-harmonic').click()
    assert page.locator('#answer-grid button').count()==13
    assert page.locator('#practice .audio-toolbar').count()==1
    assert page.locator('#practice .practice-meta').count()==1
    page.screenshot(path=str(screenshots/f'{kind}-main.png'))
    page.locator('.answer-button').nth(0).click()
    assert page.locator('#answered-number').inner_text()=='1'
    assert int(page.evaluate('JSON.parse(tdata.get("interval-trainer-review-v1")).totalAnswers'))==1
    page.locator('#open-settings').click()
    page.wait_for_function("!document.querySelector('#settings-dialog').classList.contains('motion-dialog-opening')")
    drawer=page.locator('#settings-dialog');drawer_box=drawer.bounding_box()
    assert not drawer.locator('.settings-header').is_visible()
    usable_width=page.evaluate('document.documentElement.clientWidth')
    assert drawer_box['width']<usable_width and abs(drawer_box['x']+drawer_box['width']-usable_width)<2, \
        f'{kind} 设置侧栏应贴合页面可见右缘：可用宽度 {usable_width}px，侧栏 {drawer_box}'
    page.locator('#open-stats').click()
    assert page.locator('#stats-dialog').is_visible()
    assert page.locator('#stats-dialog .stats-header').count()==0
    assert page.locator('#stats-current-module-title').inner_text()=='和声音程'
    assert page.locator('#stats-summary .stats-kpi').count()==4
    assert page.locator('#stats-dialog').get_attribute('data-stats-module')=='harmonic'
    kpi_boxes=page.locator('#stats-summary .stats-kpi').evaluate_all('(items) => items.map(item => item.getBoundingClientRect().toJSON())')
    assert max(box['height'] for box in kpi_boxes)<=90
    if viewport['width']<=620:
        assert abs(kpi_boxes[0]['y']-kpi_boxes[1]['y'])<2 and abs(kpi_boxes[2]['y']-kpi_boxes[3]['y'])<2 and kpi_boxes[2]['y']>kpi_boxes[0]['y']
    else:
        assert max(box['y'] for box in kpi_boxes)-min(box['y'] for box in kpi_boxes)<2
    assert all(page.locator('#stats-summary .stats-kpi').nth(i).evaluate("el => getComputedStyle(el).alignItems === 'center' && getComputedStyle(el).textAlign === 'center'") for i in range(4))
    assert [label.inner_text() for label in page.locator('#stats-summary .stats-kpi-label').all()]==['答题总数','正确率','练习天数','近七天正确率']
    assert page.locator('#stats-period, #stats-trend, #stats-intervals, #stats-confusions').count()==0
    heat_box=page.locator('#stats-calendar .stats-heat').first.bounding_box()
    assert abs(heat_box['width']-heat_box['height'])<2
    details=page.locator('.stats-data-details');summary=details.locator('summary')
    assert abs(details.bounding_box()['height']-summary.bounding_box()['height'])<=2
    assert page.locator('#stats-history, #stats-review-plan').count()==0
    assert 'IndexedDB' in page.locator('#stats-storage-warning').text_content()
    page.screenshot(path=str(screenshots/f'{kind}-stats.png'))
    page.keyboard.press('Escape')
    page.locator('#stats-dialog').wait_for(state='hidden')
    undo_button=page.locator('#undo-answer')
    if not undo_button.is_visible():
        # If the initial random answer happened to be correct, choose answer 0
        # on the next question; the trainer avoids repeating that interval.
        page.locator('#next-question').click()
        page.locator('.answer-button[data-answer="0"]').click()
    assert undo_button.is_visible(), 'an incorrect answer should show the undo control'
    assert page.locator('#next-question').is_visible()
    undo_box=undo_button.bounding_box();next_box=page.locator('#next-question').bounding_box()
    action_box=page.locator('.action-row').bounding_box()
    assert abs(undo_box['x']-action_box['x'])<2
    assert abs(next_box['x']+next_box['width']-(action_box['x']+action_box['width']))<2
    assert undo_box['x']+undo_box['width'] < next_box['x'], 'undo should be on the far left, separated from Next'
    assert abs(undo_box['y']-next_box['y'])<2
    answer_count=int(page.locator('#answered-number').inner_text())
    correct_count=int(page.locator('#correct-number').inner_text())
    stored_count=int(page.evaluate('JSON.parse(tdata.get("interval-trainer-review-v1")).totalAnswers'))
    question_number=page.locator('#question-number').inner_text()
    correct_value=page.locator('.answer-button.correct-answer').get_attribute('data-answer')
    undo_button.click()
    assert int(page.locator('#answered-number').inner_text())==answer_count-1
    assert int(page.locator('#correct-number').inner_text())==correct_count
    assert int(page.evaluate('JSON.parse(tdata.get("interval-trainer-review-v1")).totalAnswers'))==stored_count-1
    assert page.locator('#question-number').inner_text()==question_number, 'undo should keep the same question'
    assert not undo_button.is_visible() and not page.locator('#next-question').is_visible()
    assert page.locator('#reveal-answer').is_visible()
    assert page.locator('.answer-button:disabled').count()==0
    page.locator(f'.answer-button[data-answer="{correct_value}"]').click()
    assert int(page.locator('#answered-number').inner_text())==answer_count
    assert int(page.locator('#correct-number').inner_text())==correct_count+1
    assert int(page.evaluate('JSON.parse(tdata.get("interval-trainer-review-v1")).totalAnswers'))==stored_count
    assert not undo_button.is_visible(), 'undo should only appear after a wrong answer'
    page.locator('#next-question').click()
    page.locator('.answer-button').nth(1).click()
    assert int(page.locator('#answered-number').inner_text())==answer_count+1
    assert not errors,errors
    print('PASS UI',kind,'2 answers, stats, storage calls, tabs, no script errors')
    page.close()
  browser.close()
