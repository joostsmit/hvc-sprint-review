// Koppeling van Azure DevOps tags naar Business Unit. Vul schrijfvarianten aan bij `tags`.
export const BUSINESS_UNITS = [
  { name: "Energie uit Afval", tags: ["energie uit afval", "eua", "eua wvg"] },
  { name: "GGC", tags: ["ggc", "gg&c"] },
  { name: "Warmte", tags: ["warmte", "dew"] },
  { name: "Opwek", tags: ["opwek"] },
  { name: "Finance", tags: ["finance", "controlling", "oracle"] },
  { name: "Digitalisering", tags: ["digitalisering", "product improvement"] },
];

export const NO_BU = "Zonder BU";

function normalize(tag: string): string {
  return tag.toLowerCase().replace(/[-_:]+/g, " ").replace(/\s+/g, " ").trim().replace(/^bu /, "");
}

export function buForTag(tag: string): string | null {
  const key = normalize(tag);
  return BUSINESS_UNITS.find((bu) => bu.tags.includes(key))?.name ?? null;
}

export function busForTags(tags: string[]): string[] {
  return [...new Set(tags.map(buForTag).filter((bu): bu is string => bu !== null))];
}
