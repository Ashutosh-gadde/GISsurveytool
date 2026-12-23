import { applyLanguage } from "./i18n.js";
import { buildOutputFilename } from "./core/filename.js";
import { importAnyFile } from "./core/universalImporter.js";
import { exportConvertedFile } from "./core/exporter.js";
import { convertAreaFromSqm, checkRorAreaMismatch } from "./tools/areaConverter.js";
import { runParcelQc } from "./tools/parcelGeometryQc.js";
import { auditSurveyNumbers } from "./tools/surveyNumberTools.js";
import { detectNearMissVertices } from "./tools/boundaryAlignment.js";
import { computeTraverseClosure } from "./tools/fieldSurveyHelper.js";

// DOM references
const fileInput = document.getElementById("fileInput");
const browseBtn = document.getElementById("browseBtn");
const crsSelect = document.getElementById("crsSelect");
const exportFormat = document.getElementById("exportFormat");
const langToggle = document.getElementById("langToggle");
const downloadBtn = document.getElementById("downloadBtn");
const inputFileLabel = document.getElementById("inputFileLabel");
const outputFilePreview = document.getElementById("outputFilePreview");
const formatDetectedLabel = document.getElementById("formatDetectedLabel");
const statusText = document.getElementById("statusText");
const featureCount = document.getElementById("featureCount");
const activeCrsLabel = document.getElementById("activeCrsLabel");
const qcList = document.getElementById("qcList");
const issueBadge = document.getElementById("issueBadge");
const nonSpatialBanner = document.getElementById("nonSpatialBanner");
const attrPanel = document.getElementById("attrPanel");
const toggleAttrBtn = document.getElementById("toggleAttrBtn");
const attrSearch = document.getElementById("attrSearch");
const attrRowCount = document.getElementById("attrRowCount");
const attrTableHead = document.querySelector("#attrTable thead");
const attrTableBody = document.querySelector("#attrTable tbody");
const activeToolTitle = document.getElementById("activeToolTitle");
const toolControls = document.getElementById("toolControls");

// State
let lang = "en";
let activeTool = "qc";
let currentFileName = "";
let currentGeoJson = { type: "FeatureCollection", features: [] };
let currentQcReport = { totalFeatures: 0, issueCount: 0, issues: [] };

// Map setup (Leaflet)
const map = L.map("mapCanvas").setView([18.4088, 76.5604], 10); // Default Maharashtra (Latur/Nanded belt)
L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
  maxZoom: 20,
  attribution: "&copy; OpenStreetMap"
}).addTo(map);

const vectorLayerGroup = L.featureGroup().addTo(map);
const layerByFeatureIndex = new Map();

function updateOutputPreview() {
  if (!currentFileName) {
    outputFilePreview.textContent = "Output: —";
    return;
  }
  outputFilePreview.textContent = `Output: ${buildOutputFilename(currentFileName, exportFormat.value)}`;
}

function renderMap(geojson) {
  vectorLayerGroup.clearLayers();
  layerByFeatureIndex.clear();

  const spatialFeatures = (geojson?.features || []).filter((f) => f.geometry && f.geometry.coordinates);
  const nonSpatialCount = (geojson?.features || []).length - spatialFeatures.length;

  if (nonSpatialCount > 0) {
    nonSpatialBanner.textContent = `${nonSpatialCount} row(s) have no map coordinates (tabular/text/attribute data shown in table below).`;
    nonSpatialBanner.classList.remove("hidden");
  } else {
    nonSpatialBanner.classList.add("hidden");
  }

  if (spatialFeatures.length === 0) return;

  const geoLayer = L.geoJSON(
    { type: "FeatureCollection", features: spatialFeatures },
    {
      style: { color: "#0b57d0", weight: 2, fillOpacity: 0.2 },
      onEachFeature: (feature, layer) => {
        const idx = geojson.features.indexOf(feature);
        if (idx >= 0) layerByFeatureIndex.set(idx, layer);
        const props = feature.properties || {};
        const label = props.Gat_No || props.Survey_No || props.PIN || props.Name || `Feature #${idx + 1}`;
        layer.bindPopup(`<strong>${label}</strong>`);
      }
    }
  );

  geoLayer.addTo(vectorLayerGroup);
  try {
    const bounds = vectorLayerGroup.getBounds();
    if (bounds.isValid()) map.fitBounds(bounds, { padding: [24, 24] });
  } catch {
    // Ignore invalid bounds
  }
}

