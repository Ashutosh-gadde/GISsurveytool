export function auditSurveyNumbers(featureCollection, {
  idFields = ["Gat_No", "Survey_No", "PIN", "Join_No", "CTS_No", "Name"]
} = {}) {
  const features = featureCollection?.features || [];
  const counts = new Map();
  const missing = [];

  features.forEach((feat, idx) => {
    const props = feat.properties || {};
    const matched = idFields.find((f) => props[f] !== undefined && String(props[f]).trim() !== "");
    if (!matched) {
      missing.push({ row: idx + 1, reason: `Missing ${idFields.join(" / ")}` });
      return;
    }
    const val = String(props[matched]).trim().replace(/\s+/g, " ");
    counts.set(val, (counts.get(val) || 0) + 1);
  });

  const duplicates = [];
  for (const [id, count] of counts.entries()) {
    if (count > 1) duplicates.push({ id, count });
  }

  return {
    total: features.length,
    missingCount: missing.length,
    duplicateCount: duplicates.length,
    missing,
    duplicates
  };
}
