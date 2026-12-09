import markAsset from "@/assets/winflux-mark.png.asset.json";
import { ChangePin } from "@/components/change-pin";
import { useLang } from "@/components/lang";
import { Button } from "@/components/ui/button";
import { supabase } from "@/integrations/supabase/client";

// The only screen a person sees while their PIN is still the one a manager set. The database
// refuses everything else for such a session, so this is the way forward, not the protection.
export function PinChangeOnly() {
  const { t } = useLang();
  async function signOut() {
    await supabase.auth.signOut({ scope: "local" });
    window.location.assign("/login");
  }
  return (
    <main className="mx-auto min-h-screen max-w-md bg-background px-4 py-10">
      <div className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3">
        <img src={markAsset.url} alt="" className="size-10 shrink-0" />
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {t("pinGate.title")}
        </h1>
      </div>
      <ChangePin mustChange onDone={() => window.location.assign("/today")} />
      <Button type="button" variant="ghost" className="mt-4 h-11" onClick={signOut}>
        {t("nav.signOut")}
      </Button>
    </main>
  );
}
