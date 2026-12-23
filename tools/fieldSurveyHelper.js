/**
 * Field Survey & Traverse Helper for Maharashtra Mojni / field checks.
 * Computes perimeter, side lengths, and basic traverse misclosure.
 */
export function computeRingPerimeter(ring) {
  let total = 0;
  for (let i = 0; i < ring.length - 1; i++) {
    total += Math.hypot(ring[i + 1][0] - ring[i][0], ring[i + 1][1] - ring[i][1]);
  }
  return +total.toFixed(2);
}

export function computeTraverseClosure(legs) {
  // legs: Array of { distance: number, bearingDeg: number }
  let sumN = 0;
  let sumE = 0;
  let totalDist = 0;

  legs.forEach(({ distance, bearingDeg }) => {
    const rad = (Number(bearingDeg) * Math.PI) / 180;
    sumN += Number(distance) * Math.cos(rad);
    sumE += Number(distance) * Math.sin(rad);
    totalDist += Math.abs(Number(distance));
  });

  const misclosure = Math.hypot(sumN, sumE);
  const precisionRatio = misclosure > 0 ? Math.round(totalDist / misclosure) : Infinity;

  return {
    totalDistance: +totalDist.toFixed(2),
    deltaN: +sumN.toFixed(4),
    deltaE: +sumE.toFixed(4),
    misclosure: +misclosure.toFixed(4),
    precision: precisionRatio === Infinity ? "EXACT" : `1:${precisionRatio}`
  };
}
