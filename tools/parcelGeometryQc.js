export function ringAreaSqm(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

export function runParcelQc(featureCollection, {
  idFields = ["Gat_No", "Survey_No", "PIN", "Join_No", "CTS_No", "Name"],
  minSliverSqm = 1.0,
  dupVertexTolerance = 0.01
} = {}) {
  const issues = [];
  const seenIds = new Map();
  const features = featureCollection?.features || [];

  features.forEach((feat, idx) => {
    const props = feat.properties || {};
    const geom = feat.geometry;

    const idKey = idFields.find((f) => props[f] !== undefined && String(props[f]).trim() !== "");
    const parcelId = idKey ? String(props[idKey]).trim() : null;

    if (!parcelId) {
      issues.push({
        featureIndex: idx,
        parcelId: `Row #${idx + 1}`,
        severity: "WARNING",
        code: "MISSING_PARCEL_ID",
        message: "Missing Gat / Survey / PIN / Name identifier."
      });
    } else if (seenIds.has(parcelId)) {
      issues.push({
        featureIndex: idx,
        parcelId,
        severity: "WARNING",
        code: "DUPLICATE_PARCEL_ID",
        message: `Duplicate ID "${parcelId}" (first seen at Row #${seenIds.get(parcelId) + 1}).`
      });
    } else {
      seenIds.set(parcelId, idx);
    }

    if (!geom || !geom.coordinates) return;

    const polygons =
      geom.type === "Polygon"
        ? [geom.coordinates]
        : geom.type === "MultiPolygon"
          ? geom.coordinates
          : [];

    polygons.forEach((rings) => {
      const outer = rings[0] || [];
      if (outer.length < 4) {
        issues.push({
          featureIndex: idx,
          parcelId: parcelId || `Row #${idx + 1}`,
          severity: "ERROR",
          code: "INVALID_RING",
          message: "Polygon ring has fewer than 4 vertices."
        });
        return;
      }

      const first = outer[0];
      const last = outer[outer.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        issues.push({
          featureIndex: idx,
          parcelId: parcelId || `Row #${idx + 1}`,
          severity: "ERROR",
          code: "UNCLOSED_RING",
          message: "Outer boundary ring is not closed."
        });
      }

      let dupCount = 0;
      for (let i = 0; i < outer.length - 1; i++) {
        const d = Math.hypot(outer[i][0] - outer[i + 1][0], outer[i][1] - outer[i + 1][1]);
        if (d < dupVertexTolerance) dupCount++;
      }
      if (dupCount > 0) {
        issues.push({
          featureIndex: idx,
          parcelId: parcelId || `Row #${idx + 1}`,
          severity: "INFO",
          code: "DUPLICATE_VERTICES",
          message: `${dupCount} duplicate/near-duplicate vertex pair(s).`
        });
      }

      const area = ringAreaSqm(outer);
      if (area > 0 && area < minSliverSqm) {
        issues.push({
          featureIndex: idx,
          parcelId: parcelId || `Row #${idx + 1}`,
          severity: "ERROR",
          code: "SLIVER_AREA",
          message: `Small polygon (${area.toFixed(4)}). Check sliver or coordinate units.`
        });
      }
    });
  });

  return {
    totalFeatures: features.length,
    issueCount: issues.length,
    issues
  };
}