function zoomToFeature(idx) {
  const layer = layerByFeatureIndex.get(idx);
  if (!layer) return;
  if (layer.getBounds) {
    map.fitBounds(layer.getBounds(), { padding: [30, 30] });
  } else if (layer.getLatLng) {
    map.setView(layer.getLatLng(), 17);
  }
  layer.openPopup?.();
}

function renderAttributeTable(geojson, filterText = "") {
  const q = filterText.trim().toLowerCase();
  const allFeatures = geojson?.features || [];

  const filtered = allFeatures
    .map((f, idx) => ({ f, idx }))
    .filter(({ f }) => {
      if (!q) return true;
      return JSON.stringify(f.properties || {}).toLowerCase().includes(q);
    });

  attrRowCount.textContent = `${filtered.length} / ${allFeatures.length} rows`;

  if (filtered.length === 0) {
    attrTableHead.innerHTML = "<tr><th>Info</th></tr>";
    attrTableBody.innerHTML = `<tr><td class="muted">No matching rows.</td></tr>`;
    return;
  }

  const cols = Array.from(
    new Set(filtered.flatMap(({ f }) => Object.keys(f.properties || {})))
  ).slice(0, 8);

  attrTableHead.innerHTML = `<tr><th>#</th><th>Geom</th>${cols.map((c) => `<th>${c}</th>`).join("")}</tr>`;
  attrTableBody.innerHTML = filtered
    .map(({ f, idx }) => {
      const props = f.properties || {};
      const geomType = f.geometry?.type || "NONE";
      const cells = cols.map((c) => `<td>${props[c] ?? ""}</td>`).join("");
      return `<tr class="clickable-row" data-idx="${idx}"><td>${idx + 1}</td><td>${geomType}</td>${cells}</tr>`;
    })
    .join("");

  attrTableBody.querySelectorAll("tr.clickable-row").forEach((tr) => {
    tr.addEventListener("click", () => zoomToFeature(Number(tr.dataset.idx)));
  });
}

function renderQcInspector(report) {
  issueBadge.textContent = `${report.issueCount} issue${report.issueCount === 1 ? "" : "s"}`;
  issueBadge.className = `badge ${report.issueCount > 0 ? "badge-warn" : "badge-ok"}`;

  if (!report.issues || report.issues.length === 0) {
    qcList.innerHTML = `<p class="muted">No issues flagged across ${report.totalFeatures} row(s)/feature(s).</p>`;
    return;
  }

  qcList.innerHTML = report.issues
    .map(
      (i) => `
      <div class="issue-item ${i.severity}" data-idx="${i.featureIndex ?? -1}">
        <strong>${i.parcelId} — ${i.code}</strong>
        <span>${i.message}</span>
      </div>`
    )
    .join("");

  qcList.querySelectorAll(".issue-item").forEach((el) => {
    el.addEventListener("click", () => {
      const idx = Number(el.dataset.idx);
      if (idx >= 0) zoomToFeature(idx);
    });
  });
}

