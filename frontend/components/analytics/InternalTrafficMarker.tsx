"use client";

import { useEffect } from "react";

export default function InternalTrafficMarker() {
  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("internal") === "1") {
      window.localStorage.setItem("zd_internal", "1");
    }
  }, []);
  return null;
}
