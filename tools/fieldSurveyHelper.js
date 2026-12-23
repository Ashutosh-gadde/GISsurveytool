export function computeTraverseClosure(legs) {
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
