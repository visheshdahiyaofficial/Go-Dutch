export default function PlainLayout({ children }: LayoutProps<"/">) {
  return <div className="mx-auto flex min-h-dvh w-full max-w-(--col) flex-col">{children}</div>;
}