function renderToolWorkspace(toolName) {
  activeTool = toolName;
  document.querySelectorAll(".tool-btn").forEach((btn) => {
    btn.classList.toggle("active", btn.dataset.tool === toolName);
  });

  if (toolName === "qc") {
    activeToolTitle.textContent = "Parcel Topology & Geometry QC";
    toolControls.innerHTML = `
      <label>Min Sliver Area <input type="number" id="qcSliverInput" value="1.0" step="0.1" /></label>
      <button id="runQcBtn" class="btn btn-primary" type="button">Run Geometry QC</button>
    `;
    document.getElementById("runQcBtn").addEventListener("click", () => {
      const minSliverSqm = Number(document.getElementById("qcSliverInput").value) || 1.0;
      currentQcReport = runParcelQc(currentGeoJson, { minSliverSqm });
      renderQcInspector(currentQcReport);
      statusText.textContent = `QC finished (${currentQcReport.issueCount} issues)`;
    });
  } else if (toolName === "area") {
    activeToolTitle.textContent = "Area Converter & ROR (7/12) Check";
    toolControls.innerHTML = `
      <label>Area (Sq. Meters) <input type="number" id="areaSqmInput" value="4046.86" step="0.01" /></label>
      <label>ROR / 7-12 Value <input type="number" id="rorValInput" placeholder="e.g. 0.4047" step="0.0001" /></label>
      <label>ROR Unit
        <select id="rorUnitSelect">
          <option value="hectare" selected>Hectare (Ha)</option>
          <option value="are">Are (R)</option>
          <option value="sqm">Sq. Meter</option>
          <option value="guntha">Guntha</option>
          <option value="acre">Acre</option>
        </select>
      </label>
      <button id="calcAreaBtn" class="btn btn-primary" type="button">Convert & Compare</button>
      <div id="areaResultBox" class="result-box">Enter Sq. Meters and click Convert.</div>
    `;
    const runCalc = () => {
      const sqm = Number(document.getElementById("areaSqmInput").value) || 0;
      const conv = convertAreaFromSqm(sqm);
      const rorVal = document.getElementById("rorValInput").value;
      const rorUnit = document.getElementById("rorUnitSelect").value;
      let rorHtml = "";
      if (rorVal !== "") {
        const cmp = checkRorAreaMismatch(sqm, Number(rorVal), rorUnit);
        rorHtml = `<br/><strong>ROR Check:</strong> ${cmp.status} (Diff: ${cmp.diffSqm} sq.m / ${cmp.diffPct}%)`;
      }
      document.getElementById("areaResultBox").innerHTML =
        `<strong>H-R:</strong> ${conv.haAreFormat}<br/><strong>Guntha:</strong> ${conv.guntha} | <strong>Acre:</strong> ${conv.acre}<br/><strong>Are:</strong> ${conv.are} | <strong>Sq.m:</strong> ${conv.sqm}${rorHtml}`;
    };
    document.getElementById("calcAreaBtn").addEventListener("click", runCalc);
    runCalc();
  } else if (toolName === "survey") {
    activeToolTitle.textContent = "Gat / Survey / PIN Audit";
    toolControls.innerHTML = `
      <button id="auditSurveyBtn" class="btn btn-primary" type="button">Audit Survey / Gat / PIN</button>
      <div id="surveyResultBox" class="result-box">Click Audit to inspect missing or duplicate IDs.</div>
    `;
    document.getElementById("auditSurveyBtn").addEventListener("click", () => {
      const res = auditSurveyNumbers(currentGeoJson);
      document.getElementById("surveyResultBox").innerHTML =
        `Total: <strong>${res.total}</strong> | Missing ID: <strong>${res.missingCount}</strong> | Duplicates: <strong>${res.duplicateCount}</strong>`;
      currentQcReport = {
        totalFeatures: res.total,
        issueCount: res.missingCount + res.duplicateCount,
        issues: [
          ...res.missing.map((m) => ({
            featureIndex: m.row - 1,
            parcelId: `Row #${m.row}`,
            severity: "WARNING",
            code: "MISSING_ID",
            message: m.reason
          })),
          ...res.duplicates.map((d) => ({
            featureIndex: -1,
            parcelId: d.id,
            severity: "WARNING",
            code: "DUPLICATE_ID",
            message: `Appears ${d.count} times`
          }))
        ]
      };
      renderQcInspector(currentQcReport);
    });
  } else if (toolName === "shift") {
    activeToolTitle.textContent = "Boundary Shift & Snap Check";
    toolControls.innerHTML = `
      <label>Snap Tolerance (deg/units) <input type="number" id="snapTolInput" value="0.00005" step="0.00001" /></label>
      <button id="snapCheckBtn" class="btn btn-primary" type="button">Check Near-Miss Vertices</button>
      <div id="snapResultBox" class="result-box">Click to detect near-miss vertices across features.</div>
    `;
    document.getElementById("snapCheckBtn").addEventListener("click", () => {
      const tol = Number(document.getElementById("snapTolInput").value) || 0.00005;
      const hits = detectNearMissVertices(currentGeoJson, tol);
      document.getElementById("snapResultBox").innerHTML =
        `Near-miss vertex pairs found: <strong>${hits.length}</strong>`;
    });
  } else if (toolName === "traverse") {
    activeToolTitle.textContent = "Field Traverse & Closure";
    toolControls.innerHTML = `
      <label>Legs (distance,bearingDeg per line)
        <textarea id="traverseLegsInput" rows="4">100,0
100,90
100,180
100,270</textarea>
      </label>
      <button id="traverseCalcBtn" class="btn btn-primary" type="button">Compute Closure</button>
      <div id="traverseResultBox" class="result-box">Enter legs and compute closure.</div>
    `;
    document.getElementById("traverseCalcBtn").addEventListener("click", () => {
      const lines = document.getElementById("traverseLegsInput").value.split(/\r?\n/);
      const legs = lines
        .map((l) => l.split(",").map(Number))
        .filter(([d, b]) => Number.isFinite(d) && Number.isFinite(b))
        .map(([distance, bearingDeg]) => ({ distance, bearingDeg }));
      const r = computeTraverseClosure(legs);
      document.getElementById("traverseResultBox").innerHTML =
        `Total Dist: <strong>${r.totalDistance}</strong> | Misclosure: <strong>${r.misclosure}</strong><br/>Precision: <strong>${r.precision}</strong> (dN: ${r.deltaN}, dE: ${r.deltaE})`;
    });
  }
}

