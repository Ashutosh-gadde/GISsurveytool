/**
 * Survey / Gat / PIN / Join_No attribute auditor for Maharashtra cadastral datasets.
 */
export function auditSurveyNumbers(featureCollection, {
  idFields = ["Gat_No", "Survey_No", "PIN", "Join_No", "CTS_No"]
} = {}) {
  const features = featureCollection?.features || [];
  const counts = new Map();
  const missing = [];
  const normalizedList = [];

  features.forEach((feat, idx) => {
    const props = feat.properties || {};
    const matchedField = idFields.find(
      (f) => props[f] !== undefined && props[f] !== null && String(props[f]).trim() !== ""
    );

    if (!matchedField) {
      missing.push({ featureIndex: idx, reason: `Missing all of: ${idFields.join(", ")}` });
      return;
    }

    const rawVal = String(props[matchedField]);
    const cleanVal = rawVal.trim().replace(/\s+/g, " ");
    normalizedList.push({ featureIndex: idx, field: matchedField, value: cleanVal });
    counts.set(cleanVal, (counts.get(cleanVal) || 0) + 1);
  });

  const duplicates = [];
  for (const [val, count] of counts.entries()) {
    if (count > 1) duplicates.push({ id: val, count });
  }

  return {
    total: features.length,
    missingCount: missing.length,
    duplicateCount: duplicates.length,
    missing,
    duplicates
  };
}
