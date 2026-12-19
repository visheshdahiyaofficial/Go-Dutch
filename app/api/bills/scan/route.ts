import { headers } from "next/headers";
import { getSession } from "@/lib/auth";
import { scanBillWithAI } from "@/lib/ai/scan-bill";
import { BudgetError } from "@/lib/ai/budget";

export const maxDuration = 60;

/** AI fallback for bill photos the phone couldn't read. Body: { image: base64 jpeg, hash } */
export async function POST(req: Request) {
  const body = (await req.json().catch(() => null)) as { image?: string; hash?: string; mediaType?: string } | null;
  if (!body?.image || !body.hash || body.image.length > 4_000_000) return Response.json({ error: "Send a smaller photo." }, { status: 400 });
  const s = await getSession();
  const h = await headers();
  const who = s?.user.id ?? `anon:${(h.get("x-forwarded-for") ?? "local").split(",")[0].trim()}`;
  try {
    const mt = body.mediaType === "image/png" || body.mediaType === "image/webp" ? body.mediaType : "image/jpeg";
    const r = await scanBillWithAI(body.image, mt, body.hash.slice(0, 128), who);
    return Response.json(r);
  } catch (e) {
    const msg = e instanceof BudgetError || e instanceof Error ? e.message : "Couldn't read the bill.";
    return Response.json({ error: msg }, { status: e instanceof BudgetError ? 429 : 502 });
  }
}
