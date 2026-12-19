"use client";
import { useFormStatus } from "react-dom";
import { Button } from "./ui";

/** A submit button that shows a spinner while its server-action form is pending. */
export function SubmitButton({ children, ...p }: React.ComponentProps<typeof Button>) {
  const { pending } = useFormStatus();
  return (
    <Button type="submit" loading={pending} {...p}>
      {children}
    </Button>
  );
}
