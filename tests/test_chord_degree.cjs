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

test('两种闪卡方向都使用精简题目，并生成20张卡片的一组',() => {
  const data = catalog(), keys = data.keys.map(key => key.id), total = keys.length*7;
  for (const mode of ['degree-to-chord','chord-to-degree']) {
    const questions = [];
    for (let index=0;index<total;index++) {
      const question = data.createQuestion(mode,keys,() => (index+.25)/total);
      questions.push(`${question.keyId}:${question.degree}`);
      assert.equal(question.mode,mode);
      assert.equal(question.prompt,mode === 'degree-to-chord'
        ? `${question.keyLabel}调 ${question.degree + 1}级`
        : `${question.keyLabel}调 ${question.chord}`);
      assert.equal(question.answer,mode === 'degree-to-chord'
        ? data.keys.find(key => key.id === question.keyId).chords[question.degree].name
        : String(question.degree + 1));
    }
    assert.equal(new Set(questions).size,total);
    const first = data.createQuestion(mode,['C'],() => .3);
    const next = data.createQuestion(mode,['C'],() => .3,first);
    assert.notEqual(`${next.keyId}:${next.degree}`,`${first.keyId}:${first.degree}`);
    const group = data.createGroup(mode,keys,() => .3);
    assert.equal(group.length,20);
    assert.equal(new Set(group.slice(0,20).map(item => `${item.keyId}:${item.degree}`)).size,20,
      '有足够题目时一组内不重复');
  }
  assert.equal(data.createGroup('degree-to-chord',['C'],() => .3).length,20,
    '只选一个调时仍然生成完整的20张卡');
  for (let index=0;index<100;index++) {
    const question = data.createQuestion('degree-to-chord',['D','F#'],() => (index%100)/100);
    assert(['D','F#'].includes(question.keyId));
  }
});

test('20张闪卡可翻回正面，首次揭晓才记数，设置和统计可保存',async t => {
  const app = await createApp(); t.after(() => app.assertNoErrors());
  await app.click('home-chord-degree');
  assert.equal(app.get('practice-mode-title').textContent,'调内和弦');
  assert(app.window.document.body.classList.contains('chord-degree-active'));
  const cards = app.get('chord-degree-grid').querySelectorAll('button');
  assert.equal(cards.length,20);
  assert.match(readSource('chord-degree.css'),/grid-template-columns:\s*repeat\(4,\s*minmax\(0,\s*1fr\)\)/,
    '样式固定为每行4张，20张分5行');
  assert.match(readSource('chord-degree.css'),/align-content:\s*space-evenly/,
    '手机端卡片在可用高度中均匀分布');
  const html = readSource('index.html');
  const practiceMarkup = html.slice(html.indexOf('<main id="chord-degree-practice"'),html.indexOf('<main id="sight-practice"'));
  assert(!practiceMarkup.includes('chord-degree-mode-'),'练习页不显示模式选择');
  assert.equal(cards[0].getAttribute('aria-expanded'),'false');
  assert.equal(app.audioEvents.filter(event => event.type === 'start').length,0,'进入闪卡不应播放声音');
  assert(app.get('chord-degree-next-group').classList.contains('hidden'),'新的一组尚未完成时不显示下一组');
  cards[0].click(); await app.settle();
  assert.equal(cards[0].getAttribute('aria-expanded'),'true');
  assert.equal(app.window.TonaloomModules.get('chord-degree').statistics('all',app.clock.now).totals.answered,1);
  cards[0].click(); await app.settle();
  assert.equal(cards[0].getAttribute('aria-expanded'),'false','再次点击翻回题目');
  cards[0].click(); await app.settle();
  assert.equal(app.window.TonaloomModules.get('chord-degree').statistics('all',app.clock.now).totals.answered,1,
    '翻回再揭晓不重复记录');
  for (const card of cards.slice(1)) { card.click(); await app.settle(); }
  assert.equal(app.window.TonaloomModules.get('chord-degree').statistics('all',app.clock.now).totals.answered,20);
  assert(!app.get('chord-degree-next-group').classList.contains('hidden'),'20张都揭晓后显示下一组');
  await app.click('chord-degree-next-group');
  const nextCards = app.get('chord-degree-grid').querySelectorAll('button');
  assert.equal(nextCards.length,20);
  assert(nextCards.every(card => card.getAttribute('aria-expanded') === 'false'));
  assert(app.get('chord-degree-next-group').classList.contains('hidden'),'新一组开始后隐藏下一组');

  await app.click('open-settings');
  assert(app.get('chord-degree-settings').open);
  assert(html.includes('<div class="chord-degree-mode-switch" role="group" aria-label="闪卡练习方式">'),
    '两种练习方式放在设置里');
  await app.click('chord-degree-mode-reverse');
  assert.equal(app.window.TonaloomModules.get('chord-degree').backup().settings.mode,'chord-to-degree');
  const reverseCards = app.get('chord-degree-grid').querySelectorAll('button');
  assert.match(reverseCards[0].textContent,/调 .+/);
  assert(!reverseCards[0].textContent.includes('级'));
  reverseCards[0].click(); await app.settle();
  assert.match(reverseCards[0].textContent,/^[1-7]$/,'反向答案只显示阿拉伯数字级数');
  assert.equal(app.window.TonaloomModules.get('chord-degree').statistics('all',app.clock.now).totals.answered,21);
  reverseCards[0].click(); await app.settle(); reverseCards[0].click(); await app.settle();
  assert.equal(app.window.TonaloomModules.get('chord-degree').statistics('all',app.clock.now).totals.answered,21,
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
  assert.equal(app.window.TonaloomDailyTasks.progress('chord-degree',app.clock.now).count,21);
  await app.click('chord-degree-open-stats');
  assert.equal(app.window.TonaloomModules.statisticsMode,'chord-degree');
  const values = app.get('stats-summary').children[0].children.map(item => item.children[1].textContent);
  assert.deepEqual(values,['21','—','1','—']);
  const backup = await app.backup();
  assert.deepEqual(JSON.parse(JSON.stringify(backup.chordDegree.settings.keys)),JSON.parse(JSON.stringify(saved.settings.keys)));
  assert.equal(backup.chordDegree.history.totalAnswers,21);
  assert.equal(backup.dailyTasks['chord-degree'].target,10);
  const reloaded = await createApp({database:app.database}); t.after(() => reloaded.assertNoErrors());
  const restored = reloaded.window.TonaloomModules.get('chord-degree').backup();
  assert.equal(restored.history.totalAnswers,21,'刷新后保留闪卡练习量');
  assert.deepEqual(JSON.parse(JSON.stringify(restored.settings.keys)),JSON.parse(JSON.stringify(saved.settings.keys)),'刷新后保留所选调');
  const target = await createApp(); t.after(() => target.assertNoErrors());
  await target.importBackup(backup);
  assert.equal(target.window.TonaloomModules.get('chord-degree').backup().history.totalAnswers,21,'备份导入后恢复闪卡练习量');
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
