#!/usr/bin/env node
"use strict";
const {execFileSync}=require("node:child_process");
async function main(){
 let raw="";for await(const c of process.stdin){raw+=c;if(raw.length>4096)throw Error("payload too large");}
 const d=JSON.parse(raw);
 if(!/^[a-zA-Z0-9._-]{1,32}$/.test(d.username||""))throw Error("invalid username");
 if(typeof d.password!=="string"||d.password.length<10||d.password.length>128||/[\r\n\0]/.test(d.password))throw Error("invalid password");
 const user=d.username;
 try{execFileSync("/usr/bin/id",["-u",user],{stdio:"ignore"});}catch{execFileSync("/usr/sbin/useradd",["--no-create-home","--shell","/usr/sbin/nologin","--groups","nas-users",user],{stdio:"ignore"});}
 const input=d.password+"\n"+d.password+"\n";
 execFileSync("/usr/bin/smbpasswd",["-s","-a",user],{input,stdio:["pipe","ignore","pipe"]});
 execFileSync("/usr/bin/smbpasswd",["-e",user],{stdio:"ignore"});
 process.stdout.write("SMB user updated");
}
main().catch(e=>{process.stderr.write(String(e.message||e));process.exit(1);});
