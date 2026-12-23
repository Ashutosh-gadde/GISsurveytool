/**
 * Computes planar area in sq.m using the shoelace formula.
 * Use projected coordinates (e.g., EPSG:32643 / 32644).
 */
export function ringAreaSqm(ring) {
  let sum = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    const [x1, y1] = ring[i];
    const [x2, y2] = ring[i + 1];
    sum += x1 * y2 - x2 * y1;
  }
  return Math.abs(sum) / 2;
}

/**
 * Runs QC checks on a GeoJSON FeatureCollection of cadastral parcels.
 */
export function runParcelQc(featureCollection, {
  idFields = ["Gat_No", "Survey_No", "PIN", "Join_No", "CTS_No"],
  minSliverSqm = 1.0,
  dupVertexTolerance = 0.01
} = {}) {
  const issues = [];
  const seenIds = new Map();

  const features = featureCollection?.features || [];
  features.forEach((feat, idx) => {
    const props = feat.properties || {};
    const geom = feat.geometry;

    // 1. Survey / Gat / PIN check
    const idKey = idFields.find((f) => props[f] !== undefined && String(props[f]).trim() !== "");
    const parcelId = idKey ? String(props[idKey]).trim() : null;

    if (!parcelId) {
      issues.push({
        featureIndex: idx,
        parcelId: `#${idx + 1}`,
        severity: "WARNING",
        code: "MISSING_PARCEL_ID",
        message: `Missing survey identifier (${idFields.join(" / ")}).`
      });
    } else if (seenIds.has(parcelId)) {
      issues.push({
        featureIndex: idx,
        parcelId,
        severity: "WARNING",
        code: "DUPLICATE_PARCEL_ID",
        message: `Duplicate survey/Gat ID "${parcelId}" (also at feature #${seenIds.get(parcelId) + 1}).`
      });
    } else {
      seenIds.set(parcelId, idx);
    }

    if (!geom || !geom.coordinates) {
      issues.push({
        featureIndex: idx,
        parcelId: parcelId || `#${idx + 1}`,
        severity: "ERROR",
        code: "NULL_GEOMETRY",
        message: "Feature has null or missing geometry."
      });
      return;
    }

    const polygons = geom.type === "Polygon"
      ? [geom.coordinates]
      : geom.type === "MultiPolygon"
        ? geom.coordinates
        : [];

    polygons.forEach((rings) => {
      const outer = rings[0] || [];
      if (outer.length < 4) {
        issues.push({
          featureIndex: idx,
          parcelId: parcelId || `#${idx + 1}`,
          severity: "ERROR",
          code: "INVALID_RING",
          message: "Polygon ring has fewer than 4 vertices."
        });
        return;
      }

      // 2. Ring closure check
      const first = outer[0];
      const last = outer[outer.length - 1];
      if (first[0] !== last[0] || first[1] !== last[1]) {
        issues.push({
          featureIndex: idx,
          parcelId: parcelId || `#${idx + 1}`,
          severity: "ERROR",
          code: "UNCLOSED_RING",
          message: "Outer boundary ring is not closed."
        });
      }

      // 3. Duplicate / near-duplicate consecutive vertices
      let dupCount = 0;
      for (let i = 0; i < outer.length - 1; i++) {
        const dx = outer[i][0] - outer[i + 1][0];
        const dy = outer[i][1] - outer[i + 1][1];
        if (Math.hypot(dx, dy) < dupVertexTolerance) dupCount++;
      }
      if (dupCount > 0) {
        issues.push({
          featureIndex: idx,
          parcelId: parcelId || `#${idx + 1}`,
          severity: "INFO",
          code: "DUPLICATE_VERTICES",
          message: `${dupCount} duplicate/near-duplicate vertex pair(s) found.`
        });
      }

      // 4. Zero or sliver area check (assumes projected meters)
      const area = ringAreaSqm(outer);
      if (area < minSliverSqm) {
        issues.push({
          featureIndex: idx,
          parcelId: parcelId || `#${idx + 1}`,
          severity: "ERROR",
          code: "SLIVER_OR_ZERO_AREA",
          message: `Very small polygon area (${area.toFixed(2)} sq.m). Check topology or CRS.`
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
