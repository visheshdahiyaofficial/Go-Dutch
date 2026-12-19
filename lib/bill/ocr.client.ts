"use client";
import { parseBillText } from "./parse-text";
import { reconciles } from "../split/engine";
import type { Bill } from "../split/types";

export interface PreparedImage {
  canvas: HTMLCanvasElement;
  aiBase64: string; // smaller JPEG for the AI fallback
  hash: string;
}

async function loadImage(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if ("createImageBitmap" in window) {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" } as ImageBitmapOptions);
    } catch {}
  }
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = URL.createObjectURL(file);
  });
}

function draw(img: ImageBitmap | HTMLImageElement, maxEdge: number, enhance: boolean) {
  const w = img.width;
  const h = img.height;
  const scale = Math.min(1, maxEdge / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * scale);
  c.height = Math.round(h * scale);
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, c.width, c.height);
  if (enhance) {
    const d = ctx.getImageData(0, 0, c.width, c.height);
    const px = d.data;
    for (let i = 0; i < px.length; i += 4) {
      const g = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
      const v = Math.max(0, Math.min(255, (g - 128) * 1.5 + 140)); // contrast boost for faded thermal paper
      px[i] = px[i + 1] = px[i + 2] = v;
    }
    ctx.putImageData(d, 0, 0);
  }
  return c;
}

export async function prepareImage(file: File): Promise<PreparedImage> {
  const img = await loadImage(file);
  const canvas = draw(img, 2000, true);
  const small = draw(img, 1568, false);
  const aiBase64 = small.toDataURL("image/jpeg", 0.82).split(",")[1];
  const bytes = Uint8Array.from(atob(aiBase64.slice(0, 200_000)), (c) => c.charCodeAt(0));
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  const hash = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return { canvas, aiBase64, hash };
}

export async function ocrOnDevice(canvas: HTMLCanvasElement, onProgress?: (p: number) => void, timeoutMs = 15000): Promise<string | null> {
  const run = async () => {
    const { createWorker } = await import("tesseract.js");
    const worker = await createWorker("eng", 1, {
      logger: (m: { status: string; progress: number }) => {
        if (m.status === "recognizing text") onProgress?.(m.progress);
      },
    });
    try {
      const { data } = await worker.recognize(canvas);
      return data.text as string;
    } finally {
      worker.terminate();
    }
  };
  return Promise.race([run(), new Promise<null>((r) => setTimeout(() => r(null), timeoutMs))]).catch(() => null);
}

export type ScanOutcome = { bill: Bill; source: "device" | "ai" | "cache" | "mock" | "manual"; note?: string };

/** Code first: on-device OCR + rules; the AI only sees the photo if the numbers don't add up. */
export async function scanBill(file: File, onStatus: (s: string) => void): Promise<ScanOutcome & { hash: string }> {
  onStatus("Preparing photo…");
  const img = await prepareImage(file);
  onStatus("Reading the bill on your phone…");
  const text = await ocrOnDevice(img.canvas, (p) => onStatus(`Reading the bill on your phone… ${Math.round(p * 100)}%`));
  if (text) {
    const bill = parseBillText(text);
    if (reconciles(bill)) return { bill, source: "device", hash: img.hash };
  }
  onStatus("Checking the bill with AI…");
  const res = await fetch("/api/bills/scan", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ image: img.aiBase64, hash: img.hash, mediaType: "image/jpeg" }),
  });
  const json = await res.json();
  if (!res.ok) {
    const fallback = text ? parseBillText(text) : { items: [], charges: [], discounts: [], roundOff: 0, printedTotal: null };
    return { bill: fallback, source: "manual", note: json.error ?? "Couldn't read the bill. Please check the items.", hash: img.hash };
  }
  return { bill: json.bill, source: json.source, hash: img.hash };
}
