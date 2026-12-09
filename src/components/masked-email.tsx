import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { useLang } from "@/components/lang";
import { maskEmail } from "@/lib/mask-email";

// Shows an email address hidden until the reader taps it; hides again on a second tap.
export function MaskedEmail({ email, className }: { email: string; className?: string }) {
  const { t } = useLang();
  const [shown, setShown] = useState(false);
  if (!email) return <span className={className}>—</span>;
  const Icon = shown ? EyeOff : Eye;
  return (
    <button
      type="button"
      aria-pressed={shown}
      aria-label={t(shown ? "email.hide" : "email.show")}
      onClick={() => setShown((value) => !value)}
      className={`inline-flex max-w-full items-center gap-1.5 rounded-sm text-left underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-ring ${className ?? ""}`}
    >
      <span className="min-w-0 break-all">{shown ? email : maskEmail(email)}</span>
      <Icon aria-hidden className="size-3.5 shrink-0 text-muted-foreground" />
    </button>
  );
}
