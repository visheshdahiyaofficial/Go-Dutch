"use client";
import { useTransition } from "react";
import { updateProfile } from "@/app/actions/groups";
import { Button, Card, Input } from "./ui";
import { toast } from "./toast";

export function ProfileForm({ name, phone, upiId }: { name: string; phone: string; upiId: string }) {
  const [pending, start] = useTransition();
  return (
    <form
      action={(fd) =>
        start(async () => {
          await updateProfile(fd);
          toast("Profile saved");
        })
      }
    >
      <Card className="flex flex-col gap-4">
        <Input label="Name" name="name" defaultValue={name} autoComplete="name" />
        <Input label="Phone" name="phone" type="tel" defaultValue={phone} placeholder="+91 98765 43210" autoComplete="tel" hint="Used for WhatsApp reminders" />
        <Input label="UPI ID" name="upiId" defaultValue={upiId} placeholder="name@okaxis" autoCapitalize="none" hint="Pay links to you use this" />
        <Button variant="secondary" loading={pending}>
          Save profile
        </Button>
      </Card>
    </form>
  );
}
