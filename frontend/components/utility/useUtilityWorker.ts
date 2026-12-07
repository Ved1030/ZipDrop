"use client";

import {useCallback,useEffect,useRef,useState} from "react";
import type {UtilityJob,UtilityResult,WorkerReply} from "@/lib/utility/jobs";

export function useUtilityWorker(){
  const active=useRef<{worker:Worker;timer:number}|undefined>(undefined);
  const [busy,setBusy]=useState(false);
  const [progress,setProgress]=useState(0);
  const [error,setError]=useState("");
  const [result,setResult]=useState<UtilityResult>();
  const stop=useCallback(()=>{
    const job=active.current;
    if(!job)return;
    window.clearTimeout(job.timer);
    job.worker.terminate();
    active.current=undefined;
  },[]);
  useEffect(()=>stop,[stop]);
  const reset=useCallback(()=>{
    stop();setBusy(false);setProgress(0);setError("");setResult(undefined);
  },[stop]);
  const start=useCallback((job:UtilityJob,onResult?:(result:UtilityResult)=>void)=>{
    reset();
    try{
      const worker=new Worker(new URL("../../workers/utility.worker.ts",import.meta.url));
      const fail=(message:string)=>{
        if(active.current?.worker!==worker)return;
        stop();setBusy(false);setError(message);
      };
      const timer=window.setTimeout(()=>fail("Processing timed out. Try a smaller input."),job.kind==="hash"?120000:20000);
      active.current={worker,timer};
      setBusy(true);
      worker.onmessage=({data}:MessageEvent<WorkerReply>)=>{
        if(active.current?.worker!==worker)return;
        if("progress" in data){setProgress(data.progress);return;}
        if("error" in data){fail(data.error);return;}
        stop();setBusy(false);setResult(data.result);onResult?.(data.result);
      };
      worker.onerror=()=>fail("The browser worker could not complete processing.");
      worker.postMessage(job);
    }catch{
      stop();setBusy(false);setError("This browser could not start the processing worker.");
    }
  },[reset,stop]);
  return {start,reset,result,error,busy,progress};
}
