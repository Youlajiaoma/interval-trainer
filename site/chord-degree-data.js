/* Diatonic triads for the 15 conventional major keys. */
(function (root) {
  'use strict';
  const letters = ['C','D','E','F','G','A','B'];
  const naturalPitch = {C:0,D:2,E:4,F:5,G:7,A:9,B:11};
  const scaleOffsets = [0,2,4,5,7,9,11];
  const degreeNames = ['一级','二级','三级','四级','五级','六级','七级'];
  const majorKeys = [
    {id:'Cb',letter:'C',pitch:11,flats:'CDEFGAB'},
    {id:'Gb',letter:'G',pitch:6,flats:'BEADGC'},
    {id:'Db',letter:'D',pitch:1,flats:'BEADG'},
    {id:'Ab',letter:'A',pitch:8,flats:'BEAD'},
    {id:'Eb',letter:'E',pitch:3,flats:'BEA'},
    {id:'Bb',letter:'B',pitch:10,flats:'BE'},
    {id:'F',letter:'F',pitch:5,flats:'B'},
    {id:'C',letter:'C',pitch:0},
    {id:'G',letter:'G',pitch:7,sharps:'F'},
    {id:'D',letter:'D',pitch:2,sharps:'FC'},
    {id:'A',letter:'A',pitch:9,sharps:'FCG'},
    {id:'E',letter:'E',pitch:4,sharps:'FCGD'},
    {id:'B',letter:'B',pitch:11,sharps:'FCGDA'},
    {id:'F#',letter:'F',pitch:6,sharps:'FCGDAE'},
    {id:'C#',letter:'C',pitch:1,sharps:'FCGDAEB'}
  ];
  const mod12 = value => (value % 12 + 12) % 12;
  function spellScale(key) {
    const tonicIndex = letters.indexOf(key.letter);
    return scaleOffsets.map((offset,index) => {
      const letter = letters[(tonicIndex + index) % letters.length];
      const accidental = key.sharps?.includes(letter) ? 1 : key.flats?.includes(letter) ? -1 : 0;
      const name = letter + (accidental > 0 ? '♯' : accidental < 0 ? '♭' : '');
      return {letter,accidental,name,pitch:mod12(key.pitch + offset)};
    });
  }
  function chordFor(key,degree) {
    if (!Number.isInteger(degree) || degree < 0 || degree > 6) throw new RangeError('和弦级数必须为 1 到 7');
    const scale = spellScale(key), root = scale[degree];
    const third = mod12(scale[(degree + 2) % 7].pitch - root.pitch);
    const fifth = mod12(scale[(degree + 4) % 7].pitch - root.pitch);
    const quality = third === 4 && fifth === 7 ? 'major'
      : third === 3 && fifth === 7 ? 'minor'
        : third === 3 && fifth === 6 ? 'diminished' : null;
    if (!quality) throw new Error(`无法识别 ${key.id} 调的${degreeNames[degree]}三和弦`);
    const suffix = quality === 'minor' ? 'm' : quality === 'diminished' ? 'dim' : '';
    return Object.freeze({name:root.name + suffix,root:root.name,quality,degree});
  }
  const keys = Object.freeze(majorKeys.map(key => Object.freeze({
    ...key,label:key.id.replaceAll('b','♭').replaceAll('#','♯'),
    chords:Object.freeze(Array.from({length:7},(_,degree) => chordFor(key,degree)))
  })));
  const byId = new Map(keys.map(key => [key.id,key]));
  function normalizeKeyIds(value) {
    const selected = Array.isArray(value) ? [...new Set(value.filter(id => byId.has(id)))] : [];
    return selected.length ? selected : keys.map(key => key.id);
  }
  function questionFor(mode,keyId,degree) {
    const key = byId.get(keyId), chord = key.chords[degree];
    const forward = mode === 'degree-to-chord';
    return Object.freeze({
      mode,keyId,keyLabel:key.label,degree,degreeName:degreeNames[degree],chord:chord.name,
      prompt:forward ? `${key.label}调 ${degree + 1}级` : `${key.label}调 ${chord.name}`,
      answer:forward ? chord.name : String(degree + 1)
    });
  }
  function randomIndex(length,random) {
    const value = Number(random());
    const normalized = Number.isFinite(value) ? Math.max(0,Math.min(.999999999999,value)) : 0;
    return Math.floor(normalized * length);
  }
  function candidatesFor(mode,selectedKeyIds) {
    if (mode !== 'degree-to-chord' && mode !== 'chord-to-degree') throw new RangeError('练习方向无效');
    const candidates = [];
    for (const keyId of normalizeKeyIds(selectedKeyIds)) {
      for (let degree = 0; degree < 7; degree++) candidates.push({keyId,degree});
    }
    return candidates;
  }
  function createQuestion(mode,selectedKeyIds,random = Math.random,previous = null) {
    const candidates = candidatesFor(mode,selectedKeyIds);
    const eligible = candidates.length > 1 && previous
      ? candidates.filter(card => card.keyId !== previous.keyId || card.degree !== previous.degree)
      : candidates;
    const {keyId,degree} = eligible[randomIndex(eligible.length,random)];
    return questionFor(mode,keyId,degree);
  }
  function createGroup(mode,selectedKeyIds,random = Math.random,size = 20) {
    if (!Number.isSafeInteger(size) || size < 1) throw new RangeError('闪卡组数量无效');
    const candidates = candidatesFor(mode,selectedKeyIds), group = [];
    let previous = null;
    while (group.length < size) {
      const deck = [...candidates];
      for (let index = deck.length - 1; index > 0; index--) {
        const swapIndex = randomIndex(index + 1,random);
        [deck[index],deck[swapIndex]] = [deck[swapIndex],deck[index]];
      }
      if (previous && deck.length > 1 && deck[0].keyId === previous.keyId && deck[0].degree === previous.degree) {
        const differentIndex = deck.findIndex((item,index) => index > 0 &&
          (item.keyId !== previous.keyId || item.degree !== previous.degree));
        if (differentIndex > 0) [deck[0],deck[differentIndex]] = [deck[differentIndex],deck[0]];
      }
      for (const item of deck) {
        if (group.length >= size) break;
        group.push(questionFor(mode,item.keyId,item.degree));
        previous = item;
      }
    }
    return Object.freeze(group);
  }
  root.TonaloomChordDegreeData = Object.freeze({keys,degreeNames,normalizeKeyIds,createQuestion,createGroup});
})(window);
