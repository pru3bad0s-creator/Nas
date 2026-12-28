"use strict";
const {test}=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs");
const os=require("node:os");
const path=require("node:path");
const {spawn}=require("node:child_process");
const {once}=require("node:events");

test("NAS API smoke: health, list, stream, move, delete",async t=>{
 const tmp=fs.mkdtempSync(path.join(os.tmpdir(),"nas-video-"));
 const port=19000+Math.floor(Math.random()*1000);
 const child=spawn(process.execPath,[path.join(__dirname,"..","server.js")],{env:{...process.env,HOST:"127.0.0.1",PORT:String(port),NAS_DATA_DIR:tmp,NAS_CLOUD_MOUNTS:JSON.stringify({"google-drive":path.join(tmp,"not-mounted-google-drive")})},stdio:"ignore"});
 t.after(()=>{child.kill("SIGTERM");fs.rmSync(tmp,{recursive:true,force:true});});
 const base="http://127.0.0.1:"+port;
 let ready=false;
 for(let i=0;i<60;i++){try{const r=await fetch(base+"/healthz");if(r.ok){ready=true;break;}}catch{} await new Promise(r=>setTimeout(r,100));}
 assert.equal(ready,true,"server should become healthy");
 const video=path.join(tmp,"videos","sample.mp4");fs.writeFileSync(video,Buffer.from("video-test-data"));
 let storage=await fetch(base+"/api/storage").then(r=>r.json());assert.equal(storage.mode,"local");assert.equal(storage.target,"local");assert.equal(storage.options.some(x=>x.id==="cloud:google-drive"&&!x.mounted),true);\n let remoteStatus=await fetch(base+"/api/remote/status").then(r=>r.json());assert.equal(remoteStatus.configured,false);\n let denied=await fetch(base+"/api/remote/rclone-config",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({config:"[gdrive]\\ntype = drive"})});assert.equal(denied.status,503);
 let remote=await fetch(base+"/api/storage",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({target:"cloud:google-drive"})});assert.equal(remote.status,409);
 let r=await fetch(base+"/api/videos");let d=await r.json();assert.equal(d.items.length,1);
 r=await fetch(base+"/api/videos/sample.mp4/stream",{headers:{Range:"bytes=0-4"}});assert.equal(r.status,206);assert.equal(await r.text(),"video");
 r=await fetch(base+"/api/videos/move",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({source:"sample.mp4",destination:"archive/sample.mp4"})});assert.equal(r.status,200);
 assert.equal(fs.existsSync(path.join(tmp,"videos","archive","sample.mp4")),true);
 r=await fetch(base+"/api/videos/archive/sample.mp4",{method:"DELETE"});assert.equal(r.status,200);
 assert.equal(fs.existsSync(path.join(tmp,"videos","archive","sample.mp4")),false);
});
