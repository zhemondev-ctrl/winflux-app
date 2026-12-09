import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { LEAD_ERROR_MESSAGES, type LeadErrorCode } from "@/lib/leads";

type Refusal = { ok: false; code: LeadErrorCode };

export class LeadActionError extends Error {
  constructor(readonly code: LeadErrorCode) {
    super(LEAD_ERROR_MESSAGES[code]);
  }
}

export function leadActionMessage(error: unknown): string {
  return error instanceof LeadActionError ? error.message : LEAD_ERROR_MESSAGES.failed;
}

// Runs a lead operation, refreshes every lead view, and reports the outcome.
export function useLeadAction<Input, Done extends { ok: true }>(
  run: (options: { data: Input }) => Promise<Done | Refusal>,
  options: { success?: string; toastErrors?: boolean } = {},
) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (data: Input) => {
      const result = await run({ data });
      if (!result.ok) throw new LeadActionError(result.code);
      return result;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["leads"] });
      if (options.success) toast.success(options.success);
    },
    onError: (error) => {
      if (options.toastErrors !== false) toast.error(leadActionMessage(error));
    },
  });
}
