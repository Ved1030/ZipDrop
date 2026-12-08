import { NextRequest, NextResponse } from "next/server";
import { isShareCode, SHARE_CODE_MESSAGE } from "@/lib/sharePolicy";

const BACKEND = process.env.NEXT_PUBLIC_API_URL || "http://localhost:5000";

export async function POST(req: NextRequest) {
  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const recipientCode = formData.get("recipientCode");

    if (!file || !(file instanceof File)) {
      return NextResponse.json({ error: "No file uploaded" }, { status: 400 });
    }
    if (recipientCode !== null && !isShareCode(recipientCode)) {
      return NextResponse.json({ error: SHARE_CODE_MESSAGE }, { status: 400 });
    }

    const backendForm = new FormData();
    backendForm.append("file", file, file.name);
    if (recipientCode !== null) {
      backendForm.append("recipientCode", recipientCode);
    }

    const res = await fetch(`${BACKEND}/resend`, {
      method: "POST",
      body: backendForm,
    });

    if (!res.ok) {
      const err = await res.json().catch(() => ({ error: "Backend error" }));
      return NextResponse.json(err, { status: res.status });
    }

    const data = await res.json();
    return NextResponse.json(data);
  } catch (err) {
    console.error("[api/send] error:", (err instanceof Error ? err.message : undefined));
    return NextResponse.json({ error: (err instanceof Error ? err.message : undefined) }, { status: 500 });
  }
}
