import { FadeIn } from "@/components/motion";

export default function Template({ children }: { children: React.ReactNode }) {
  return <FadeIn className="flex flex-1 flex-col">{children}</FadeIn>;
}
