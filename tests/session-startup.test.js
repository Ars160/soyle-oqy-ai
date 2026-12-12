import test from 'node:test';
import assert from 'node:assert/strict';
import {restoreSession} from '../src/services/session-startup.js';
test('saved session stays loading until workspace resolves; no signed-out flash',async()=>{
 let resolve;const pending=new Promise(r=>resolve=r),events=[];
 const result=restoreSession(()=>pending,{loading:()=>events.push('loading'),ready:w=>events.push(w),failed:()=>events.push('failed')});
 assert.deepEqual(events,['loading']);
 const workspace={profile:{role:'student'}};resolve(workspace);await result;
 assert.deepEqual(events,['loading',workspace]);
});
test('confirmed signed-out session shows login only after restoration',async()=>{
 const events=[];await restoreSession(async()=>null,{loading:()=>events.push('loading'),ready:w=>events.push(w),failed:()=>events.push('failed')});
 assert.deepEqual(events,['loading',null]);
});
test('network failure does not masquerade as signed-out; retry can restore session',async()=>{
 const events=[],handlers={loading:()=>events.push('loading'),ready:()=>events.push('ready'),failed:()=>events.push('error')};
 await restoreSession(async()=>{throw new Error('network');},handlers);
 assert.deepEqual(events,['loading','error']);
 await restoreSession(async()=>({profile:{role:'teacher'}}),handlers);
 assert.deepEqual(events,['loading','error','loading','ready']);
});
