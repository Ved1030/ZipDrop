import { NextRequest,NextResponse } from "next/server";
export const runtime="nodejs";export const maxDuration=65;
export async function POST(req:NextRequest){try{
 const form=await req.formData(),file=form.get("file"),format=String(form.get("format"));
 if(!(file instanceof File)||file.size>25_000_000||!file.name.toLowerCase().endsWith(".docx")||!["pdf","doc","odt","rtf"].includes(format))return NextResponse.json({error:"Choose a DOCX under 25 MB and a supported export format."},{status:400});
 const response=await fetch(`${process.env.NEXT_PUBLIC_API_URL||"http://localhost:5000"}/editor/import/export`,{method:"POST",body:form,signal:AbortSignal.any([req.signal,AbortSignal.timeout(60000)])});
 if(!response.ok)return NextResponse.json(await response.json().catch(()=>({error:"Document conversion failed."})),{status:response.status});
 return new NextResponse(await response.arrayBuffer(),{headers:{"Content-Type":response.headers.get("Content-Type")||"application/octet-stream","Cache-Control":"no-store"}});
}catch{return NextResponse.json({error:"Document conversion is unavailable or timed out. Your original document has not been changed."},{status:503});}}
