import { Link } from "@tanstack/react-router";
import { MaskedEmail } from "@/components/masked-email";

export function NotOnTeam({ email }: { email: string }) {
  return (
    <main className="mx-auto min-h-screen max-w-2xl bg-background px-4 py-12">
      <Link to="/" className="text-sm text-muted-foreground underline-offset-4 hover:underline">
        ← Home
      </Link>
      <h1 className="mt-4 text-2xl font-semibold tracking-tight text-foreground">
        You're not on the team yet
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Ask a manager to add {email ? <MaskedEmail email={email} /> : "your email address"} to the
        team. After that you can see and add calls here.
      </p>
    </main>
  );
}
