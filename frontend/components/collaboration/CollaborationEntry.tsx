"use client";
import { useRouter } from "next/navigation";
import Navbar from "@/components/Navbar";
import CollaborationDialog from "./CollaborationDialog";
import styles from "./collaboration.module.css";

export default function CollaborationEntry() {
  const router = useRouter();
  return <><Navbar/><main className={styles.entry}><h1>Join Collaboration</h1>
    <CollaborationDialog joinOnly onClose={()=>router.push("/editor")}/>
  </main></>;
}
