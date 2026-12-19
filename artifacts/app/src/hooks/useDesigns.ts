import { useQuery } from "@tanstack/react-query";
import type { Design as ApiDesign } from "@workspace/api-client-react";
import { LOCAL_DESIGNS } from "@/data/localDesigns";

export type Design = ApiDesign;

async function apiJson<T>(path: string, notFoundFallback?: T): Promise<T> {
  const response = await fetch(`/api${path}`, { headers: { Accept: "application/json" } });
  const payload = await response.json().catch(() => null);
  if (response.status === 404 && notFoundFallback !== undefined) {
    return notFoundFallback;
  }
  if (!response.ok) {
    throw new Error(payload?.error || `Failed to load designs (${response.status})`);
  }
  return payload as T;
}

function mergeDesigns(local: Design[], remote: Design[]): Design[] {
  const seen = new Set<string>();
  const merged: Design[] = [];
  for (const item of [...local, ...remote]) {
    const key = item.redbubble_url || item.id;
    if (seen.has(key)) continue;
    seen.add(key);
    merged.push(item);
  }
  return merged;
}

export function useDesigns(category?: string) {
  const selectedCategory = category && category !== "All" ? category : undefined;
  const result = useQuery({
    queryKey: ["designs", selectedCategory],
    queryFn: async () => {
      const filteredLocal = selectedCategory
        ? LOCAL_DESIGNS.filter((d) => d.category === selectedCategory)
        : LOCAL_DESIGNS;
      try {
        const params = new URLSearchParams({ limit: "500", offset: "0" });
        if (selectedCategory) params.set("category", selectedCategory);
        const payload = await apiJson<{ designs: Design[]; total: number }>(
          `/designs?${params.toString()}`,
          { designs: [], total: 0 },
        );
        return mergeDesigns(filteredLocal, payload.designs ?? []);
      } catch {
        return filteredLocal;
      }
    },
  });

  return {
    ...result,
    data: result.data,
    isLoading: result.isLoading,
    error: result.error,
  };
}

export function isValidDesignId(id?: string): boolean {
  if (!id) return false;
  const normalized = id.trim().toLowerCase();
  return normalized.length > 0 && normalized !== "undefined" && normalized !== "null";
}

export function useDesign(id: string) {
  const valid = isValidDesignId(id);
  return useQuery({
    queryKey: ["design", valid ? id : "__invalid__"],
    enabled: valid,
    queryFn: async () => {
      if (!valid) return null;
      const localMatch = LOCAL_DESIGNS.find((d) => d.id === id);
      if (localMatch) return localMatch;
      return apiJson<Design | null>(`/designs/${encodeURIComponent(id)}`, null);
    },
  });
}

export function useFeaturedDesigns() {
  const result = useQuery({
    queryKey: ["featured-designs"],
    queryFn: async () => {
      const localFeatured = LOCAL_DESIGNS.filter((d) => d.featured);
      try {
        const payload = await apiJson<{ designs: Design[] }>(
          "/designs?featured=true&limit=4&offset=0",
          { designs: [] },
        );
        return mergeDesigns(localFeatured, payload.designs ?? []).slice(0, 4);
      } catch {
        return localFeatured.slice(0, 4);
      }
    },
  });

  return {
    ...result,
    data: result.data,
  };
}
