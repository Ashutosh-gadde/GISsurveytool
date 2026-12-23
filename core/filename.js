/**
 * Always builds an openable output filename prefixed with "Output_".
 * Example: "gat_254.kml" -> "Output_gat_254.geojson"
 */
export function buildOutputFilename(inputFilename, targetExt, { batch = false } = {}) {
  const safeName = (inputFilename || "survey_data")
    .split(/[\\/]/)
    .pop()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
    .trim();

  const dotIdx = safeName.lastIndexOf(".");
  const rawBase = dotIdx > 0 ? safeName.slice(0, dotIdx) : safeName;
  const cleanBase = rawBase.replace(/^Output_/i, "") || "survey_data";
  const ext = (targetExt || "geojson").replace(/^\./, "").toLowerCase();

  if (batch) {
    return `Output_${cleanBase}_batch.zip`;
  }
  return `Output_${cleanBase}.${ext}`;
}
