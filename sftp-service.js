"use strict";
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const crypto = require("node:crypto");
const {Server, sftp:{OPEN_MODE, STATUS_CODE}} = require("ssh2");

function safe(root, value) {
  const raw = String(value || "").replace(/\\/g,"/");
  if (raw.includes("\0") || raw.split("/").some(x => x === "..")) throw Error("Invalid path");
  const full = path.resolve(root, "." + (raw.startsWith("/") ? raw : "/" + raw));
  if (full !== root && !full.startsWith(root + path.sep)) throw Error("Path outside storage");
  let current=root;
  for(const part of path.relative(root,full).split(path.sep).filter(Boolean)){current=path.join(current,part);try{if(fs.lstatSync(current).isSymbolicLink())throw Error("Symbolic links are not allowed");}catch(e){if(e.code==="ENOENT")break;throw e;}}
  return full;
}
function attrs(st) {
  return {mode:st.mode,uid:process.getuid?.()||0,gid:process.getgid?.()||0,size:st.size,atime:Math.floor(st.atimeMs/1000),mtime:Math.floor(st.mtimeMs/1000)};
}
function status(stream,id,code=STATUS_CODE.OK,message="") { stream.status(id,code,message,"en"); }
function safeEqual(a,b){const x=Buffer.from(String(a)),y=Buffer.from(String(b)),same=x.length===y.length;const target=same?y:Buffer.alloc(x.length);return crypto.timingSafeEqual(x,target)&&same;}
async function startSftp(getRoot) {
  if (process.env.NAS_SFTP_ENABLED !== "true") return null;
  const user = process.env.NAS_SFTP_USER || "";
  const password = process.env.NAS_SFTP_PASSWORD || "";
  const port = Number(process.env.NAS_SFTP_PORT || 2222);
  const host = process.env.NAS_SFTP_HOST || "0.0.0.0";
  if (!user || password.length < 12) throw Error("SFTP requires NAS_SFTP_USER and NAS_SFTP_PASSWORD (minimum 12 characters)");
  const dataDir = path.resolve(process.env.NAS_DATA_DIR || path.join(__dirname,"data"));
  await fsp.mkdir(dataDir,{recursive:true});
  const keyFile = path.resolve(process.env.NAS_SFTP_HOST_KEY || path.join(dataDir,"sftp_host_ed25519"));
  try { await fsp.access(keyFile); }
  catch {
    const pair = crypto.generateKeyPairSync("ed25519",{privateKeyEncoding:{type:"pkcs8",format:"pem"},publicKeyEncoding:{type:"spki",format:"pem"}});
    await fsp.writeFile(keyFile,pair.privateKey,{mode:0o600,flag:"wx"});
  }
  await fsp.chmod(keyFile,0o600);
  const key = await fsp.readFile(keyFile);
  const server = new Server({hostKeys:[key],identification:"NAS-Video-SFTP"}, client => {
    client.on("authentication", ctx => {
      const okU=safeEqual(ctx.username||"",user);
      const okP=safeEqual(ctx.password||"",password);
      if(ctx.method==="password"&&okU&&okP) ctx.accept(); else ctx.reject();
    });
    client.on("ready", () => {
      client.on("session", accept => {
        const session=accept();
        session.on("sftp", acceptSftp => {
          const sftp=acceptSftp(), handles=new Map();
          let next=1;
          const handle=fn=>{const b=Buffer.alloc(4);b.writeUInt32BE(next,0);handles.set(String(next++),fn);return b;};
          const getHandle=b=>handles.get(String(b.readUInt32BE(0)));
          const fail=(id,e)=>status(sftp,id,e.code==="ENOENT"?STATUS_CODE.NO_SUCH_FILE:e.code==="EACCES"||e.code==="EPERM"?STATUS_CODE.PERMISSION_DENIED:STATUS_CODE.FAILURE,e.message);
          sftp.on("REALPATH",(id,p)=>{try{const full=safe("/",p);sftp.name(id,[{filename:full,longname:full,attrs:{mode:0o40755}}]);}catch(e){fail(id,e);}})
            .on("OPEN",async(id,p,flags)=>{
              try{
                const root=path.resolve(await getRoot()), full=safe(root,p);
                const read=Boolean(flags&OPEN_MODE.READ),write=Boolean(flags&OPEN_MODE.WRITE),create=Boolean(flags&OPEN_MODE.CREAT),exclusive=Boolean(flags&OPEN_MODE.EXCL),truncate=Boolean(flags&OPEN_MODE.TRUNC);
                if(!read&&!write)throw Error("Invalid open mode");
                let mode=write?(read?"r+":"r+"):"r";
                if(write&&append){if(!create)await fsp.access(full);mode=read?"a+":"a";}
                else if(write&&truncate)mode=read?"w+":"w";
                if(write&&create&&exclusive)mode=read?"wx+":"wx";
                let fh;
                try{fh=await fsp.open(full,mode,0o600);}
                catch(e){if(e.code!=="ENOENT"||!create||exclusive||!write)throw e;fh=await fsp.open(full,read?"w+":"w",0o600);}
                sftp.handle(id,handle({type:"file",fh,full}));
              }catch(e){fail(id,e);}
            })
            .on("CLOSE",async(id,b)=>{try{const h=getHandle(b);if(!h)throw Error("Invalid handle");if(h.fh)await h.fh.close();handles.delete(String(b.readUInt32BE(0)));status(sftp,id);}catch(e){fail(id,e);}})
            .on("READ",async(id,b,offset,length)=>{try{const h=getHandle(b);if(!h?.fh)throw Error("Invalid file handle");const buf=Buffer.alloc(Math.min(length,262144));const {bytesRead}=await h.fh.read(buf,0,buf.length,offset);if(!bytesRead)sftp.status(id,STATUS_CODE.EOF);else sftp.data(id,buf.subarray(0,bytesRead));}catch(e){fail(id,e);}})
            .on("WRITE",async(id,b,offset,data)=>{try{const h=getHandle(b);if(!h?.fh)throw Error("Invalid file handle");await h.fh.write(data,0,data.length,offset);status(sftp,id);}catch(e){fail(id,e);}})
            .on("STAT",async(id,p)=>{try{sftp.attrs(id,attrs(await fsp.stat(safe(path.resolve(await getRoot()),p))));}catch(e){fail(id,e);}})
            .on("LSTAT",async(id,p)=>{try{sftp.attrs(id,attrs(await fsp.lstat(safe(path.resolve(await getRoot()),p))));}catch(e){fail(id,e);}})
            .on("FSTAT",async(id,b)=>{try{const h=getHandle(b);if(!h?.fh)throw Error("Invalid file handle");sftp.attrs(id,attrs(await h.fh.stat()));}catch(e){fail(id,e);}})
            .on("OPENDIR",async(id,p)=>{try{const full=safe(path.resolve(await getRoot()),p),names=await fsp.readdir(full);sftp.handle(id,handle({type:"dir",full,names,index:0}));}catch(e){fail(id,e);}})
            .on("READDIR",async(id,b)=>{try{const h=getHandle(b);if(!h||h.type!=="dir")throw Error("Invalid directory handle");if(h.index>=h.names.length){sftp.status(id,STATUS_CODE.EOF);return;}const batch=h.names.slice(h.index,h.index+100);h.index+=batch.length;const list=[];for(const filename of batch){const st=await fsp.lstat(path.join(h.full,filename));list.push({filename,longname:filename,attrs:attrs(st)});}sftp.name(id,list);}catch(e){fail(id,e);}})
            .on("MKDIR",async(id,p)=>{try{await fsp.mkdir(safe(path.resolve(await getRoot()),p),{recursive:false,mode:0o700});status(sftp,id);}catch(e){fail(id,e);}})
            .on("RMDIR",async(id,p)=>{try{await fsp.rmdir(safe(path.resolve(await getRoot()),p));status(sftp,id);}catch(e){fail(id,e);}})
            .on("REMOVE",async(id,p)=>{try{await fsp.unlink(safe(path.resolve(await getRoot()),p));status(sftp,id);}catch(e){fail(id,e);}})
            .on("RENAME",async(id,a,b)=>{try{const root=path.resolve(await getRoot()),src=safe(root,a),dst=safe(root,b);await fsp.mkdir(path.dirname(dst),{recursive:true});await fsp.rename(src,dst);status(sftp,id);}catch(e){fail(id,e);}})
            .on("SETSTAT",async(id,p,a)=>{try{const full=safe(path.resolve(await getRoot()),p);if(a.permissions)await fsp.chmod(full,a.permissions&0o777);if(a.atime!==undefined||a.mtime!==undefined){const st=await fsp.stat(full);await fsp.utimes(full,a.atime??st.atimeMs/1000,a.mtime??st.mtimeMs/1000);}status(sftp,id);}catch(e){fail(id,e);}})
            .on("FSETSTAT",async(id,b,a)=>{try{const h=getHandle(b);if(!h?.fh)throw Error("Invalid file handle");if(a.permissions)await h.fh.chmod(a.permissions&0o777);status(sftp,id);}catch(e){fail(id,e);}});
        });
      });
    });
  });
  await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,host,resolve);});
  console.log("[NAS] SFTP listening on "+host+":"+port);
  return server;
}
module.exports={startSftp};
