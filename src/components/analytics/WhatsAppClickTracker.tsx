"use client";

import { useEffect } from "react";
import { trackWhatsAppClick } from "@/lib/analytics-events";

function handleClick(event: MouseEvent) {
  if (!(event.target instanceof Element)) return;
  const link = event.target.closest("a[href]");
  if (!(link instanceof HTMLAnchorElement)) return;

  const { hostname, protocol } = link;
  if (protocol !== "https:" && protocol !== "http:") return;
  if (hostname !== "wa.me" && hostname !== "api.whatsapp.com") return;

  const position = link.closest("[data-wa-position]")?.getAttribute("data-wa-position");
  trackWhatsAppClick(position || "outro");
}

export function WhatsAppClickTracker() {
  useEffect(() => {
    document.addEventListener("click", handleClick, true);
    return () => document.removeEventListener("click", handleClick, true);
  }, []);

  return null;
}
