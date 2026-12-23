export function detectNearMissVertices(featureCollection, toleranceUnits = 0.00001) {
  const vertices = [];
  (featureCollection?.features || []).forEach((feat, fIdx) => {
    const g = feat.geometry;
    if (!g?.coordinates) return;
    const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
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
      if (d > 0 && d <= toleranceUnits) {
        nearMisses.push({ featureA: vertices[i].fIdx + 1, featureB: vertices[j].fIdx + 1, distance: d });
      }
    }
  }
  return nearMisses;
}
