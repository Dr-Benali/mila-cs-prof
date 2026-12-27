(() => {
  "use strict";

  // =========================================================================
  // 1. CONSTANTS & STATE
  // =========================================================================
  const LOCAL_STORAGE_CANDIDATE_KEYS = [
    "progres_attendance_v5",
    "attendanceAppData",
    "attendance_data",
    "progres_attendance_data",
    "attendanceState"
  ];

  const RULES_KEY = "progres_eval_rules_v1";

  const REGIME_PRESETS = {
    exam_td_tp: { exam: 60, dw: 20, pw: 20 },
    exam_tp: { exam: 60, dw: 0, pw: 40 },
    exam_td: { exam: 60, dw: 40, pw: 0 }
  };

  const state = {
    sourceName: "",
    metadata: {},
    sessionDates: [],
    students: [],
    keys: { overrides: "", dw: "", pw: "", exam: "" },
    rules: {
      university: "الجامعة الجزائرية",
      academicYear: "2026/2027",
      threshold: 3,
      mode: "gte",
      warningOffset: 1,
      presenceDenom: "recorded" // "recorded" | "planned"
    },
    overrides: {}, // { studentKey: { overridden: bool, note: "" } }
    dwConfig: {
      presenceWeight: 20,
      extraCount: 2,
      extras: [
        { label: "Quiz 1", max: 20, weight: 40 },
        { label: "Quiz 2", max: 20, weight: 40 },
        { label: "Project", max: 20, weight: 20 }
      ]
    },
    dwScores: {}, // { studentKey: [val1, val2, val3] }
    pwConfig: {
      mode: "direct", // "direct" | "sub"
      subCount: 3,
      subs: [
        { label: "TP 1", max: 20, weight: 1 },
        { label: "TP 2", max: 20, weight: 1 },
        { label: "TP 3", max: 20, weight: 1 },
        { label: "TP 4", max: 20, weight: 1 }
      ]
    },
    pwScores: {}, // { studentKey: { direct: val, subs: [v1, v2, v3, v4] } }
    examConfig: {
      regime: "exam_td_tp",
      wExam: 60,
      wDw: 20,
      wPw: 20
    },
    examScores: {}, // { studentKey: val }
    sortBy: "name_asc"
  };

  // =========================================================================
  // 2. DOM REFERENCES
  // =========================================================================
  const dom = {
    badge: document.getElementById("dataSourceBadge"),
    banner: document.getElementById("statusBanner"),
    university: document.getElementById("universityInput"),
    academicYear: document.getElementById("academicYearInput"),
    metaModule: document.getElementById("metaModuleVal"),
    metaSpec: document.getElementById("metaSpecVal"),
    metaGroup: document.getElementById("metaGroupVal"),
    metaSemester: document.getElementById("metaSemesterVal"),
    threshold: document.getElementById("thresholdInput"),
    ruleMode: document.getElementById("ruleModeSelect"),
    presenceDenom: document.getElementById("presenceDenomSelect"),
    warningOffset: document.getElementById("warningOffsetInput"),
    regime: document.getElementById("regimeSelect"),
    wExam: document.getElementById("wExamInput"),
    wDw: document.getElementById("wDwInput"),
    wPw: document.getElementById("wPwInput"),
    weightSumBadge: document.getElementById("weightSumBadge"),
    dwPresenceWeight: document.getElementById("dwPresenceWeightInput"),
    dwExtraCount: document.getElementById("dwExtraCountSelect"),
    dwExtraConfigRow: document.getElementById("dwExtraConfigRow"),
    pwMode: document.getElementById("pwModeSelect"),
    pwSubCountLabel: document.getElementById("pwSubCountLabel"),
    pwSubCount: document.getElementById("pwSubCountSelect"),
    pwSubConfigRow: document.getElementById("pwSubConfigRow"),
    search: document.getElementById("searchInput"),
    statusFilter: document.getElementById("statusFilter"),
    sortSelect: document.getElementById("sortSelect"),
    kpiTotal: document.getElementById("kpiTotal"),
    kpiSessions: document.getElementById("kpiSessions"),
    kpiSessionsSub: document.getElementById("kpiSessionsSub"),
    kpiWarning: document.getElementById("kpiWarning"),
    kpiExcluded: document.getElementById("kpiExcluded"),
    kpiOverridden: document.getElementById("kpiOverridden"),
    kpiAvgFinal: document.getElementById("kpiAvgFinal"),
    thead: document.getElementById("evalTableHead"),
    tbody: document.getElementById("evalTableBody"),
    printReport: document.getElementById("printReport"),
    jsonFileInput: document.getElementById("jsonFileInput"),
    syncStorageBtn: document.getElementById("syncStorageBtn"),
    importJsonBtn: document.getElementById("importJsonBtn"),
    exportFullCsvBtn: document.getElementById("exportFullCsvBtn"),
    exportFullJsonBtn: document.getElementById("exportFullJsonBtn"),
    exportDwCsvBtn: document.getElementById("exportDwCsvBtn"),
    exportPwCsvBtn: document.getElementById("exportPwCsvBtn"),
    printBtn: document.getElementById("printBtn")
  };

  // =========================================================================
  // 3. UTILITIES
  // =========================================================================
  function esc(str) {
    return String(str ?? "").replace(/[&<>"']/g, (c) => ({
      "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
    }[c]));
  }

  function showBanner(msg, type = "success") {
    dom.banner.textContent = msg;
    dom.banner.className = `status-banner show ${type}`;
  }

  function hideBanner() {
    dom.banner.className = "status-banner";
    dom.banner.textContent = "";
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

  function fmt(num, digits = 2) {
    return Number.isFinite(num) ? num.toFixed(digits) : "—";
  }

  function parseNum(val) {
    if (val === "" || val === null || val === undefined) return null;
    const n = parseFloat(val);
    return Number.isFinite(n) ? n : null;
  }

  // =========================================================================
  // 4. STORAGE & AUTO-DISCOVERY
  // =========================================================================
  const StorageLayer = {
    loadRules() {
      try {
        const raw = localStorage.getItem(RULES_KEY);
        if (raw) Object.assign(state.rules, JSON.parse(raw));
      } catch (_) {}
      dom.university.value = state.rules.university;
      dom.academicYear.value = state.rules.academicYear;
      dom.threshold.value = state.rules.threshold;
      dom.ruleMode.value = state.rules.mode;
      dom.presenceDenom.value = state.rules.presenceDenom;
      dom.warningOffset.value = state.rules.warningOffset;
    },

    saveRules() {
      state.rules = {
        university: dom.university.value.trim() || "الجامعة الجزائرية",
        academicYear: dom.academicYear.value.trim() || "2026/2027",
        threshold: Math.max(1, parseInt(dom.threshold.value, 10) || 3),
        mode: dom.ruleMode.value === "gt" ? "gt" : "gte",
        warningOffset: Math.max(1, parseInt(dom.warningOffset.value, 10) || 1),
        presenceDenom: dom.presenceDenom.value === "planned" ? "planned" : "recorded"
      };
      try { localStorage.setItem(RULES_KEY, JSON.stringify(state.rules)); } catch (_) {}
    },

    initNamespaceKeys(meta) {
      const modKey = sanitizeKey(meta.moduleId || meta.module || "default");
      const grpKey = sanitizeKey(meta.group || "all");
      state.keys = {
        overrides: `eval_overrides_${modKey}_${grpKey}`,
        dw: `eval_dw_${modKey}_${grpKey}`,
        pw: `eval_pw_${modKey}_${grpKey}`,
        exam: `eval_exam_${modKey}_${grpKey}`
      };
    },

    // Fix #2: Merge configs instead of overwriting so schema updates keep defaults
    loadNamespacedData() {
      try {
        const ov = localStorage.getItem(state.keys.overrides);
        state.overrides = ov ? JSON.parse(ov) : {};
      } catch (_) {
        state.overrides = {};
      }

      try {
        const dw = JSON.parse(localStorage.getItem(state.keys.dw) || "null");
        if (dw && dw.config) {
          const defaultExtras = state.dwConfig.extras;
          state.dwConfig = { ...state.dwConfig, ...dw.config };
          state.dwConfig.extras = defaultExtras.map((def, i) => ({
            ...def,
            ...(Array.isArray(dw.config.extras) ? dw.config.extras[i] : undefined)
          }));
        }
        state.dwScores = (dw && dw.scores) ? dw.scores : {};
      } catch (_) {
        state.dwScores = {};
      }

      try {
        const pw = JSON.parse(localStorage.getItem(state.keys.pw) || "null");
        if (pw && pw.config) {
          const defaultSubs = state.pwConfig.subs;
          state.pwConfig = { ...state.pwConfig, ...pw.config };
          state.pwConfig.subs = defaultSubs.map((def, i) => ({
            ...def,
            ...(Array.isArray(pw.config.subs) ? pw.config.subs[i] : undefined)
          }));
        }
        state.pwScores = (pw && pw.scores) ? pw.scores : {};
      } catch (_) {
        state.pwScores = {};
      }

      try {
        const ex = JSON.parse(localStorage.getItem(state.keys.exam) || "null");
        if (ex && ex.config) {
          state.examConfig = { ...state.examConfig, ...ex.config };
        }
        state.examScores = (ex && ex.scores) ? ex.scores : {};
      } catch (_) {
        state.examScores = {};
      }
    },

    saveOverrides() {
      if (!state.keys.overrides) return;
      try { localStorage.setItem(state.keys.overrides, JSON.stringify(state.overrides)); } catch (_) {}
    },

    saveDW() {
      if (!state.keys.dw) return;
      try {
        localStorage.setItem(state.keys.dw, JSON.stringify({
          config: state.dwConfig,
          scores: state.dwScores
        }));
      } catch (_) {}
    },

    savePW() {
      if (!state.keys.pw) return;
      try {
        localStorage.setItem(state.keys.pw, JSON.stringify({
          config: state.pwConfig,
          scores: state.pwScores
        }));
      } catch (_) {}
    },

    saveExam() {
      if (!state.keys.exam) return;
      try {
        localStorage.setItem(state.keys.exam, JSON.stringify({
          config: state.examConfig,
          scores: state.examScores
        }));
      } catch (_) {}
    },

    discoverFromLocalStorage() {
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

      for (let i = 0; i < localStorage.length; i++) {
        const key = localStorage.key(i);
        if (!key) continue;
        try {
          const parsed = JSON.parse(localStorage.getItem(key) || "null");
          if (parsed && Array.isArray(parsed.students) && Array.isArray(parsed.sessionDates)) {
            return { data: parsed, source: `localStorage:${key}` };
          }
        } catch (_) {}
      }
      return null;
    }
  };

  // =========================================================================
  // 5. SCHEMA NORMALIZATION (Page 1 Compatibility)
  // =========================================================================
  const SchemaLayer = {
    resolveFullName(s) {
      return s.name || s.fullName || [s.lastName, s.firstName].filter(Boolean).join(" ") || "-";
    },

    normalizeAttendance(val) {
      if (val === 0 || val === "0") return 0;
      if (val === 1 || val === "1") return 1;
      return -1;
    },

    normalizePayload(raw, sourceName) {
      if (!raw || typeof raw !== "object") {
        throw new Error("بنية ملف JSON غير صالحة.");
      }
      const rawStudents = Array.isArray(raw.students) ? raw.students : null;
      const rawDates = Array.isArray(raw.sessionDates) ? raw.sessionDates : [];

      if (!rawStudents || !rawStudents.length) {
        throw new Error("لا توجد بيانات طلبة (students) في هذا المصدر.");
      }

      const m = raw.metadata || {};
      const metadata = {
        moduleId: String(m.moduleId || "").trim(),
        module: String(m.module || "-").trim(),
        moduleCode: String(m.moduleCode || "").trim(),
        group: String(m.group || "-").trim(),
        semester: String(m.semester || m.semesterName || "-").trim(),
        specName: String(m.specName || m.specialty || "-").trim(),
        professor: String(m.professor || "-").trim()
      };

      const sessionDates = rawDates.map((d) => String(d || "").trim());

      const students = rawStudents.map((s, idx) => {
        const fullName = this.resolveFullName(s);
        const key = String(s.matricule || s.id || fullName || idx).trim();
        const rawAtt = Array.isArray(s.attendance) ? s.attendance : [];
        const len = Math.max(sessionDates.length, rawAtt.length);
        const attendance = Array.from({ length: len }, (_, i) => this.normalizeAttendance(rawAtt[i]));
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
  };

  // =========================================================================
  // 6. ATTENDANCE, DW, PW & FINAL GRADE ENGINES
  // =========================================================================
  const EvalEngine = {
    getSessionStats() {
      const planned = state.sessionDates.length;
      let recorded = 0;
      for (let i = 0; i < planned; i++) {
        if (state.students.some((s) => s.attendance[i] === 0 || s.attendance[i] === 1)) {
          recorded++;
        }
      }
      return { planned, recorded };
    },

    computeDW(studentKey, presenceScore20) {
      const cfg = state.dwConfig;
      const arr = state.dwScores[studentKey] || [];
      let weightedSum = 0;
      let totalWeight = 0;

      const pW = parseNum(cfg.presenceWeight) ?? 0;
      if (pW > 0 && Number.isFinite(presenceScore20)) {
        weightedSum += presenceScore20 * pW;
        totalWeight += pW;
      }

      for (let i = 0; i < cfg.extraCount; i++) {
        const item = cfg.extras[i];
        const rawScore = parseNum(arr[i]);
        const max = Math.max(0.01, parseNum(item.max) ?? 20);
        const w = Math.max(0, parseNum(item.weight) ?? 0);
        if (rawScore !== null && w > 0) {
          const normalized20 = Math.min(20, Math.max(0, (rawScore / max) * 20));
          weightedSum += normalized20 * w;
          totalWeight += w;
        }
      }

      return totalWeight > 0 ? weightedSum / totalWeight : null;
    },

    computePW(studentKey) {
      const cfg = state.pwConfig;
      const entry = state.pwScores[studentKey] || { direct: "", subs: [] };
      if (cfg.mode === "direct") {
        const d = parseNum(entry.direct);
        return d === null ? null : Math.min(20, Math.max(0, d));
      }

      let weightedSum = 0;
      let totalWeight = 0;
      const subs = entry.subs || [];
      for (let i = 0; i < cfg.subCount; i++) {
        const item = cfg.subs[i];
        const raw = parseNum(subs[i]);
        const max = Math.max(0.01, parseNum(item.max) ?? 20);
        const w = Math.max(0, parseNum(item.weight) ?? 1);
        if (raw !== null && w > 0) {
          const norm20 = Math.min(20, Math.max(0, (raw / max) * 20));
          weightedSum += norm20 * w;
          totalWeight += w;
        }
      }
      return totalWeight > 0 ? weightedSum / totalWeight : null;
    },

    // Fix #1: Distinguish true final grade (all active weights entered) vs partial preview
    computeFinal(dw20, pw20, examRaw) {
      const { wExam, wDw, wPw } = state.examConfig;
      const sum = wExam + wDw + wPw;
      if (sum !== 100) return { value: null, isPartial: false };

      let total = 0;
      let usedWeight = 0;
      let missingRequired = false;

      if (wExam > 0) {
        if (examRaw !== null) {
          total += Math.min(20, Math.max(0, examRaw)) * wExam;
          usedWeight += wExam;
        } else {
          missingRequired = true;
        }
      }
      if (wDw > 0) {
        if (dw20 !== null) {
          total += dw20 * wDw;
          usedWeight += wDw;
        } else {
          missingRequired = true;
        }
      }
      if (wPw > 0) {
        if (pw20 !== null) {
          total += pw20 * wPw;
          usedWeight += wPw;
        } else {
          missingRequired = true;
        }
      }

      if (usedWeight === 0) return { value: null, isPartial: false };
      return {
        value: total / usedWeight,
        isPartial: missingRequired
      };
    },

    evaluateStudent(student, sessionStats) {
      const absenceDates = [];
      let presentCount = 0;

      student.attendance.forEach((v, idx) => {
        if (v === 0) {
          absenceDates.push(isISODate(state.sessionDates[idx]) ? state.sessionDates[idx] : `S${idx + 1}`);
        } else if (v === 1) {
          presentCount++;
        }
      });

      const totalAbsences = absenceDates.length;
      const denom = state.rules.presenceDenom === "planned"
        ? sessionStats.planned
        : sessionStats.recorded;
      const presenceScore20 = denom > 0 ? (presentCount / denom) * 20 : 20;

      const ov = state.overrides[student.key] || { overridden: false, note: "" };
      const hitsThreshold = state.rules.mode === "gte"
        ? totalAbsences >= state.rules.threshold
        : totalAbsences > state.rules.threshold;

      let status = "safe";
      if (ov.overridden) status = "overridden";
      else if (hitsThreshold) status = "excluded";
      else if (totalAbsences >= Math.max(1, state.rules.threshold - state.rules.warningOffset)) status = "warning";

      const dw20 = this.computeDW(student.key, presenceScore20);
      const pw20 = this.computePW(student.key);
      const examScore = parseNum(state.examScores[student.key]);
      const finalRes = this.computeFinal(dw20, pw20, examScore);
      const finalAvg = finalRes.value;
      const finalIsPartial = finalRes.isPartial;
      const rattrapage = finalAvg !== null && !finalIsPartial && finalAvg < 10;

      return {
        ...student,
        presentCount,
        totalAbsences,
        absenceDates,
        presenceScore20,
        overridden: Boolean(ov.overridden),
        note: String(ov.note || ""),
        status,
        dw20,
        pw20,
        examScore,
        finalAvg,
        finalIsPartial,
        rattrapage
      };
    },

    evaluateAll() {
      const stats = this.getSessionStats();
      return {
        stats,
        records: state.students.map((s) => this.evaluateStudent(s, stats))
      };
    },

    filterAndSort(records) {
      const q = dom.search.value.trim().toLowerCase();
      const flt = dom.statusFilter.value;

      const filtered = records.filter((r) => {
        if (flt === "rattrapage" && !r.rattrapage) return false;
        else if (flt !== "all" && flt !== "rattrapage" && r.status !== flt) return false;
        if (q) {
          const hay = `${r.matricule} ${r.fullName} ${r.note}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });

      const s = state.sortBy;
      filtered.sort((a, b) => {
        if (s === "name_asc") return a.fullName.localeCompare(b.fullName, ["ar", "fr", "en"]);
        if (s === "matricule_asc") return a.matricule.localeCompare(b.matricule);
        if (s === "abs_desc") return b.totalAbsences - a.totalAbsences;
        if (s === "dw_desc") return (b.dw20 ?? -1) - (a.dw20 ?? -1);
        if (s === "pw_desc") return (b.pw20 ?? -1) - (a.pw20 ?? -1);
        if (s === "final_desc") return (b.finalAvg ?? -1) - (a.finalAvg ?? -1);
        return 0;
      });
      return filtered;
    }
  };

  // =========================================================================
  // 7. RENDERING
  // =========================================================================
  const STATUS_LABELS = {
    safe: "آمن (Safe)",
    warning: "إنذار (Warning)",
    excluded: "مقصى (Excluded)",
    overridden: "استثناء"
  };

  const RenderLayer = {
    renderMeta() {
      const m = state.metadata;
      dom.metaModule.textContent = m.moduleCode ? `${m.moduleCode} — ${m.module}` : (m.module || "—");
      dom.metaSpec.textContent = m.specName || "—";
      dom.metaGroup.textContent = m.group || "—";
      dom.metaSemester.textContent = m.semester || "—";
    },

    renderBuilders() {
      dom.regime.value = state.examConfig.regime;
      dom.wExam.value = state.examConfig.wExam;
      dom.wDw.value = state.examConfig.wDw;
      dom.wPw.value = state.examConfig.wPw;
      const sum = Number(state.examConfig.wExam) + Number(state.examConfig.wDw) + Number(state.examConfig.wPw);
      dom.weightSumBadge.textContent = `المجموع: ${sum}%`;
      dom.weightSumBadge.className = sum === 100 ? "weight-sum-badge" : "weight-sum-badge invalid";

      dom.dwPresenceWeight.value = state.dwConfig.presenceWeight;
      dom.dwExtraCount.value = state.dwConfig.extraCount;
      let dwHtml = "";
      for (let i = 0; i < state.dwConfig.extraCount; i++) {
        const it = state.dwConfig.extras[i];
        dwHtml += `
          <div class="extra-item-box">
            <div>
              <label>تسمية التقييم ${i + 1}</label>
              <input type="text" class="js-dw-cfg-label" data-idx="${i}" value="${esc(it.label)}" />
            </div>
            <div>
              <label>السلم (Max)</label>
              <input type="number" class="js-dw-cfg-max num-input" data-idx="${i}" min="1" max="100" value="${it.max}" />
            </div>
            <div>
              <label>الوزن %</label>
              <input type="number" class="js-dw-cfg-weight num-input" data-idx="${i}" min="0" max="100" value="${it.weight}" />
            </div>
          </div>`;
      }
      dom.dwExtraConfigRow.innerHTML = dwHtml;

      dom.pwMode.value = state.pwConfig.mode;
      const isSub = state.pwConfig.mode === "sub";
      dom.pwSubCountLabel.hidden = !isSub;
      dom.pwSubCount.hidden = !isSub;
      dom.pwSubConfigRow.hidden = !isSub;
      dom.pwSubCount.value = state.pwConfig.subCount;

      if (isSub) {
        let pwHtml = "";
        for (let i = 0; i < state.pwConfig.subCount; i++) {
          const it = state.pwConfig.subs[i];
          pwHtml += `
            <div class="extra-item-box">
              <div>
                <label>تسمية TP ${i + 1}</label>
                <input type="text" class="js-pw-cfg-label" data-idx="${i}" value="${esc(it.label)}" />
              </div>
              <div>
                <label>السلم (Max)</label>
                <input type="number" class="js-pw-cfg-max num-input" data-idx="${i}" min="1" max="100" value="${it.max}" />
              </div>
              <div>
                <label>المعامل</label>
                <input type="number" class="js-pw-cfg-weight num-input" data-idx="${i}" min="0" max="10" step="0.5" value="${it.weight}" />
              </div>
            </div>`;
        }
        dom.pwSubConfigRow.innerHTML = pwHtml;
      }
    },

    renderTableHeader() {
      let dwCols = "";
      for (let i = 0; i < state.dwConfig.extraCount; i++) {
        dwCols += `<th class="col-dw">${esc(state.dwConfig.extras[i].label)}<br><small>/${state.dwConfig.extras[i].max}</small></th>`;
      }

      let pwCols = "";
      if (state.pwConfig.mode === "direct") {
        pwCols = `<th class="col-pw">PW / TP<br><small>/20</small></th>`;
      } else {
        for (let i = 0; i < state.pwConfig.subCount; i++) {
          pwCols += `<th class="col-pw">${esc(state.pwConfig.subs[i].label)}<br><small>/${state.pwConfig.subs[i].max}</small></th>`;
        }
        pwCols += `<th class="col-pw">معدل PW<br><small>/20</small></th>`;
      }

      dom.thead.innerHTML = `
        <tr>
          <th class="id-col">#</th>
          <th class="mat-col">Matricule</th>
          <th class="name-col">الاسم الكامل</th>
          <th>الغياب</th>
          <th>الحالة</th>
          <th>استثناء</th>
          <th>ملاحظة</th>
          <th class="col-dw">الحضور<br><small>/20</small></th>
          ${dwCols}
          <th class="col-dw">DW (TD)<br><small>/20</small></th>
          ${pwCols}
          <th class="col-exam">Exam<br><small>/20</small></th>
          <th class="col-exam">المعدل النهائي<br><small>/20</small></th>
        </tr>`;
    },

    renderKPIs(records, stats) {
      dom.kpiTotal.textContent = records.length;
      dom.kpiSessions.textContent = stats.recorded;
      dom.kpiSessionsSub.textContent = `من أصل ${stats.planned} مبرمجة`;
      dom.kpiWarning.textContent = records.filter((r) => r.status === "warning").length;
      dom.kpiExcluded.textContent = records.filter((r) => r.status === "excluded").length;
      dom.kpiOverridden.textContent = records.filter((r) => r.status === "overridden").length;

      const finals = records
        .filter((r) => r.finalAvg !== null && !r.finalIsPartial)
        .map((r) => r.finalAvg);
      dom.kpiAvgFinal.textContent = finals.length
        ? fmt(finals.reduce((a, b) => a + b, 0) / finals.length)
        : "—";
    },

    renderEmptyState(msg) {
      const colSpan = 10 + state.dwConfig.extraCount + (state.pwConfig.mode === "sub" ? state.pwConfig.subCount : 0);
      dom.tbody.innerHTML = `
        <tr>
          <td colspan="${colSpan}" class="empty-state">
            <h2>لا توجد بيانات للعرض حالياً</h2>
            <p>${esc(msg)}</p>
            <div class="empty-actions">
              <button type="button" class="purple" id="emptyImportBtn">📂 استيراد ملف JSON من الصفحة 1</button>
              <a href="attendance_progres_v2_5_2.html" class="nav-btn">↩ الذهاب إلى الصفحة 1</a>
            </div>
          </td>
        </tr>`;
      const btn = document.getElementById("emptyImportBtn");
      if (btn) btn.addEventListener("click", () => dom.jsonFileInput.click());
    },

    renderRows(records) {
      if (!records.length) {
        this.renderEmptyState("لا توجد نتائج مطابقة للبحث أو التصفية الحالية.");
        return;
      }

      dom.tbody.innerHTML = records.map((r, idx) => {
        const rowClass =
          r.status === "excluded" ? "row-excluded" :
          r.status === "warning" ? "row-warning" :
          r.status === "overridden" ? "row-overridden" : "";

        const dwArr = state.dwScores[r.key] || [];
        let dwInputs = "";
        for (let i = 0; i < state.dwConfig.extraCount; i++) {
          const val = dwArr[i] ?? "";
          dwInputs += `<td class="center-col"><input type="number" step="0.25" min="0" max="${state.dwConfig.extras[i].max}" class="grade-input js-dw-score" data-key="${esc(r.key)}" data-idx="${i}" value="${esc(val)}" /></td>`;
        }

        const pwObj = state.pwScores[r.key] || { direct: "", subs: [] };
        let pwCells = "";
        if (state.pwConfig.mode === "direct") {
          pwCells = `<td class="center-col"><input type="number" step="0.25" min="0" max="20" class="grade-input js-pw-direct" data-key="${esc(r.key)}" value="${esc(pwObj.direct ?? "")}" /></td>`;
        } else {
          const subs = pwObj.subs || [];
          for (let i = 0; i < state.pwConfig.subCount; i++) {
            pwCells += `<td class="center-col"><input type="number" step="0.25" min="0" max="${state.pwConfig.subs[i].max}" class="grade-input js-pw-sub" data-key="${esc(r.key)}" data-idx="${i}" value="${esc(subs[i] ?? "")}" /></td>`;
          }
          pwCells += `<td class="center-col"><span class="score-pill pw js-pw-badge" data-key="${esc(r.key)}">${fmt(r.pw20)}</span></td>`;
        }

        const exVal = state.examScores[r.key] ?? "";
        const finalClass = r.finalAvg === null
          ? "empty"
          : (r.finalIsPartial ? "empty" : (r.finalAvg >= 10 ? "pass" : "fail"));
        const finalText = r.finalAvg === null
          ? "—"
          : (r.finalIsPartial ? `${fmt(r.finalAvg)}*` : fmt(r.finalAvg));
        const rattHtml = r.rattrapage
          ? `<br><span class="ratt-flag">استدراك</span>`
          : (r.finalIsPartial ? `<br><small style="color:#627d98;">جزئي</small>` : "");

        return `
          <tr class="${rowClass}" data-key="${esc(r.key)}">
            <td class="id-col">${idx + 1}</td>
            <td class="mat-col">${esc(r.matricule)}</td>
            <td class="name-col">${esc(r.fullName)}</td>
            <td class="center-col"><strong>${r.totalAbsences}</strong></td>
            <td class="center-col"><span class="status-badge ${r.status}">${STATUS_LABELS[r.status]}</span></td>
            <td class="center-col">
              <label class="override-wrap">
                <input type="checkbox" class="js-override-cb" data-key="${esc(r.key)}" ${r.overridden ? "checked" : ""} />
              </label>
            </td>
            <td class="center-col">
              <input type="text" class="note-input js-note-input" data-key="${esc(r.key)}" value="${esc(r.note)}" placeholder="ملاحظة..." />
            </td>
            <td class="center-col"><span class="score-pill empty">${fmt(r.presenceScore20)}</span></td>
            ${dwInputs}
            <td class="center-col"><span class="score-pill dw js-dw-badge" data-key="${esc(r.key)}">${fmt(r.dw20)}</span></td>
            ${pwCells}
            <td class="center-col"><input type="number" step="0.25" min="0" max="20" class="grade-input js-exam-score" data-key="${esc(r.key)}" value="${esc(exVal)}" /></td>
            <td class="center-col">
              <span class="score-pill ${finalClass} js-final-badge" data-key="${esc(r.key)}" title="${r.finalIsPartial ? "معدل جزئي — لم يتم إدخال جميع التقييمات" : "المعدل النهائي"}">${finalText}</span>
              <span class="js-ratt-slot" data-key="${esc(r.key)}">${rattHtml}</span>
            </td>
          </tr>`;
      }).join("");
    },

    renderPrintView(records, stats) {
      const m = state.metadata;
      const rows = records.map((r, i) => `
        <tr>
          <td style="text-align:center;">${i + 1}</td>
          <td style="text-align:center; direction:ltr;">${esc(r.matricule)}</td>
          <td>${esc(r.fullName)}</td>
          <td style="text-align:center;">${r.totalAbsences}</td>
          <td style="text-align:center;">${STATUS_LABELS[r.status]}</td>
          <td style="text-align:center;">${fmt(r.presenceScore20)}</td>
          <td style="text-align:center;"><strong>${fmt(r.dw20)}</strong></td>
          <td style="text-align:center;"><strong>${fmt(r.pw20)}</strong></td>
          <td style="text-align:center;">${r.examScore !== null ? fmt(r.examScore) : "-"}</td>
          <td style="text-align:center;"><strong>${r.finalAvg !== null ? (r.finalIsPartial ? `${fmt(r.finalAvg)}*` : fmt(r.finalAvg)) : "—"}</strong>${r.rattrapage ? " (استدراك)" : (r.finalIsPartial ? " (جزئي)" : "")}</td>
          <td>${esc(r.note || "-")}</td>
        </tr>`).join("");

      dom.printReport.innerHTML = `
        <div class="print-header">
          <h2>${esc(state.rules.university)} — محضر التقييم البيداغوجي والإقصاء</h2>
          <div class="print-meta-grid">
            <div><strong>السنة الجامعية:</strong> ${esc(state.rules.academicYear)}</div>
            <div><strong>السداسي:</strong> ${esc(m.semester || "-")}</div>
            <div><strong>التخصص:</strong> ${esc(m.specName || "-")}</div>
            <div><strong>المقياس:</strong> ${esc(m.moduleCode ? `${m.moduleCode} - ${m.module}` : (m.module || "-"))}</div>
            <div><strong>الفوج:</strong> ${esc(m.group || "-")}</div>
            <div><strong>الحصص المسجلة:</strong> ${stats.recorded} / ${stats.planned}</div>
            <div><strong>الأوزان:</strong> Exam ${state.examConfig.wExam}% | DW ${state.examConfig.wDw}% | PW ${state.examConfig.wPw}%</div>
            <div><strong>عتبة الإقصاء:</strong> ${state.rules.mode === "gte" ? "≥" : ">"} ${state.rules.threshold}</div>
            <div><strong>التاريخ:</strong> <span dir="ltr">${todayISO()}</span></div>
          </div>
        </div>
        <table class="print-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Matricule</th>
              <th>الاسم الكامل</th>
              <th>الغياب</th>
              <th>الحالة</th>
              <th>الحضور /20</th>
              <th>DW /20</th>
              <th>PW /20</th>
              <th>Exam /20</th>
              <th>المعدل النهائي /20</th>
              <th>ملاحظة</th>
            </tr>
          </thead>
          <tbody>${rows}</tbody>
        </table>
        <div class="print-signatures">
          <div>إمضاء الأستاذ(ة):<br><br>______________________</div>
          <div>إمضاء رئيس القسم:<br><br>______________________</div>
        </div>`;
    },

    // Fix #3: Lightweight table-only re-render for search, filter, and sort
    renderTableOnly() {
      if (!state.students.length) {
        this.renderEmptyState("لم يتم العثور على بيانات حضور في localStorage. افتح الصفحة 1 أولاً أو استورد ملف JSON.");
        return;
      }
      const { stats, records } = EvalEngine.evaluateAll();
      this.renderKPIs(records, stats);
      const visible = EvalEngine.filterAndSort(records);
      this.renderRows(visible);
    },

    renderAll() {
      this.renderMeta();
      this.renderBuilders();
      this.renderTableHeader();
      if (!state.students.length) {
        this.renderEmptyState("لم يتم العثور على بيانات حضور في localStorage. افتح الصفحة 1 أولاً أو استورد ملف JSON.");
        return;
      }
      const { stats, records } = EvalEngine.evaluateAll();
      this.renderKPIs(records, stats);
      const visible = EvalEngine.filterAndSort(records);
      this.renderRows(visible);
      this.renderPrintView(visible, stats);
    }
  };

  // =========================================================================
  // 8. EXPORT / IMPORT
  // =========================================================================
  const ExportLayer = {
    download(blob, name) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => { a.remove(); URL.revokeObjectURL(url); }, 150);
    },

    csvCell(v) {
      return `"${String(v ?? "").replace(/"/g, '""')}"`;
    },

    baseName(prefix) {
      return [prefix, sanitizeKey(state.metadata.group), sanitizeKey(state.metadata.module), todayISO()].join("_");
    },

    exportCSV(mode) {
      if (!state.students.length) return showBanner("لا توجد بيانات لتصديرها.", "warn");
      const { records } = EvalEngine.evaluateAll();

      // With this (full roster, ignoring search/status filters):
const sorted = [...records].sort((a, b) => {
  const s = state.sortBy;
  if (s === "name_asc") return a.fullName.localeCompare(b.fullName, ["ar", "fr", "en"]);
  if (s === "matricule_asc") return a.matricule.localeCompare(b.matricule);
  if (s === "abs_desc") return b.totalAbsences - a.totalAbsences;
  if (s === "dw_desc") return (b.dw20 ?? -1) - (a.dw20 ?? -1);
  if (s === "pw_desc") return (b.pw20 ?? -1) - (a.pw20 ?? -1);
  if (s === "final_desc") return (b.finalAvg ?? -1) - (a.finalAvg ?? -1);
  return 0;
});

      let header = [];
      let lines = [];

      if (mode === "dw") {
        header = ["Matricule", "Full Name", "Presence /20"];
        for (let i = 0; i < state.dwConfig.extraCount; i++) {
          header.push(`${state.dwConfig.extras[i].label} (/${state.dwConfig.extras[i].max})`);
        }
        header.push("DW (TD) /20");
        lines = sorted.map((r) => {
          const arr = state.dwScores[r.key] || [];
          const row = [r.matricule, r.fullName, fmt(r.presenceScore20)];
          for (let i = 0; i < state.dwConfig.extraCount; i++) row.push(arr[i] ?? "");
          row.push(fmt(r.dw20));
          return row.map(this.csvCell).join(",");
        });
      } else if (mode === "pw") {
        header = ["Matricule", "Full Name"];
        if (state.pwConfig.mode === "sub") {
          for (let i = 0; i < state.pwConfig.subCount; i++) {
            header.push(`${state.pwConfig.subs[i].label} (/${state.pwConfig.subs[i].max})`);
          }
        }
        header.push("PW (TP) /20");
        lines = sorted.map((r) => {
          const obj = state.pwScores[r.key] || { direct: "", subs: [] };
          const row = [r.matricule, r.fullName];
          if (state.pwConfig.mode === "sub") {
            for (let i = 0; i < state.pwConfig.subCount; i++) row.push((obj.subs || [])[i] ?? "");
          }
          row.push(fmt(r.pw20));
          return row.map(this.csvCell).join(",");
        });
      } else {
        header = ["Matricule", "Full Name", "Absences", "Absence Dates (YYYY-MM-DD)", "Status", "Override", "Note", "Presence /20", "DW /20", "PW /20", "Exam /20", "Final Avg /20", "Partial", "Rattrapage"];
        lines = sorted.map((r) => [
          r.matricule, r.fullName, r.totalAbsences, r.absenceDates.join(" | "),
          r.status.toUpperCase(), r.overridden ? "YES" : "NO", r.note,
          fmt(r.presenceScore20), fmt(r.dw20), fmt(r.pw20),
          r.examScore !== null ? fmt(r.examScore) : "",
          fmt(r.finalAvg), r.finalIsPartial ? "YES" : "NO", r.rattrapage ? "YES" : "NO"
        ].map(this.csvCell).join(","));
      }

      const csv = "\uFEFF" + [header.map(this.csvCell).join(","), ...lines].join("\r\n");
      this.download(new Blob([csv], { type: "text/csv;charset=utf-8;" }), `${this.baseName(`Eval_${mode.toUpperCase()}`)}.csv`);
      showBanner(`تم تصدير ملف CSV (${mode.toUpperCase()}) بنجاح.`, "success");
    },

    exportFullJSON() {
      if (!state.students.length) return showBanner("لا توجد بيانات لتصديرها.", "warn");
      const { stats, records } = EvalEngine.evaluateAll();
      const payload = {
        schemaVersion: "eval_v1",
        exportedAt: new Date().toISOString(),
        rules: state.rules,
        metadata: state.metadata,
        sessionDates: state.sessionDates,
        sessionsSummary: stats,
        dwConfig: state.dwConfig,
        pwConfig: state.pwConfig,
        examConfig: state.examConfig,
        students: records.map((r) => ({
          matricule: r.matricule,
          fullName: r.fullName,
          attendance: r.attendance,
          totalAbsences: r.totalAbsences,
          absenceDates: r.absenceDates,
          status: r.status,
          overridden: r.overridden,
          note: r.note,
          presenceScore20: r.presenceScore20,
          dw20: r.dw20,
          pw20: r.pw20,
          examScore: r.examScore,
          finalAvg: r.finalAvg,
          finalIsPartial: r.finalIsPartial,
          rattrapage: r.rattrapage
        }))
      };
      this.download(new Blob([JSON.stringify(payload, null, 2)], { type: "application/json;charset=utf-8;" }), `${this.baseName("Eval_Full")}.json`);
      showBanner("تم تصدير التقرير الكامل بصيغة JSON بنجاح.", "success");
    },

    importJSONFile(file) {
      const reader = new FileReader();
      reader.onload = (e) => {
        try {
          const parsed = JSON.parse(e.target.result);
          loadData(parsed, `JSON:${file.name}`);
          showBanner(`تم استيراد "${file.name}" بنجاح (${state.students.length} طالب).`, "success");
        } catch (err) {
          showBanner(`فشل الاستيراد: ${err.message}`, "error");
        }
      };
      reader.readAsText(file, "UTF-8");
    }
  };

  // =========================================================================
  // 9. CONTROLLER & EVENTS
  // =========================================================================
  function loadData(raw, sourceName) {
    const norm = SchemaLayer.normalizePayload(raw, sourceName);
    state.sourceName = norm.sourceName;
    state.metadata = norm.metadata;
    state.sessionDates = norm.sessionDates;
    state.students = norm.students;

    StorageLayer.initNamespaceKeys(state.metadata);
    StorageLayer.loadNamespacedData();

    dom.badge.textContent = `✅ ${sourceName}`;
    dom.badge.className = "tree-status-badge ok";
    RenderLayer.renderAll();
  }

  function syncFromBrowser() {
    hideBanner();
    const found = StorageLayer.discoverFromLocalStorage();
    if (!found) {
      state.students = [];
      dom.badge.textContent = "⚠️ لا توجد بيانات في الذاكرة";
      dom.badge.className = "tree-status-badge err";
      RenderLayer.renderAll();
      return;
    }
    try {
      loadData(found.data, found.source);
      showBanner(`تمت المزامنة مع ${found.source} (${state.students.length} طالب).`, "success");
    } catch (err) {
      dom.badge.textContent = "❌ خطأ في البيانات";
      dom.badge.className = "tree-status-badge err";
      showBanner(err.message, "error");
    }
  }

  function refreshRowComputedBadges(key) {
    const student = state.students.find((s) => s.key === key);
    if (!student) return;
    const stats = EvalEngine.getSessionStats();
    const r = EvalEngine.evaluateStudent(student, stats);

    const dwBadge = dom.tbody.querySelector(`.js-dw-badge[data-key="${CSS.escape(key)}"]`);
    if (dwBadge) dwBadge.textContent = fmt(r.dw20);

    const pwBadge = dom.tbody.querySelector(`.js-pw-badge[data-key="${CSS.escape(key)}"]`);
    if (pwBadge) pwBadge.textContent = fmt(r.pw20);

    const finalBadge = dom.tbody.querySelector(`.js-final-badge[data-key="${CSS.escape(key)}"]`);
    if (finalBadge) {
      finalBadge.textContent = r.finalAvg === null
        ? "—"
        : (r.finalIsPartial ? `${fmt(r.finalAvg)}*` : fmt(r.finalAvg));
      finalBadge.className = `score-pill ${r.finalAvg === null || r.finalIsPartial ? "empty" : (r.finalAvg >= 10 ? "pass" : "fail")} js-final-badge`;
      finalBadge.title = r.finalIsPartial
        ? "معدل جزئي — لم يتم إدخال جميع التقييمات"
        : "المعدل النهائي";
    }

    const rattSlot = dom.tbody.querySelector(`.js-ratt-slot[data-key="${CSS.escape(key)}"]`);
    if (rattSlot) {
      rattSlot.innerHTML = r.rattrapage
        ? `<br><span class="ratt-flag">استدراك</span>`
        : (r.finalIsPartial ? `<br><small style="color:#627d98;">جزئي</small>` : "");
    }

    const all = EvalEngine.evaluateAll();
    RenderLayer.renderKPIs(all.records, all.stats);
  }

function bindEvents() {
  dom.syncStorageBtn.addEventListener("click", syncFromBrowser);
  dom.importJsonBtn.addEventListener("click", () => dom.jsonFileInput.click());
  dom.jsonFileInput.addEventListener("change", (e) => {
    if (e.target.files[0]) ExportLayer.importJSONFile(e.target.files[0]);
    e.target.value = "";
  });

  dom.exportFullCsvBtn.addEventListener("click", () => ExportLayer.exportCSV("full"));
  dom.exportDwCsvBtn.addEventListener("click", () => ExportLayer.exportCSV("dw"));
  dom.exportPwCsvBtn.addEventListener("click", () => ExportLayer.exportCSV("pw"));
  dom.exportFullJsonBtn.addEventListener("click", () => ExportLayer.exportFullJSON());

  const refreshPrintView = () => {
    if (!state.students.length) return;
    const { stats, records } = EvalEngine.evaluateAll();
    RenderLayer.renderPrintView(EvalEngine.filterAndSort(records), stats);
  };

  dom.printBtn.addEventListener("click", () => {
    refreshPrintView();
    window.print();
  });

  window.addEventListener("beforeprint", refreshPrintView);

  [dom.university, dom.academicYear, dom.threshold, dom.ruleMode, dom.presenceDenom, dom.warningOffset].forEach((el) => {
    el.addEventListener("change", () => {
      StorageLayer.saveRules();
      RenderLayer.renderTableOnly();
    });
  });

  // Regime & Weights
  dom.regime.addEventListener("change", () => {
    const val = dom.regime.value;
    state.examConfig.regime = val;
    if (REGIME_PRESETS[val]) {
      state.examConfig.wExam = REGIME_PRESETS[val].exam;
      state.examConfig.wDw = REGIME_PRESETS[val].dw;
      state.examConfig.wPw = REGIME_PRESETS[val].pw;
    }
    StorageLayer.saveExam();
    RenderLayer.renderAll();
  });

  [dom.wExam, dom.wDw, dom.wPw].forEach((el) => {
    el.addEventListener("change", () => {
      state.examConfig.regime = "custom";
      state.examConfig.wExam = Math.max(0, parseInt(dom.wExam.value, 10) || 0);
      state.examConfig.wDw = Math.max(0, parseInt(dom.wDw.value, 10) || 0);
      state.examConfig.wPw = Math.max(0, parseInt(dom.wPw.value, 10) || 0);
      StorageLayer.saveExam();
      RenderLayer.renderAll();
    });
  });

  // DW Builder Config
  dom.dwPresenceWeight.addEventListener("change", () => {
    state.dwConfig.presenceWeight = Math.max(0, parseInt(dom.dwPresenceWeight.value, 10) || 0);
    StorageLayer.saveDW();
    RenderLayer.renderTableOnly();
  });

  dom.dwExtraCount.addEventListener("change", () => {
    state.dwConfig.extraCount = parseInt(dom.dwExtraCount.value, 10) || 2;
    StorageLayer.saveDW();
    RenderLayer.renderAll();
  });

  dom.dwExtraConfigRow.addEventListener("change", (e) => {
    const idx = parseInt(e.target.dataset.idx, 10);
    if (Number.isNaN(idx)) return;
    if (e.target.classList.contains("js-dw-cfg-label")) state.dwConfig.extras[idx].label = e.target.value;
    if (e.target.classList.contains("js-dw-cfg-max")) state.dwConfig.extras[idx].max = Math.max(1, parseFloat(e.target.value) || 20);
    if (e.target.classList.contains("js-dw-cfg-weight")) state.dwConfig.extras[idx].weight = Math.max(0, parseFloat(e.target.value) || 0);
    StorageLayer.saveDW();
    RenderLayer.renderAll();
  });

  // PW Builder Config
  dom.pwMode.addEventListener("change", () => {
    state.pwConfig.mode = dom.pwMode.value === "sub" ? "sub" : "direct";
    StorageLayer.savePW();
    RenderLayer.renderAll();
  });

  dom.pwSubCount.addEventListener("change", () => {
    state.pwConfig.subCount = parseInt(dom.pwSubCount.value, 10) || 3;
    StorageLayer.savePW();
    RenderLayer.renderAll();
  });

  dom.pwSubConfigRow.addEventListener("change", (e) => {
    const idx = parseInt(e.target.dataset.idx, 10);
    if (Number.isNaN(idx)) return;
    if (e.target.classList.contains("js-pw-cfg-label")) state.pwConfig.subs[idx].label = e.target.value;
    if (e.target.classList.contains("js-pw-cfg-max")) state.pwConfig.subs[idx].max = Math.max(1, parseFloat(e.target.value) || 20);
    if (e.target.classList.contains("js-pw-cfg-weight")) state.pwConfig.subs[idx].weight = Math.max(0, parseFloat(e.target.value) || 1);
    StorageLayer.savePW();
    RenderLayer.renderAll();
  });

  // Search / Filter / Sort
  dom.search.addEventListener("input", () => RenderLayer.renderTableOnly());
  dom.statusFilter.addEventListener("change", () => RenderLayer.renderTableOnly());
  dom.sortSelect.addEventListener("change", () => {
    state.sortBy = dom.sortSelect.value;
    RenderLayer.renderTableOnly();
  });

  // Table Input Delegation (live persistence without losing focus)
  dom.tbody.addEventListener("input", (e) => {
    const key = e.target.dataset.key;
    if (!key) return;

    if (e.target.classList.contains("js-dw-score")) {
      const idx = parseInt(e.target.dataset.idx, 10);
      if (!state.dwScores[key]) state.dwScores[key] = [];
      state.dwScores[key][idx] = e.target.value;
      StorageLayer.saveDW();
      refreshRowComputedBadges(key);
    } else if (e.target.classList.contains("js-pw-direct")) {
      if (!state.pwScores[key]) state.pwScores[key] = { direct: "", subs: [] };
      state.pwScores[key].direct = e.target.value;
      StorageLayer.savePW();
      refreshRowComputedBadges(key);
    } else if (e.target.classList.contains("js-pw-sub")) {
      const idx = parseInt(e.target.dataset.idx, 10);
      if (!state.pwScores[key]) state.pwScores[key] = { direct: "", subs: [] };
      if (!Array.isArray(state.pwScores[key].subs)) state.pwScores[key].subs = [];
      state.pwScores[key].subs[idx] = e.target.value;
      StorageLayer.savePW();
      refreshRowComputedBadges(key);
    } else if (e.target.classList.contains("js-exam-score")) {
      state.examScores[key] = e.target.value;
      StorageLayer.saveExam();
      refreshRowComputedBadges(key);
    } else if (e.target.classList.contains("js-note-input")) {
      if (!state.overrides[key]) state.overrides[key] = { overridden: false, note: "" };
      state.overrides[key].note = e.target.value;
      StorageLayer.saveOverrides();
    }
  });

  dom.tbody.addEventListener("change", (e) => {
    const cb = e.target.closest(".js-override-cb");
    if (!cb) return;
    const key = cb.dataset.key;
    if (!state.overrides[key]) state.overrides[key] = { overridden: false, note: "" };
    state.overrides[key].overridden = cb.checked;
    StorageLayer.saveOverrides();
    RenderLayer.renderTableOnly();
  });
}

  // =========================================================================
  // 10. INIT
  // =========================================================================
  document.addEventListener("DOMContentLoaded", () => {
    StorageLayer.loadRules();
    bindEvents();
    syncFromBrowser();
  });
})();