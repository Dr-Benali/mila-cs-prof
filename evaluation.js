(() => {
  "use strict";

  const STORAGE_CANDIDATES = [
    "progres_attendance_v5",
    "attendanceAppData",
    "attendance_data",
    "progres_attendance_data",
    "attendanceState"
  ];

  const CONFIG_KEY = "progres_eval_config_v2";
  const GRADES_KEY_PREFIX = "progres_eval_grades_v2_";
  const PANELS_STATE_KEY = "progres_eval_panels_v1";
  const EVAL_SNAPSHOT_KEY = "progres_eval_imported_v1";

  const state = {
    sourceName: "",
    metadata: {},
    sessionDates: [],
    students: [],
    gradesKey: "",
    grades: {}, // { studentKey: { dwExtra: [], pwDirect: "", pwSub: [], exam: "" } }
    rules: {
      threshold: 3,
      mode: "gte",
      maxPresenceScore: 20,
      university: "جامعة ميلة — كلية الرياضيات والإعلام الآلي"
    },
    examConfig: { wExam: 60, wDw: 20, wPw: 20 },
    dwConfig: {
      presenceWeight: 25,
      extraCount: 2,
      extras: [
        { name: "استجواب", weight: 50 },
        { name: "مشاركة", weight: 25 },
        { name: "واجب", weight: 0 }
      ]
    },
    pwConfig: {
      mode: "direct",
      subCount: 2,
      subs: [
        { name: "TP 1", weight: 50 },
        { name: "TP 2", weight: 50 },
        { name: "TP 3", weight: 0 },
        { name: "TP 4", weight: 0 }
      ]
    },
    sortBy: "name_asc"
  };

  const dom = {
    badge: document.getElementById("dataSourceBadge"),
    banner: document.getElementById("statusBanner"),
    metaModule: document.getElementById("metaModule"),
    metaSpec: document.getElementById("metaSpec"),
    metaSemester: document.getElementById("metaSemester"),
    metaGroup: document.getElementById("metaGroup"),
    metaProf: document.getElementById("metaProf"),
    metaSessions: document.getElementById("metaSessions"),
    threshold: document.getElementById("thresholdInput"),
    ruleMode: document.getElementById("ruleModeSelect"),
    maxPresence: document.getElementById("maxPresenceScoreInput"),
    university: document.getElementById("universityInput"),
    wExam: document.getElementById("wExamInput"),
    wDw: document.getElementById("wDwInput"),
    wPw: document.getElementById("wPwInput"),
    regimeSumLabel: document.getElementById("regimeSumLabel"),
    dwPresenceWeight: document.getElementById("dwPresenceWeightInput"),
    dwExtraCount: document.getElementById("dwExtraCountSelect"),
    dwExtraConfigRow: document.getElementById("dwExtraConfigRow"),
    pwMode: document.getElementById("pwModeSelect"),
    pwSubCountWrap: document.getElementById("pwSubCountWrap"),
    pwSubCount: document.getElementById("pwSubCountSelect"),
    pwSubConfigRow: document.getElementById("pwSubConfigRow"),
    kpiTotal: document.getElementById("kpiTotal"),
    kpiPassed: document.getElementById("kpiPassed"),
    kpiExcluded: document.getElementById("kpiExcluded"),
    kpiAvgDw: document.getElementById("kpiAvgDw"),
    kpiAvgFinal: document.getElementById("kpiAvgFinal"),
    search: document.getElementById("searchInput"),
    statusFilter: document.getElementById("statusFilter"),
    sortSelect: document.getElementById("sortSelect"),
    thead: document.getElementById("evalTableHead"),
    tbody: document.getElementById("evalTableBody"),
    printReport: document.getElementById("printReport"),
    syncBtn: document.getElementById("syncStorageBtn"),
    importJsonBtn: document.getElementById("importJsonBtn"),
    jsonFileInput: document.getElementById("jsonFileInput"),
    exportFullCsvBtn: document.getElementById("exportFullCsvBtn"),
    exportFullJsonBtn: document.getElementById("exportFullJsonBtn"),
    exportDwCsvBtn: document.getElementById("exportDwCsvBtn"),
    exportPwCsvBtn: document.getElementById("exportPwCsvBtn"),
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

  function showBanner(msg, type = "success") {
    dom.banner.textContent = msg;
    dom.banner.className = `status-banner show ${type}`;
  }

  function num(val) {
    const n = parseFloat(val);
    return Number.isFinite(n) ? n : null;
  }

  function applyConfigToDOM() {
    dom.threshold.value = state.rules.threshold;
    dom.ruleMode.value = state.rules.mode;
    dom.maxPresence.value = state.rules.maxPresenceScore;
    dom.university.value = state.rules.university;
    dom.wExam.value = state.examConfig.wExam;
    dom.wDw.value = state.examConfig.wDw;
    dom.wPw.value = state.examConfig.wPw;
    dom.dwPresenceWeight.value = state.dwConfig.presenceWeight;
    dom.dwExtraCount.value = state.dwConfig.extraCount;
    dom.pwMode.value = state.pwConfig.mode;
    dom.pwSubCount.value = state.pwConfig.subCount;
  }

  function saveConfig() {
    state.rules = {
      threshold: Math.max(1, parseInt(dom.threshold.value, 10) || 3),
      mode: dom.ruleMode.value === "gt" ? "gt" : "gte",
      maxPresenceScore: Math.max(1, parseFloat(dom.maxPresence.value) || 20),
      university: dom.university.value.trim() || "جامعة ميلة — كلية الرياضيات والإعلام الآلي"
    };
    state.examConfig = {
      wExam: parseFloat(dom.wExam.value) || 0,
      wDw: parseFloat(dom.wDw.value) || 0,
      wPw: parseFloat(dom.wPw.value) || 0
    };
    state.dwConfig.presenceWeight = parseFloat(dom.dwPresenceWeight.value) || 0;
    state.dwConfig.extraCount = parseInt(dom.dwExtraCount.value, 10) || 0;
    state.pwConfig.mode = dom.pwMode.value === "multi" ? "multi" : "direct";
    state.pwConfig.subCount = parseInt(dom.pwSubCount.value, 10) || 2;

    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify({
        rules: state.rules,
        examConfig: state.examConfig,
        dwConfig: state.dwConfig,
        pwConfig: state.pwConfig
      }));
    } catch (_) {}
  }

  function loadConfig() {
    try {
      const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || "null");
      if (saved) {
        if (saved.rules) Object.assign(state.rules, saved.rules);
        if (saved.examConfig) Object.assign(state.examConfig, saved.examConfig);
        if (saved.dwConfig) Object.assign(state.dwConfig, saved.dwConfig);
        if (saved.pwConfig) Object.assign(state.pwConfig, saved.pwConfig);
      }
    } catch (_) {}

    applyConfigToDOM();
  }

  function renderBuilderConfigs() {
    const count = state.dwConfig.extraCount;
    dom.dwExtraConfigRow.innerHTML = Array.from({ length: count }, (_, i) => {
      const item = state.dwConfig.extras[i] || { name: `تقييم ${i + 1}`, weight: 0 };
      return `
        <div class="extra-config-item">
          <input type="text" class="js-dw-cfg-name" data-idx="${i}" value="${esc(item.name)}" placeholder="الاسم" />
          <input type="number" class="js-dw-cfg-weight" data-idx="${i}" value="${item.weight}" min="0" max="100" title="الوزن %" />
          <span>%</span>
        </div>`;
    }).join("");

    const isMulti = state.pwConfig.mode === "multi";
    dom.pwSubCountWrap.hidden = !isMulti;
    dom.pwSubConfigRow.hidden = !isMulti;
    if (isMulti) {
      dom.pwSubConfigRow.innerHTML = Array.from({ length: state.pwConfig.subCount }, (_, i) => {
        const item = state.pwConfig.subs[i] || { name: `TP ${i + 1}`, weight: 0 };
        return `
          <div class="extra-config-item">
            <input type="text" class="js-pw-cfg-name" data-idx="${i}" value="${esc(item.name)}" placeholder="الاسم" />
            <input type="number" class="js-pw-cfg-weight" data-idx="${i}" value="${item.weight}" min="0" max="100" title="الوزن %" />
            <span>%</span>
          </div>`;
      }).join("");
    }

    const sum = state.examConfig.wExam + state.examConfig.wDw + state.examConfig.wPw;
    dom.regimeSumLabel.textContent = `${sum}%`;
    dom.regimeSumLabel.className = Math.abs(sum - 100) < 0.01 ? "sum-badge ok" : "sum-badge err";
  }

  function initGradesKey(meta) {
    const modKey = sanitizeKey(meta.moduleId || meta.module || "default");
    const grpKey = sanitizeKey(meta.group || "all");
    state.gradesKey = `${GRADES_KEY_PREFIX}${modKey}_${grpKey}`;
    try {
      state.grades = JSON.parse(localStorage.getItem(state.gradesKey) || "{}") || {};
    } catch (_) {
      state.grades = {};
    }
  }

  function saveGrades() {
    if (!state.gradesKey) return;
    try { localStorage.setItem(state.gradesKey, JSON.stringify(state.grades)); } catch (_) {}
  }

  function discoverFromLocalStorage() {
    for (const key of STORAGE_CANDIDATES) {
      const raw = localStorage.getItem(key);
      if (!raw) continue;
      try {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.students) && (Array.isArray(parsed.sessionDates) || Array.isArray(parsed.sessions))) {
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
    const m = raw.metadata || raw.meta || {};
    const metadata = {
      moduleId: String(m.moduleId || m.courseId || raw.moduleId || "").trim(),
      module: String(
        m.module || m.course || m.moduleName || m.courseName || m.subject || raw.module || "—"
      ).trim(),
      specName: String(
        m.specName || m.specialty || m.speciality || m.specialtyName || m.filiere || raw.specName || "—"
      ).trim(),
      semester: String(
        m.semesterName || m.semester || m.sem || m.term || raw.semester || "—"
      ).trim(),
      group: String(m.group || m.groupe || m.section || raw.group || "—").trim(),
      professor: String(m.professor || m.prof || m.teacher || m.instructor || raw.professor || "—").trim()
    };

    let sessionDates = Array.isArray(raw.sessionDates)
      ? raw.sessionDates
      : Array.isArray(raw.sessions)
        ? raw.sessions
        : Array.isArray(m.sessionDates)
          ? m.sessionDates
          : [];

    if (!sessionDates.length) {
      const maxAttLen = raw.students.reduce((max, s) => {
        const len = Array.isArray(s.attendance) ? s.attendance.length : 0;
        return Math.max(max, len);
      }, 0);
      if (maxAttLen > 0) {
        sessionDates = Array.from({ length: maxAttLen }, (_, i) => `S${i + 1}`);
      }
    }

    const students = raw.students.map((s, idx) => {
      const fullName = s.fullName || s.name || [s.lastName, s.firstName].filter(Boolean).join(" ") || "—";
      const key = String(s.key || s.matricule || s.id || fullName || idx).trim();
      const att = Array.isArray(s.attendance) ? s.attendance : [];
      let present = Number.isFinite(s.present) ? s.present : 0;
      let absent = Number.isFinite(s.absent) ? s.absent : 0;
      if (att.length) {
        present = 0;
        absent = 0;
        att.forEach((v) => {
          if (v === 1 || v === "1") present++;
          else if (v === 0 || v === "0") absent++;
        });
      }
      return {
        key,
        matricule: String(s.matricule || "—").trim(),
        fullName,
        present,
        absent
      };
    });
    return { sourceName, metadata, sessionDates, students };
  }

  function computeRecord(s) {
    const g = state.grades[s.key] || { dwExtra: [], pwDirect: "", pwSub: [], exam: "" };
    const recorded = s.present + s.absent;
    const presenceScore = recorded > 0 ? (s.present / recorded) * state.rules.maxPresenceScore : state.rules.maxPresenceScore;

    const hitsExclusion = state.rules.mode === "gte"
      ? s.absent >= state.rules.threshold
      : s.absent > state.rules.threshold;
    const status = hitsExclusion ? "excluded" : "safe";

    // DW calculation: missing grades count as 0, full configured weight is always used
    let dwSumW = state.dwConfig.presenceWeight;
    let dwWeighted = presenceScore * state.dwConfig.presenceWeight;
    for (let i = 0; i < state.dwConfig.extraCount; i++) {
      const w = parseFloat(state.dwConfig.extras[i]?.weight) || 0;
      if (w > 0) {
        const val = num(g.dwExtra?.[i]);
        dwWeighted += (val !== null ? val : 0) * w;
        dwSumW += w;
      }
    }
    const dwScore = dwSumW > 0 ? Math.min(20, dwWeighted / dwSumW) : 0;

    // PW calculation: missing sub-grades count as 0 in multi mode
    let pwScore = 0;
    if (state.pwConfig.mode === "direct") {
      const val = num(g.pwDirect);
      pwScore = val !== null ? Math.min(20, Math.max(0, val)) : 0;
    } else {
      let pwSumW = 0;
      let pwWeighted = 0;
      for (let i = 0; i < state.pwConfig.subCount; i++) {
        const w = parseFloat(state.pwConfig.subs[i]?.weight) || 0;
        if (w > 0) {
          const val = num(g.pwSub?.[i]);
          pwWeighted += (val !== null ? val : 0) * w;
          pwSumW += w;
        }
      }
      pwScore = pwSumW > 0 ? Math.min(20, pwWeighted / pwSumW) : 0;
    }

    // Final calculation: always respect the full regime formula (missing = 0)
    const examVal = num(g.exam);
    const examScore = examVal !== null ? Math.min(20, Math.max(0, examVal)) : 0;
    const totalW = state.examConfig.wExam + state.examConfig.wDw + state.examConfig.wPw;
    let finalScore = 0;
    if (totalW > 0) {
      const acc =
        (dwScore * state.examConfig.wDw) +
        (pwScore * state.examConfig.wPw) +
        (examScore * state.examConfig.wExam);
      finalScore = Math.min(20, acc / totalW);
    }

    return { ...s, g, presenceScore, status, dwScore, pwScore, examScore, finalScore };
  }

  function updatePanelSummaries() {
    const metaEl = document.getElementById("metaSummaryPreview");
    if (metaEl) {
      metaEl.textContent = [state.metadata.module, state.metadata.group, state.metadata.semester]
        .filter((v) => v && v !== "—")
        .join(" • ");
    }
    const rulesEl = document.getElementById("rulesSummaryPreview");
    if (rulesEl) {
      rulesEl.textContent = `${state.rules.mode === "gte" ? "≥" : ">"} ${state.rules.threshold} غياب`;
    }
    const regimeEl = document.getElementById("regimeSummaryPreview");
    if (regimeEl) {
      regimeEl.textContent = `Exam ${state.examConfig.wExam}% | DW ${state.examConfig.wDw}% | PW ${state.examConfig.wPw}%`;
    }
    const dwEl = document.getElementById("dwSummaryPreview");
    if (dwEl) {
      dwEl.textContent = `الحضور ${state.dwConfig.presenceWeight}% + ${state.dwConfig.extraCount} تقييمات`;
    }
    const pwEl = document.getElementById("pwSummaryPreview");
    if (pwEl) {
      pwEl.textContent = state.pwConfig.mode === "direct" ? "إدخال مباشر" : `${state.pwConfig.subCount} TP فرعي`;
    }
  }

  function renderMeta() {
    const m = state.metadata;
    if (dom.metaModule) dom.metaModule.textContent = m.module || "—";
    if (dom.metaSpec) dom.metaSpec.textContent = m.specName || "—";
    if (dom.metaSemester) dom.metaSemester.textContent = m.semester || "—";
    if (dom.metaGroup) dom.metaGroup.textContent = m.group || "—";
    if (dom.metaProf) dom.metaProf.textContent = m.professor || "—";
    if (dom.metaSessions) dom.metaSessions.textContent = state.sessionDates.length;
  }

  function renderPrintView(records) {
    const m = state.metadata || {};
    const specVal = m.specName || m.specialty || "—";
    const modVal = m.module || "—";
    const semVal = m.semester || "—";
    const grpVal = m.group || "—";
    const profVal = m.professor || "—";
    const todayAr = new Date().toLocaleDateString("ar-DZ", { day: "numeric", month: "long", year: "numeric" });

    const rows = records.map((r, i) => `
      <tr>
        <td style="padding:5px 6px; border:1px solid #000; text-align:center;">${i + 1}</td>
        <td style="padding:5px 6px; border:1px solid #000; text-align:center; direction:ltr; font-family:monospace;">${esc(r.matricule)}</td>
        <td style="padding:5px 6px; border:1px solid #000; text-align:right; font-weight:bold;">${esc(r.fullName)}</td>
        <td style="padding:5px 6px; border:1px solid #000; text-align:center;">${r.present}</td>
        <td style="padding:5px 6px; border:1px solid #000; text-align:center;">${r.absent}</td>
        <td style="padding:5px 6px; border:1px solid #000; text-align:center;">${r.dwScore.toFixed(2)}</td>
        <td style="padding:5px 6px; border:1px solid #000; text-align:center;">${r.pwScore !== null ? r.pwScore.toFixed(2) : "—"}</td>
        <td style="padding:5px 6px; border:1px solid #000; text-align:center;">${r.examScore !== null ? r.examScore.toFixed(2) : "—"}</td>
        <td style="padding:5px 6px; border:1px solid #000; text-align:center; font-weight:bold;">${r.finalScore !== null ? r.finalScore.toFixed(2) : "—"}</td>
        <td style="padding:5px 6px; border:1px solid #000; text-align:center;">${r.status === "excluded" ? "مقصى" : "آمن"}</td>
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
            <img src="logo.png" alt="شعار الجامعة" style="height:75px; width:auto; display:block; margin:0 auto;" onerror="this.style.display='none';" />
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
          كشف التقييم والنقاط
        </div>
        <div style="font-size:11.5px; text-align:center; color:#444; margin-bottom:12px;">
          Student Evaluation &amp; Grading Report
        </div>

        <div style="display:grid; grid-template-columns:repeat(3, 1fr); gap:6px 14px; font-size:12.5px; border:1px solid #000; padding:8px 12px; margin-bottom:12px; background:#f8f8f8;">
          <div><strong>التخصص:</strong> ${esc(specVal)}</div>
          <div><strong>المقياس:</strong> ${esc(modVal)}</div>
          <div><strong>السداسي:</strong> ${esc(semVal)}</div>
          <div><strong>الفوج:</strong> ${esc(grpVal)}</div>
          <div><strong>الأستاذ(ة):</strong> ${esc(profVal)}</div>
          <div><strong>عدد الطلبة:</strong> ${records.length}</div>
        </div>

        <table style="width:100%; border-collapse:collapse; border:1px solid #000; font-size:11px;">
          <thead>
            <tr style="background:#eaeaea;">
              <th style="padding:6px; border:1px solid #000; text-align:center;">#</th>
              <th style="padding:6px; border:1px solid #000; text-align:center;">Matricule</th>
              <th style="padding:6px; border:1px solid #000; text-align:right;">الاسم الكامل</th>
              <th style="padding:6px; border:1px solid #000; text-align:center;">الحضور</th>
              <th style="padding:6px; border:1px solid #000; text-align:center;">الغياب</th>
              <th style="padding:6px; border:1px solid #000; text-align:center;">DW/TD</th>
              <th style="padding:6px; border:1px solid #000; text-align:center;">PW/TP</th>
              <th style="padding:6px; border:1px solid #000; text-align:center;">Exam</th>
              <th style="padding:6px; border:1px solid #000; text-align:center;">المعدل</th>
              <th style="padding:6px; border:1px solid #000; text-align:center;">الحالة</th>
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

  function renderAll() {
    renderMeta();
    renderBuilderConfigs();
    updatePanelSummaries();

    if (!state.students.length) {
      dom.thead.innerHTML = "";
      dom.tbody.innerHTML = `<tr><td colspan="12" class="empty-cell">لا توجد بيانات حضور حالياً. اضغط "تحديث من الصفحة 1" أو استورد ملف JSON.</td></tr>`;
      return;
    }

    const records = state.students.map(computeRecord);
    const q = dom.search.value.trim().toLowerCase();
    const flt = dom.statusFilter.value;

    const visible = records.filter((r) => {
      if (flt === "safe" && r.status !== "safe") return false;
      if (flt === "excluded" && r.status !== "excluded") return false;
      if (flt === "passed" && (r.finalScore === null || r.finalScore < 10)) return false;
      if (flt === "failed" && (r.finalScore === null || r.finalScore >= 10)) return false;
      if (q && !`${r.matricule} ${r.fullName}`.toLowerCase().includes(q)) return false;
      return true;
    });

    visible.sort((a, b) => {
      if (state.sortBy === "name_asc") return a.fullName.localeCompare(b.fullName, ["ar", "fr", "en"]);
      if (state.sortBy === "matricule_asc") return a.matricule.localeCompare(b.matricule);
      if (state.sortBy === "final_desc") return (b.finalScore ?? -1) - (a.finalScore ?? -1);
      if (state.sortBy === "abs_desc") return b.absent - a.absent;
      return 0;
    });

    dom.kpiTotal.textContent = records.length;
    dom.kpiPassed.textContent = records.filter((r) => r.finalScore !== null && r.finalScore >= 10).length;
    dom.kpiExcluded.textContent = records.filter((r) => r.status === "excluded").length;
    const avgDw = records.reduce((acc, r) => acc + r.dwScore, 0) / records.length;
    dom.kpiAvgDw.textContent = avgDw.toFixed(2);
    const withFinal = records.filter((r) => r.finalScore !== null);
    dom.kpiAvgFinal.textContent = withFinal.length
      ? (withFinal.reduce((acc, r) => acc + r.finalScore, 0) / withFinal.length).toFixed(2)
      : "0.00";

    const dwExtraHeaders = Array.from({ length: state.dwConfig.extraCount }, (_, i) =>
      `<th>${esc(state.dwConfig.extras[i]?.name || `تقييم ${i + 1}`)}</th>`
    ).join("");
    const pwHeaders = state.pwConfig.mode === "direct"
      ? `<th>PW/TP</th>`
      : Array.from({ length: state.pwConfig.subCount }, (_, i) =>
          `<th>${esc(state.pwConfig.subs[i]?.name || `TP ${i + 1}`)}</th>`
        ).join("") + `<th>معدل PW</th>`;

    dom.thead.innerHTML = `
      <tr>
        <th>#</th>
        <th>Matricule</th>
        <th>الاسم الكامل</th>
        <th>حاضر</th>
        <th>غائب</th>
        <th>الحالة</th>
        <th>ن. حضور</th>
        ${dwExtraHeaders}
        <th>معدل DW</th>
        ${pwHeaders}
        <th>Exam</th>
        <th>المعدل النهائي</th>
      </tr>`;

    dom.tbody.innerHTML = visible.map((r, idx) => {
      const dwInputs = Array.from({ length: state.dwConfig.extraCount }, (_, i) => `
        <td class="center">
          <input type="number" step="0.25" min="0" max="20" class="grade-input js-dw-extra"
            data-key="${esc(r.key)}" data-idx="${i}" value="${esc(r.g.dwExtra?.[i] ?? "")}" />
        </td>`).join("");

      const pwCells = state.pwConfig.mode === "direct"
        ? `<td class="center"><input type="number" step="0.25" min="0" max="20" class="grade-input js-pw-direct" data-key="${esc(r.key)}" value="${esc(r.g.pwDirect ?? "")}" /></td>`
        : Array.from({ length: state.pwConfig.subCount }, (_, i) => `
            <td class="center"><input type="number" step="0.25" min="0" max="20" class="grade-input js-pw-sub" data-key="${esc(r.key)}" data-idx="${i}" value="${esc(r.g.pwSub?.[i] ?? "")}" /></td>
          `).join("") + `<td class="center"><strong>${r.pwScore !== null ? r.pwScore.toFixed(2) : "—"}</strong></td>`;

      return `
        <tr class="${r.status === "excluded" ? "row-excluded" : ""}">
          <td class="center">${idx + 1}</td>
          <td class="mono">${esc(r.matricule)}</td>
          <td><strong>${esc(r.fullName)}</strong></td>
          <td class="center">${r.present}</td>
          <td class="center"><strong>${r.absent}</strong></td>
          <td class="center"><span class="status-badge ${r.status}">${r.status === "excluded" ? "مقصى" : "آمن"}</span></td>
          <td class="center">${r.presenceScore.toFixed(2)}</td>
          ${dwInputs}
          <td class="center"><strong>${r.dwScore.toFixed(2)}</strong></td>
          ${pwCells}
          <td class="center"><input type="number" step="0.25" min="0" max="20" class="grade-input js-exam" data-key="${esc(r.key)}" value="${esc(r.g.exam ?? "")}" /></td>
          <td class="center"><strong>${r.finalScore !== null ? r.finalScore.toFixed(2) : "—"}</strong></td>
        </tr>`;
    }).join("");

    renderPrintView(visible);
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

  function exportCSV(mode) {
    if (!state.students.length) return showBanner("لا توجد بيانات لتصديرها.", "warn");
    const records = state.students.map(computeRecord);
    let header, lines, tag;

    if (mode === "dw") {
      tag = "DW_Grades";
      header = ["Matricule", "Full Name", "Present", "Absent", "Presence Score", "DW Final"];
      lines = records.map((r) => [r.matricule, r.fullName, r.present, r.absent, r.presenceScore.toFixed(2), r.dwScore.toFixed(2)].map(csvCell).join(","));
    } else if (mode === "pw") {
      tag = "PW_Grades";
      header = ["Matricule", "Full Name", "PW/TP Final"];
      lines = records.map((r) => [r.matricule, r.fullName, r.pwScore !== null ? r.pwScore.toFixed(2) : ""].map(csvCell).join(","));
    } else {
      tag = "Full_Evaluation";
      header = ["Matricule", "Full Name", "Present", "Absent", "Status", "DW", "PW", "Exam", "Final"];
      lines = records.map((r) => [
        r.matricule, r.fullName, r.present, r.absent, r.status,
        r.dwScore.toFixed(2), r.pwScore !== null ? r.pwScore.toFixed(2) : "",
        r.examScore !== null ? r.examScore.toFixed(2) : "",
        r.finalScore !== null ? r.finalScore.toFixed(2) : ""
      ].map(csvCell).join(","));
    }

    const csv = "\uFEFF" + [header.map(csvCell).join(","), ...lines].join("\r\n");
    const fileName = `${tag}_${sanitizeKey(state.metadata.group)}_${sanitizeKey(state.metadata.module)}.csv`;
    downloadFile(new Blob([csv], { type: "text/csv;charset=utf-8;" }), fileName);
    showBanner(`تم تصدير ${fileName} بنجاح.`, "success");
  }

  function exportJSON() {
    if (!state.students.length) return showBanner("لا توجد بيانات لتصديرها.", "warn");
    const payload = {
      exportedAt: new Date().toISOString(),
      metadata: state.metadata,
      sessionDates: state.sessionDates,
      rules: state.rules,
      examConfig: state.examConfig,
      dwConfig: state.dwConfig,
      pwConfig: state.pwConfig,
      students: state.students.map(computeRecord)
    };
    const fileName = `Evaluation_${sanitizeKey(state.metadata.group)}_${sanitizeKey(state.metadata.module)}.json`;
    downloadFile(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8;" }), fileName);
    showBanner(`تم تصدير ${fileName} بنجاح.`, "success");
  }

  function loadData(raw, sourceName, isImport = false) {
    const norm = normalizePayload(raw, sourceName);
    state.sourceName = norm.sourceName;
    state.metadata = norm.metadata;
    state.sessionDates = norm.sessionDates;
    state.students = norm.students;
    initGradesKey(state.metadata);

    if (isImport) {
      if (raw.rules) Object.assign(state.rules, raw.rules);
      if (raw.examConfig) Object.assign(state.examConfig, raw.examConfig);
      if (raw.dwConfig) Object.assign(state.dwConfig, raw.dwConfig);
      if (raw.pwConfig) Object.assign(state.pwConfig, raw.pwConfig);
      applyConfigToDOM();
      saveConfig();

      state.grades = {};
      if (Array.isArray(raw.students)) {
        raw.students.forEach((s) => {
          const sKey = String(s.key || s.matricule || s.id || s.fullName || "").trim();
          if (sKey && s.g) {
            state.grades[sKey] = s.g;
          }
        });
      }
      saveGrades();

      try {
        localStorage.setItem(EVAL_SNAPSHOT_KEY, JSON.stringify({
          sourceName,
          savedAt: Date.now(),
          raw
        }));
      } catch (err) {
        showBanner(`تعذر حفظ نسخة الاستيراد في المتصفح: ${err.message}`, "warn");
      }
    }

    dom.badge.textContent = `✅ ${sourceName}`;
    dom.badge.className = "tree-status-badge ok";
    renderAll();
  }

  function restoreImportedSnapshot() {
    const snapRaw = localStorage.getItem(EVAL_SNAPSHOT_KEY);
    if (!snapRaw) return false;
    try {
      const parsed = JSON.parse(snapRaw);
      if (!parsed || !parsed.raw) return false;
      loadData(parsed.raw, parsed.sourceName || "JSON:imported", false);
      showBanner("تمت استعادة بيانات JSON المستوردة (للمزامنة مع الصفحة 1 اضغط تحديث).", "warn");
      return true;
    } catch (_) {
      localStorage.removeItem(EVAL_SNAPSHOT_KEY);
      return false;
    }
  }

  function syncFromStorage() {
    const found = discoverFromLocalStorage();
    if (!found) {
      dom.badge.textContent = "⚠️ لا توجد بيانات في الذاكرة";
      dom.badge.className = "tree-status-badge err";
      state.students = [];
      renderAll();
      return;
    }
    try {
      localStorage.removeItem(EVAL_SNAPSHOT_KEY);
      loadData(found.data, found.source);
      showBanner(`تمت المزامنة من ${found.source} (${state.students.length} طالب).`, "success");
    } catch (err) {
      dom.badge.textContent = "❌ خطأ في البيانات";
      dom.badge.className = "tree-status-badge err";
      showBanner(err.message, "error");
    }
  }

  function initCollapsiblePanels() {
    const panels = Array.from(document.querySelectorAll("details.collapsible-panel[data-panel]"));
    const toggleAllBtn = document.getElementById("toggleAllPanelsBtn");
    if (!panels.length) return;

    let savedState = {};
    try {
      savedState = JSON.parse(localStorage.getItem(PANELS_STATE_KEY) || "{}") || {};
    } catch (_) {}

    const saveState = () => {
      const next = {};
      panels.forEach((p) => { next[p.dataset.panel] = p.open; });
      try { localStorage.setItem(PANELS_STATE_KEY, JSON.stringify(next)); } catch (_) {}
    };

    const syncToggleBtn = () => {
      if (!toggleAllBtn) return;
      const anyOpen = panels.some((p) => p.open);
      const icon = toggleAllBtn.querySelector(".toggle-icon");
      const text = toggleAllBtn.querySelector(".toggle-text");
      if (icon) icon.textContent = anyOpen ? "▲" : "▼";
      if (text) text.textContent = anyOpen ? "طي الكل" : "توسيع الكل";
    };

    panels.forEach((p) => {
      if (typeof savedState[p.dataset.panel] === "boolean") {
        p.open = savedState[p.dataset.panel];
      }
      p.addEventListener("toggle", () => {
        saveState();
        syncToggleBtn();
      });
    });

    if (toggleAllBtn) {
      toggleAllBtn.addEventListener("click", () => {
        const shouldOpen = !panels.some((p) => p.open);
        panels.forEach((p) => { p.open = shouldOpen; });
        saveState();
        syncToggleBtn();
      });
    }

    syncToggleBtn();
  }

  function ensureStudentGradeObj(key) {
    if (!state.grades[key]) state.grades[key] = { dwExtra: [], pwDirect: "", pwSub: [], exam: "" };
    return state.grades[key];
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
          loadData(JSON.parse(ev.target.result), `JSON:${f.name}`, true);
          showBanner(`تم استيراد "${f.name}" بنجاح.`, "success");
        } catch (err) {
          showBanner(`فشل الاستيراد: ${err.message}`, "error");
        }
      };
      reader.readAsText(f, "UTF-8");
      e.target.value = "";
    });

    dom.exportFullCsvBtn.addEventListener("click", () => exportCSV("full"));
    dom.exportDwCsvBtn.addEventListener("click", () => exportCSV("dw"));
    dom.exportPwCsvBtn.addEventListener("click", () => exportCSV("pw"));
    dom.exportFullJsonBtn.addEventListener("click", exportJSON);
    dom.printBtn.addEventListener("click", () => { renderAll(); window.print(); });

    [dom.threshold, dom.ruleMode, dom.maxPresence, dom.university,
     dom.wExam, dom.wDw, dom.wPw, dom.dwPresenceWeight, dom.dwExtraCount,
     dom.pwMode, dom.pwSubCount].forEach((el) => {
      el.addEventListener("change", () => { saveConfig(); renderAll(); });
    });

    dom.dwExtraConfigRow.addEventListener("change", (e) => {
      const idx = parseInt(e.target.dataset.idx, 10);
      if (Number.isNaN(idx)) return;
      if (!state.dwConfig.extras[idx]) state.dwConfig.extras[idx] = { name: "", weight: 0 };
      if (e.target.classList.contains("js-dw-cfg-name")) state.dwConfig.extras[idx].name = e.target.value;
      if (e.target.classList.contains("js-dw-cfg-weight")) state.dwConfig.extras[idx].weight = parseFloat(e.target.value) || 0;
      saveConfig();
      renderAll();
    });

    dom.pwSubConfigRow.addEventListener("change", (e) => {
      const idx = parseInt(e.target.dataset.idx, 10);
      if (Number.isNaN(idx)) return;
      if (!state.pwConfig.subs[idx]) state.pwConfig.subs[idx] = { name: "", weight: 0 };
      if (e.target.classList.contains("js-pw-cfg-name")) state.pwConfig.subs[idx].name = e.target.value;
      if (e.target.classList.contains("js-pw-cfg-weight")) state.pwConfig.subs[idx].weight = parseFloat(e.target.value) || 0;
      saveConfig();
      renderAll();
    });

    dom.search.addEventListener("input", renderAll);
    dom.statusFilter.addEventListener("change", renderAll);
    dom.sortSelect.addEventListener("change", () => {
      state.sortBy = dom.sortSelect.value;
      renderAll();
    });

    function updateRowAndKpis(tr, key) {
      const s = state.students.find((st) => st.key === key);
      if (!s) return;
      const r = computeRecord(s);

      const dwInputs = tr.querySelectorAll(".js-dw-extra");
      if (dwInputs.length) {
        const dwCell = dwInputs[dwInputs.length - 1].closest("td").nextElementSibling;
        if (dwCell) dwCell.innerHTML = `<strong>${r.dwScore.toFixed(2)}</strong>`;
      } else {
        const presCell = tr.children[6];
        if (presCell && presCell.nextElementSibling) {
          presCell.nextElementSibling.innerHTML = `<strong>${r.dwScore.toFixed(2)}</strong>`;
        }
      }

      if (state.pwConfig.mode === "multi") {
        const pwInputs = tr.querySelectorAll(".js-pw-sub");
        if (pwInputs.length) {
          const pwCell = pwInputs[pwInputs.length - 1].closest("td").nextElementSibling;
          if (pwCell) pwCell.innerHTML = `<strong>${r.pwScore !== null ? r.pwScore.toFixed(2) : "—"}</strong>`;
        }
      }

      const finalCell = tr.lastElementChild;
      if (finalCell) {
        finalCell.innerHTML = `<strong>${r.finalScore !== null ? r.finalScore.toFixed(2) : "—"}</strong>`;
      }

      const allRecords = state.students.map(computeRecord);
      dom.kpiPassed.textContent = allRecords.filter((rec) => rec.finalScore !== null && rec.finalScore >= 10).length;
      const avgDw = allRecords.reduce((acc, rec) => acc + rec.dwScore, 0) / allRecords.length;
      dom.kpiAvgDw.textContent = avgDw.toFixed(2);
      const withFinal = allRecords.filter((rec) => rec.finalScore !== null);
      dom.kpiAvgFinal.textContent = withFinal.length
        ? (withFinal.reduce((acc, rec) => acc + rec.finalScore, 0) / withFinal.length).toFixed(2)
        : "0.00";
    }

    function applyGradeValue(inputEl, rawVal) {
      const key = inputEl.dataset.key;
      if (!key) return;
      const g = ensureStudentGradeObj(key);

      const parsed = parseFloat(rawVal);
      const isInvalid = rawVal !== "" && (Number.isNaN(parsed) || parsed < 0 || parsed > 20);
      inputEl.classList.toggle("invalid-grade", isInvalid);

      if (inputEl.classList.contains("js-dw-extra")) {
        g.dwExtra[parseInt(inputEl.dataset.idx, 10)] = rawVal;
      } else if (inputEl.classList.contains("js-pw-direct")) {
        g.pwDirect = rawVal;
      } else if (inputEl.classList.contains("js-pw-sub")) {
        g.pwSub[parseInt(inputEl.dataset.idx, 10)] = rawVal;
      } else if (inputEl.classList.contains("js-exam")) {
        g.exam = rawVal;
      }

      saveGrades();
      const tr = inputEl.closest("tr");
      if (tr) updateRowAndKpis(tr, key);
    }

    dom.tbody.addEventListener("input", (e) => {
      if (!e.target.classList.contains("grade-input")) return;
      applyGradeValue(e.target, e.target.value);
    });

    dom.tbody.addEventListener("focusin", (e) => {
      if (!e.target.classList.contains("grade-input")) return;
      dom.tbody.querySelectorAll("tr.row-focused").forEach((r) => r.classList.remove("row-focused"));
      const tr = e.target.closest("tr");
      if (tr) tr.classList.add("row-focused");
    });

    const highlightToggle = document.getElementById("highlightRowToggle");
    if (highlightToggle) {
      const saved = localStorage.getItem("progres_eval_highlight_row");
      highlightToggle.checked = saved !== "0";
      document.body.classList.toggle("highlight-active-on", highlightToggle.checked);

      highlightToggle.addEventListener("change", () => {
        document.body.classList.toggle("highlight-active-on", highlightToggle.checked);
        localStorage.setItem("progres_eval_highlight_row", highlightToggle.checked ? "1" : "0");
      });
    }

    dom.tbody.addEventListener("keydown", (e) => {
      if (!e.target.classList.contains("grade-input")) return;
      const key = e.key;
      if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Enter"].includes(key)) return;

      const currentInput = e.target;
      const tr = currentInput.closest("tr");
      const allRows = Array.from(dom.tbody.querySelectorAll("tr"));
      const rowInputs = Array.from(tr.querySelectorAll(".grade-input"));
      const rowIdx = allRows.indexOf(tr);
      const colIdx = rowInputs.indexOf(currentInput);

      let targetInput = null;
      if (key === "ArrowDown" || key === "Enter") {
        if (rowIdx + 1 < allRows.length) targetInput = allRows[rowIdx + 1].querySelectorAll(".grade-input")[colIdx] || null;
      } else if (key === "ArrowUp") {
        if (rowIdx - 1 >= 0) targetInput = allRows[rowIdx - 1].querySelectorAll(".grade-input")[colIdx] || null;
      } else if (key === "ArrowLeft") {
        targetInput = rowInputs[colIdx + 1] || null;
      } else if (key === "ArrowRight") {
        targetInput = rowInputs[colIdx - 1] || null;
      }

      if (targetInput) {
        e.preventDefault();
        targetInput.focus();
        targetInput.select();
      }
    });

    dom.tbody.addEventListener("paste", (e) => {
      if (!e.target.classList.contains("grade-input")) return;
      const text = (e.clipboardData || window.clipboardData).getData("text");
      if (!text || (!text.includes("\n") && !text.includes("\t"))) return;

      e.preventDefault();
      const lines = text.replace(/\r/g, "").split("\n").filter((l) => l.length > 0);
      const allRows = Array.from(dom.tbody.querySelectorAll("tr"));
      const startTr = e.target.closest("tr");
      const startRowIdx = allRows.indexOf(startTr);
      const startColIdx = Array.from(startTr.querySelectorAll(".grade-input")).indexOf(e.target);

      lines.forEach((line, rOff) => {
        const targetRow = allRows[startRowIdx + rOff];
        if (!targetRow) return;
        const rowInputs = targetRow.querySelectorAll(".grade-input");
        line.split("\t").forEach((cellVal, cOff) => {
          const inp = rowInputs[startColIdx + cOff];
          if (!inp) return;
          const cleanVal = cellVal.trim().replace(",", ".");
          inp.value = cleanVal;
          applyGradeValue(inp, cleanVal);
        });
      });
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    loadConfig();
    initCollapsiblePanels();
    bindEvents();

    if (!restoreImportedSnapshot()) {
      syncFromStorage();
    }

    window.addEventListener("storage", (e) => {
      if (!STORAGE_CANDIDATES.includes(e.key) || !e.newValue) return;
      if (localStorage.getItem(EVAL_SNAPSHOT_KEY)) {
        showBanner("تم تحديث الصفحة 1 في تبويب آخر. اضغط (تحديث من الصفحة 1) لاستبدال JSON المستورد.", "warn");
        return;
      }
      try {
        const parsed = JSON.parse(e.newValue);
        if (parsed && Array.isArray(parsed.students) && (Array.isArray(parsed.sessionDates) || Array.isArray(parsed.sessions))) {
          loadData(parsed, `localStorage:${e.key}`, false);
          showBanner("🔄 تم تحديث البيانات تلقائياً من الصفحة 1.", "success");
        }
      } catch (_) {}
    });
  });
})();
