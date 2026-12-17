// JSON-LD helpers. Real sites (e.g. WordPress + Yoast) nest entities inside
// "@graph" and give "@type" as either a string or a list.
export type SchemaNode = Record<string, unknown>;

export function schemaNodes(block: unknown): SchemaNode[] {
  if (Array.isArray(block)) return block.flatMap(schemaNodes);
  if (!block || typeof block !== "object") return [];
  const obj = block as SchemaNode;
  return [obj, ...schemaNodes(obj["@graph"] ?? [])];
}

export function typesOf(node: SchemaNode): string[] {
  const t = node["@type"];
  return (Array.isArray(t) ? t : [t]).filter((x): x is string => typeof x === "string");
}

// Organization / LocalBusiness and the common subtypes of each.
export const ORG_TYPES = [
  "Organization", "LocalBusiness", "ProfessionalService", "Corporation", "NGO", "EducationalOrganization",
  "Store", "Restaurant", "LegalService", "FinancialService", "AccountingService", "MedicalBusiness",
  "MedicalOrganization", "Dentist", "RealEstateAgent", "HomeAndConstructionBusiness", "HealthAndBeautyBusiness",
  "BeautySalon", "EventVenue", "LodgingBusiness", "Hotel",
];

export const isOrgNode = (node: SchemaNode) => typesOf(node).some((t) => ORG_TYPES.includes(t));
