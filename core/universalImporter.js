/**
 * Universal File Importer: accepts ANY file extension and converts
 * into a GeoJSON FeatureCollection (with lat/lon or tabular rows) so
 * map rendering, attribute table, and QC tools work on all file types.
 */

function parseCsvLine(line, delimiter = ",") {
  const out = [];
  let cur = "";
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === delimiter && !inQuotes) {
      out.push(cur.trim());
      cur = "";
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function parseKmlToGeoJson(xmlText) {
  const parser = new DOMParser();
  const doc = parser.parseFromString(xmlText, "text/xml");
  const placemarks = Array.from(doc.getElementsByTagName("Placemark"));
  const features = [];

  for (const pm of placemarks) {
    const nameEl = pm.getElementsByTagName("name")[0];
    const props = { Name: nameEl ? nameEl.textContent.trim() : "" };

    Array.from(pm.getElementsByTagName("Data")).forEach((d) => {
      const k = d.getAttribute("name");
      const v = d.getElementsByTagName("value")[0]?.textContent?.trim() ?? "";
      if (k) props[k] = v;
    });

    let geometry = null;
    const polyCoords = pm.getElementsByTagName("Polygon")[0]?.getElementsByTagName("coordinates")[0]?.textContent;
    const lineCoords = pm.getElementsByTagName("LineString")[0]?.getElementsByTagName("coordinates")[0]?.textContent;
    const ptCoords = pm.getElementsByTagName("Point")[0]?.getElementsByTagName("coordinates")[0]?.textContent;

    const parseCoordList = (raw) =>
      raw
        .trim()
        .split(/\s+/)
        .map((token) => token.split(",").map(Number))
        .filter(([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat))
        .map(([lon, lat]) => [lon, lat]);

    if (polyCoords) {
      const ring = parseCoordList(polyCoords);
      if (ring.length >= 3) {
        const first = ring[0];
        const last = ring[ring.length - 1];
        if (first[0] !== last[0] || first[1] !== last[1]) ring.push([...first]);
        geometry = { type: "Polygon", coordinates: [ring] };
      }
    } else if (lineCoords) {
      const coords = parseCoordList(lineCoords);
      if (coords.length >= 2) geometry = { type: "LineString", coordinates: coords };
    } else if (ptCoords) {
      const coords = parseCoordList(ptCoords);
      if (coords.length >= 1) geometry = { type: "Point", coordinates: coords[0] };
    }

    features.push({ type: "Feature", properties: props, geometry });
  }

  return { type: "FeatureCollection", features };
}

function parseCsvOrTextToGeoJson(text, fileName) {
  const lines = text.split(/\r?\n/).filter((l) => l.trim().length > 0);
  if (lines.length === 0) {
    return { type: "FeatureCollection", features: [] };
  }

  const delimiter = lines[0].includes("\t") ? "\t" : lines[0].includes(";") ? ";" : ",";
  const headers = parseCsvLine(lines[0], delimiter);
  const latIdx = headers.findIndex((h) => /^(lat|latitude|y|northing)$/i.test(h));
  const lonIdx = headers.findIndex((h) => /^(lon|lng|longitude|x|easting)$/i.test(h));

  const features = [];
  for (let i = 1; i < lines.length; i++) {
    const cells = parseCsvLine(lines[i], delimiter);
    const props = {};
    headers.forEach((h, idx) => {
      props[h || `col_${idx + 1}`] = cells[idx] ?? "";
    });

    let geometry = null;
    if (latIdx >= 0 && lonIdx >= 0) {
      const x = Number(cells[lonIdx]);
      const y = Number(cells[latIdx]);
      if (Number.isFinite(x) && Number.isFinite(y) && Math.abs(x) <= 180 && Math.abs(y) <= 90) {
        geometry = { type: "Point", coordinates: [x, y] };
      }
    }
    features.push({ type: "Feature", properties: props, geometry });
  }

  if (features.length === 0) {
    features.push({
      type: "Feature",
      properties: { FileName: fileName, Preview: text.slice(0, 300) },
      geometry: null
    });
  }

  return { type: "FeatureCollection", features };
}

export async function importAnyFile(file) {
  const name = file.name || "uploaded_file";
  const ext = (name.includes(".") ? name.split(".").pop() : "raw").toLowerCase();
  const text = await file.text();

  // 1. GeoJSON / JSON
  if (ext === "geojson" || ext === "json") {
    try {
      const parsed = JSON.parse(text);
      if (parsed?.type === "FeatureCollection" && Array.isArray(parsed.features)) {
        return { format: "GeoJSON", geojson: parsed };
      }
      if (parsed?.type === "Feature") {
        return { format: "GeoJSON Feature", geojson: { type: "FeatureCollection", features: [parsed] } };
      }
      if (parsed?.type && parsed?.coordinates) {
        return {
          format: "GeoJSON Geometry",
          geojson: { type: "FeatureCollection", features: [{ type: "Feature", properties: { Source: name }, geometry: parsed }] }
        };
      }
      return {
        format: "JSON Data",
        geojson: {
          type: "FeatureCollection",
          features: [{ type: "Feature", properties: { FileName: name, JSON_Summary: JSON.stringify(parsed).slice(0, 250) }, geometry: null }]
        }
      };
    } catch {
      return { format: `Malformed JSON (${ext})`, geojson: parseCsvOrTextToGeoJson(text, name) };
    }
  }

  // 2. KML / XML
  if (ext === "kml" || ext === "xml") {
    return { format: ext.toUpperCase(), geojson: parseKmlToGeoJson(text) };
  }

  // 3. CSV / TSV / TXT / DXF / DAT / any other text-readable file
  const looksTabular = ext === "csv" || ext === "tsv" || text.includes(",") || text.includes("\t");
  if (looksTabular) {
    return { format: ext.toUpperCase(), geojson: parseCsvOrTextToGeoJson(text, name) };
  }

  return {
    format: ext.toUpperCase(),
    geojson: {
      type: "FeatureCollection",
      features: [
        {
          type: "Feature",
          properties: {
            FileName: name,
            Extension: ext,
            SizeBytes: file.size,
            Snippet: text.slice(0, 200).replace(/\s+/g, " ").trim()
          },
          geometry: null
        }
      ]
    }
  };
}
