import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Sparkles } from "lucide-react";
import { useLang } from "@/components/lang";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { getCallBrief } from "@/lib/lead-brief.functions";

// "Get AI guidance": a before-call brief drafted from this lead's recorded history, on request.
export function CallBriefButton({ leadId, className }: { leadId: string; className?: string }) {
  const { lang, t } = useLang();
  const [open, setOpen] = useState(false);
  const fetchBrief = useServerFn(getCallBrief);
  const brief = useMutation({
    mutationFn: () => fetchBrief({ data: { leadId, language: lang } }),
  });
  const result = brief.data;

  return (
    <>
      <Button
        type="button"
        variant="outline"
        className={className}
        onClick={() => {
          setOpen(true);
          if (!brief.isPending) brief.mutate();
        }}
      >
        <Sparkles aria-hidden="true" />
        {t("brief.button")}
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>{t("brief.title")}</DialogTitle>
            <DialogDescription>{t("brief.note")}</DialogDescription>
          </DialogHeader>
          {brief.isPending ? (
            <p role="status" aria-live="polite" className="text-sm text-muted-foreground">
              {t("brief.loading")}
            </p>
          ) : brief.isError || !result || !result.ok ? (
            <div role="alert" className="grid gap-3">
              <p className="text-sm text-foreground">
                {t(
                  result && !result.ok && result.reason === "busy" ? "brief.busy" : "brief.failed",
                )}
              </p>
              <Button
                type="button"
                variant="outline"
                className="h-11"
                onClick={() => brief.mutate()}
              >
                {t("today.retry")}
              </Button>
            </div>
          ) : (
            <div className="grid gap-4 text-sm leading-relaxed text-foreground">
              <BriefList
                title={t("brief.known")}
                items={result.brief.known}
                empty={t("brief.none")}
              />
              <BriefList
                title={t("brief.missing")}
                items={result.brief.missing}
                empty={t("brief.none")}
              />
              <section>
                <h3 className="font-semibold">{t("brief.script")}</h3>
                <p className="mt-1 rounded-lg bg-muted p-3 break-words whitespace-pre-wrap">
                  {result.brief.script}
                </p>
              </section>
              <section>
                <h3 className="font-semibold">{t("brief.expected")}</h3>
                <p className="mt-1 break-words">{result.brief.expectedAction}</p>
              </section>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}

function BriefList({ title, items, empty }: { title: string; items: string[]; empty: string }) {
  return (
    <section>
      <h3 className="font-semibold">{title}</h3>
      {items.length === 0 ? (
        <p className="mt-1 text-muted-foreground">{empty}</p>
      ) : (
        <ul className="mt-1 list-disc space-y-1 pl-5">
          {items.map((item, index) => (
            <li key={index} className="break-words">
              {item}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
