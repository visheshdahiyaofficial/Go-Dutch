import { Skeleton } from "@/components/ui";

export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Loading" className="flex flex-col gap-5 p-4">
      <Skeleton className="mt-1 h-7 w-32" />
      <div className="flex flex-col gap-2 px-1 pt-2">
        <Skeleton className="h-3.5 w-24" />
        <Skeleton className="h-10 w-56" />
      </div>
      <div className="flex flex-col divide-y divide-line overflow-hidden rounded-2xl bg-card shadow-card">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="flex items-center gap-3 px-4 py-3.5">
            <Skeleton className="h-10 w-10 rounded-xl" />
            <div className="flex flex-1 flex-col gap-2">
              <Skeleton className="h-3.5 w-2/5" />
              <Skeleton className="h-3 w-1/4" />
            </div>
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
    </div>
  );
}