// Event listeners
browseBtn.addEventListener("click", () => fileInput.click());
exportFormat.addEventListener("change", updateOutputPreview);
crsSelect.addEventListener("change", () => {
  activeCrsLabel.textContent = `CRS: ${crsSelect.value}`;
});
langToggle.addEventListener("click", () => {
  lang = lang === "en" ? "mr" : "en";
  applyLanguage(lang);
});
toggleAttrBtn.addEventListener("click", () => {
  attrPanel.classList.toggle("collapsed");
  toggleAttrBtn.textContent = attrPanel.classList.contains("collapsed") ? "Expand" : "Collapse";
});
attrSearch.addEventListener("input", () => renderAttributeTable(currentGeoJson, attrSearch.value));

document.querySelectorAll(".tool-btn").forEach((btn) => {
  btn.addEventListener("click", () => renderToolWorkspace(btn.dataset.tool));
});

fileInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  currentFileName = file.name;
  inputFileLabel.textContent = `Loaded: ${file.name} (${Math.ceil(file.size / 1024)} KB)`;
  updateOutputPreview();
  statusText.textContent = "Importing file...";

  const imported = await importAnyFile(file);
  formatDetectedLabel.textContent = `Format: ${imported.format}`;
  currentGeoJson = imported.geojson;

  featureCount.textContent = `Features: ${currentGeoJson.features.length}`;
  renderMap(currentGeoJson);
  renderAttributeTable(currentGeoJson, attrSearch.value);

  currentQcReport = runParcelQc(currentGeoJson);
  renderQcInspector(currentQcReport);

  downloadBtn.disabled = false;
  statusText.textContent = `Loaded ${currentGeoJson.features.length} record(s)`;
});

downloadBtn.addEventListener("click", () => {
  if (!currentFileName) return;
  exportConvertedFile(currentFileName, exportFormat.value, currentGeoJson, currentQcReport);
});

// Initialize default tool UI
applyLanguage(lang);
renderToolWorkspace("qc");
