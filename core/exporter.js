import { buildOutputFilename } from "./filename.js";

function geojsonToKml(geojson) {
  const placemarks = (geojson?.features || [])
    .map((f, idx) => {
      const props = f.properties || {};
      const title = props.Gat_No || props.Survey_No || props.PIN || props.Name || `Feature_${idx + 1}`;
      const rows = Object.entries(props)
        .map(([k, v]) => `<Data name="${escapeXml(k)}"><value>${escapeXml(String(v ?? ""))}</value></Data>`)
        .join("");

      let geomXml = "";
      const g = f.geometry;
      if (g?.type === "Point" && Array.isArray(g.coordinates)) {
        const [lon, lat] = g.coordinates;
        geomXml = `<Point><coordinates>${lon},${lat},0</coordinates></Point>`;
      } else if (g?.type === "LineString" && Array.isArray(g.coordinates)) {
        const coords = g.coordinates.map(([lon, lat]) => `${lon},${lat},0`).join(" ");
        geomXml = `<LineString><coordinates>${coords}</coordinates></LineString>`;
      } else if (g?.type === "Polygon" && Array.isArray(g.coordinates?.[0])) {
        const coords = g.coordinates[0].map(([lon, lat]) => `${lon},${lat},0`).join(" ");
        geomXml = `<Polygon><outerBoundaryIs><LinearRing><coordinates>${coords}</coordinates></LinearRing></outerBoundaryIs></Polygon>`;
      }

      return `<Placemark><name>${escapeXml(String(title))}</name><ExtendedData>${rows}</ExtendedData>${geomXml}</Placemark>`;
    })
    .join("\n");

  return `<?xml version="1.0" encoding="UTF-8"?>
<kml xmlns="http://www.opengis.net/kml/2.2">
  <Document>
    ${placemarks}
  </Document>
</kml>`;
}

function escapeXml(str) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function geojsonToCsv(geojson) {
  const features = geojson?.features || [];
  if (features.length === 0) return "index,geometry_type\n";

  const keys = Array.from(
    new Set(features.flatMap((f) => Object.keys(f.properties || {})))
  );
  const header = ["row_index", "geometry_type", ...keys].map(csvCell).join(",");
  const lines = features.map((f, i) => {
    const props = f.properties || {};
    const vals = [i + 1, f.geometry?.type || "NONE", ...keys.map((k) => props[k] ?? "")];
    return vals.map(csvCell).join(",");
  });

  return "\uFEFF" + [header, ...lines].join("\n");
}

function csvCell(val) {
  const s = String(val ?? "");
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function exportConvertedFile(inputFilename, format, geojson, qcReport) {
  const filename = buildOutputFilename(inputFilename, format);
  let content = "";
  let mime = "text/plain;charset=utf-8";

  if (format === "geojson") {
    content = JSON.stringify(geojson, null, 2);
    mime = "application/geo+json;charset=utf-8";
  } else if (format === "json") {
    content = JSON.stringify({ sourceFile: inputFilename, qcReport, data: geojson }, null, 2);
    mime = "application/json;charset=utf-8";
  } else if (format === "kml") {
    content = geojsonToKml(geojson);
    mime = "application/vnd.google-earth.kml+xml;charset=utf-8";
  } else if (format === "csv") {
    content = geojsonToCsv(geojson);
    mime = "text/csv;charset=utf-8";
  } else {
    content = [
      `Source File: ${inputFilename}`,
      `Output File: ${filename}`,
      `Total Features: ${geojson?.features?.length || 0}`,
      `QC Issues: ${qcReport?.issueCount || 0}`,
      "",
      ...(qcReport?.issues || []).map((i) => `[${i.severity}] ${i.parcelId} (${i.code}): ${i.message}`)
    ].join("\n");
    mime = "text/plain;charset=utf-8";
  }

  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
