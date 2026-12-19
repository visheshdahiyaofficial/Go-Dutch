import { getBillState } from "@/app/actions/bills";

export async function GET(_req: Request, ctx: RouteContext<"/api/bills/[token]">) {
  const { token } = await ctx.params;
  try {
    return Response.json(await getBillState(token), { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "not found" }, { status: 404 });
  }
}
