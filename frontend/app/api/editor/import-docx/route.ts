import { NextRequest,NextResponse } from "next/server";
export const runtime="nodejs";
export const maxDuration=65;
export async function POST(req:NextRequest){
  try{
    const form=await req.formData(),file=form.get("file");
    if(!(file instanceof File)||! /\.(doc|odt|rtf)$/i.test(file.name))return NextResponse.json({error:"Choose a DOC, ODT or RTF document."},{status:400});
    if(file.size>25_000_000)return NextResponse.json({error:"The Word document exceeds the 25 MB import limit."},{status:413});
    const response=await fetch(`${process.env.NEXT_PUBLIC_API_URL||"https://api.getzipdrop.com"}/editor/import/docx`,{method:"POST",body:form,signal:AbortSignal.any([req.signal,AbortSignal.timeout(60000)])});
    if(!response.ok)return NextResponse.json({error:(await response.json().catch(()=>({}))).error||"DOCX conversion failed."},{status:response.status});
    return new NextResponse(await response.arrayBuffer(),{headers:{"Content-Type":"application/vnd.openxmlformats-officedocument.wordprocessingml.document","Cache-Control":"no-store"}});
  }catch{return NextResponse.json({error:"The document conversion service is unavailable or timed out."},{status:503});}
}
