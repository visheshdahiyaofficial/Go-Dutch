"use client";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { motion } from "motion/react";
import { ArrowUpRight, Camera, ChevronRight, ImageUp, PencilLine, ShieldCheck, Sparkles } from "lucide-react";
import { createBill } from "@/app/actions/bills";
import { scanBill } from "@/lib/bill/ocr.client";
import { parseBillText } from "@/lib/bill/parse-text";
import { SAMPLE_OCR_TEXT } from "@/lib/sample-bill";
import { List, rowClass } from "./ui";

function Scanning({ status }: { status: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-7 p-8 text-center" aria-live="polite">
      <div className="relative h-48 w-36 overflow-hidden rounded-xl bg-card shadow-card">
        <div className="flex flex-col gap-2.5 p-4">
          <span className="mx-auto mb-1 h-2.5 w-16 rounded bg-chip" />
          {[70, 52, 64, 46, 58, 40].map((w, i) => (
            <span key={i} className="flex justify-between gap-3">
              <span className="h-2 rounded bg-chip" style={{ width: `${w}%` }} />
              <span className="h-2 w-6 rounded bg-chip" />
            </span>
          ))}
          <span className="mt-1 border-t border-dashed border-line" />
          <span className="flex justify-between">
            <span className="h-2.5 w-10 rounded bg-line" />
            <span className="h-2.5 w-8 rounded bg-line" />
          </span>
        </div>
        <div className="scan-line absolute inset-x-0 top-0 h-12 bg-linear-to-b from-transparent via-brand/20 to-transparent">
          <div className="absolute inset-x-0 top-1/2 h-px bg-brand" />
        </div>
      </div>
      <motion.div key={status} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }}>
        <p className="font-semibold">{status}</p>
        <p className="mt-1 text-sm text-muted">Most bills are read right on your phone, for free.</p>
      </motion.div>
    </div>
  );
}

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

  if (status) return <Scanning status={status} />;

  return (
    <div className="flex flex-col gap-5 p-4">
      <div className="px-1 pt-2">
        <h2 className="text-[28px] font-semibold leading-tight tracking-[-0.03em]">Snap the bill.</h2>
        <p className="mt-1 text-muted">Everyone says what they had. Go Dutch does the maths, to the paisa.</p>
      </div>
      <button
        onClick={() => cam.current?.click()}
        className="group relative flex min-h-44 flex-col justify-between overflow-hidden rounded-3xl bg-brand p-5 text-left text-white shadow-[0_22px_44px_-24px_var(--brand)] transition-transform duration-150 active:scale-[0.985]"
      >
        <span aria-hidden className="absolute -right-10 -top-10 h-44 w-44 rounded-full bg-white/10 transition-transform duration-500 group-hover:scale-110" />
        <span aria-hidden className="absolute -bottom-16 right-10 h-32 w-32 rounded-full bg-white/[0.07]" />
        <span className="relative flex h-12 w-12 items-center justify-center rounded-2xl bg-white/15">
          <Camera size={24} />
        </span>
        <span className="relative">
          <span className="flex items-center gap-1 text-xl font-semibold tracking-tight">
            Take a photo <ArrowUpRight size={20} className="transition-transform duration-200 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </span>
          <span className="mt-0.5 block text-sm text-white/85">Flat, well lit, the whole bill in frame</span>
        </span>
      </button>
      <input ref={cam} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <input ref={pick} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} />
      <List>
        <button onClick={() => pick.current?.click()} className={rowClass}>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-chip text-ink">
            <ImageUp size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Choose a photo</span>
            <span className="block text-sm text-muted">From your gallery or downloads</span>
          </span>
          <ChevronRight size={18} className="text-muted" />
        </button>
        <button onClick={() => go({ items: [], charges: [], discounts: [], roundOff: 0, printedTotal: null }, "manual")} className={rowClass}>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-chip text-ink">
            <PencilLine size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Type it in</span>
            <span className="block text-sm text-muted">Add the items by hand</span>
          </span>
          <ChevronRight size={18} className="text-muted" />
        </button>
        <button onClick={() => go(parseBillText(SAMPLE_OCR_TEXT), "sample")} className={rowClass}>
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-soft text-brand-ink">
            <Sparkles size={19} />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-medium">Try a sample bill</span>
            <span className="block text-sm text-muted">Lunch for three, with GST, service and a discount</span>
          </span>
          <ChevronRight size={18} className="text-muted" />
        </button>
      </List>
      <p className="flex items-start gap-2 px-1 text-xs leading-relaxed text-muted">
        <ShieldCheck size={14} className="mt-0.5 shrink-0" /> Bills are read on your phone first. Only a bill that doesn&apos;t add up is sent to Claude Haiku to read.
      </p>
      {error && (
        <p role="alert" className="rounded-xl bg-owe/10 px-3.5 py-3 text-sm text-owe">
          {error}
        </p>
      )}
    </div>
  );
}
