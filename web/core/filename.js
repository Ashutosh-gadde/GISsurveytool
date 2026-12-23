/**
 * Generates sanitized output filenames using the input file base name
 * prefixed with "Output_".
 * Example: "254_gat_map.kml" -> "Output_254_gat_map.geojson"
 */
export function buildOutputFilename(inputFilename, targetExt, { batch = false } = {}) {
  const safeName = (inputFilename || "converted_file")
    .split(/[\\/]/)
    .pop()
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
    .trim();

  const dotIdx = safeName.lastIndexOf(".");
  const rawBase = dotIdx > 0 ? safeName.slice(0, dotIdx) : safeName;
  const cleanBase = rawBase.replace(/^Output_/i, "") || "file";
  const ext = (targetExt || "geojson").replace(/^\./, "").toLowerCase();

  if (batch) {
    return `Output_${cleanBase}_batch.zip`;
  }
  return `Output_${cleanBase}.${ext}`;
}
