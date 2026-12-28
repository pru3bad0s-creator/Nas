"use strict";
const fs = require("node:fs");
const fsp = require("node:fs/promises");
const path = require("node:path");
const { pipeline } = require("node:stream/promises");

function escapeXml(value) {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&apos;"}[c]));
}
function safePath(root, raw) {
  let decoded;
  try { decoded = decodeURIComponent(raw); } catch { throw Object.assign(new Error("Ruta inválida"), { status: 400 }); }
  if (decoded.includes("\0") || decoded.includes("\\") || decoded.split("/").some(p => p === "..")) throw Object.assign(new Error("Ruta no permitida"), { status: 403 });
  const rel = decoded.replace(/^\/+/, "");
  const full = path.resolve(root, rel);
  if (full !== root && !full.startsWith(root + path.sep)) throw Object.assign(new Error("Ruta fuera del almacenamiento"), { status: 403 });
  return { full, rel };
}
async function rejectSymlinkPath(root, full) {
  const rel = path.relative(root, full);
  let current = root;
  for (const part of rel.split(path.sep).filter(Boolean)) {
    current = path.join(current, part);
    try { if ((await fsp.lstat(current)).isSymbolicLink()) throw Object.assign(new Error("No se permiten enlaces simbólicos en el almacenamiento"), {status:403}); }
    catch (e) { if (e.code === "ENOENT") break; throw e; }
  }
}
function authorized(req) {
  const user = process.env.NAS_FILE_USER || "";
  const pass = process.env.NAS_FILE_PASSWORD || "";
  if (!user || !pass) return false;
  const header = req.headers.authorization || "";
  if (!header.startsWith("Basic ")) return false;
  let pair;
  try { pair = Buffer.from(header.slice(6), "base64").toString("utf8"); } catch { return false; }
  const i = pair.indexOf(":");
  return i > 0 && pair.slice(0, i) === user && pair.slice(i + 1) === pass;
}
function send(res, status, body="", headers={}) {
  res.writeHead(status, {"X-Content-Type-Options":"nosniff","Cache-Control":"no-store",...headers});
  res.end(body);
}
function href(rel, directory, prefix="/files/") {
  const encoded = rel.split("/").filter(Boolean).map(encodeURIComponent).join("/");
  return prefix + encoded + (directory && encoded ? "/" : "");
}
function xmlEntry(rel, stat, directory, prefix) {
  const name = path.posix.basename(rel) || "/";
  const type = directory ? "<d:collection/>" : "";
  return "<d:response><d:href>" + escapeXml(href(rel, directory, prefix)) + "</d:href><d:propstat><d:prop><d:displayname>" + escapeXml(name) + "</d:displayname><d:resourcetype>" + type + "</d:resourcetype><d:getcontentlength>" + (directory ? 0 : stat.size) + "</d:getcontentlength><d:getlastmodified>" + stat.mtime.toUTCString() + "</d:getlastmodified><d:getetag>\"" + stat.size + "-" + Math.floor(stat.mtimeMs) + "\"</d:getetag></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response>";
}
async function handleFileRequest(req, res, getRoot) {
  const url = new URL(req.url, "http://localhost");
  if (!/^\/(?:files|dav)(?:\/|$)/.test(url.pathname)) return false;
  if (!["GET","HEAD","PUT","DELETE","MKCOL","PROPFIND","OPTIONS","MOVE","COPY"].includes(req.method)) {
    send(res, 405, "Method Not Allowed", {Allow:"GET, HEAD, PUT, DELETE, MKCOL, PROPFIND, OPTIONS, MOVE, COPY"}); return true;
  }
  if (!authorized(req)) {
    send(res, process.env.NAS_FILE_USER && process.env.NAS_FILE_PASSWORD ? 401 : 503,
      "Acceso de archivos no configurado", {"WWW-Authenticate":'Basic realm="NAS Files"'});
    return true;
  }
  const root = await fsp.realpath(path.resolve(await getRoot())).catch(async()=>{const p=path.resolve(await getRoot());await fsp.mkdir(p,{recursive:true});return fsp.realpath(p);});
  await fsp.mkdir(root, {recursive:true});
  const raw = url.pathname.replace(/^\/(?:files|dav)\/?/, "");
  let target;
  try { target = safePath(root, raw); } catch (e) { send(res,e.status||400,e.message); return true; }
  try {
    await rejectSymlinkPath(root,target.full);
    if (req.method === "OPTIONS") {
      send(res, 204, "", {Allow:"GET, HEAD, PUT, DELETE, MKCOL, PROPFIND, OPTIONS, MOVE, COPY",DAV:"1", "MS-Author-Via":"DAV"}); return true;
    }
    if (req.method === "PROPFIND") {
      const depth = req.headers.depth === "0" ? 0 : 1;
      const st = await fsp.stat(target.full);
      const prefix = url.pathname.startsWith("/dav") ? "/dav/" : "/files/";
      const entries = [xmlEntry(target.rel, st, st.isDirectory(), prefix)];
      if (st.isDirectory() && depth > 0) {
        for (const ent of await fsp.readdir(target.full, {withFileTypes:true})) {
          if (ent.isSymbolicLink()) continue;
          const childRel = path.posix.join(target.rel, ent.name);
          const childStat = await fsp.stat(path.join(target.full, ent.name));
          entries.push(xmlEntry(childRel, childStat, childStat.isDirectory(), prefix));
        }
      }
      send(res,207,'<?xml version="1.0" encoding="utf-8"?><d:multistatus xmlns:d="DAV:">'+entries.join("")+"</d:multistatus>",{"Content-Type":"application/xml; charset=utf-8","DAV":"1"}); return true;
    }
    if (req.method === "PUT") {
      await fsp.mkdir(path.dirname(target.full), {recursive:true});
      const temp = target.full + ".upload-" + process.pid + "-" + Date.now();
      try { await pipeline(req, fs.createWriteStream(temp,{flags:"wx",mode:0o600})); await fsp.rename(temp,target.full); }
      catch(e) { await fsp.rm(temp,{force:true}); throw e; }
      send(res,201,""); return true;
    }
    if (req.method === "MKCOL") {
      await fsp.mkdir(target.full,{recursive:false}); send(res,201,""); return true;
    }
    if (req.method === "DELETE") {
      await fsp.rm(target.full,{recursive:true,force:false}); send(res,204,""); return true;
    }
    if (req.method === "MOVE" || req.method === "COPY") {
      const destination = req.headers.destination;
      if (!destination) { send(res,400,"Falta Destination"); return true; }
      const destUrl = new URL(destination, "http://localhost");
      if (destUrl.origin !== "http://localhost" && destUrl.host !== req.headers.host) { send(res,403,"Destino externo no permitido"); return true; }
      const destRaw = destUrl.pathname.replace(/^\/(?:files|dav)\/?/,"");
      const dest = safePath(root,destRaw);
      await rejectSymlinkPath(root,dest.full);
      await fsp.mkdir(path.dirname(dest.full),{recursive:true});
      if (req.method === "MOVE") await fsp.rename(target.full,dest.full);
      else {
        const st = await fsp.stat(target.full);
        if (st.isDirectory()) await fsp.cp(target.full,dest.full,{recursive:true,errorOnExist:true});
        else await fsp.copyFile(target.full,dest.full,fs.constants.COPYFILE_EXCL);
      }
      send(res,201,""); return true;
    }
    const st = await fsp.stat(target.full);
    if (st.isDirectory()) {
      const names = (await fsp.readdir(target.full,{withFileTypes:true})).filter(e=>!e.isSymbolicLink());
      const body = "<!doctype html><meta charset=utf-8><title>NAS Files</title><h1>NAS Files</h1><ul>" + names.map(e=>"<li><a href=\""+href(path.posix.join(target.rel,e.name),e.isDirectory(),url.pathname.startsWith("/dav")?"/dav/":"/files/")+"\">"+escapeXml(e.name)+(e.isDirectory()?"/":"")+"</a></li>").join("") + "</ul>";
      send(res,200,req.method==="HEAD"?"":body,{"Content-Type":"text/html; charset=utf-8"}); return true;
    }
    if (req.method === "HEAD") { send(res,200,"",{"Content-Length":st.size,"Last-Modified":st.mtime.toUTCString()}); return true; }
    res.writeHead(200,{"Content-Length":st.size,"Last-Modified":st.mtime.toUTCString(),"Content-Type":"application/octet-stream","X-Content-Type-Options":"nosniff"});
    fs.createReadStream(target.full).pipe(res); return true;
  } catch(e) {
    const status = e.code==="ENOENT"?404:e.code==="EEXIST"?405:e.code==="EACCES"||e.code==="EPERM"?403:e.status||500;
    if (!res.headersSent) send(res,status,status===404?"No encontrado":status===403?"Acceso denegado":e.message);
    else res.destroy(e);
    return true;
  }
}
module.exports = { handleFileRequest };
