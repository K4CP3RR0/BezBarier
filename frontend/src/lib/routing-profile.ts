/** OSRM routing profiles used by BezBarier (small PBF, own walking-router*). */
export type RoutingProfile = "foot" | "wheelchair";

/** Map primary accessibility role → OSRM profile. */
export function routingProfileForRole(
  roleCode: string | null | undefined,
): RoutingProfile {
  return roleCode === "WHEELCHAIR" ? "wheelchair" : "foot";
}

export function routingProfileLabel(profile: RoutingProfile): string {
  return profile === "wheelchair"
    ? "Trasa pod wózek (unika schodów w grafie OSM)"
    : "Trasa piesza";
}

export function routingProfileHint(
  roleCode: string | null | undefined,
): string {
  if (roleCode === "WHEELCHAIR") {
    return "Profil: wózek. Routing omija highway=steps w danych OpenStreetMap. Zgłoszone bariery nadal sprawdzamy osobno wzdłuż trasy.";
  }
  if (roleCode === "BLIND") {
    return "Profil: niewidomy / słabowidzący. Trasa piesza + lista barier i ostrzeżenia przy trasie (klawiatura / czytniki).";
  }
  if (roleCode === "VOLUNTEER") {
    return "Profil: wolontariusz. Trasa piesza; możesz weryfikować bariery na liście.";
  }
  return "Trasa piesza według sieci OpenStreetMap. Ustaw profil w /profil, aby dopasować routing (np. wózek).";
}
