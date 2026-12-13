import { redirect } from "next/navigation";
import { AUTH_ENABLED, isAuthed } from "@/lib/auth";
import LoginForm from "./login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  if (!AUTH_ENABLED) redirect("/today");
  if (await isAuthed()) redirect("/today");

  return (
    <div className="min-h-dvh flex items-center justify-center px-6">
      <LoginForm />
    </div>
  );
}
