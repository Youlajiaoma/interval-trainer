'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {readSource} = require('./helpers/app-harness.cjs');
const {createApp} = require('./helpers/app-harness.cjs');

function catalog() {
  const window = {};
  vm.runInNewContext(readSource('chord-degree-data.js'),{window});
  return window.TonaloomChordDegreeData;
}

test('15 个大调的七个调内三和弦均按正确音名拼写',() => {
  const data = catalog();
  const expected = {
    Cb:['C♭','D♭m','E♭m','F♭','G♭','A♭m','B♭dim'],
    Gb:['G♭','A♭m','B♭m','C♭','D♭','E♭m','Fdim'],
    Db:['D♭','E♭m','Fm','G♭','A♭','B♭m','Cdim'],
    Ab:['A♭','B♭m','Cm','D♭','E♭','Fm','Gdim'],
    Eb:['E♭','Fm','Gm','A♭','B♭','Cm','Ddim'],
    Bb:['B♭','Cm','Dm','E♭','F','Gm','Adim'],
    F:['F','Gm','Am','B♭','C','Dm','Edim'],
    C:['C','Dm','Em','F','G','Am','Bdim'],
    G:['G','Am','Bm','C','D','Em','F♯dim'],
    D:['D','Em','F♯m','G','A','Bm','C♯dim'],
    A:['A','Bm','C♯m','D','E','F♯m','G♯dim'],
    E:['E','F♯m','G♯m','A','B','C♯m','D♯dim'],
    B:['B','C♯m','D♯m','E','F♯','G♯m','A♯dim'],
    'F#':['F♯','G♯m','A♯m','B','C♯','D♯m','E♯dim'],
    'C#':['C♯','D♯m','E♯m','F♯','G♯','A♯m','B♯dim']
  };
  assert.equal(data.keys.length,15);
  assert.deepEqual(JSON.parse(JSON.stringify(Object.fromEntries(data.keys.map(key => [key.id,key.chords.map(chord => chord.name)])))),expected);
  for (const key of data.keys) {
    assert.deepEqual(JSON.parse(JSON.stringify(key.chords.map(chord => chord.quality))),[
      'major','minor','minor','major','major','minor','diminished'
    ],key.id+' 调的自然三和弦级数性质');
  }
});

test('两种闪卡方向都只显示音名，并生成30张卡片的一组',() => {
  const data = catalog(), keys = data.keys.map(key => key.id), total = keys.length*7;
  for (const mode of ['degree-to-chord','chord-to-degree']) {
    const questions = [];
    for (let index=0;index<total;index++) {
      const question = data.createQuestion(mode,keys,() => (index+.25)/total);
      questions.push(`${question.keyId}:${question.degree}`);
      assert.equal(question.mode,mode);
      assert.equal(question.prompt,mode === 'degree-to-chord'
        ? `${question.keyLabel}调 ${question.degree + 1}级`
        : `${question.keyLabel}调 ${data.keys.find(key => key.id === question.keyId).chords[question.degree].root}`);
      assert.equal(question.answer,mode === 'degree-to-chord'
        ? data.keys.find(key => key.id === question.keyId).chords[question.degree].root
        : String(question.degree + 1));
    }
    assert.equal(new Set(questions).size,total);
    const first = data.createQuestion(mode,['C'],() => .3);
    const next = data.createQuestion(mode,['C'],() => .3,first);
    assert.notEqual(`${next.keyId}:${next.degree}`,`${first.keyId}:${first.degree}`);
    const group = data.createGroup(mode,keys,() => .3);
    assert.equal(group.length,30);
    assert.equal(new Set(group.slice(0,30).map(item => `${item.keyId}:${item.degree}`)).size,30,
      '有足够题目时一组内不重复');
  }
  assert.equal(data.createGroup('degree-to-chord',['C'],() => .3).length,30,
    '只选一个调时仍然生成完整的30张卡');
  for (let index=0;index<100;index++) {
    const question = data.createQuestion('degree-to-chord',['D','F#'],() => (index%100)/100);
    assert(['D','F#'].includes(question.keyId));
  }
});

