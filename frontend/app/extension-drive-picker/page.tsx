import type { Metadata } from "next";
import PickerBridge from "./PickerBridge";

export const metadata: Metadata = {
  title: "Google Drive file selection",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <PickerBridge />;
}
