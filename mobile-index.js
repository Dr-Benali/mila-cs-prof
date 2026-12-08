/* ============================================================
   MILA CS PROF · mobile-index.js
   Mobile App Home Screen for index.html (Professors Portal).
   Author: Cherif Benali (شريف بن علي)

   Pattern:
     • Sticky App bar (☰ / Mila CS Prof / 🔔)
     • Scroll: greeting + academic year chip → instant tool search →
       section header → 2×2 tile grid → 3 quick chips → creator footer
     • ☰ opens a BOTTOM SHEET (menu) — close via handle swipe, backdrop tap, Esc
     • 🔔 opens a BOTTOM SHEET (updates/activity) — same close affordances
     • IIFE with matchMedia guard — zero overhead on desktop.
   ============================================================ */
(function () {
  "use strict";

  var MQ = window.matchMedia(
    "(max-width: 768px) and (hover: none) and (pointer: coarse)"
  );
  if (!MQ.matches) return;

  /* ---------- ICONS ---------- */
  var ICONS = {
    menu:  '<path d="M4 6h16M4 12h16M4 18h16"/>',
    bell:  '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9"/><path d="M13.7 21a2 2 0 0 1-3.4 0"/>',
    search:'<circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/>',
    mail:  '<path d="M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z"/><path d="m22 6-10 7L2 6"/>',
    check: '<path d="M9 11l3 3L22 4"/><path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"/>',
    chevL: '<path d="M15 6l-6 6 6 6"/>',
    arrowUpRight: '<path d="M7 17 17 7M9 7h8v8"/>'
  };

  function svg(name) {
    var body = ICONS[name] || "";
    return '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
           'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" ' +
           'aria-hidden="true" focusable="false">' + body + "</svg>";
  }

  function el(tag, cls, html) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (html != null) n.innerHTML = html;
    return n;
  }

  /* ---------- SNAPSHOT DESKTOP DOM ---------- */
  function readSidebarLinks() {
    var sideNav = document.querySelector(".side-nav");
    var out = [];
    if (!sideNav) return out;
    sideNav.querySelectorAll(".group").forEach(function (g) {
      var titleEl = g.querySelector(".group-title");
      var groupTitle = titleEl ? titleEl.textContent.trim() : "";
      g.querySelectorAll("a").forEach(function (a) {
        out.push({
          group: groupTitle,
          href: a.getAttribute("href") || "#",
          label: (a.textContent || "").trim(),
          active: a.classList.contains("active"),
          svg: (a.querySelector("svg") || {}).outerHTML || "",
          external: /^https?:\/\//i.test(a.getAttribute("href") || "")
        });
      });
    });
    return out;
  }

  function readActivityItems() {
    var out = [];
    document.querySelectorAll(".panel .act-item").forEach(function (it) {
      var l1 = it.querySelector(".txt .line1");
      var l2 = it.querySelector(".txt .line2");
      out.push({
        l1: l1 ? l1.textContent.trim() : "",
        l2: l2 ? l2.textContent.trim() : ""
      });
    });
    return out;
  }

  function readStats() {
    var out = [];
    document.querySelectorAll(".stats .stat-card").forEach(function (c) {
      var label = c.querySelector(".meta .label");
      var value = c.querySelector(".meta .value");
      out.push({
        id: value ? value.id : "",
        label: label ? label.textContent.trim() : "",
        value: value ? value.innerHTML : ""
      });
    });
    return out;
  }

  function readSystemInfo() {
    var out = [];
    document.querySelectorAll(".panel .info-row").forEach(function (r) {
      var k = r.querySelector(".k");
      var v = r.querySelector(".v");
      if (!k || !v) return;
      out.push({
        k: k.textContent.trim(),
        vHtml: v.innerHTML,
        pill: v.classList.contains("pill")
      });
    });
    return out;
  }

  function readUser() {
    var user = document.querySelector(".side-user");
    if (!user) return { avatar: "ش", name: "شريف بن علي", role: "مطور ومؤسس المنصة" };
    var avatar = user.querySelector(".avatar");
    var name = user.querySelector(".info .name");
    var role = user.querySelector(".info .role");
    return {
      avatar: avatar ? avatar.textContent.trim() : "ش",
      name: name ? name.textContent.trim() : "شريف بن علي",
      role: role ? role.textContent.trim() : "مطور ومؤسس المنصة"
    };
  }

  var links    = readSidebarLinks();
  var activity = readActivityItems();
  var stats    = readStats();
  var sysInfo  = readSystemInfo();
  var user     = readUser();
  var serviceCount = document.querySelectorAll(".content .grid .svc").length;

  /* Re-tag desktop .svc cards as mobile 2x2 tiles */
  document.querySelectorAll(".content .grid .svc").forEach(function (c) {
    c.classList.add("m-tile");
    if (c.getAttribute("href") && /^https?:\/\//i.test(c.getAttribute("href"))) {
      c.classList.add("external");
    }
  });

  document.body.classList.add("mobile-dash");

  /* ---------- STICKY APP BAR ---------- */
  var bar = el("div", "m-bar");
  var btnMenu = el("button", "m-bar-btn");
  btnMenu.type = "button";
  btnMenu.setAttribute("aria-label", "القائمة");
  btnMenu.innerHTML = svg("menu");

  var barTitle = el("div", "m-bar-title", "Mila CS Prof · بوابة الأساتذة");

  var btnBell = el("button", "m-bar-btn");
  btnBell.type = "button";
  btnBell.setAttribute("aria-label", "التحديثات");
  btnBell.innerHTML = svg("bell") + '<span class="m-dot" aria-hidden="true"></span>';

  bar.appendChild(btnMenu);
  bar.appendChild(barTitle);
  bar.appendChild(btnBell);

  /* ---------- SCROLL AREA ---------- */
  var scroll = el("div", "m-scroll");

  /* Greeting Row */
  var greet = el("div", "m-greet");
  var greetTxt = el("div", "txt");
  greetTxt.appendChild(el("div", "hello", "أهلاً بك، أستاذ"));
  greetTxt.appendChild(el("div", "role", "قسم الإعلام الآلي · المركز الجامعي ميلة"));
  greet.appendChild(greetTxt);
  greet.appendChild(el("span", "year-chip", "2026 – 2027"));
  scroll.appendChild(greet);

  /* Mobile Search Input */
  var searchWrap = el("div", "m-search-wrap");
  var searchInput = el("input", "m-search-input");
  searchInput.type = "search";
  searchInput.placeholder = "ابحث عن أداة (حضور، نقاط، مقصين، امتحانات...)";
  searchInput.setAttribute("aria-label", "بحث في الأدوات");
  var searchIco = el("span", "m-search-ico", svg("search"));
  searchWrap.appendChild(searchInput);
  searchWrap.appendChild(searchIco);
  scroll.appendChild(searchWrap);

  /* Section Header */
  var secHead = el("div", "m-sec-head");
  var h2 = el("h2");
  var countSpan = el("span", "m-count", String(serviceCount));
  h2.textContent = "الأدوات المتاحة ";
  h2.appendChild(countSpan);
  secHead.appendChild(h2);
  scroll.appendChild(secHead);

  /* Move existing .grid into mobile scroll area */
  var existingGrid = document.querySelector(".content .block .grid");
  if (existingGrid) {
    var block = existingGrid.closest(".block");
    if (block && block.parentNode) block.parentNode.removeChild(block);
    scroll.appendChild(existingGrid);
  }

  /* Filter mobile tiles on input */
  searchInput.addEventListener("input", function () {
    var q = searchInput.value.trim().toLowerCase();
    var vis = 0;
    if (!existingGrid) return;
    existingGrid.querySelectorAll(".svc").forEach(function (card) {
      var kw = (card.getAttribute("data-keywords") || "") + " " + card.textContent;
      if (!q || kw.toLowerCase().indexOf(q) !== -1) {
        card.style.display = "";
        vis++;
      } else {
        card.style.display = "none";
      }
    });
    countSpan.textContent = String(vis);
  });

  /* 3 Quick Action Chips */
  var quick = el("div", "m-quick");
  quick.innerHTML =
    '<a href="attendance_progres_v2_5_2.html">' + svg("check") + '<span>الحضور</span></a>' +
    '<button type="button" id="mQuickUpdatesBtn">' + svg("bell") + '<span>التحديثات</span></button>' +
    '<a href="mailto:c.benali@centre-univ-mila.dz">' + svg("mail") + '<span>المطور</span></a>';
  scroll.appendChild(quick);

  /* Footer with Creator Attribution (Cherif Benali) */
  var foot = el("div", "m-foot");
  foot.innerHTML =
    "© 2026 <strong>Mila CS Prof · بوابة أساتذة قسم الإعلام الآلي — ميلة</strong><br>" +
    'تصميم وتطوير: <a href="mailto:c.benali@centre-univ-mila.dz">شريف بن علي (Cherif Benali)</a>';
  scroll.appendChild(foot);

  /* ==========================================================
     MENU BOTTOM SHEET (☰)
     ========================================================== */
  var menuBackdrop = el("div", "m-sheet-backdrop");
  var menuSheet = el("section", "m-sheet");
  menuSheet.setAttribute("aria-hidden", "true");
  menuSheet.setAttribute("role", "dialog");
  menuSheet.setAttribute("aria-label", "القائمة الرئيسية");

  menuSheet.appendChild(el("div", "m-sheet-handle", ""));
  var menuHead = el("div", "m-sheet-head");
  menuHead.appendChild(el("div", "m-sheet-title", "القائمة الرئيسية"));
  menuSheet.appendChild(menuHead);

  var menuBody = el("div", "m-sheet-body");

  var menuNav = el("nav", "m-drawer-nav");
  var lastGroup = null;
  links.forEach(function (l) {
    if (l.group && l.group !== lastGroup) {
      menuNav.appendChild(el("div", "m-drawer-group", l.group));
      lastGroup = l.group;
    }
    var a = el("a", l.active ? "active" : "");
    a.href = l.href;
    if (l.external) { a.target = "_blank"; a.rel = "noopener noreferrer"; }
    a.innerHTML =
      (l.svg || svg("chevL")) +
      "<span>" + l.label + "</span>" +
      (l.external
        ? '<span style="margin-inline-start:auto;opacity:.6">' + svg("arrowUpRight") + "</span>"
        : "");
    menuNav.appendChild(a);
  });
  menuBody.appendChild(menuNav);

  /* Live department stats inside menu sheet */
  if (stats.length) {
    var statsBlock = el("div", "m-drawer-stats");
    statsBlock.appendChild(el("div", "m-drawer-stats-title", "إحصائيات القسم (faculty.json)"));
    stats.forEach(function (s) {
      var row = el("div", "row");
      row.appendChild(el("span", "k", s.label));
      var v = el("span", "v");
      v.innerHTML = s.value;
      row.appendChild(v);
      statsBlock.appendChild(row);
    });
    menuBody.appendChild(statsBlock);
  }

  /* System info block inside menu sheet */
  if (sysInfo.length) {
    var infoBlock = el("div", "m-drawer-info");
    infoBlock.appendChild(el("div", "m-drawer-info-title", "معلومات المنصة"));
    sysInfo.forEach(function (r) {
      var row = el("div", "row");
      row.appendChild(el("span", "k", r.k));
      var v = el("span", "v" + (r.pill ? " pill" : ""));
      v.innerHTML = r.vHtml;
      row.appendChild(v);
      infoBlock.appendChild(row);
    });
    menuBody.appendChild(infoBlock);
  }

  /* Creator attribution card inside menu sheet */
  var userBlock = el("div", "m-drawer-user");
  userBlock.appendChild(el("div", "avatar", user.avatar || "ش"));
  var uInfo = el("div");
  uInfo.appendChild(el("div", "name", user.name || "شريف بن علي"));
  uInfo.appendChild(el("div", "role", user.role || "مطور ومؤسس المنصة · قسم الإعلام الآلي"));
  userBlock.appendChild(uInfo);
  menuBody.appendChild(userBlock);

  menuSheet.appendChild(menuBody);

  /* ==========================================================
     UPDATES / ACTIVITY BOTTOM SHEET (🔔)
     ========================================================== */
  var actBackdrop = el("div", "m-sheet-backdrop");
  var actSheet = el("section", "m-sheet");
  actSheet.setAttribute("aria-hidden", "true");
  actSheet.setAttribute("role", "dialog");
  actSheet.setAttribute("aria-label", "آخر التحديثات");

  actSheet.appendChild(el("div", "m-sheet-handle", ""));
  var actHead = el("div", "m-sheet-head");
  actHead.appendChild(el("div", "m-sheet-title", "آخر التحديثات والإضافات"));
  actSheet.appendChild(actHead);

  var actBody = el("div", "m-sheet-body");
  if (activity.length) {
    activity.forEach(function (a) {
      var row = el("div", "m-act");
      row.appendChild(el("span", "bullet"));
      var txt = el("div", "txt");
      txt.appendChild(el("div", "l1", a.l1));
      txt.appendChild(el("div", "l2", a.l2));
      row.appendChild(txt);
      actBody.appendChild(row);
    });
  } else {
    actBody.appendChild(el("div", "m-act",
      '<div class="txt"><div class="l1">لا توجد تحديثات جديدة</div></div>'));
  }
  actSheet.appendChild(actBody);

  /* ---------- MOUNT ---------- */
  var contentEl = document.querySelector(".content");
  if (!contentEl) {
    document.body.classList.remove("mobile-dash");
    return;
  }

  contentEl.insertBefore(bar, contentEl.firstChild);
  contentEl.appendChild(scroll);

  document.body.appendChild(menuBackdrop);
  document.body.appendChild(menuSheet);
  document.body.appendChild(actBackdrop);
  document.body.appendChild(actSheet);

  /* ---------- OPEN / CLOSE ---------- */
  var lastFocus = null;

  function openSheet(backdrop, sheet) {
    lastFocus = document.activeElement;
    backdrop.classList.add("on");
    sheet.classList.add("on");
    sheet.setAttribute("aria-hidden", "false");
    document.body.classList.add("m-sheet-open");
  }

  function closeSheet(backdrop, sheet) {
    backdrop.classList.remove("on");
    sheet.classList.remove("on");
    sheet.setAttribute("aria-hidden", "true");
    if (!menuSheet.classList.contains("on") && !actSheet.classList.contains("on")) {
      document.body.classList.remove("m-sheet-open");
    }
    if (lastFocus && lastFocus.focus) lastFocus.focus();
    lastFocus = null;
  }

  btnMenu.addEventListener("click", function () { openSheet(menuBackdrop, menuSheet); });
  btnBell.addEventListener("click", function () { openSheet(actBackdrop, actSheet); });
  var quickUpdatesBtn = document.getElementById("mQuickUpdatesBtn");
  if (quickUpdatesBtn) {
    quickUpdatesBtn.addEventListener("click", function () { openSheet(actBackdrop, actSheet); });
  }
  menuBackdrop.addEventListener("click", function () { closeSheet(menuBackdrop, menuSheet); });
  actBackdrop.addEventListener("click", function () { closeSheet(actBackdrop, actSheet); });

  /* Swipe-down on handle to close */
  function enableSheetSwipe(backdrop, sheet) {
    var startY = null;
    var handle = sheet.querySelector(".m-sheet-handle");
    if (!handle) return;
    handle.addEventListener("touchstart", function (e) {
      startY = e.touches[0].clientY;
    }, { passive: true });
    handle.addEventListener("touchmove", function (e) {
      if (startY == null) return;
      var dy = e.touches[0].clientY - startY;
      if (dy > 0) sheet.style.transform = "translateY(" + dy + "px)";
    }, { passive: true });
    handle.addEventListener("touchend", function () {
      var cur = sheet.style.transform || "";
      var m = /translateY\((\d+)/.exec(cur);
      var px = m ? parseInt(m[1], 10) : 0;
      sheet.style.transform = "";
      if (px > 80) closeSheet(backdrop, sheet);
      startY = null;
    });
  }
  enableSheetSwipe(menuBackdrop, menuSheet);
  enableSheetSwipe(actBackdrop, actSheet);

  document.addEventListener("keydown", function (e) {
    if (e.key !== "Escape") return;
    if (menuSheet.classList.contains("on")) closeSheet(menuBackdrop, menuSheet);
    else if (actSheet.classList.contains("on")) closeSheet(actBackdrop, actSheet);
  });

  function onMqChange(e) {
    if (e.matches) return;
    closeSheet(menuBackdrop, menuSheet);
    closeSheet(actBackdrop, actSheet);
    document.body.classList.remove("mobile-dash");
    window.location.reload();
  }
  if (MQ.addEventListener) MQ.addEventListener("change", onMqChange);
  else if (MQ.addListener) MQ.addListener(onMqChange);
})();
