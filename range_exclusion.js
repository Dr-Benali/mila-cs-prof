(() => {
  "use strict";

  const LOCAL_STORAGE_CANDIDATE_KEYS = [
    "progres_attendance_v5",
    "attendanceAppData",
    "attendance_data",
    "progres_attendance_data",
    "attendanceState"
  ];

  const RULES_KEY = "progres_range_excl_rules_v1";

  const state = {
    sourceName: "",
    metadata: {},
    sessionDates: [],
    students: [],
    overridesKey: "",
    overrides: {}, // { studentKey: { overridden: bool, note: "" } }
    rules: {
      startDate: "",
      endDate: "",
      threshold: 2,
      mode: "gte",
      warningOffset: 1,
      university: "الجامعة الجزائرية"
    },
    sortBy: "abs_desc"
  };

  const dom = {
    badge: document.getElementById("dataSourceBadge"),
    banner: document.getElementById("statusBanner"),
    metaModule: document.getElementById("metaModuleVal"),
    metaSpec: document.getElementById("metaSpecVal"),
    metaGroup: document.getElementById("metaGroupVal"),
    metaSemester: document.getElementById("metaSemesterVal"),
    metaProf: document.getElementById("metaProfVal"),
    startDate: document.getElementById("startDateInput"),
    endDate: document.getElementById("endDateInput"),
    threshold: document.getElementById("thresholdInput"),
    ruleMode: document.getElementById("ruleModeSelect"),
    warningOffset: document.getElementById("warningOffsetInput"),
    university: document.getElementById("universityInput"),
    rangeSummary: document.getElementById("rangeSummaryText"),
    kpiTotal: document.getElementById("kpiTotal"),
    kpiSessions: document.getElementById("kpiSessionsInRange"),
    kpiSessionsSub: document.getElementById("kpiSessionsSub"),
    kpiWarning: document.getElementById("kpiWarning"),
    kpiExcluded: document.getElementById("kpiExcluded"),
    kpiOverridden: document.getElementById("kpiOverridden"),
    search: document.getElementById("searchInput"),
    statusFilter: document.getElementById("statusFilter"),
    sortSelect: document.getElementById("sortSelect"),
    tbody: document.getElementById("rangeTableBody"),
    printReport: document.getElementById("printReport"),
    syncBtn: document.getElementById("syncStorageBtn"),
    importJsonBtn: document.getElementById("importJsonBtn"),
    jsonFileInput: document.getElementById("jsonFileInput"),
    exportExcludedCsvBtn: document.getElementById("exportExcludedCsvBtn"),
    exportFullCsvBtn: document.getElementById("exportFullCsvBtn"),
    exportJsonBtn: document.getElementById("exportJsonBtn"),
    printBtn: document.getElementById("printBtn")
  };

  function esc(str) {
    return String(str ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function sanitizeKey(str) {
    return String(str || "")
      .trim()
      .replace(/[\\/:*?"<>|،,\s]+/g, "_")
      .replace(/_+/g, "_")
      .replace(/^_|_$/g, "") || "default";
  }

  function todayISO() {
    const d = new Date();
    return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  }

  function isISODate(val) {
    return /^\d{4}-\d{2}-\d{2}$/.test(String(val || "").trim());
  }

  function showBanner(msg, type = "success") {
    dom.banner.textContent = msg;
    dom.banner.className = `status-banner show ${type}`;
  }

  function loadRules() {
    try {
      const saved = JSON.parse(localStorage.getItem(RULES_KEY) || "null");
      if (saved) Object.assign(state.rules, saved);
    } catch (_) {}
    dom.startDate.value = state.rules.startDate || "";
    dom.endDate.value = state.rules.endDate || "";
    dom.threshold.value = state.rules.threshold;
    dom.ruleMode.value = state.rules.mode;
    dom.warningOffset.value = state.rules.warningOffset;
    dom.university.value = state.rules.university;
  }

  function saveRules() {
    state.rules = {
      startDate: dom.startDate.value.trim(),
      endDate: dom.endDate.value.trim(),
      threshold: Math.max(1, parseInt(dom.threshold.value, 10) || 2),
      mode: dom.ruleMode.value === "gt" ? "gt" : "gte",
      warningOffset: Math.max(1, parseInt(dom.warningOffset.value, 10) || 1),
      university: dom.university.value.trim() || "الجامعة الجزائرية"
    };
    try { localStorage.setItem(RULES_KEY, JSON.stringify(state.rules)); } catch (_) {}
  }

  function initOverridesKey(meta) {
    const modKey = sanitizeKey(meta.moduleId || meta.module || "default");
    const grpKey = sanitizeKey(meta.group || "all");
    state.overridesKey = `range_excl_overrides_${modKey}_${grpKey}`;
    try {
      state.overrides = JSON.parse(localStorage.getItem(state.overridesKey) || "{}") || {};
    } catch (_) {
      state.overrides = {};
    }
  }

  function saveOverrides() {
    if (!state.overridesKey) return;
    try { localStorage.setItem(state.overridesKey, JSON.stringify(state.overrides)); } catch (_) {}
  }

  function discoverFromLocalStorage() {
    for (const key of LOCAL_STORAGE_CANDIDATE_KEYS) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.students) && Array.isArray(parsed.sessionDates)) {
          return { data: parsed, source: `localStorage:${key}` };
        }
      } catch (_) {}
    }
    return null;
  }

  function normalizePayload(raw, sourceName) {
    if (!raw || !Array.isArray(raw.students) || !raw.students.length) {
      throw new Error("لا توجد بيانات طلبة صالحة في هذا المصدر.");
    }
    const m = raw.metadata || {};
    const metadata = {
      moduleId: String(m.moduleId || "").trim(),
      module: String(m.module || "—").trim(),
      specName: String(m.specName || m.specialty || "—").trim(),
      group: String(m.group || "—").trim(),
      semester: String(m.semester || m.semesterName || "—").trim(),
      professor: String(m.professor || "—").trim()
    };
    const sessionDates = Array.isArray(raw.sessionDates)
      ? raw.sessionDates.map((d) => String(d || "").trim())
      : [];
    const students = raw.students.map((s, idx) => {
      const fullName = s.fullName || s.name || [s.lastName, s.firstName].filter(Boolean).join(" ") || "—";
      const key = String(s.matricule || s.id || fullName || idx).trim();
      const rawAtt = Array.isArray(s.attendance) ? s.attendance : [];
      const len = Math.max(sessionDates.length, rawAtt.length);
      const attendance = Array.from({ length: len }, (_, i) => {
        const v = rawAtt[i];
        return (v === 1 || v === "1") ? 1 : ((v === 0 || v === "0") ? 0 : -1);
      });
      return {
        key,
        id: s.id ?? idx + 1,
        matricule: String(s.matricule || "").trim() || "—",
        fullName,
        attendance
      };
    });
    return { sourceName, metadata, sessionDates, students };
  }

  function getSessionsInRange() {
    const start = state.rules.startDate;
    const end = state.rules.endDate;
    const indices = [];

    state.sessionDates.forEach((d, idx) => {
      if (!start && !end) {
        indices.push(idx);
        return;
      }
      if (!isISODate(d)) return;
      if (start && d < start) return;
      if (end && d > end) return;
      indices.push(idx);
    });
    return indices;
  }

  const STATUS_LABELS = {
    safe: "آمن",
    warning: "إنذار",
    excluded: "مقصى",
    overridden: "مستثنى يدوياً"
  };

  function evaluateAll() {
    const rangeIdx = getSessionsInRange();
    const records = state.students.map((s) => {
      let present = 0;
      let absent = 0;
      const absDates = [];

      rangeIdx.forEach((i) => {
        const v = s.attendance[i];
        if (v === 1) present++;
        else if (v === 0) {
          absent++;
          absDates.push(isISODate(state.sessionDates[i]) ? state.sessionDates[i] : `S${i + 1}`);
        }
      });

      const recordedInRange = present + absent;
      const rate = recordedInRange > 0 ? (absent / recordedInRange) * 100 : 0;

      const ov = state.overrides[s.key] || { overridden: false, note: "" };
      const hits = state.rules.mode === "gte"
        ? absent >= state.rules.threshold
        : absent > state.rules.threshold;

      let status = "safe";
      if (ov.overridden) status = "overridden";
      else if (hits) status = "excluded";
      else if (absent >= Math.max(1, state.rules.threshold - state.rules.warningOffset)) status = "warning";

      return {
        ...s,
        present,
        absent,
        rate,
        absDates,
        status,
        overridden: Boolean(ov.overridden),
        note: String(ov.note || "")
      };
    });

    return { rangeIdx, records };
  }

  function filterAndSort(records) {
    const q = dom.search.value.trim().toLowerCase();
    const flt = dom.statusFilter.value;

    const list = records.filter((r) => {
      if (flt !== "all" && r.status !== flt) return false;
      if (q) {
        const hay = `${r.matricule} ${r.fullName} ${r.note}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const s = state.sortBy;
    list.sort((a, b) => {
      if (s === "abs_desc") return b.absent - a.absent;
      if (s === "name_asc") return a.fullName.localeCompare(b.fullName, ["ar", "fr", "en"]);
      if (s === "matricule_asc") return a.matricule.localeCompare(b.matricule);
      if (s === "rate_desc") return b.rate - a.rate;
      return 0;
    });
    return list;
  }

  function renderMeta() {
    const m = state.metadata;
    dom.metaModule.textContent = m.module || "—";
    dom.metaSpec.textContent = m.specName || "—";
    dom.metaGroup.textContent = m.group || "—";
    dom.metaSemester.textContent = m.semester || "—";
    dom.metaProf.textContent = m.professor || "—";
  }

function renderPrintView(records, rangeIdx) {
  const m = state.metadata || {};
  const specVal = m.specName || m.specialty || "—";
  const modVal = m.module || "—";
  const semVal = m.semesterName || m.semester || "—";
  const grpVal = m.group || "—";
  const profVal = m.professor || "—";

  const rangeLabel = (state.rules.startDate || state.rules.endDate)
    ? `${state.rules.startDate || "البداية"} إلى ${state.rules.endDate || "اليوم"}`
    : "كل الحصص";

  const todayAr = new Date().toLocaleDateString("ar-DZ", {
    day: "numeric",
    month: "long",
    year: "numeric"
  });

  const rows = records.map((r, i) => `
    <tr>
      <td style="padding:6px 8px; border:1px solid #000; text-align:center;">${i + 1}</td>
      <td style="padding:6px 8px; border:1px solid #000; text-align:center; direction:ltr; font-family:monospace;">${esc(r.matricule)}</td>
      <td style="padding:6px 8px; border:1px solid #000; text-align:right; font-weight:bold;">${esc(r.fullName)}</td>
      <td style="padding:6px 8px; border:1px solid #000; text-align:center;">${r.present}</td>
      <td style="padding:6px 8px; border:1px solid #000; text-align:center; font-weight:bold;">${r.absent}</td>
      <td style="padding:6px 8px; border:1px solid #000; text-align:center;">${r.rate.toFixed(1)}%</td>
      <td style="padding:6px 8px; border:1px solid #000; text-align:center; direction:ltr; font-size:10px;">${esc(r.absDates.join(" | ") || "—")}</td>
      <td style="padding:6px 8px; border:1px solid #000; text-align:center;">${STATUS_LABELS[r.status]}</td>
      <td style="padding:6px 8px; border:1px solid #000; text-align:right;">${esc(r.note || "—")}</td>
    </tr>`).join("");

  dom.printReport.innerHTML = `
    <div style="background:white; padding:4mm 10mm 10mm 10mm; font-family:'Times New Roman','Traditional Arabic',serif; direction:rtl; color:#000; width:100%; box-sizing:border-box;">
      <div style="text-align:center; margin-bottom:10px;">
        <div style="font-size:14px; font-weight:600;">الجمهورية الجزائرية الديمقراطية الشعبية</div>
        <div style="font-size:11px; color:#333;">People's Democratic Republic of Algeria</div>
        <div style="font-size:14px; font-weight:600; margin-top:2px;">وزارة التعليم العالي والبحث العلمي</div>
        <div style="font-size:11px; color:#333;">Ministry of Higher Education and Scientific Research</div>
      </div>

      <div style="display:flex; justify-content:space-between; align-items:center; margin:10px 0 12px 0; border-bottom:1px solid #000; padding-bottom:8px;">
        <div style="flex:1; text-align:right;">
          <div style="font-size:16px; font-weight:700;">جامعة ميلة</div>
          <div style="font-size:13px; font-weight:600;">كلية الرياضيات والإعلام الآلي</div>
          <div style="font-size:12px;">قسم الإعلام الآلي</div>
        </div>
        <div style="flex-shrink:0; text-align:center; padding:0 16px;">
          <img src="assets/logo.png"
               alt="شعار الجامعة"
               style="height:75px; width:auto; display:block; margin:0 auto;"
               onerror="if(!this.dataset.tried){this.dataset.tried='1';this.src='logo.png';}else{this.style.display='none';}">
        </div>
        <div style="flex:1; text-align:left; direction:ltr;">
          <div style="font-size:16px; font-weight:700;">Mila University</div>
          <div style="font-size:13px; font-weight:600;">Faculty of Mathematics and Computer Science</div>
          <div style="font-size:12px;">Department of Computer Science</div>
        </div>
      </div>

      <div style="display:flex; justify-content:space-between; font-size:13px; margin:6px 0 10px 0;">
        <span>ميلة في: ${todayAr}</span>
        <span dir="ltr">Mila, ${new Date().toLocaleDateString("en-GB")}</span>
      </div>

      <div style="font-size:18px; font-weight:bold; text-align:center; margin:6px 0; text-decoration:underline;">
        كشف الإقصاء حسب الفترة الزمنية
      </div>
      <div style="font-size:11.5px; text-align:center; color:#444; margin-bottom:12px;">
        Date-Range Exclusion Report
      </div>

      <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px 14px; font-size:12.5px; border:1px solid #000; padding:8px 12px; margin-bottom:12px; background:#f8f8f8;">
        <div><strong>التخصص:</strong> ${esc(specVal)}</div>
        <div><strong>المقياس:</strong> ${esc(modVal)}</div>
        <div><strong>السداسي:</strong> ${esc(semVal)}</div>
        <div><strong>الفوج:</strong> ${esc(grpVal)}</div>
        <div><strong>الأستاذ(ة):</strong> ${esc(profVal)}</div>
        <div><strong>الفترة:</strong> ${esc(rangeLabel)}</div>
        <div><strong>الحصص بالفترة:</strong> ${rangeIdx.length} / ${state.sessionDates.length}</div>
        <div><strong>عتبة الإقصاء:</strong> ${state.rules.mode === "gte" ? "≥" : ">"} ${state.rules.threshold}</div>
      </div>

      <table style="width:100%; border-collapse:collapse; border:1px solid #000; font-size:11.5px;">
        <thead>
          <tr style="background:#eaeaea;">
            <th style="padding:6px; border:1px solid #000; text-align:center;">#</th>
            <th style="padding:6px; border:1px solid #000; text-align:center;">Matricule</th>
            <th style="padding:6px; border:1px solid #000; text-align:right;">الاسم الكامل</th>
            <th style="padding:6px; border:1px solid #000; text-align:center;">الحضور</th>
            <th style="padding:6px; border:1px solid #000; text-align:center;">الغياب</th>
            <th style="padding:6px; border:1px solid #000; text-align:center;">نسبة الغياب</th>
            <th style="padding:6px; border:1px solid #000; text-align:center;">تواريخ الغياب</th>
            <th style="padding:6px; border:1px solid #000; text-align:center;">الحالة</th>
            <th style="padding:6px; border:1px solid #000; text-align:right;">ملاحظة</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>

      <div style="display:flex; justify-content:space-between; margin-top:26px; padding:0 24px; font-size:13px; font-weight:bold;">
        <div>إمضاء الأستاذ(ة):<br><br><br>______________________</div>
        <div>رئيس قسم الإعلام الآلي:<br><br><br>______________________</div>
      </div>
    </div>`;
}

  function render() {
    renderMeta();
    if (!state.students.length) {
      dom.rangeSummary.textContent = "";
      dom.kpiTotal.textContent = "0";
      dom.kpiSessions.textContent = "0";
      dom.kpiSessionsSub.textContent = "من أصل 0 مبرمجة";
      dom.kpiWarning.textContent = "0";
      dom.kpiExcluded.textContent = "0";
      dom.kpiOverridden.textContent = "0";
      dom.tbody.innerHTML = `<tr><td colspan="10" class="empty-cell">لا توجد بيانات حضور حالياً. اضغط "تحديث من الصفحة 1" أو استورد ملف JSON.</td></tr>`;
      return;
    }

    const { rangeIdx, records } = evaluateAll();
    const visible = filterAndSort(records);

    dom.kpiTotal.textContent = records.length;
    dom.kpiSessions.textContent = rangeIdx.length;
    dom.kpiSessionsSub.textContent = `من أصل ${state.sessionDates.length} مبرمجة`;
    dom.kpiWarning.textContent = records.filter((r) => r.status === "warning").length;
    dom.kpiExcluded.textContent = records.filter((r) => r.status === "excluded").length;
    dom.kpiOverridden.textContent = records.filter((r) => r.status === "overridden").length;

    dom.rangeSummary.textContent = `الحصص المطابقة للنطاق: ${rangeIdx.length}`;

    if (!visible.length) {
      dom.tbody.innerHTML = `<tr><td colspan="10" class="empty-cell">لا توجد نتائج مطابقة للبحث أو التصفية الحالية.</td></tr>`;
    } else {
      dom.tbody.innerHTML = visible.map((r, idx) => {
        const rowClass =
          r.status === "excluded" ? "row-excluded" :
          r.status === "warning" ? "row-warning" :
          r.status === "overridden" ? "row-overridden" : "";

        return `
          <tr class="${rowClass}">
            <td class="center">${idx + 1}</td>
            <td class="mono">${esc(r.matricule)}</td>
            <td><strong>${esc(r.fullName)}</strong></td>
            <td class="center">${r.present}</td>
            <td class="center"><strong>${r.absent}</strong></td>
            <td class="center">${r.rate.toFixed(1)}%</td>
            <td class="dates-cell">${esc(r.absDates.join(" | ") || "—")}</td>
            <td class="center"><span class="status-badge ${r.status}">${STATUS_LABELS[r.status]}</span></td>
            <td class="center">
              <input type="checkbox" class="override-cb js-override-cb" data-key="${esc(r.key)}" ${r.overridden ? "checked" : ""} />
            </td>
            <td class="center">
              <input type="text" class="note-input js-note-input" data-key="${esc(r.key)}" value="${esc(r.note)}" placeholder="ملاحظة..." />
            </td>
          </tr>`;
      }).join("");
    }

    renderPrintView(visible, rangeIdx);
  }

  function applyQuickRange(kind) {
    const today = new Date();
    const toISO = (d) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

    if (kind === "all") {
      dom.startDate.value = "";
      dom.endDate.value = "";
    } else if (kind === "last7") {
      const s = new Date(today);
      s.setDate(today.getDate() - 6);
      dom.startDate.value = toISO(s);
      dom.endDate.value = toISO(today);
    } else if (kind === "last30") {
      const s = new Date(today);
      s.setDate(today.getDate() - 29);
      dom.startDate.value = toISO(s);
      dom.endDate.value = toISO(today);
    } else if (kind === "thisMonth") {
      const s = new Date(today.getFullYear(), today.getMonth(), 1);
      dom.startDate.value = toISO(s);
      dom.endDate.value = toISO(today);
    }

    document.querySelectorAll(".chip-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.range === kind);
    });
    saveRules();
    render();
  }

  function downloadFile(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 150);
  }

  function csvCell(v) {
    return `"${String(v ?? "").replace(/"/g, '""')}"`;
  }

  function exportCSV(onlyExcluded) {
    if (!state.students.length) return showBanner("لا توجد بيانات لتصديرها.", "warn");
    const { records } = evaluateAll();
    const rows = onlyExcluded ? records.filter((r) => r.status === "excluded") : records;
    if (onlyExcluded && !rows.length) return showBanner("لا يوجد طلبة مقصيون في هذه الفترة.", "warn");

    const header = ["Matricule", "Full Name", "Present (Range)", "Absent (Range)", "Absence Rate %", "Absence Dates", "Status", "Overridden", "Note"];
    const lines = rows.map((r) => [
      r.matricule, r.fullName, r.present, r.absent, r.rate.toFixed(1),
      r.absDates.join(" | "), r.status.toUpperCase(), r.overridden ? "YES" : "NO", r.note
    ].map(csvCell).join(","));

    const csv = "\uFEFF" + [header.map(csvCell).join(","), ...lines].join("\r\n");
    const tag = onlyExcluded ? "Range_Excluded" : "Range_Full";
    const fileName = `${tag}_${sanitizeKey(state.metadata.group)}_${sanitizeKey(state.metadata.module)}_${todayISO()}.csv`;
    downloadFile(new Blob([csv], { type: "text/csv;charset=utf-8;" }), fileName);
    showBanner(`تم تصدير ${fileName} بنجاح.`, "success");
  }

  function exportJSON() {
    if (!state.students.length) return showBanner("لا توجد بيانات لتصديرها.", "warn");
    const { rangeIdx, records } = evaluateAll();
    const payload = {
      schemaVersion: "range_excl_v1",
      exportedAt: new Date().toISOString(),
      rules: state.rules,
      metadata: state.metadata,
      sessionsInRangeCount: rangeIdx.length,
      totalSessionsCount: state.sessionDates.length,
      students: records
    };
    const fileName = `Range_Report_${sanitizeKey(state.metadata.group)}_${sanitizeKey(state.metadata.module)}_${todayISO()}.json`;
    downloadFile(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8;" }), fileName);
    showBanner(`تم تصدير ${fileName} بنجاح.`, "success");
  }

  function loadData(raw, sourceName) {
    const norm = normalizePayload(raw, sourceName);
    state.sourceName = norm.sourceName;
    state.metadata = norm.metadata;
    state.sessionDates = norm.sessionDates;
    state.students = norm.students;
    initOverridesKey(state.metadata);

    dom.badge.textContent = `✅ ${sourceName}`;
    dom.badge.className = "status-pill-badge ok";
    render();
  }

  function syncFromStorage() {
    const found = discoverFromLocalStorage();
    if (!found) {
      dom.badge.textContent = "⚠️ لا توجد بيانات في الذاكرة";
      dom.badge.className = "status-pill-badge err";
      state.students = [];
      render();
      return;
    }
    try {
      loadData(found.data, found.source);
      showBanner(`تمت المزامنة من ${found.source} (${state.students.length} طالب).`, "success");
    } catch (err) {
      dom.badge.textContent = "❌ خطأ في البيانات";
      dom.badge.className = "status-pill-badge err";
      showBanner(err.message, "error");
    }
  }

  function bindEvents() {
    dom.syncBtn.addEventListener("click", syncFromStorage);
    dom.importJsonBtn.addEventListener("click", () => dom.jsonFileInput.click());
    dom.jsonFileInput.addEventListener("change", (e) => {
      const f = e.target.files[0];
      if (!f) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          loadData(JSON.parse(ev.target.result), `JSON:${f.name}`);
          showBanner(`تم استيراد "${f.name}" بنجاح.`, "success");
        } catch (err) {
          showBanner(`فشل الاستيراد: ${err.message}`, "error");
        }
      };
      reader.readAsText(f, "UTF-8");
      e.target.value = "";
    });

    dom.exportExcludedCsvBtn.addEventListener("click", () => exportCSV(true));
    dom.exportFullCsvBtn.addEventListener("click", () => exportCSV(false));
    dom.exportJsonBtn.addEventListener("click", exportJSON);
    dom.printBtn.addEventListener("click", () => {
      render();
      window.print();
    });

    [dom.startDate, dom.endDate, dom.threshold, dom.ruleMode, dom.warningOffset, dom.university].forEach((el) => {
      el.addEventListener("change", () => {
        saveRules();
        render();
      });
    });

    document.querySelectorAll(".chip-btn").forEach((btn) => {
      btn.addEventListener("click", () => applyQuickRange(btn.dataset.range));
    });

    dom.search.addEventListener("input", render);
    dom.statusFilter.addEventListener("change", render);
    dom.sortSelect.addEventListener("change", () => {
      state.sortBy = dom.sortSelect.value;
      render();
    });

    dom.tbody.addEventListener("change", (e) => {
      const cb = e.target.closest(".js-override-cb");
      if (!cb) return;
      const key = cb.dataset.key;
      if (!state.overrides[key]) state.overrides[key] = { overridden: false, note: "" };
      state.overrides[key].overridden = cb.checked;
      saveOverrides();
      render();
    });

    dom.tbody.addEventListener("input", (e) => {
      if (!e.target.classList.contains("js-note-input")) return;
      const key = e.target.dataset.key;
      if (!state.overrides[key]) state.overrides[key] = { overridden: false, note: "" };
      state.overrides[key].note = e.target.value;
      saveOverrides();
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    loadRules();
    bindEvents();
    syncFromStorage();
  });
})();
