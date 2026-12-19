"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Camera, ImageUp, Sparkles, PencilLine } from "lucide-react";
import { createBill } from "@/app/actions/bills";
import { scanBill } from "@/lib/bill/ocr.client";
import { parseBillText } from "@/lib/bill/parse-text";
import { SAMPLE_OCR_TEXT } from "@/lib/sample-bill";
import { Card } from "./ui";

export function Capture({ groupId }: { groupId: string | null }) {
  const router = useRouter();
  const cam = useRef<HTMLInputElement>(null);
  const pick = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function go(bill: Parameters<typeof createBill>[0]["bill"], source: string, hash?: string, note?: string) {
    setStatus("Setting up the split…");
    const token = await createBill({ bill, ocrSource: source, imageHash: hash ?? null, groupId });
    router.push(`/split/${token}?step=items${note ? `&note=${encodeURIComponent(note)}` : ""}`);
  }

  async function onFile(f: File | undefined) {
    if (!f) return;
    setError(null);
    try {
      const r = await scanBill(f, setStatus);
      await go(r.bill, r.source, r.hash, r.note);
    } catch (e) {
      setStatus(null);
      setError(e instanceof Error ? e.message : "Something went wrong reading the photo.");
    }
  }

  if (status)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 p-8 text-center">
        <div className="h-12 w-12 animate-spin rounded-full border-4 border-brand-soft border-t-brand" />
        <p className="font-semibold">{status}</p>
        <p className="text-sm text-muted">Most bills are read right on your phone, for free.</p>
      </div>
    );

  return (
    <div className="flex flex-col gap-3 p-4">
      <button onClick={() => cam.current?.click()} className="flex flex-col items-center gap-3 rounded-3xl bg-brand p-8 text-white active:bg-brand-ink">
        <Camera size={44} />
        <span className="text-lg font-bold">Take a photo of the bill</span>
        <span className="text-sm text-white/85">Flat, well lit, the whole bill in frame</span>
      </button>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <div className="grid grid-cols-2 gap-3">
        <Card className="!p-0">
          <button onClick={() => pick.current?.click()} className="flex w-full flex-col items-center gap-2 p-4 text-sm font-semibold">
            <ImageUp size={26} className="text-teal" /> Choose a photo
          </button>
        </Card>
        <Card className="!p-0">
          <button onClick={() => go({ items: [], charges: [], discounts: [], roundOff: 0, printedTotal: null }, "manual")} className="flex w-full flex-col items-center gap-2 p-4 text-sm font-semibold">
            <PencilLine size={26} className="text-teal" /> Type it in
          </button>
        </Card>
      </div>
      <Card className="flex items-center gap-3">
        <Sparkles className="shrink-0 text-brand" />
        <div className="flex-1">
          <p className="font-semibold">Try a sample bill</p>
          <p className="text-sm text-muted">A real-looking lunch bill with GST, service charge and a discount.</p>
        </div>
        <button onClick={() => go(parseBillText(SAMPLE_OCR_TEXT), "sample")} className="rounded-xl bg-brand-soft px-3 py-2 text-sm font-bold text-brand-ink">
          Try it
        </button>
      </Card>
      {error && <p className="rounded-2xl bg-owe/10 p-3 text-sm text-owe">{error}</p>}
    </div>
  );
}
