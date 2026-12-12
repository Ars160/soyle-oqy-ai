import 'dotenv/config';
import {createClient} from '@supabase/supabase-js';
import WebSocket from 'ws';
import assert from 'node:assert/strict';
const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
const options={auth:{persistSession:false,autoRefreshToken:false},realtime:{transport:WebSocket}};
const admin=createClient(url,process.env.SUPABASE_SERVICE_ROLE_KEY,options);
const check=r=>{if(r.error)throw new Error(r.error.code||r.error.message);return r.data;};
const profiles=check(await admin.from('profiles').select('*'));
assert.equal(profiles.length,2);
for(const table of ['classes','class_members','submissions','reviews','vocabulary','reading_measurements','learning_rewards'])assert.equal(check(await admin.from(table).select('*')).length,0,table);
const authUsers=check(await admin.auth.admin.listUsers()).users;
const tokens={};
for(const p of profiles){
 const user=authUsers.find(u=>u.id===p.id);
 const client=createClient(url,process.env.VITE_SUPABASE_ANON_KEY||process.env.SUPABASE_ANON_KEY||process.env.VITE_SUPABASE_PUBLISHABLE_KEY,options);
 const login=check(await client.auth.signInWithPassword({email:user.email,password:'123456789'}));
 tokens[p.role]=login.session.access_token;
}
async function api(route,method='GET',body,role='teacher'){
 const response=await fetch('http://127.0.0.1:3001/api/'+route,{method,headers:{Authorization:'Bearer '+tokens[role],'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined});
 const data=await response.json();assert.equal(response.ok,true,JSON.stringify(data));return data;
}
const teacher=profiles.find(p=>p.role==='teacher'),student=profiles.find(p=>p.role==='student');
assert.equal((await api('students/unassigned')).profiles[0].id,student.id);
await api('profile/'+teacher.id,'PATCH',{name:teacher.full_name});
await api('profile/'+teacher.id+'/password','PATCH',{currentPassword:'123456789',password:'123456789'});
const relogin=createClient(url,process.env.VITE_SUPABASE_PUBLISHABLE_KEY,options);
tokens.teacher=check(await relogin.auth.signInWithPassword({email:authUsers.find(u=>u.id===teacher.id).email,password:'123456789'})).session.access_token;
await api('students/'+student.id,'PATCH',{name:student.full_name,password:'123456789'});
const classroom=check(await admin.from('classes').insert({teacher_id:teacher.id,name:'QA reset verification',grade:1}).select().single());
try{
 await api('students/'+student.id+'/assign','PATCH',{classId:classroom.id});
 assert.equal(check(await admin.from('class_members').select('*').eq('student_id',student.id)).length,1);
}finally{
 check(await admin.from('class_members').delete().eq('class_id',classroom.id));
 check(await admin.from('classes').delete().eq('id',classroom.id));
}
assert.equal((await api('students/unassigned')).profiles.length,1);
console.log(JSON.stringify({bothLogins:true,nameUpdates:true,studentReassignment:true,finalClasses:0,finalLearningData:0}));
