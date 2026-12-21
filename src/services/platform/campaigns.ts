import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient } from "@/lib/api-client";
import { uploadCsvInChunks, type UploadOptions } from "@/lib/campaign-upload";
import {
  campaignListSchema,
  campaignReportSchema,
  campaignSchema,
  chunkResultSchema,
  createCampaignSchema,
  dncAddResultSchema,
  dncListSchema,
  dncRemoveResultSchema,
  leadListImportResultSchema,
  recipientListSchema,
  timelineSchema,
  uploadCompleteSchema,
  uploadViewSchema,
  type Campaign,
  type CampaignAction,
  type CreateCampaignInput,
  type LeadListImportInput,
  type RecipientStatus,
} from "@/lib/schemas/campaigns";

/** Campaigns v2 API. Distinct from the legacy `/batches` family, which is untouched. */
const BASE = "/campaigns";

export const campaignKeys = {
  all: ["campaigns"] as const,
  detail: (id: string) => ["campaigns", id] as const,
  recipients: (id: string, status?: RecipientStatus, after?: string) =>
    ["campaigns", id, "recipients", { status, after }] as const,
  report: (id: string) => ["campaigns", id, "report"] as const,
  timeline: (id: string, recipientId: string) => ["campaigns", id, "timeline", recipientId] as const,
  dnc: (after?: string) => ["campaigns", "dnc", { after }] as const,
};

export function useCampaigns() {
  return useQuery({
    queryKey: campaignKeys.all,
    queryFn: async () => campaignListSchema.parse(await apiClient<unknown>(BASE)),
    retry: false,
  });
}

export function useCampaign(id: string, refetchMs?: number) {
  return useQuery({
    queryKey: campaignKeys.detail(id),
    queryFn: async () => campaignSchema.parse(await apiClient<unknown>(`${BASE}/${id}`)),
    enabled: id.length > 0,
    refetchInterval: refetchMs,
    retry: false,
  });
}

export function useCampaignRecipients(id: string, status?: RecipientStatus, after?: string, limit = 50) {
  return useQuery({
    queryKey: campaignKeys.recipients(id, status, after),
    queryFn: async () => {
      const params = new URLSearchParams({ limit: String(limit) });
      if (status) params.set("status", status);
      if (after) params.set("after", after);
      return recipientListSchema.parse(await apiClient<unknown>(`${BASE}/${id}/recipients?${params}`));
    },
    enabled: id.length > 0,
  });
}

export function useCampaignReport(id: string, enabled = true) {
  return useQuery({
    queryKey: campaignKeys.report(id),
    queryFn: async () => campaignReportSchema.parse(await apiClient<unknown>(`${BASE}/${id}/report`)),
    enabled: enabled && id.length > 0,
    staleTime: 15_000,
  });
}

export function useRecipientTimeline(id: string, recipientId: string | null) {
  return useQuery({
    queryKey: campaignKeys.timeline(id, recipientId ?? ""),
    queryFn: async () =>
      timelineSchema.parse(await apiClient<unknown>(`${BASE}/${id}/recipients/${recipientId}/timeline`)),
    enabled: id.length > 0 && !!recipientId,
  });
}

export function useCreateCampaign() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: CreateCampaignInput): Promise<Campaign> => {
      const body = createCampaignSchema.parse(input);
      const raw = await apiClient<unknown>(BASE, { method: "POST", body: JSON.stringify(body) });
      return campaignSchema.parse(raw);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: campaignKeys.all }),
  });
}

export function useCampaignAction() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, action }: { id: string; action: CampaignAction }): Promise<Campaign> => {
      const raw = await apiClient<unknown>(`${BASE}/${id}/${action}`, { method: "POST" });
      return campaignSchema.parse(raw);
    },
    onSuccess: (campaign) => {
      queryClient.setQueryData(campaignKeys.detail(campaign.campaign_id), campaign);
      queryClient.invalidateQueries({ queryKey: campaignKeys.all });
    },
  });
}

/** Copy a finished campaign's failed recipients into a NEW draft campaign (the source is untouched). */
export function useRetryFailedCampaign() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string): Promise<Campaign> =>
      campaignSchema.parse(await apiClient<unknown>(`${BASE}/${id}/retry-failed`, { method: "POST" })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: campaignKeys.all }),
  });
}

/** Hide (or restore) a draft, completed or stopped campaign; nothing is deleted. */
export function useArchiveCampaign() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, archived }: { id: string; archived: boolean }): Promise<Campaign> =>
      campaignSchema.parse(await apiClient<unknown>(`${BASE}/${id}/${archived ? "archive" : "unarchive"}`, { method: "POST" })),
    onSuccess: (campaign) => {
      queryClient.setQueryData(campaignKeys.detail(campaign.campaign_id), campaign);
      void queryClient.invalidateQueries({ queryKey: campaignKeys.all });
    },
  });
}

/** Delete a draft, completed or stopped campaign (soft delete; history is kept server-side). */
export function useDeleteCampaign() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient<unknown>(`${BASE}/${id}`, { method: "DELETE" });
      return id;
    },
    onSuccess: (id) => {
      queryClient.removeQueries({ queryKey: campaignKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: campaignKeys.all });
    },
  });
}

/** Copy saved lead lists into a campaign's recipients (same rules as a CSV row). */
export function useImportLeadLists() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, input }: { id: string; input: LeadListImportInput }) =>
      leadListImportResultSchema.parse(
        await apiClient<unknown>(`${BASE}/${id}/recipients/lead-lists`, {
          method: "POST",
          body: JSON.stringify(input),
        })
      ),
    onSuccess: (_result, { id }) => {
      void queryClient.invalidateQueries({ queryKey: campaignKeys.detail(id) });
      void queryClient.invalidateQueries({ queryKey: ["campaigns", id, "recipients"] });
    },
  });
}

export function useUploadRecipients(id: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ file, options }: { file: Blob; options?: UploadOptions }) =>
      uploadCsvInChunks(
        file,
        {
          start: async () =>
            uploadViewSchema.parse(await apiClient<unknown>(`${BASE}/${id}/recipients/uploads`, { method: "POST" })),
          putChunk: async (uploadId, offset, bytes) =>
            chunkResultSchema.parse(
              await apiClient<unknown>(`${BASE}/${id}/recipients/uploads/${uploadId}?offset=${offset}`, {
                method: "PUT",
                body: bytes,
                headers: { "Content-Type": "application/octet-stream" },
              })
            ),
          complete: async (uploadId) =>
            uploadCompleteSchema.parse(
              await apiClient<unknown>(`${BASE}/${id}/recipients/uploads/${uploadId}/complete`, { method: "POST" })
            ),
        },
        options
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: campaignKeys.detail(id) }),
  });
}

export function useDncList(after?: string) {
  return useQuery({
    queryKey: campaignKeys.dnc(after),
    queryFn: async () => {
      const query = after ? `?after=${encodeURIComponent(after)}&limit=200` : "?limit=200";
      return dncListSchema.parse(await apiClient<unknown>(`${BASE}/dnc${query}`));
    },
    retry: false,
  });
}

export function useDncAdd() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (phones: string[]) =>
      dncAddResultSchema.parse(
        await apiClient<unknown>(`${BASE}/dnc`, { method: "POST", body: JSON.stringify({ phones }) })
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campaigns", "dnc"] }),
  });
}

export function useDncRemove() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (phones: string[]) =>
      dncRemoveResultSchema.parse(
        await apiClient<unknown>(`${BASE}/dnc/remove`, { method: "POST", body: JSON.stringify({ phones }) })
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["campaigns", "dnc"] }),
  });
}
