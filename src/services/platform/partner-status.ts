import { useQuery } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { partnerStatusSchema } from "@/lib/schemas/platform";

export const partnerStatusKeys = {
  all: ["partner-status"] as const,
};

export function usePartnerStatus() {
  return useQuery({
    queryKey: partnerStatusKeys.all,
    queryFn: async () => {
      const raw = await apiClient<unknown>("/auth/partner-status");
      return partnerStatusSchema.parse(raw);
    },
  });
}
