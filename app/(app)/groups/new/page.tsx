import { createGroup } from "@/app/actions/groups";
import { requireUser } from "@/lib/session";
import { Button, Input, PageHeader } from "@/components/ui";

const TYPES = [
  ["trip", "✈️ Trip"],
  ["home", "🏠 Home"],
  ["office", "💼 Office"],
  ["couple", "❤️ Couple"],
  ["other", "🍽️ Other"],
];

export default async function NewGroup() {
  await requireUser("/groups/new");
  return (
    <>
      <PageHeader title="New group" back="/groups" />
      <form action={createGroup} className="flex flex-col gap-4 p-4">
        <Input label="Group name" name="name" placeholder="Goa trip, Flat 302, Lunch crew…" required />
        <fieldset className="flex flex-wrap gap-2">
          <legend className="mb-1.5 text-sm font-medium text-muted">Type</legend>
          {TYPES.map(([v, l], i) => (
            <label key={v} className="cursor-pointer">
              <input type="radio" name="type" value={v} defaultChecked={i === 4} className="peer sr-only" />
              <span className="block rounded-full border border-line bg-card px-4 py-2 text-sm font-semibold peer-checked:border-brand peer-checked:bg-brand-soft peer-checked:text-brand-ink">{l}</span>
            </label>
          ))}
        </fieldset>
        <label className="flex flex-col gap-1.5 text-sm font-medium text-muted">
          Members (optional)
          <textarea name="members" rows={3} placeholder="@riya, Aman, @kabir" className="rounded-2xl border border-line bg-card p-3 text-[16px] text-ink outline-none focus:border-brand" />
          <span className="text-xs">Use @username for people on Go Dutch. Plain names work too; they can join later with the invite link.</span>
        </label>
        <Button size="lg">Create group</Button>
      </form>
    </>
  );
}
