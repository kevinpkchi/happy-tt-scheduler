"use client";

import { useEffect } from "react";

const VISITOR_ID_KEY = "tt_visitor_id_v1";
const VISIT_COUNTED_KEY = "tt_visit_counted_v1";
const HEARTBEAT_INTERVAL_MS = 90_000;

function getOrCreateVisitorId(): string {
  try {
    const existing = window.sessionStorage.getItem(VISITOR_ID_KEY);
    if (existing && existing.length >= 8) return existing;
    const rand =
      typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
        ? crypto.randomUUID()
        : `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.sessionStorage.setItem(VISITOR_ID_KEY, rand);
    return rand;
  } catch {
    return `v_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
  }
}

export function SiteTrafficTracker() {
  useEffect(() => {
    const visitorId = getOrCreateVisitorId();
    let alreadyCounted = false;
    try {
      alreadyCounted = window.sessionStorage.getItem(VISIT_COUNTED_KEY) === "1";
    } catch {
      alreadyCounted = false;
    }

    const sendPing = (isNewVisit: boolean) => {
      if (isNewVisit) {
        try {
          window.sessionStorage.setItem(VISIT_COUNTED_KEY, "1");
        } catch {
          // ignore storage errors
        }
      }
      fetch("/api/analytics/ping", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ visitorId, isNewVisit }),
        keepalive: true,
      }).catch(() => {
        // Silent fail when offline or navigating away
      });
    };

    sendPing(!alreadyCounted);

    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") {
        sendPing(false);
      }
    }, HEARTBEAT_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, []);

  return null;
}
