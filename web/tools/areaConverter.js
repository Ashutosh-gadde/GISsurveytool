export const SQM_PER_UNIT = {
  sqm: 1,
  are: 100,          // 1 Are (R) = 100 sq. m
  hectare: 10000,    // 1 Ha = 10,000 sq. m = 100 Are
  guntha: 101.1714,  // 1 Guntha = 101.17 sq. m (40 Guntha = 1 Acre)
  acre: 4046.8564    // 1 Acre = 4,046.86 sq. m
};

/**
 * Converts square meters to all standard Maharashtra revenue units.
 */
export function convertAreaFromSqm(sqm) {
  const area = Math.max(0, Number(sqm) || 0);
  const ha = Math.floor(area / SQM_PER_UNIT.hectare);
  const remAfterHa = area - ha * SQM_PER_UNIT.hectare;
  const are = +(remAfterHa / SQM_PER_UNIT.are).toFixed(2);

  return {
    sqm: +area.toFixed(2),
    hectare: +(area / SQM_PER_UNIT.hectare).toFixed(4),
    are: +(area / SQM_PER_UNIT.are).toFixed(2),
    guntha: +(area / SQM_PER_UNIT.guntha).toFixed(2),
    acre: +(area / SQM_PER_UNIT.acre).toFixed(4),
    haAreFormat: `${ha}-${are.toFixed(2).padStart(5, "0")}` // Standard H-R format (e.g., 1-24.50)
  };
}

/**
 * Reconciles computed polygon area (sq.m) against an ROR/7-12 recorded area.
 * rorUnit: "sqm" | "are" | "hectare" | "guntha" | "acre"
 */
export function checkRorAreaMismatch(computedSqm, rorValue, rorUnit = "hectare", tolerancePct = 2.0) {
  const factor = SQM_PER_UNIT[rorUnit] ?? 1;
  const rorSqm = Number(rorValue) * factor;
  if (!Number.isFinite(rorSqm) || rorSqm <= 0) {
    return { status: "MISSING_ROR", diffSqm: null, diffPct: null };
  }

  const diffSqm = computedSqm - rorSqm;
  const diffPct = (diffSqm / rorSqm) * 100;
  const status = Math.abs(diffPct) > tolerancePct ? "MISMATCH" : "OK";

  return {
    status,
    computedSqm: +computedSqm.toFixed(2),
    rorSqm: +rorSqm.toFixed(2),
    diffSqm: +diffSqm.toFixed(2),
    diffPct: +diffPct.toFixed(2)
  };
}
