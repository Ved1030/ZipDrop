const {EDITOR_UPLOAD_BYTES}=require('../services/uploadPolicies');
const express=require('express'),fs=require('fs/promises'),os=require('os'),path=require('path'),{managedSpawn:spawn,stopTree}=require('../utils/jobContext'),{pathToFileURL}=require('url');
const libreoffice=require('../converters/libreoffice');let active=0;
module.exports=function editorExport(upload){const router=express.Router();router.post('/export',upload.single('file'),upload.wrap(async(req,res)=>{
 let directory,processJob,timer,slot=false;
 const abort=()=>{if(processJob)void stopTree(processJob);};req.on('aborted',abort);res.on('close',abort);
 try{
  const formats={pdf:['pdf:writer_pdf_Export','application/pdf'],doc:['doc:MS Word 97','application/msword'],odt:['odt','application/vnd.oasis.opendocument.text'],rtf:['rtf','application/rtf']},format=String(req.body?.format||'');
  if(!req.file||!formats[format]||!req.file.originalname.toLowerCase().endsWith('.docx'))return res.status(400).json({error:'Choose a DOCX and a supported export format.'});
  if(req.file.size>EDITOR_UPLOAD_BYTES)return res.status(413).json({error:'The DOCX exceeds the 25 MB conversion limit.'});
  if(active>=2)return res.status(429).json({error:'Document conversion is busy. Please try again shortly.'});active++;slot=true;
  directory=await fs.mkdtemp(path.join(os.tmpdir(),'zipdrop-export-'));const input=path.join(directory,'document.docx'),output=path.join(directory,'document.'+format);
  if(req.file.buffer)await fs.writeFile(input,req.file.buffer);else await fs.copyFile(req.file.path,input);
  await new Promise((resolve,reject)=>{processJob=spawn(libreoffice.requireLibreOffice('editor-export'),[`-env:UserInstallation=${pathToFileURL(path.join(directory,'profile')).href}`,'--headless','--norestore','--nodefault','--convert-to',formats[format][0],'--outdir',directory,input],{windowsHide:true,stdio:'ignore'});timer=setTimeout(()=>{processJob.jobError=Object.assign(new Error('Export conversion timed out.'),{status:504,code:'PROCESSING_TIMEOUT'});abort();},55000);processJob.once('error',reject);processJob.once('close',code=>processJob.jobError?reject(processJob.jobError):code===0?resolve():reject(new Error('LibreOffice could not convert the document.')));});
  const bytes=await fs.readFile(output);if(!bytes.length)throw new Error('Conversion produced an empty file.');res.set({'Content-Type':formats[format][1],'Content-Length':bytes.length,'Cache-Control':'no-store'}).send(bytes);
 }catch(error){if(!res.headersSent&&!res.destroyed)res.status(error.status||422).json({error:error.code==='ENOENT'?'Conversion did not produce an output file.':error.message||'Document export failed.'});}
 finally{clearTimeout(timer);req.off('aborted',abort);res.off('close',abort);if(slot)active--;if(directory)await fs.rm(directory,{recursive:true,force:true}).catch(()=>{});if(req.file?.path)await fs.unlink(req.file.path).catch(()=>{});}
 }));return router;};
