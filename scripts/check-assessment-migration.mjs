// Read-only cloud schema check. No AI request or learning data mutation.
import 'dotenv/config';
import {readFile} from 'node:fs/promises';
import {createClient} from '@supabase/supabase-js';
import WebSocket from 'ws';
const credentials=JSON.parse(await readFile('.local-teacher.json','utf8'));
const db=createClient(process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL,process.env.SUPABASE_PUBLISHABLE_KEY||process.env.VITE_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false},realtime:{transport:WebSocket}});
const login=await db.auth.signInWithPassword(credentials);if(login.error)throw new Error('Teacher login failed');
const result=await db.from('reading_measurements').select('measurement_basis,wpm');
if(result.error)throw new Error('Assessment basis migration unavailable: '+result.error.code);
if(result.data.some(r=>!['legacy','correct_60s'].includes(r.measurement_basis)))throw new Error('Unexpected measurement basis');
console.log(JSON.stringify({schemaReady:true,historicalRows:result.data.filter(r=>r.measurement_basis==='legacy').length,actual60SecondRows:result.data.filter(r=>r.measurement_basis==='correct_60s').length,readOnly:true}));
