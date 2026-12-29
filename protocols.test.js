"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
test("protocol module loads with ssh2 without root-level SFTP constants",()=>{
 const ssh2=require("ssh2");
 assert.equal(typeof ssh2.Server,"function");
 assert.equal(ssh2.sftp,undefined);
 const protocols=require("./protocols");
 assert.equal(typeof protocols.createProtocolHandler,"function");
 assert.equal(typeof protocols.startSftp,"function");
 assert.equal(typeof protocols.startHttps,"function");
});
