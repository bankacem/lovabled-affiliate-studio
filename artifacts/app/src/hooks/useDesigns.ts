import { useQuery } from "@tanstack/react-query";
import type { Design as ApiDesign } from "@workspace/api-client-react";
import { LOCAL_DESIGNS } from "@/data/localDesigns";

export type Design = ApiDesign;

function isValidDesignId(id: unknown): id is string {
  return typeof id === "string" &&
    id.trim().length > 0 &&
    id !== "undefined" &&
    id !== "null";
}

function isUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id);
}

/**
 * Read the public design snapshot embedded into each prerendered design page.
 * This lets React hydrate with the same record used to generate the HTML,
 * even when the runtime API is temporarily unavailable.
 */
function getPrerenderedDesign(id: string): Design | undefined {
  if (typeof document === "undefined") return undefined;
  const element = document.getElementById("prerendered-design-data");
  if (!element?.textContent) return undefined;

  try {
    const design = JSON.parse(element.textContent) as Design;
    return design?.id === id && isValidDesignId(design.id) ? design : undefined;
  } catch {
    return undefined;
  }
}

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
    if (!item || !isValidDesignId(item.id)) continue;
    const key = typeof item.redbubble_url === "string" && item.redbubble_url.trim()
      ? item.redbubble_url
      : item.id;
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

export function useDesign(id: string) {
  const localMatch = LOCAL_DESIGNS.find((d) => d.id === id);
  const prerenderedMatch = isValidDesignId(id) ? getPrerenderedDesign(id) : undefined;
  const initialDesign = localMatch || prerenderedMatch;
  const canFetch = isValidDesignId(id) && (!!localMatch || isUuid(id));

  return useQuery({
    queryKey: ["design", id],
    enabled: canFetch,
    initialData: initialDesign,
    queryFn: async () => {
      if (localMatch) return localMatch;
      if (!isUuid(id)) return null;
      // A real API 404 must win over the prerendered snapshot. Network/server
      // failures still throw, allowing React Query to retain its initial data.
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
