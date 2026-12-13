import { redirect } from "next/navigation";
import Nav from "@/components/nav";
import ThemeToggle from "@/components/theme-toggle";
import { isAuthed } from "@/lib/auth";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  if (!(await isAuthed())) redirect("/login");

  return (
    <div className="md:flex min-h-dvh">
      <Nav />
      <div className="flex-1 min-w-0 flex flex-col">
        <div className="flex items-center justify-end gap-2 px-4 md:px-8 pt-4">
          <ThemeToggle />
        </div>
        <main className="flex-1 min-w-0 px-4 md:px-8 pb-16 pt-2">{children}</main>
      </div>
    </div>
  );
}
