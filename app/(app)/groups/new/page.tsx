import { createGroup } from "@/app/actions/groups";
import { requireUser } from "@/lib/session";
import { Input, PageHeader } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";

const TYPES = [
  ["trip", "✈️", "Trip"],
  ["home", "🏠", "Home"],
  ["office", "💼", "Office"],
  ["couple", "❤️", "Couple"],
  ["other", "🍽️", "Other"],
];

export default async function NewGroup() {
  await requireUser("/groups/new");
  return (
    <>
      <PageHeader title="New group" back="/groups" />
      <form action={createGroup} className="flex flex-col gap-6 p-4">
        <Input label="Group name" name="name" placeholder="Goa trip, Flat 302, Lunch crew…" required maxLength={60} />
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-[13px] font-medium text-muted">What&apos;s it for?</legend>
          <div className="grid grid-cols-5 gap-2">
            {TYPES.map(([v, e, l], i) => (
              <label key={v} className="cursor-pointer">
                <input type="radio" name="type" value={v} defaultChecked={i === 4} className="peer sr-only" />
                <span className="flex flex-col items-center gap-1 rounded-2xl bg-card py-3 text-xs font-medium text-muted shadow-card transition-[box-shadow,color,transform] duration-150 active:scale-95 peer-checked:text-ink peer-checked:shadow-[0_0_0_2px_var(--brand)] peer-focus-visible:shadow-[0_0_0_2px_var(--brand),0_0_0_5px_var(--brand-soft)]">
                  <span className="text-2xl" aria-hidden>
                    {e}
                  </span>
                  {l}
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <label className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-muted">Members (optional)</span>
          <textarea name="members" rows={3} placeholder="@riya, Aman, @kabir" className="field resize-none px-3.5 py-3" />
          <span className="text-xs text-muted">Use @username for people on Go Dutch. Plain names work too; they can join later with the invite link.</span>
        </label>
        <SubmitButton size="lg">Create group</SubmitButton>
      </form>
    </>
  );
}
