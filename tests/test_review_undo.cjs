'use strict';

const test=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const path=require('node:path');

const context={window:{},Date,Math,JSON};
vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../site/review.js'),'utf8'),context);
const {createReviewManager,dayKey}=context.window.IntervalReview;
function storage(){
  const values=new Map();
  return {getItem:key=>values.get(key)??null,setItem:(key,value)=>values.set(key,value),removeItem:key=>values.delete(key)};
}

test('undo removes the latest answer from totals, confusion, card scheduling and practice days while keeping skips',async()=>{
  const manager=createReviewManager(storage());
  const now=new Date(2026,9,15,10).getTime(),day=dayKey(now);
  const {recordId}=manager.record({actual:4,chosen:3,low:60,high:64,responseMs:1200,now});
  manager.skip({now});
  assert.equal(manager.statistics('all',now).practiceDays,1);
  assert.equal(manager.statistics('all',now).totals.skipped,1);
  assert.equal(await manager.undoRecord(recordId),true);
  assert.equal(manager.statistics('all',now).totals.answered,0);
  assert.equal(manager.statistics('all',now).totals.correct,0);
  assert.equal(manager.statistics('all',now).totals.skipped,1);
  assert.equal(manager.statistics('all',now).practiceDays,0);
  assert.equal(manager.analysis(undefined,now).confusions.length,0);
  assert.equal(manager.snapshot().cards[4],undefined);
  assert.equal(manager.snapshot().daily[day].answered,0);
  assert.equal(manager.snapshot().daily[day].skipped,1);
});

test('undo restores melodic direction records and cannot remove an answer after a newer answer',async()=>{
  const manager=createReviewManager(storage(),'melodic',{directional:true});
  const now=new Date(2026,9,15,10).getTime();
  const first=manager.record({actual:7,chosen:6,direction:1,now}).recordId;
  const second=manager.record({actual:5,chosen:5,direction:-1,now:now+1}).recordId;
  assert.equal(await manager.undoRecord(first),false);
  assert.equal(manager.statistics('all',now).totals.answered,2);
  assert.equal(await manager.undoRecord(second),true);
  assert.equal(manager.statistics('all',now).totals.answered,1);
  assert.equal(Object.keys(manager.snapshot().directionalCards).join(','),'7:up');
  assert.equal(manager.snapshot().history.at(-1).id,first);
});
