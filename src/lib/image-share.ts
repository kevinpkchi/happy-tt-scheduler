"use client";

export interface GeneratedImagePayload {
  blob: Blob;
  dataUrl: string;
  filename: string;
  title: string;
  mimeType: string;
}

type ImageShareListener = (payload: GeneratedImagePayload) => void;

const listeners = new Set<ImageShareListener>();

export function subscribeImageShare(listener: ImageShareListener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function canNativeShareFile(file: File): boolean {
  if (typeof navigator === "undefined" || typeof navigator.share !== "function") {
    return false;
  }
  if (typeof navigator.canShare === "function") {
    try {
      return navigator.canShare({ files: [file] });
    } catch {
      return false;
    }
  }
  return false;
}

export function isMobileLikeDevice(): boolean {
  if (typeof window === "undefined" || typeof navigator === "undefined") return false;
  const ua = navigator.userAgent || "";
  if (/iPhone|iPad|iPod|Android/i.test(ua)) return true;
  if (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1) return true;
  try {
    return window.matchMedia("(pointer: coarse)").matches;
  } catch {
    return false;
  }
}

export function createImageFile(payload: GeneratedImagePayload): File {
  return new File([payload.blob], payload.filename, {
    type: payload.mimeType || payload.blob.type || "image/png",
  });
}

export async function triggerNativeImageShare(
  payload: GeneratedImagePayload
): Promise<"shared" | "cancelled" | "unsupported" | "gesture-blocked"> {
  const file = createImageFile(payload);
  if (!canNativeShareFile(file)) {
    return "unsupported";
  }
  try {
    await navigator.share({
      files: [file],
      title: payload.title,
    });
    return "shared";
  } catch (err) {
    if (err instanceof DOMException) {
      if (err.name === "AbortError") return "cancelled";
      if (err.name === "NotAllowedError") return "gesture-blocked";
    }
    return "gesture-blocked";
  }
}

export function downloadImagePayload(payload: GeneratedImagePayload): void {
  const blobUrl = URL.createObjectURL(payload.blob);
  const a = document.createElement("a");
  a.href = blobUrl;
  a.download = payload.filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(blobUrl), 15000);
}

export async function copyImagePayloadToClipboard(
  payload: GeneratedImagePayload
): Promise<boolean> {
  if (
    typeof navigator === "undefined" ||
    !navigator.clipboard ||
    typeof navigator.clipboard.write !== "function" ||
    typeof ClipboardItem === "undefined"
  ) {
    return false;
  }
  try {
    // ClipboardItem works most reliably with image/png
    let pngBlob = payload.blob;
    if (pngBlob.type !== "image/png") {
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = reject;
        el.src = payload.dataUrl;
      });
      const canvas = document.createElement("canvas");
      canvas.width = img.naturalWidth || img.width;
      canvas.height = img.naturalHeight || img.height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return false;
      ctx.drawImage(img, 0, 0);
      const converted = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/png")
      );
      if (!converted) return false;
      pngBlob = converted;
    }

    await navigator.clipboard.write([new ClipboardItem({ "image/png": pngBlob })]);
    return true;
  } catch {
    return false;
  }
}

export async function canvasToImagePayload(
  canvas: HTMLCanvasElement,
  filename: string,
  title: string,
  mimeType: "image/png" | "image/jpeg" = "image/png",
  quality = 0.95
): Promise<GeneratedImagePayload> {
  const dataUrl = canvas.toDataURL(mimeType, quality);
  const blob =
    (await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, mimeType, quality)
    )) ?? dataUrlToBlob(dataUrl);
  return {
    blob,
    dataUrl,
    filename,
    title,
    mimeType,
  };
}

export function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, b64] = dataUrl.split(",");
  const mimeMatch = meta?.match(/data:([^;]+);/);
  const mime = mimeMatch?.[1] || "image/png";
  const binary = atob(b64 || "");
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Presents a generated image inside the in-app Share Preview Modal (never navigating away
 * to a raw file view), and on mobile/touch devices supporting Web Share Level 2 automatically
 * triggers the native OS share sheet as well.
 */
export async function presentGeneratedImage(
  payload: GeneratedImagePayload
): Promise<void> {
  if (listeners.size === 0) {
    // Fallback if called outside mounted UI
    downloadImagePayload(payload);
    return;
  }

  // Open the in-app preview/share sheet immediately so user stays in the app
  listeners.forEach((fn) => fn(payload));

  // On mobile/touch devices with native file sharing, immediately pop up the OS share sheet
  if (isMobileLikeDevice()) {
    await triggerNativeImageShare(payload);
  }
}
