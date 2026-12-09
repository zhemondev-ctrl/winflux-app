import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { lovable } from "@/integrations/lovable";

function GoogleLogo() {
  return (
    <svg
      aria-hidden="true"
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 24 24"
      className="size-[18px]!"
    >
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

// `next` is an already validated local path to return to once signed in.
export function SignInButtons({ next }: { next: string }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Google refuses sign-in inside an app's built-in page view, so the Android app (which marks
  // itself in its user agent) shows a note instead of a button that could only fail.
  const [insideApp, setInsideApp] = useState(false);
  useEffect(() => setInsideApp(navigator.userAgent.includes("WinFluxApp/")), []);

  async function signIn(provider: "google") {
    setBusy(true);
    setError(null);
    // Return to the public sign-in page, which sends the signed-in user on to `next`.
    const redirect_uri = new URL(`/login?next=${encodeURIComponent(next)}`, window.location.origin)
      .href;
    const result = await lovable.auth.signInWithOAuth(provider, { redirect_uri });
    if (result.error) {
      setError("Sign-in didn't complete. Please try again.");
      setBusy(false);
    }
  }

  const shared = "h-12 w-full justify-center rounded-xl gap-[10px] px-3 text-sm font-medium";

  if (insideApp) {
    return (
      <p data-in-app-note className="rounded-xl bg-muted px-4 py-3 text-sm text-muted-foreground">
        Google sign-in isn't available inside the app. Use your Employee ID and PIN here, or open
        WinFlux in your phone's browser to use Google.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <Button
        type="button"
        variant="outline"
        disabled={busy}
        onClick={() => signIn("google")}
        className={`${shared} border-[#747775] bg-white text-[#1F1F1F] hover:bg-[#F2F2F2] hover:text-[#1F1F1F]`}
      >
        <GoogleLogo />
        Continue with Google
      </Button>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}
