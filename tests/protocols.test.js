"use strict";
const test=require("node:test"),assert=require("node:assert/strict"),fs=require("node:fs/promises"),os=require("node:os"),path=require("node:path"),http=require("node:http");
const {createProtocolHandler}=require("../protocols");
test("WebDAV requires credentials and supports PUT/GET",async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nas-dav-"));process.env.NAS_WEBDAV_USER="tester";process.env.NAS_WEBDAV_PASSWORD="test-password";
 const server=http.createServer(createProtocolHandler(()=>root));await new Promise(r=>server.listen(0,"127.0.0.1",r));t.after(async()=>{await new Promise(r=>server.close(r));await fs.rm(root,{recursive:true,force:true});});
 const base="http://127.0.0.1:"+server.address().port+"/dav/",auth="Basic "+Buffer.from("tester:test-password").toString("base64");
 let res=await fetch(base+"hello.txt",{method:"PUT",headers:{Authorization:auth},body:"NAS test"});assert.equal(res.status,201);
 res=await fetch(base+"hello.txt",{headers:{Authorization:auth}});assert.equal(res.status,200);assert.equal(await res.text(),"NAS test");
 res=await fetch(base+"hello.txt");assert.equal(res.status,401);
});
test("WebDAV rejects path traversal",async t=>{
 const root=await fs.mkdtemp(path.join(os.tmpdir(),"nas-dav-safe-"));process.env.NAS_WEBDAV_USER="tester";process.env.NAS_WEBDAV_PASSWORD="test-password";
 const server=http.createServer(createProtocolHandler(()=>root));await new Promise(r=>server.listen(0,"127.0.0.1",r));t.after(async()=>{await new Promise(r=>server.close(r));await fs.rm(root,{recursive:true,force:true});});
 const auth="Basic "+Buffer.from("tester:test-password").toString("base64");
 const res=await fetch("http://127.0.0.1:"+server.address().port+"/dav/%2e%2e/escape",{headers:{Authorization:auth}});assert.notEqual(res.status,200);
});
