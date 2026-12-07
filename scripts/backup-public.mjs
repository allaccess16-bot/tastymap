// 공개(anon) 권한으로 읽을 수 있는 테이블과 Storage 목록 백업. 사용: node scripts/backup-public.mjs backups/<날짜>
import { createClient } from "@supabase/supabase-js";
import fs from "fs";
const env = Object.fromEntries(fs.readFileSync(".env.local","utf8").split("\n").filter(l=>l.includes("=")).map(l=>[l.slice(0,l.indexOf("=")),l.slice(l.indexOf("=")+1).trim()]));
const sb = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
const all = async (t, cols="*") => { let out=[], i=0; for(;;){ const {data,error}=await sb.from(t).select(cols).order("id").range(i,i+999); if(error) throw error; out=out.concat(data); if(data.length<1000) break; i+=1000;} return out; };
const dir = process.argv[2]; fs.mkdirSync(dir,{recursive:true});
const res = {
  restaurants: await all("restaurants"),
  reviews_public: await all("reviews","id,restaurant_id,nickname,rating,comment,visit_purpose,photo_url,photo_thumb_url,created_at"),
  menu_items: await all("menu_items"),
  menu_photos: await all("menu_photos"),
};
for (const [k,v] of Object.entries(res)) { fs.writeFileSync(`${dir}/${k}.json`, JSON.stringify(v)); console.log(k, v.length); }
const { data: files } = await sb.storage.from("photos").list("uploads", { limit: 1000 });
fs.writeFileSync(`${dir}/storage_uploads_list.json`, JSON.stringify(files)); console.log("storage files", files?.length);
