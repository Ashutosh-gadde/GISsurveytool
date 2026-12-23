import { buildOutputFilename } from "./core/filename.js";
import { convertAreaFromSqm } from "./tools/areaConverter.js";
import { runParcelQc } from "./tools/parcelGeometryQc.js";

const fileInput = document.getElementById("fileInput");
const browseBtn = document.getElementById("browseBtn");
const exportFormat = document.getElementById("exportFormat");
const downloadBtn = document.getElementById("downloadBtn");
const inputFileLabel = document.getElementById("inputFileLabel");
const outputFilePreview = document.getElementById("outputFilePreview");
const statusText = document.getElementById("statusText");
const featureCount = document.getElementById("featureCount");
const qcList = document.getElementById("qcList");
const issueBadge = document.getElementById("issueBadge");
const sqmInput = document.getElementById("sqmInput");

let currentFileName = "";
let currentGeoJson = null;

function updateOutputPreview() {
  if (!currentFileName) {
    outputFilePreview.textContent = "Output: —";
    return;
  }
  const outName = buildOutputFilename(currentFileName, exportFormat.value);
  outputFilePreview.textContent = `Output: ${outName}`;
}

function renderQcReport(report) {
  issueBadge.textContent = `${report.issueCount} issue${report.issueCount === 1 ? "" : "s"}`;
  issueBadge.className = `badge ${report.issueCount > 0 ? "badge-warning" : "badge-neutral"}`;

  if (report.issueCount === 0) {
    qcList.innerHTML = `<p class="muted">No topology or Gat/PIN issues found in ${report.totalFeatures} feature(s).</p>`;
    return;
  }

  qcList.innerHTML = report.issues
    .map(
      (i) => `
      <div class="issue-item ${i.severity}">
        <strong>${i.parcelId} — ${i.code}</strong>
        <span>${i.message}</span>
      </div>`
    )
    .join("");
}

browseBtn.addEventListener("click", () => fileInput.click());
exportFormat.addEventListener("change", updateOutputPreview);

fileInput.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;

  currentFileName = file.name;
  inputFileLabel.textContent = `Loaded: ${file.name}`;
  updateOutputPreview();

  if (file.name.toLowerCase().endsWith(".geojson") || file.name.toLowerCase().endsWith(".json")) {
    const text = await file.text();
    currentGeoJson = JSON.parse(text);
    const report = runParcelQc(currentGeoJson);
    featureCount.textContent = `Features: ${report.totalFeatures}`;
    statusText.textContent = "QC Complete";
    renderQcReport(report);
  } else {
    statusText.textContent = "File ready (attach KML/SHP parser for full preview)";
  }

  downloadBtn.disabled = false;
});

downloadBtn.addEventListener("click", () => {
  if (!currentFileName) return;
  const outName = buildOutputFilename(currentFileName, exportFormat.value);
  const content = currentGeoJson ? JSON.stringify(currentGeoJson, null, 2) : "";
  const blob = new Blob([content], { type: "application/json;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = outName;
  a.click();
  URL.revokeObjectURL(url);
});

sqmInput.addEventListener("input", () => {
  const res = convertAreaFromSqm(sqmInput.value);
  document.getElementById("valHaAre").textContent = res.haAreFormat;
  document.getElementById("valGuntha").textContent = res.guntha;
  document.getElementById("valAcre").textContent = res.acre;
  document.getElementById("valAre").textContent = res.are;
});
