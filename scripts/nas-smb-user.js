#!/usr/bin/env node
"use strict";
const fs=require("node:fs");
const path=require("node:path");
const {execFileSync}=require("node:child_process");
async function readInput(){let raw="";for await(const c of process.stdin){raw+=c;if(raw.length>1024*1024)throw Error("payload too large");}return JSON.parse(raw);}
async function main(){
 const d=await readInput();
 if(d.action==="rclone-config"){
  if(typeof d.config!=="string"||d.config.length<20||d.config.length>900000||!/^\s*\[[^\]]+\]/m.test(d.config))throw Error("invalid rclone config");
  const file=path.resolve(typeof d.config_file==="string"&&d.config_file?d.config_file:"/var/lib/nas-video/rclone/rclone.conf");
  const dir=path.dirname(file);fs.mkdirSync(dir,{recursive:true,mode:0o700});
  const tmp=file+"."+process.pid+".tmp";
  try {
   fs.writeFileSync(tmp,d.config,{mode:0o600});fs.chmodSync(tmp,0o600);
   const remotes=execFileSync("/usr/bin/rclone",["listremotes","--config",tmp],{encoding:"utf8",timeout:30000}).trim().split("\n").filter(Boolean);
   if(!remotes.length)throw Error("No se encontraron remotos válidos en rclone.conf");
   fs.renameSync(tmp,file);fs.chmodSync(file,0o600);
   process.stdout.write(JSON.stringify({remotes,config_file:file}));return;
  } finally {try{fs.unlinkSync(tmp)}catch{}}
 }
 if(d.action==="smb-user"||!d.action){
  if(!/^[a-zA-Z0-9._-]{1,32}$/.test(d.username||""))throw Error("invalid username");
  if(typeof d.password!=="string"||d.password.length<10||d.password.length>128||/[\r\n\0]/.test(d.password))throw Error("invalid password");
  const user=d.username;
  try{execFileSync("/usr/bin/id",["-u",user],{stdio:"ignore"});}catch{execFileSync("/usr/sbin/useradd",["--no-create-home","--shell","/usr/sbin/nologin",user],{stdio:"ignore"});}execFileSync("/usr/sbin/usermod",["-aG","nas-users",user],{stdio:"ignore"});
  const input=d.password+"\n"+d.password+"\n";
  execFileSync("/usr/bin/smbpasswd",["-s","-a",user],{input,stdio:["pipe","ignore","pipe"]});
  execFileSync("/usr/bin/smbpasswd",["-e",user],{stdio:"ignore"});
  process.stdout.write("SMB user updated");return;
 }
 throw Error("unsupported action");
}
main().catch(e=>{process.stderr.write(String(e.message||e));process.exit(1);});
