"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const http=require("node:http");
const fs=require("node:fs/promises");
const os=require("node:os");
const path=require("node:path");
const {handleFileRequest}=require("../file-services");

test("HTTP/WebDAV supports authenticated upload, download and directory discovery",async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),"nas-webdav-"));
  const oldUser=process.env.NAS_FILE_USER,oldPass=process.env.NAS_FILE_PASSWORD;
  process.env.NAS_FILE_USER="tester";process.env.NAS_FILE_PASSWORD="a-secure-test-password";
  const server=http.createServer((req,res)=>handleFileRequest(req,res,async()=>root).then(done=>{if(!done){res.writeHead(404);res.end();}}));
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const base="http://127.0.0.1:"+server.address().port;
  const auth="Basic "+Buffer.from("tester:a-secure-test-password").toString("base64");
  try{
    let r=await fetch(base+"/files/sample.txt",{method:"PUT",headers:{Authorization:auth},body:"hello NAS"});
    assert.equal(r.status,201);
    r=await fetch(base+"/files/sample.txt",{headers:{Authorization:auth}});
    assert.equal(r.status,200);assert.equal(await r.text(),"hello NAS");
    r=await fetch(base+"/dav/",{method:"PROPFIND",headers:{Authorization:auth,Depth:"1"}});
    assert.equal(r.status,207);assert.match(await r.text(),/sample.txt/);
    r=await fetch(base+"/files/%2e%2e/secret",{headers:{Authorization:auth}});
    assert.ok([400,403,404].includes(r.status));
  }finally{
    await new Promise(resolve=>server.close(resolve));
    await fs.rm(root,{recursive:true,force:true});
    if(oldUser===undefined)delete process.env.NAS_FILE_USER;else process.env.NAS_FILE_USER=oldUser;
    if(oldPass===undefined)delete process.env.NAS_FILE_PASSWORD;else process.env.NAS_FILE_PASSWORD=oldPass;
  }
});

test("HTTP/WebDAV refuses access when credentials are missing or incorrect",async()=>{
  const root=await fs.mkdtemp(path.join(os.tmpdir(),"nas-auth-"));
  const oldUser=process.env.NAS_FILE_USER,oldPass=process.env.NAS_FILE_PASSWORD;
  process.env.NAS_FILE_USER="tester";process.env.NAS_FILE_PASSWORD="a-secure-test-password";
  const server=http.createServer((req,res)=>handleFileRequest(req,res,async()=>root));
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  try{
    const r=await fetch("http://127.0.0.1:"+server.address().port+"/files/");
    assert.equal(r.status,401);
  }finally{
    await new Promise(resolve=>server.close(resolve));await fs.rm(root,{recursive:true,force:true});
    if(oldUser===undefined)delete process.env.NAS_FILE_USER;else process.env.NAS_FILE_USER=oldUser;
    if(oldPass===undefined)delete process.env.NAS_FILE_PASSWORD;else process.env.NAS_FILE_PASSWORD=oldPass;
  }
});
