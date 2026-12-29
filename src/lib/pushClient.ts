"use client";

export type PushRole = "admin" | "customer";

export interface PushSubscribeResult {
  ok: boolean;
  reason?: "unsupported" | "missing_vapid_key" | "permission_denied" | "server_error";
}

export function isPushSupported(): boolean {
  if (typeof window === "undefined") return false;
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const buffer = new ArrayBuffer(rawData.length);
  const outputArray = new Uint8Array(buffer);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function registerServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!isPushSupported()) return null;
  try {
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    return await navigator.serviceWorker.ready;
  } catch (err) {
    console.warn("Service worker registration failed:", err);
    return null;
  }
}

export async function hasActivePushSubscription(): Promise<boolean> {
  if (!isPushSupported()) return false;
  if (Notification.permission !== "granted") return false;
  try {
    const existingReg = await navigator.serviceWorker.getRegistration("/");
    if (!existingReg) return false;
    const sub = await existingReg.pushManager.getSubscription();
    return Boolean(sub);
  } catch {
    return false;
  }
}

export async function subscribeToWebPush(
  role: PushRole,
  requestPermissionIfDefault = false
): Promise<PushSubscribeResult> {
  if (!isPushSupported()) {
    return { ok: false, reason: "unsupported" };
  }

  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY?.trim();
  if (!vapidPublicKey) {
    return { ok: false, reason: "missing_vapid_key" };
  }

  let permission = Notification.permission;
  if (permission === "default" && requestPermissionIfDefault) {
    try {
      permission = await Notification.requestPermission();
    } catch {
      return { ok: false, reason: "permission_denied" };
    }
  }

  if (permission !== "granted") {
    return { ok: false, reason: "permission_denied" };
  }

  const registration = await registerServiceWorker();
  if (!registration) {
    return { ok: false, reason: "unsupported" };
  }

  try {
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }

    const serialized = subscription.toJSON();
    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role,
        subscription: {
          endpoint: serialized.endpoint,
          keys: {
            p256dh: serialized.keys?.p256dh,
            auth: serialized.keys?.auth,
          },
        },
      }),
    });

    if (!res.ok) {
      return { ok: false, reason: "server_error" };
    }

    return { ok: true };
  } catch (err) {
    console.warn("Web Push subscription failed:", err);
    return { ok: false, reason: "server_error" };
  }
}
