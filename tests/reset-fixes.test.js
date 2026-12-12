import test from 'node:test';
import assert from 'node:assert/strict';
import {validatePassword,validateName} from '../src/services/account-validation.js';
import {approvedMonthlyReading} from '../src/services/monthly-reading.js';
test('account validation accepts requested password and Kazakh names',()=>{
 assert.equal(validatePassword('123456789'),'123456789');
 assert.throws(()=>validatePassword('1234567'));
 assert.equal(validateName('  Мұғалім  '),'Мұғалім');
 assert.throws(()=>validateName('???? ???????'));
});
test('monthly chart uses only reviewed full-minute work in the selected class',()=>{
 const w={tasks:[{id:'MIN-1',kind:'read',content:'one two three'}],submissions:[],reviews:[]};
 const add=(id,duration,created_at,review=true,class_id='class')=>{
  w.submissions.push({id,student_id:'student',class_id,task_id:'MIN-1',duration,created_at,transcript:'one two three'});
  if(review)w.reviews.push({submission_id:id,corrected_text:'one two'});
 };
 add('valid',60,'2026-12-10T12:00:00Z');
 add('short',10,'2026-12-11T12:00:00Z');
 add('pending',60,'2026-12-12T12:00:00Z',false);
 add('foreign',60,'2026-12-13T12:00:00Z',true,'other');
 assert.deepEqual(approvedMonthlyReading(w,'student','class',2026,12),{value:2,submissionId:'valid'});
 assert.equal(approvedMonthlyReading(w,'student','class',2026,11),null);
 add('latest',60,'2026-12-14T12:00:00Z');
 assert.equal(approvedMonthlyReading(w,'student','class',2026,12).submissionId,'latest');
});
