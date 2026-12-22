import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { apiClient, apiClientPaginated, type PaginationMeta } from "@/lib/api-client";
import {
  campaignLeadListSchema,
  campaignLeadSchema,
  leadListListSchema,
  leadListSchema,
  type CampaignLead,
  type LeadList,
} from "@/lib/schemas/platform";

export const leadListKeys = {
  all: ["lead-lists"] as const,
  detail: (id: string) => ["lead-lists", id] as const,
  leads: (id: string, page: number, pageSize: number) =>
    ["lead-lists", id, "leads", { page, pageSize }] as const,
};

export function useLeadLists() {
  return useQuery({
    queryKey: leadListKeys.all,
    queryFn: async () => {
      const raw = await apiClient<unknown>("/lead-lists");
      return leadListListSchema.parse(raw);
    },
  });
}

export function useLeadList(id: string, enabled = true) {
  return useQuery({
    queryKey: leadListKeys.detail(id),
    queryFn: async () => {
      const raw = await apiClient<unknown>(`/lead-lists/${id}`);
      return leadListSchema.parse(raw);
    },
    enabled: enabled && id.length > 0,
  });
}

export function useLeadListLeads(id: string, page: number, pageSize = 20, enabled = true) {
  return useQuery({
    queryKey: leadListKeys.leads(id, page, pageSize),
    queryFn: async () => {
      const { items, pagination } = await apiClientPaginated<unknown>(
        `/lead-lists/${id}/leads?page=${page}&page_size=${pageSize}`
      );
      return { leads: campaignLeadListSchema.parse(items), pagination: pagination as PaginationMeta };
    },
    enabled: enabled && id.length > 0,
  });
}

function invalidateLeadLists(queryClient: ReturnType<typeof useQueryClient>, id?: string) {
  queryClient.invalidateQueries({ queryKey: leadListKeys.all });
  if (id) queryClient.invalidateQueries({ queryKey: leadListKeys.detail(id) });
}

export interface UploadLeadListCsvInput {
  name: string;
  file: File;
  fieldMapping: Record<string, string>;
  duplicateOption?: "skip" | "overwrite" | "clone";
}

export function useUploadLeadListCsv() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, file, fieldMapping, duplicateOption = "skip" }: UploadLeadListCsvInput) => {
      const body = new FormData();
      body.set("name", name);
      body.set("field_mapping", JSON.stringify(fieldMapping));
      body.set("duplicate_option", duplicateOption);
      body.set("file", file);
      const raw = await apiClient<unknown>("/lead-lists/csv", { method: "POST", body });
      return leadListSchema.parse(raw) as LeadList;
    },
    onSuccess: () => invalidateLeadLists(queryClient),
  });
}

export function useDeleteLeadList() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      await apiClient<unknown>(`/lead-lists/${id}`, { method: "DELETE" });
      return id;
    },
    onSuccess: (id) => invalidateLeadLists(queryClient, id),
  });
}

export interface LeadInput {
  phone?: string;
  name?: string | null;
  custom_fields?: Record<string, string>;
}

function invalidateLeads(queryClient: ReturnType<typeof useQueryClient>, id: string) {
  void queryClient.invalidateQueries({ queryKey: ["lead-lists", id, "leads"] });
  invalidateLeadLists(queryClient, id);
}

/** Add one lead to a list by hand (a phone already in the list is a 409). */
export function useAddLead(listId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: LeadInput & { phone: string }) =>
      campaignLeadSchema.parse(
        await apiClient<unknown>(`/lead-lists/${listId}/leads`, { method: "POST", body: JSON.stringify(input) })
      ),
    onSuccess: () => invalidateLeads(queryClient, listId),
  });
}

/** Edit a lead. Only sent keys change; `custom_fields` replaces the whole set. */
export function useUpdateLead(listId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ leadId, input }: { leadId: string; input: LeadInput }) =>
      campaignLeadSchema.parse(
        await apiClient<unknown>(`/lead-lists/${listId}/leads/${leadId}`, {
          method: "PATCH",
          body: JSON.stringify(input),
        })
      ),
    onSuccess: () => invalidateLeads(queryClient, listId),
  });
}

export function useDeleteLead(listId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (leadId: string) => {
      await apiClient<unknown>(`/lead-lists/${listId}/leads/${leadId}`, { method: "DELETE" });
      return leadId;
    },
    onSuccess: () => invalidateLeads(queryClient, listId),
  });
}

export type { CampaignLead, LeadList };
