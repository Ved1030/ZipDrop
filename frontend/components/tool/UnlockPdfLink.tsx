import Link from "next/link";

export default function UnlockPdfLink({ message }: { message: string }) {
  return /encrypt|password.protect|locked pdf|unlocked copy/i.test(message)
    ? <> <Link href="/pdf/unlock">Unlock PDF</Link></>
    : null;
}