test('30张闪卡只显示音名，首次揭晓记数，全部翻开后自动进入下一组',async t => {
  const app = await createApp(); t.after(() => app.assertNoErrors());
  await app.click('home-chord-degree');
  assert.equal(app.get('practice-mode-title').textContent,'调内和弦');
  assert(app.window.document.body.classList.contains('chord-degree-active'));
  const cards = app.get('chord-degree-grid').querySelectorAll('button');
  assert.equal(cards.length,30);
  assert.match(readSource('chord-degree.css'),/grid-template-columns:\s*repeat\(3,\s*minmax\(0,\s*1fr\)\)/,
    '样式固定为每行3张，30张分10行');
  assert.match(readSource('chord-degree.css'),/grid-template-rows:\s*repeat\(10,\s*minmax\(0,\s*1fr\)\)/,
    '手机端十行卡片等高并填满可用区域');
  assert.match(readSource('chord-degree.css'),/body\.chord-degree-active \.app-shell\s*\{[^}]*height:\s*100dvh/s,
    '手机端应用框高度明确等于屏幕高度');
  assert.match(readSource('chord-degree.css'),/gap:\s*4px/,
    '手机端卡片间距保持紧凑');
  assert.match(readSource('chord-degree.css'),/height:\s*100%/,
    '卡片随网格单元放大');
  const html = readSource('index.html');
  const practiceMarkup = html.slice(html.indexOf('<main id="chord-degree-practice"'),html.indexOf('<main id="sight-practice"'));
  assert(!practiceMarkup.includes('chord-degree-mode-'),'练习页不显示模式选择');
  assert(!practiceMarkup.includes('chord-degree-next-group'),'练习页不显示下一组按钮');
  assert.equal(cards[0].getAttribute('aria-expanded'),'false');
  assert.equal(app.audioEvents.filter(event => event.type === 'start').length,0,'进入闪卡不应播放声音');
  cards[0].click(); await app.settle();
  assert.equal(cards[0].getAttribute('aria-expanded'),'true');
  assert.match(cards[0].textContent,/^[A-G](?:♯|♭)?$/,'正向答案只显示音名，不显示和弦性质');
  assert.equal(app.window.TonaloomModules.get('chord-degree').statistics('all',app.clock.now).totals.answered,1);
  cards[0].click(); await app.settle();
  assert.equal(cards[0].getAttribute('aria-expanded'),'false','再次点击翻回题目');
  cards[0].click(); await app.settle();
  assert.equal(app.window.TonaloomModules.get('chord-degree').statistics('all',app.clock.now).totals.answered,1,
    '翻回再揭晓不重复记录');
  for (const card of cards.slice(1)) { card.click(); await app.settle(); }
  assert.equal(app.window.TonaloomModules.get('chord-degree').statistics('all',app.clock.now).totals.answered,30);
  assert(cards.every(card => card.getAttribute('aria-expanded') === 'true'),'必须30张都处于答案面才自动换组');
  cards[0].click(); await app.settle();
  await app.advance(800);
  assert.equal(app.get('chord-degree-grid').querySelectorAll('button')[0],cards[0],'卡片翻回题面时取消自动换组');
  cards[0].click(); await app.settle();
  await app.advance(800);
  const nextCards = app.get('chord-degree-grid').querySelectorAll('button');
  assert.equal(nextCards.length,30);
  assert.notEqual(nextCards[0],cards[0],'30张全部翻到答案面并短暂停留后自动生成下一组');
  assert(nextCards.every(card => card.getAttribute('aria-expanded') === 'false'));

  await app.click('open-settings');
  assert(app.get('chord-degree-settings').open);
  assert(html.includes('<div class="chord-degree-mode-switch" role="group" aria-label="闪卡练习方式">'),
    '两种练习方式放在设置里');
  await app.click('chord-degree-mode-reverse');
  assert.equal(app.window.TonaloomModules.get('chord-degree').backup().settings.mode,'chord-to-degree');
  const reverseCards = app.get('chord-degree-grid').querySelectorAll('button');
  assert.match(reverseCards[0].textContent,/调 [A-G](?:♯|♭)?$/,'反向题面只显示调名和音名');
  assert(!reverseCards[0].textContent.includes('级'));
  reverseCards[0].click(); await app.settle();
  assert.match(reverseCards[0].textContent,/^[1-7]$/,'反向答案只显示阿拉伯数字级数');
  assert.equal(app.window.TonaloomModules.get('chord-degree').statistics('all',app.clock.now).totals.answered,31);
  reverseCards[0].click(); await app.settle(); reverseCards[0].click(); await app.settle();
  assert.equal(app.window.TonaloomModules.get('chord-degree').statistics('all',app.clock.now).totals.answered,31,
    '反向闪卡翻回后再揭晓也只记一次');
  app.get('chord-degree-key-options').querySelectorAll('button').find(button => button.dataset.key === 'C').click();
  await app.settle();
  for (const key of ['Cb','Gb','Db','Ab','Eb','Bb','F','G','A','E','B','F#','C#']) {
    app.get('chord-degree-key-options').querySelectorAll('button').find(button => button.dataset.key === key).click();
    await app.settle();
  }
  const lastKey = app.get('chord-degree-key-options').querySelectorAll('button').find(button => button.dataset.key === 'D');
  assert(lastKey.disabled,'至少保留一个可练习的大调');
  await app.click('daily-chord-degree-plus');
  const saved = app.window.TonaloomModules.get('chord-degree').backup();
  assert.deepEqual(JSON.parse(JSON.stringify(saved.settings.keys)),['D']);
  assert.equal(saved.settings.mode,'chord-to-degree');
  assert.equal(app.window.TonaloomDailyTasks.progress('chord-degree',app.clock.now).target,10);
  assert.equal(app.window.TonaloomDailyTasks.progress('chord-degree',app.clock.now).count,31);
  await app.click('chord-degree-open-stats');
  assert.equal(app.window.TonaloomModules.statisticsMode,'chord-degree');
  const values = app.get('stats-summary').children[0].children.map(item => item.children[1].textContent);
  assert.deepEqual(values,['31','—','1','—']);
  const backup = await app.backup();
  assert.deepEqual(JSON.parse(JSON.stringify(backup.chordDegree.settings.keys)),JSON.parse(JSON.stringify(saved.settings.keys)));
  assert.equal(backup.chordDegree.history.totalAnswers,31);
  assert.equal(backup.dailyTasks['chord-degree'].target,10);
  const reloaded = await createApp({database:app.database}); t.after(() => reloaded.assertNoErrors());
  const restored = reloaded.window.TonaloomModules.get('chord-degree').backup();
  assert.equal(restored.history.totalAnswers,31,'刷新后保留闪卡练习量');
  assert.deepEqual(JSON.parse(JSON.stringify(restored.settings.keys)),JSON.parse(JSON.stringify(saved.settings.keys)),'刷新后保留所选调');
  const target = await createApp(); t.after(() => target.assertNoErrors());
  await target.importBackup(backup);
  assert.equal(target.window.TonaloomModules.get('chord-degree').backup().history.totalAnswers,31,'备份导入后恢复闪卡练习量');
  const beforeInvalidImport = new Map(target.database.records);
  await target.importBackup({...backup,chordDegree:{...backup.chordDegree,settings:{...backup.chordDegree.settings,keys:[]}}});
  assert.deepEqual(target.database.records,beforeInvalidImport,'无效的大调设置不能覆盖任何备份数据');
  await app.click('clear-review');
  assert.equal(app.window.TonaloomModules.get('chord-degree').statistics('all',app.clock.now).totals.answered,0);
  assert.deepEqual(JSON.parse(JSON.stringify(app.window.TonaloomModules.get('chord-degree').backup().settings.keys)),
    JSON.parse(JSON.stringify(saved.settings.keys)),'清空练习统计应保留调的设置');
  await app.click('back-home');
  assert(!app.window.document.body.classList.contains('chord-degree-active'),'退出模块后清除手机铺满布局状态');
});
