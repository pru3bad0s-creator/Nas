"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const fs=require("node:fs/promises");
const os=require("node:os");
const path=require("node:path");
const net=require("node:net");
const {spawn}=require("node:child_process");

async function freePort(){
  const s=net.createServer();
  await new Promise((resolve,reject)=>s.once("error",reject).listen(0,"127.0.0.1",resolve));
  const port=s.address().port;
  await new Promise(resolve=>s.close(resolve));
  return port;
}
async function waitFor(url,child){
  for(let i=0;i<80;i++){
    if(child.exitCode!==null)throw new Error("NAS exited before becoming ready");
    try{const r=await fetch(url);if(r.ok)return;}catch{}
    await new Promise(r=>setTimeout(r,100));
  }
  throw new Error("NAS did not become ready");
}
function startNas(port,dataDir,token){
  return spawn(process.execPath,["server.js"],{
    cwd:path.resolve(__dirname,".."),
    env:{...process.env,HOST:"127.0.0.1",PORT:String(port),NAS_DATA_DIR:dataDir,NAS_ADMIN_TOKEN:token,SFTP_ENABLED:"false"},
    stdio:["ignore","ignore","pipe"]
  });
}
test("changing storage target preserves saved service credentials",async t=>{
  const dataDir=await fs.mkdtemp(path.join(os.tmpdir(),"nas-settings-"));
  const port=await freePort(),token="test-admin-token-strong";
  const base="http://127.0.0.1:"+port;
  let child=startNas(port,dataDir,token);
  t.after(async()=>{
    if(child&&!child.killed){child.kill("SIGTERM");await new Promise(resolve=>child.once("exit",resolve));}
    await fs.rm(dataDir,{recursive:true,force:true});
  });
  await waitFor(base+"/healthz",child);
  const auth={Authorization:"Bearer "+token,"Content-Type":"application/json"};
  let r=await fetch(base+"/api/services/config",{method:"PUT",headers:auth,body:JSON.stringify({
    webdav:{enabled:true,user:"dav-user",password:"dav-password"},
    https:{enabled:false,port:3443,keyFile:"",certFile:""},
    sftp:{enabled:false,port:2222,user:"",password:"",hostKey:""}
  })});
  assert.equal(r.status,200);
  r=await fetch(base+"/api/storage",{method:"PUT",headers:{"Content-Type":"application/json"},body:JSON.stringify({target:"local"})});
  assert.equal(r.status,200);
  child.kill("SIGTERM");
  await new Promise(resolve=>child.once("exit",resolve));
  child=startNas(port,dataDir,token);
  await waitFor(base+"/healthz",child);
  r=await fetch(base+"/api/services/config",{headers:auth});
  assert.equal(r.status,200);
  const config=await r.json();
  assert.equal(config.webdav.enabled,true);
  assert.equal(config.webdav.user,"dav-user");
  assert.equal(config.webdav.passwordConfigured,true);
  r=await fetch(base+"/api/services/config",{method:"PUT",headers:auth,body:JSON.stringify({webdav:{enabled:true,user:"dav-user",password:""},https:{enabled:false,port:3443,keyFile:"",certFile:""},sftp:{enabled:false,port:2222,user:"",password:"",hostKey:""}})});
  assert.equal(r.status,200,"blank password should preserve the stored secret");
  r=await fetch(base+"/api/services/config",{headers:auth});
  assert.equal((await r.json()).webdav.passwordConfigured,true);
});
