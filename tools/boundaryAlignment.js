/**
 * Boundary Shift & Snap Tolerance Inspector for checking CRS consistency
 * and near-miss vertices across adjacent parcels.
 */
export function detectNearMissVertices(featureCollection, toleranceMeters = 0.25) {
  const vertices = [];
  const features = featureCollection?.features || [];

  features.forEach((feat, fIdx) => {
    const geom = feat.geometry;
    if (!geom || !geom.coordinates) return;
    const polys = geom.type === "Polygon" ? [geom.coordinates] : geom.type === "MultiPolygon" ? geom.coordinates : [];
    polys.forEach((rings) => {
      (rings[0] || []).forEach((pt, vIdx) => {
        vertices.push({ fIdx, vIdx, x: pt[0], y: pt[1] });
      });
    });
  });

  const nearMisses = [];
  for (let i = 0; i < vertices.length; i++) {
    for (let j = i + 1; j < vertices.length; j++) {
      if (vertices[i].fIdx === vertices[j].fIdx) continue;
      const d = Math.hypot(vertices[i].x - vertices[j].x, vertices[i].y - vertices[j].y);
      if (d > 0 && d <= toleranceMeters) {
        nearMisses.push({
          featureA: vertices[i].fIdx,
          featureB: vertices[j].fIdx,
          distance: +d.toFixed(4)
        });
      }
    }
  }
  return nearMisses;
}
