const DICT = {
  en: {
    appTitle: "OpenGeoConvert",
    appSubtitle: "Maharashtra Land Records & Surveyor Workbench",
    crsLabel: "CRS:",
    outputLabel: "Output:",
    downloadBtn: "Download Output",
    step1: "1. Import Any File",
    chooseFile: "Choose Any File (GIS, CSV, DXF, TXT, ZIP...)",
    step2: "2. Surveyor Tools",
    attrTableTitle: "Attribute Table",
    inspectorTitle: "QC & Tool Report"
  },
  mr: {
    appTitle: "ओपनजिओकन्व्हर्ट (OpenGeoConvert)",
    appSubtitle: "महाराष्ट्र भूमी अभिलेख व मोजणी कार्यक्षेत्र",
    crsLabel: "प्रणाली (CRS):",
    outputLabel: "आउटपुट:",
    downloadBtn: "आउटपुट डाउनलोड करा",
    step1: "१. कोणतीही फाइल निवडा",
    chooseFile: "कोणतीही फाइल निवडा (GIS, CSV, DXF, TXT...)",
    step2: "२. मोजणी साधने (Tools)",
    attrTableTitle: "तपशील तक्ता (Attribute Table)",
    inspectorTitle: "तपासणी व अहवाल (QC Report)"
  }
};

export function applyLanguage(lang = "en") {
  const strings = DICT[lang] || DICT.en;
  document.querySelectorAll("[data-i18n]").forEach((el) => {
    const key = el.getAttribute("data-i18n");
    if (strings[key]) el.textContent = strings[key];
  });
}
