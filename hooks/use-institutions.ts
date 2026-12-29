import { useQuery } from "@tanstack/react-query";

import { institutionService } from "@/lib/services/institutions";
import type { Institution } from "@/lib/types";

/** Display name: the short name when there is one ("Itaú"), else the name. */
export function institutionLabel(institution: Pick<Institution, "name" | "short_name">) {
  return institution.short_name || institution.name;
}

/** Banks the user can pick, sorted by how they are shown. */
export const useInstitutions = () => {
  return useQuery({
    queryKey: ["institutions"],
    queryFn: () => institutionService.getInstitutions(),
    select: (data) =>
      [...data.content].sort((a, b) =>
        institutionLabel(a).localeCompare(institutionLabel(b), "pt-BR"),
      ),
    // The catalog rarely changes.
    staleTime: 5 * 60 * 1000,
  });
};
