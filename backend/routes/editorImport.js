// Isolated import-only LibreOffice normalization. Never converts DOCX to HTML.
const express=require('express');
const fs=require('fs/promises');
const path=require('path');
const os=require('os');
const {managedSpawn:spawn,stopTree}=require('../utils/jobContext');
const {pathToFileURL}=require('url');
const libreoffice=require('../converters/libreoffice');
const {EDITOR_UPLOAD_BYTES}=require('../services/uploadPolicies');
let running=0;
module.exports=function editorImport(upload){
  const router=express.Router();
  router.use(require('./editorExport')(upload));
  router.post('/docx',upload.single('file'),upload.wrap(async(req,res)=>{
    let dir,child,release=false;
    const abort=()=>{if(child)void stopTree(child);};
    req.on('aborted',abort);res.on('close',abort);
    try{
      if(!req.file)return res.status(400).json({error:'Choose a DOC, ODT or RTF document.'});
      const ext=path.extname(req.file.originalname).toLowerCase();
      if(!['.doc','.odt','.rtf'].includes(ext))return res.status(400).json({error:'Only DOC, ODT and RTF files require conversion.'});
      if(req.file.size>EDITOR_UPLOAD_BYTES)return res.status(413).json({error:'The Word document exceeds the 25 MB import limit.'});
      if(running>=2)return res.status(429).json({error:'The document import service is busy. Please try again shortly.'});
      running++;release=true;
      dir=await fs.mkdtemp(path.join(os.tmpdir(),'zipdrop-native-import-'));
      const input=path.join(dir,'input'+ext),output=path.join(dir,'input.docx');
      if(req.file.buffer)await fs.writeFile(input,req.file.buffer);else await fs.copyFile(req.file.path,input);
      const executable=libreoffice.requireLibreOffice('native-docx-import');
      await new Promise((resolve,reject)=>{
        child=spawn(executable,[`-env:UserInstallation=${pathToFileURL(path.join(dir,'profile')).href}`,'--headless','--norestore','--nodefault','--nolockcheck','--convert-to','docx:Office Open XML Text','--outdir',dir,input],{windowsHide:true,stdio:'ignore'});
        const timer=setTimeout(()=>{child.jobError=Object.assign(new Error('Document conversion timed out.'),{status:504,code:'PROCESSING_TIMEOUT'});abort();},55000);
        child.once('error',error=>{clearTimeout(timer);reject(error);});
        child.once('close',code=>{clearTimeout(timer);child.jobError?reject(child.jobError):code===0?resolve():reject(new Error('LibreOffice could not convert this document.'));});
      });
      const bytes=await fs.readFile(output);
      if(bytes.length>EDITOR_UPLOAD_BYTES)throw new Error('Converted document exceeds the 25 MB import limit.');
      res.set({'Content-Type':'application/vnd.openxmlformats-officedocument.wordprocessingml.document','Cache-Control':'no-store'}).send(bytes);
    }catch(error){if(!res.headersSent&&!res.destroyed)res.status(error.status||422).json({error:error.message==='ENOENT'?'Document conversion did not produce a DOCX file.':error.message||'Unable to convert this document.'});}
    finally{
      req.off('aborted',abort);res.off('close',abort);if(release)running--;
      if(dir)await fs.rm(dir,{recursive:true,force:true});
      if(req.file?.path)await fs.unlink(req.file.path).catch(()=>{});
    }
  }));
  return router;
};
