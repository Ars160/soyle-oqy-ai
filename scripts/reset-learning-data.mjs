// Explicit user-authorized test reset. Default: inventory only. --apply requires a local backup first.
import 'dotenv/config';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {createClient} from '@supabase/supabase-js';
import WebSocket from 'ws';
const saved=JSON.parse(await readFile('.local-teacher.json','utf8'));
const admin=createClient(process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL,process.env.SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false},realtime:{transport:WebSocket}});
const check=r=>{if(r.error)throw new Error('Reset check failed: '+(r.error.code||r.error.status||'request'));return r.data;};
const tables=['profiles','classes','class_members','tasks','submissions','reviews','vocabulary','exercises','reading_measurements','task_overrides','legacy_records','class_levels','word_progress','learning_rewards'];
const rows=Object.fromEntries(await Promise.all(tables.map(async table=>[table,check(await admin.from(table).select('*'))])));
const teacher=rows.profiles.find(p=>p.id===saved.userId&&p.role==='teacher');if(!teacher)throw new Error('Expected teacher not found');
const students=rows.profiles.filter(p=>p.role==='student');
if(rows.profiles.length!==2||students.length!==1)throw new Error('Reset is restricted to exactly the two authorized accounts');
const student=students[0];
const authInventory=check(await admin.auth.admin.listUsers({page:1,perPage:1000})).users;
if(authInventory.length!==2||authInventory.some(u=>![teacher.id,student.id].includes(u.id)))throw new Error('Unexpected auth accounts; reset stopped');
if(rows.classes.some(c=>c.teacher_id!==teacher.id))throw new Error('Unexpected class owner; reset stopped');
const teacherAuth=check(await admin.auth.admin.getUserById(teacher.id)).user;
const studentAuth=check(await admin.auth.admin.getUserById(student.id)).user;
if(teacherAuth.email!==saved.email)throw new Error('Teacher login mismatch');
const report={accounts:[{role:'teacher',name:teacher.full_name,login:teacherAuth.email},{role:'student',name:student.full_name,login:studentAuth.email?.split('@')[0]}],classesToRemove:rows.classes.length,libraryTasksToKeep:rows.tasks.filter(t=>!t.class_id&&!t.created_by).length,customTasksToRemove:rows.tasks.filter(t=>t.class_id||t.created_by).length,counts:Object.fromEntries(tables.filter(t=>!['profiles','tasks'].includes(t)).map(t=>[t,rows[t].length]))};
console.log(JSON.stringify(report));
if(!process.argv.includes('--apply'))process.exit(0);
// The user selected: delete classes too, keep both logins, reset both passwords to 123456789.
const backup=path.resolve('.qa','reset-backup-'+new Date().toISOString().replace(/[:.]/g,'-'));
await mkdir(backup,{recursive:true});
await writeFile(path.join(backup,'database.json'),JSON.stringify({rows,accounts:[teacherAuth,studentAuth].map(u=>({id:u.id,email:u.email,app_metadata:u.app_metadata,user_metadata:u.user_metadata}))},null,2));
const assets=[];
async function walk(bucket,prefix=''){
 let offset=0;
 while(true){const batch=check(await admin.storage.from(bucket).list(prefix,{limit:100,offset}));for(const item of batch){const key=prefix?prefix+'/'+item.name:item.name;if(item.id)assets.push({bucket,key});else await walk(bucket,key);}if(batch.length<100)break;offset+=100;}
}
for(const bucket of ['audio','learning-assets'])await walk(bucket);
await writeFile(path.join(backup,'storage-index.json'),JSON.stringify(assets,null,2));
for(const asset of assets){const target=path.resolve(backup,'storage',asset.bucket,asset.key);if(!target.startsWith(backup+path.sep))throw new Error('Invalid backup object path');await mkdir(path.dirname(target),{recursive:true});const blob=check(await admin.storage.from(asset.bucket).download(asset.key));await writeFile(target,Buffer.from(await blob.arrayBuffer()));}
// Establish a server-controlled owner link before deleting class membership.
check(await admin.auth.admin.updateUserById(student.id,{app_metadata:{...studentAuth.app_metadata,soyle_teacher_id:teacher.id},password:'123456789'}));
check(await admin.auth.admin.updateUserById(teacher.id,{password:'123456789'}));
for(const table of ['learning_rewards','word_progress','reviews','submissions','exercises','reading_measurements','class_levels','task_overrides','legacy_records','vocabulary']){
 const key=table==='reviews'?'submission_id':table==='word_progress'?'vocabulary_id':table==='task_overrides'?'class_id':'id';const ids=[...new Set(rows[table].map(r=>r[key]))];
 for(let i=0;i<ids.length;i+=100)check(await admin.from(table).delete().in(key,ids.slice(i,i+100)));
}
const custom=rows.tasks.filter(t=>t.class_id||t.created_by).map(t=>t.id);if(custom.length)check(await admin.from('tasks').delete().in('id',custom));
const classes=rows.classes.map(c=>c.id);if(classes.length){check(await admin.from('class_members').delete().in('class_id',classes));check(await admin.from('classes').delete().in('id',classes));}
for(const bucket of ['audio','learning-assets']){const keys=assets.filter(a=>a.bucket===bucket).map(a=>a.key);for(let i=0;i<keys.length;i+=100)check(await admin.storage.from(bucket).remove(keys.slice(i,i+100)));}
for(const p of [teacher,student]){const full_name=/\p{L}/u.test(p.full_name||'')?p.full_name:p.role==='teacher'?'Мұғалім':'Оқушы';check(await admin.from('profiles').update({full_name}).eq('id',p.id));}
await writeFile('.local-teacher.json',JSON.stringify({...saved,password:'123456789'},null,2));
const counts={};for(const table of tables){const result=await admin.from(table).select('*',{count:'exact',head:true});check(result);counts[table]=result.count;}
if(counts.profiles!==2||counts.classes!==0||counts.class_members!==0||counts.submissions!==0||counts.vocabulary!==0)throw new Error('Reset verification failed');
console.log(JSON.stringify({resetComplete:true,counts,backedUpFiles:assets.length,backupDirectory:backup,passwordsReset:true,accountsPreserved:true}));
