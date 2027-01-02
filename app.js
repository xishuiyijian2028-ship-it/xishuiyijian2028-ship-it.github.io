/* Global Biodiesel Panorama Monitor — Frontend Application */
(function () {
  "use strict";

  const PALETTE = [
    "#163a5f", "#d93025", "#2563eb", "#0d9488", "#d97706",
    "#7c3aed", "#db2777", "#15803d", "#0284c7", "#ea580c"
  ];

  const REGION_META = {
    EU: { name: "欧洲", badge: "badge-eu" },
    US: { name: "美国", badge: "badge-us" },
    LATAM: { name: "巴西/阿根廷", badge: "badge-latam" },
    CN: { name: "中国", badge: "badge-cn" },
    SEA: { name: "东南亚", badge: "badge-sea" },
    GLOBAL: { name: "跨区", badge: "badge-global" },
  };

  const state = {
    range: "1y",
    activeTab: "refined",
    overview: null,
    arbs: null,
    swaps: null,
    charts: {},
    loadedTabs: {},
    // Tab 1 (Daily Price Action & Briefing) controls
    dailyIndex: null,
    dailyDate: null,
    dailyData: null,
    dailyMoverBucket: "all",
    dailyMatrixTab: "margins",
    dailyEventFilter: "all",
    dailyRegionFilter: "ALL",
    dailyArchiveMode: "recent",
    dailyArchiveQuery: "",
    // Tab 2 (Global) controls
    globalSnapCat: "biodiesel",
    globalLineCodes: ["eu_rme_fob", "eu_ucome_fob", "us_b100_hou", "br_b100_paulinia", "ar_sme_fob", "cn_ucome_fob", "sea_ucome_fob"],
    arbGroup: "eu_asia",
    // Tab 2 controls
    euPriceMode: "outright",
    euMarginMode: "margins",
    euSwapMode: "fame",
    // Tab 3 controls
    usFuelMode: "r100",
    usFeedMode: "feed",
    usBrTallowMode: "daily",
    usEuRdMode: "daily",
    usTradeflowCache: null,
    // Tab 4 controls
    latamFeedMode: "basis",
    // Tab 5 controls
    cnFeedMode: "usd",
    // Tab 7 controls
    marginCompMode: "hefa",
    // Tab 8 controls
    qPage: 1,
    qPageSize: 60,
    qTotal: 0,
  };

  // ==================== UTILITIES ====================
  const $ = (sel) => document.querySelector(sel);
  const $$ = (sel) => Array.from(document.querySelectorAll(sel));

  function showToast(msg, ms = 2600) {
    const el = $("#toast");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove("show"), ms);
  }

  function fmtNum(v, dec = 2) {
    if (v === null || v === undefined || isNaN(v)) return "--";
    return Number(v).toLocaleString("en-US", {
      minimumFractionDigits: dec,
      maximumFractionDigits: dec,
    });
  }

  function fmtSigned(v, dec = 2) {
    if (v === null || v === undefined || isNaN(v)) return "--";
    const s = (v > 0 ? "+" : "") + fmtNum(v, dec);
    return s;
  }

  function chgClass(v) {
    if (v === null || v === undefined || v === 0) return "flat";
    return v > 0 ? "pos" : "neg";
  }

  function pctBarHtml(pct) {
    if (pct === null || pct === undefined) return "--";
    let col = "#64748b";
    if (pct >= 80) col = "#d93025";
    else if (pct >= 60) col = "#ea580c";
    else if (pct <= 20) col = "#15803d";
    else if (pct <= 40) col = "#0d9488";
    return `<span class="pct-bar-wrap"><span class="pct-track"><span class="pct-fill" style="width:${pct}%;background:${col};"></span></span><span class="num">${pct}%</span></span>`;
  }

  function regionBadge(reg) {
    const m = REGION_META[reg] || { name: reg, badge: "badge-neutral" };
    return `<span class="badge ${m.badge}">${m.name}</span>`;
  }

  function getChart(id) {
    const dom = document.getElementById(id);
    if (!dom) return null;
    if (!state.charts[id]) {
      const lib = window.echarts || window.MiniCharts;
      state.charts[id] = lib.init(dom);
    }
    return state.charts[id];
  }

  function resizeVisibleCharts() {
    Object.values(state.charts).forEach((c) => {
      try { c.resize(); } catch (e) {}
    });
  }

  async function apiGet(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`API ${res.status}`);
    return res.json();
  }

  async function fetchSeries(codes, unitMode = "native", rangeOverride = null) {
    const rng = rangeOverride || state.range;
    const qs = `codes=${encodeURIComponent(codes.join(","))}&range=${rng}&unit_mode=${unitMode}`;
    return apiGet(`/api/series?${qs}`);
  }

  function lineChartOpt(dates, seriesList, opts = {}) {
    const yName = opts.yName || "";
    const y2Name = opts.y2Name || "";
    const hasY2 = seriesList.some((s) => s.yAxisIndex === 1);
    const totalLegendChars = seriesList.reduce((acc, s) => acc + (s.name || "").length + 4, 0);
    const estRows = Math.max(1, Math.min(3, Math.ceil(totalLegendChars / 44)));
    const useScrollLegend = seriesList.length > 5;
    const topPad = useScrollLegend ? 54 : 42 + estRows * 22;
    const yAxis = [
      {
        type: "value",
        name: yName,
        nameGap: 10,
        scale: opts.scale !== false,
        nameTextStyle: { color: "#64748b", fontSize: 11, align: "left" },
        axisLabel: { color: "#64748b", fontSize: 11 },
        splitLine: { lineStyle: { color: "#f1f5f9" } },
      },
    ];
    if (hasY2) {
      yAxis.push({
        type: "value",
        name: y2Name,
        nameGap: 10,
        scale: true,
        nameTextStyle: { color: "#64748b", fontSize: 11, align: "right" },
        axisLabel: { color: "#64748b", fontSize: 11 },
        splitLine: { show: false },
      });
    }
    return {
      color: PALETTE,
      animationDuration: 300,
      tooltip: {
        trigger: "axis",
        confine: true,
        axisPointer: {
          type: "cross",
          lineStyle: { color: "#64748b", width: 1, type: "dashed" },
          crossStyle: { color: "#94a3b8" },
          label: { backgroundColor: "#163a5f", fontSize: 11 },
        },
        backgroundColor: "rgba(15, 23, 42, 0.94)",
        borderColor: "#334155",
        borderWidth: 1,
        padding: [8, 11],
        textStyle: { color: "#f8fafc", fontSize: 12 },
        formatter: (params) => {
          if (!Array.isArray(params) || !params.length) return "";
          const dt = params[0].axisValue || "";
          const rows = params
            .filter((p) => p.value !== null && p.value !== undefined && p.value !== "-")
            .map((p) => {
              const v = Array.isArray(p.value) ? p.value[1] : p.value;
              const u = p.seriesIndex < seriesList.length && seriesList[p.seriesIndex].unit ? " " + seriesList[p.seriesIndex].unit : (yName && !hasY2 ? " " + yName : "");
              return `<div style="display:flex;align-items:center;justify-content:space-between;gap:14px;margin-top:2px;">
                <span>${p.marker}${p.seriesName}</span>
                <b style="font-variant-numeric:tabular-nums;">${fmtNum(v, 2)}${u}</b>
              </div>`;
            });
          return `<div style="font-weight:700;margin-bottom:4px;border-bottom:1px solid rgba(255,255,255,0.16);padding-bottom:3px;">${dt}</div>${rows.join("") || '<span style="color:#94a3b8;">当日无数据</span>'}`;
        },
      },
      legend: {
        type: useScrollLegend ? "scroll" : "plain",
        selectedMode: true,
        top: 2,
        left: 6,
        right: 6,
        itemWidth: 13,
        itemHeight: 9,
        itemGap: 10,
        textStyle: { fontSize: 11.5, color: "#334155" },
      },
      grid: { left: 58, right: hasY2 ? 66 : 36, top: topPad, bottom: opts.zoom ? 56 : 32 },
      xAxis: {
        type: "category",
        data: dates,
        axisLabel: { color: "#64748b", fontSize: 11, hideOverlap: true, margin: 10 },
        axisLine: { lineStyle: { color: "#cbd5e1" } },
      },
      yAxis,
      dataZoom: opts.zoom
        ? [
            { type: "inside", start: 0, end: 100 },
            { type: "slider", height: 18, bottom: 6 },
          ]
        : [{ type: "inside", start: 0, end: 100 }],
      series: seriesList.map((s) => ({
        name: s.name,
        type: s.type || "line",
        yAxisIndex: s.yAxisIndex || 0,
        data: s.data,
        smooth: false,
        showSymbol: false,
        symbolSize: 6,
        emphasis: { focus: "series" },
        connectNulls: true,
        lineStyle: s.lineStyle || { width: 2 },
        areaStyle: s.areaStyle || undefined,
        itemStyle: s.color ? { color: s.color } : undefined,
        markLine: s.markZero
          ? {
              silent: true,
              symbol: "none",
              label: { show: false },
              lineStyle: { color: "#94a3b8", type: "dashed", width: 1.2 },
              data: [{ yAxis: 0 }],
            }
          : undefined,
      })),
    };
  }

  // ==================== HEADER & KPI STRIP ====================
  function renderTopKpis() {
    const { kpis } = state.overview;

    const setKpi = (valId, dateId, chgId, code, dec = 1) => {
      const k = kpis[code];
      if (!k) return;
      $(valId).textContent = fmtNum(k.latest, dec);
      $(dateId).textContent = k.latest_date;
      $(chgId).innerHTML = `<span class="${chgClass(k.chg)}">${fmtSigned(k.chg, dec)}</span> · ${k.pct}%分位`;
    };

    setKpi("#kpiEuVal", "#kpiEuDate", "#kpiEuChg", "eu_rme_fob", 1);
    $("#kpiEuSub").textContent = `UCOME ${fmtNum(kpis.eu_ucome_fob?.latest, 0)} | HVO ${fmtNum(kpis.eu_hvo2_fob?.latest, 0)}`;

    setKpi("#kpiUsVal", "#kpiUsDate", "#kpiUsChg", "us_rd_margin_avg", 1);
    $("#kpiUsSub").textContent = `D4 RIN ${fmtNum(kpis.us_rin_d4?.latest, 1)}¢ | BOHO ${fmtNum(kpis.us_boho_spread?.latest, 0)}¢`;

    setKpi("#kpiBrVal", "#kpiBrDate", "#kpiBrChg", "br_b100_paulinia", 1);
    $("#kpiBrSub").textContent = `阿SME $${fmtNum(kpis.ar_sme_fob?.latest, 0)} | 巴豆油 $${fmtNum(kpis.br_sbo_paranagua?.latest, 0)}`;

    setKpi("#kpiCnVal", "#kpiCnDate", "#kpiCnChg", "cn_ucome_fob", 0);
    $("#kpiCnSub").textContent = `HVO $${fmtNum(kpis.cn_hvo2_fob?.latest, 0)} | UCO $${fmtNum(kpis.cn_uco_fob?.latest, 0)}`;

    setKpi("#kpiSeaVal", "#kpiSeaDate", "#kpiSeaChg", "sea_hvo2_fob", 0);
    $("#kpiSeaSub").textContent = `POGO ${fmtSigned(kpis.sea_pogo?.latest, 1)} | POME $${fmtNum(kpis.sea_pome_my_fob?.latest, 0)}`;
  }

  function renderMiniStats(containerId, items) {
    const kpis = state.overview.kpis;
    const html = items
      .map((it) => {
        const k = kpis[it.code];
        if (!k) return "";
        const dec = it.dec !== undefined ? it.dec : 1;
        return `
          <div class="mini-stat" data-modal-code="${it.code}" title="点击查看 ${k.name_zh} 完整历史走势">
            <div class="mini-stat-label"><span>${it.label}</span><span>${k.unit}</span></div>
            <div class="mini-stat-val num">${fmtNum(k.latest, dec)}</div>
            <div class="mini-stat-sub"><span class="${chgClass(k.chg)}">${fmtSigned(k.chg, dec)}</span> · 分位 ${k.pct}%</div>
          </div>`;
      })
      .join("");
    const el = document.getElementById(containerId);
    el.innerHTML = html;
    el.querySelectorAll(".mini-stat").forEach((card) => {
      card.addEventListener("click", () => openTrendModal([card.dataset.modalCode]));
    });
  }

  // ==================== HISTORICAL MODAL ====================
  let modalState = { codes: null, range: null };

  function syncModalRangeButtons(rng) {
    const bar = $("#modalRangeBar");
    if (!bar) return;
    bar.querySelectorAll(".modal-range-btn").forEach((b) => {
      b.classList.toggle("active", b.dataset.mrange === rng);
    });
  }

  async function openTrendModal(codes, rangeOverride = null) {
    const modal = $("#trendModal");
    modal.classList.add("open");
    const rng = rangeOverride || state.range || "1y";
    modalState = { codes: Array.isArray(codes) ? codes.slice() : [codes], range: rng };
    const bar = $("#modalRangeBar");
    if (bar) {
      bar.style.display = "inline-flex";
      syncModalRangeButtons(rng);
    }
    const primary = state.overview.kpis[codes[0]];
    $("#modalTitle").textContent = primary ? `${primary.name_zh} (${primary.unit})` : "历史走势";
    $("#modalSub").textContent = primary ? `${primary.name_en} · ${primary.source_report}` : "";
    if (primary && primary.formula) {
      $("#modalFormula").style.display = "block";
      $("#modalFormula").textContent = `口径/公式：${primary.formula}`;
    } else {
      $("#modalFormula").style.display = "none";
    }

    const data = await fetchSeries(codes, "native", rng);
    const s0 = data.series[codes[0]];
    if (s0 && s0.stats) {
      const st = s0.stats;
      $("#modalStats").innerHTML = `
        <div class="mini-stat"><div class="mini-stat-label">最新值 (${s0.latest_date || ""})</div><div class="mini-stat-val num">${fmtNum(s0.latest, 2)}</div></div>
        <div class="mini-stat"><div class="mini-stat-label">日变动</div><div class="mini-stat-val num ${chgClass(s0.chg)}">${fmtSigned(s0.chg, 2)}</div></div>
        <div class="mini-stat"><div class="mini-stat-label">区间均值</div><div class="mini-stat-val num">${fmtNum(st.mean, 2)}</div></div>
        <div class="mini-stat"><div class="mini-stat-label">中位数 (50%)</div><div class="mini-stat-val num">${fmtNum(st.p50, 2)}</div></div>
        <div class="mini-stat"><div class="mini-stat-label">区间最低</div><div class="mini-stat-val num neg">${fmtNum(st.min, 2)}</div></div>
        <div class="mini-stat"><div class="mini-stat-label">区间最高</div><div class="mini-stat-val num pos">${fmtNum(st.max, 2)}</div></div>
      `;
    }

    const sList = codes
      .filter((c) => data.series[c])
      .map((c) => ({
        name: data.series[c].meta.name_zh,
        data: data.series[c].values,
      }));
    const chart = getChart("chartModal");
    chart.setOption(lineChartOpt(data.dates, sList, { yName: primary ? primary.unit : "", zoom: true }), true);
    setTimeout(() => chart.resize(), 60);
  }

  function openCustomKpiModal(cfg) {
    const modal = $("#trendModal");
    if (!modal || !cfg) return;
    modal.classList.add("open");
    modalState = { codes: null, range: null };
    const bar = $("#modalRangeBar");
    if (bar) bar.style.display = "none";
    $("#modalTitle").textContent = cfg.title || "指标走势明细";
    $("#modalSub").textContent = cfg.sub || "";
    const formulaEl = $("#modalFormula");
    if (cfg.formula) {
      formulaEl.style.display = "block";
      formulaEl.textContent = cfg.formula;
    } else {
      formulaEl.style.display = "none";
    }
    const statsEl = $("#modalStats");
    if (Array.isArray(cfg.stats) && cfg.stats.length) {
      statsEl.innerHTML = cfg.stats
        .map((st) => `<div class="mini-stat"><div class="mini-stat-label">${escHtml(st.label || "")}</div><div class="mini-stat-val num ${escHtml(st.cls || "")}">${escHtml(String(st.val ?? "--"))}</div></div>`)
        .join("");
    } else {
      statsEl.innerHTML = "";
    }
    const chart = getChart("chartModal");
    if (chart && cfg.option) {
      chart.clear();
      chart.setOption(cfg.option, true);
      setTimeout(() => chart.resize(), 60);
    }
  }
  window.openTrendModal = openTrendModal;
  window.openCustomKpiModal = openCustomKpiModal;

  // ==================== TAB 1: GLOBAL OVERVIEW & ARBITRAGE ====================
  const GLOBAL_SNAP_GROUPS = {
    biodiesel: [
      { code: "eu_rme_fob", label: "🇪🇺 欧洲 RME (ARA)", color: "#1d4ed8" },
      { code: "eu_ucome_fob", label: "🇪🇺 欧洲 UCOME (ARA)", color: "#2563eb" },
      { code: "eu_sme_fob", label: "🇪🇺 欧洲 SME (ARA)", color: "#3b82f6" },
      { code: "eu_fame0_fob", label: "🇪🇺 欧洲 FAME 0°C", color: "#60a5fa" },
      { code: "us_b100_nyh", label: "🇺🇸 美国 NYH B100", color: "#d93025" },
      { code: "us_b100_hou", label: "🇺🇸 美国 Houston B100", color: "#ef4444" },
      { code: "sea_ucome_fob", label: "🇲🇾 马六甲 UCOME", color: "#0d9488" },
      { code: "br_b100_paulinia", label: "🇧🇷 巴西 Paulinia B100", color: "#15803d" },
      { code: "ar_sme_fob", label: "🇦🇷 阿根廷 SME Upriver", color: "#16a34a" },
      { code: "cn_ucome_fob", label: "🇨🇳 中国 UCOME (FOB)", color: "#d97706" },
      { code: "br_b100_araucaria", label: "🇧🇷 巴西 Araucaria B100", color: "#22c55e" },
    ],
    hvo_rd: [
      { code: "us_r100_ca_uco", label: "🇺🇸 加州 R100 (UCO含积分)", color: "#d93025" },
      { code: "us_r100_ca_sbo", label: "🇺🇸 加州 R100 (豆油含积分)", color: "#ef4444" },
      { code: "br_rd_south_40kt", label: "🇧🇷 巴西南方交付 RD", color: "#15803d" },
      { code: "eu_hvo4_fob", label: "🇪🇺 欧洲 HVO IV (ARA)", color: "#1d4ed8" },
      { code: "eu_hvo2_fob", label: "🇪🇺 欧洲 HVO II (ARA)", color: "#2563eb" },
      { code: "sea_hvo2_fob", label: "🇲🇾 马六甲 HVO II (FOB)", color: "#0d9488" },
      { code: "cn_hvo4_fob", label: "🇨🇳 中国 HVO IV (FOB)", color: "#b45309" },
      { code: "cn_hvo2_fob", label: "🇨🇳 中国 HVO II (FOB)", color: "#d97706" },
      { code: "us_r99_la_hop", label: "🇺🇸 洛杉矶 R99 (不含RIN)", color: "#f87171" },
    ],
    saf: [
      { code: "us_saf100_ca_uco", label: "🇺🇸 加州 SAF100 (UCO含积分)", color: "#d93025" },
      { code: "eu_saf_ara", label: "🇪🇺 欧洲 SAF (FOB ARA)", color: "#1d4ed8" },
      { code: "br_saf_south_40kt", label: "🇧🇷 巴西南方交付 SAF", color: "#15803d" },
      { code: "sea_saf_corsia_fob", label: "🇲🇾 马六甲 CORSIA SAF", color: "#0f766e" },
      { code: "sea_saf_red_fob", label: "🇲🇾 马六甲 RED SAF", color: "#0d9488" },
      { code: "cn_saf_fob", label: "🇨🇳 中国 SAF (FOB)", color: "#d97706" },
      { code: "us_saf_uswc", label: "🇺🇸 美西 SAF (USWC)", color: "#ef4444" },
    ],
    feedstock: [
      { code: "us_dco_usgc", label: "🇺🇸 美湾玉米油 DCO", color: "#dc2626" },
      { code: "eu_rso_usd", label: "🇪🇺 荷兰菜籽油 RSO", color: "#1d4ed8" },
      { code: "eu_uco_hydro_ara", label: "🇪🇺 欧洲加氢 UCO (ARA)", color: "#2563eb" },
      { code: "us_uco_usgc", label: "🇺🇸 美湾 UCO (USGC)", color: "#ef4444" },
      { code: "us_bft_usgc", label: "🇺🇸 美湾牛油 BFT", color: "#f87171" },
      { code: "eu_uco_fob_ara", label: "🇪🇺 欧洲 UCO (FOB ARA)", color: "#3b82f6" },
      { code: "us_cbot_sbo", label: "🇺🇸 CBOT 豆油期货", color: "#b91c1c" },
      { code: "eu_pome_cif_ara", label: "🇪🇺 欧洲 POME (CIF ARA)", color: "#60a5fa" },
      { code: "br_sbo_paranagua", label: "🇧🇷 巴西巴拉那瓜豆油", color: "#15803d" },
      { code: "ar_sbo_upriver", label: "🇦🇷 阿根廷豆油 Upriver", color: "#16a34a" },
      { code: "sea_uco_hydro_fob", label: "🇲🇾 马六甲加氢 UCO", color: "#0f766e" },
      { code: "cn_uco_hydro_fob", label: "🇨🇳 中国加氢 UCO (FOB)", color: "#b45309" },
      { code: "sea_uco_fob", label: "🇲🇾 马六甲普级 UCO", color: "#0d9488" },
      { code: "cn_uco_fob", label: "🇨🇳 中国普级 UCO (FOB)", color: "#d97706" },
      { code: "sea_palm_olein_fob", label: "🇲🇾 印马棕榈液油 FOB", color: "#14b8a6" },
      { code: "sea_pome_my_fob", label: "🇲🇾 马来粗制 POME", color: "#2dd4bf" },
      { code: "cn_uco_dap_usd", label: "🇨🇳 中国 UCO 国内到港", color: "#f59e0b" },
      { code: "sea_pfad_my_fob", label: "🇲🇾 马来 PFAD", color: "#5eead4" },
    ],
    marine: [
      { code: "eu_b100_nl", label: "🇪🇺 荷兰船用先进 B100", color: "#1d4ed8" },
      { code: "sea_b30_sg", label: "🇸🇬 新加坡船用 B30", color: "#0d9488" },
      { code: "sea_b24_sg", label: "🇸🇬 新加坡船用 B24", color: "#14b8a6" },
      { code: "eu_b30_ara", label: "🇪🇺 欧洲 ARA 船用 B30", color: "#2563eb" },
      { code: "eu_b24_gib", label: "🇪🇺 直布罗陀船用 B24", color: "#3b82f6" },
      { code: "cn_b24_gz", label: "🇨🇳 广州船用 B24", color: "#d97706" },
    ],
  };

  function renderGlobalBar() {
    const kpis = state.overview.kpis;
    const list = (GLOBAL_SNAP_GROUPS[state.globalSnapCat] || [])
      .map((item) => {
        const k = kpis[item.code];
        const v = k ? (k.usd_t !== null ? k.usd_t : k.latest) : null;
        return { ...item, val: v, k };
      })
      .filter((x) => x.val !== null)
      .sort((a, b) => a.val - b.val);

    const chart = getChart("chartGlobalBar");
    chart.setOption(
      {
        tooltip: {
          trigger: "axis",
          confine: true,
          axisPointer: { type: "shadow" },
          backgroundColor: "rgba(15, 23, 42, 0.94)",
          borderColor: "#334155",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (ps) => {
            const p = ps[0];
            const item = list[p.dataIndex];
            const orig = item.k.unit !== "$/t" ? ` (原价 ${fmtNum(item.k.latest, 2)} ${item.k.unit})` : "";
            return `<b>${item.label}</b><br/>折算价：<b>$${fmtNum(item.val, 1)}/t</b>${orig}<br/>历史分位：${item.k.pct}%<br/><span style="color:#93c5fd;font-size:11px;">点击柱条查看完整历史走势</span>`;
          },
        },
        grid: { left: 168, right: 58, top: 14, bottom: 26 },
        xAxis: { type: "value", axisLabel: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        yAxis: {
          type: "category",
          data: list.map((x) => x.label),
          axisLabel: { color: "#334155", fontSize: 11.5 },
        },
        series: [
          {
            type: "bar",
            cursor: "pointer",
            barMaxWidth: 20,
            data: list.map((x) => ({ value: x.val, itemStyle: { color: x.color, borderRadius: [0, 4, 4, 0] } })),
            label: { show: true, position: "right", formatter: (p) => `$${Math.round(p.value)}`, fontSize: 11, color: "#334155" },
          },
        ],
      },
      true
    );
    if (chart.off) {
      chart.off("click");
      chart.on("click", (params) => {
        const item = list[params.dataIndex];
        if (item) openTrendModal([item.code]);
      });
    }
  }

  function renderGlobalChips() {
    const group = GLOBAL_SNAP_GROUPS[state.globalSnapCat] || [];
    const wrap = $("#globalChips");
    wrap.innerHTML = group
      .map((item) => {
        const active = state.globalLineCodes.includes(item.code) ? "active" : "";
        return `<span class="chip ${active}" data-code="${item.code}">${item.label}</span>`;
      })
      .join("");
    wrap.querySelectorAll(".chip").forEach((el) => {
      el.addEventListener("click", () => {
        const c = el.dataset.code;
        if (state.globalLineCodes.includes(c)) {
          if (state.globalLineCodes.length > 1) {
            state.globalLineCodes = state.globalLineCodes.filter((x) => x !== c);
          }
        } else {
          state.globalLineCodes.push(c);
        }
        renderGlobalChips();
        renderGlobalLine();
      });
    });
  }

  async function renderGlobalLine() {
    const data = await fetchSeries(state.globalLineCodes, "usd_t");
    const sList = state.globalLineCodes
      .filter((c) => data.series[c])
      .map((c) => ({ name: data.series[c].meta.name_zh, data: data.series[c].values }));
    $("#globalLineSub").textContent = `已选 ${sList.length} 个区域基准 · 统一折算 $/t`;
    getChart("chartGlobalLine").setOption(lineChartOpt(data.dates, sList, { yName: "$/t" }), true);
  }

  async function renderArbHistory() {
    const map = {
      eu_asia: ["arb_eu_cn_ucome", "arb_eu_cn_hvo2", "arb_eu_cn_saf", "arb_eu_cn_uco", "arb_eu_sea_hvo2", "arb_eu_sea_ucome"],
      sea_cn: ["arb_sea_cn_hvo2", "arb_sea_cn_ucome", "arb_sea_cn_saf", "arb_eu_sea_pome"],
      americas: ["arb_us_ar_sme", "arb_eu_ar_sme", "arb_us_cn_uco"],
    };
    const codes = map[state.arbGroup] || map.eu_asia;
    const data = await fetchSeries(codes, "native");
    const sList = codes
      .filter((c) => data.series[c])
      .map((c, idx) => ({
        name: data.series[c].meta.name_zh,
        data: data.series[c].values,
        markZero: idx === 0,
      }));
    getChart("chartArbHistory").setOption(lineChartOpt(data.dates, sList, { yName: "$/t" }), true);
  }

  function renderArbTables() {
    const arbs = state.arbs;
    if (arbs) {
      $("#arbDateLabel").textContent = `更新至 ${arbs.trade_date} · 绿=打开 / 红=关闭`;
      $("#arbWindowBody").innerHTML = arbs.windows
        .map((w) => {
          const origZh = w.origin === "China" ? "🇨🇳 中国" : "🇲🇾 新/马";
          const destZh = w.destination === "ARA" ? "🇪🇺 欧洲ARA" : "🇺🇸 美湾USGC";
          const fBadge = w.full_cargo_open ? `<span class="badge badge-open">OPEN</span>` : `<span class="badge badge-closed">CLOSED</span>`;
          const pBadge = w.part_cargo_open ? `<span class="badge badge-open">OPEN</span>` : `<span class="badge badge-closed">CLOSED</span>`;
          return `
            <tr>
              <td><b>${origZh} → ${destZh}</b></td>
              <td>${w.product}</td>
              <td style="font-size:11.5px;color:#64748b;">${w.tank_type}</td>
              <td class="r num">${fmtNum(w.origin_price, 0)}</td>
              <td class="r num">${w.dest_price ? fmtNum(w.dest_price, 0) : "见美刊"}</td>
              <td class="r num pos">${w.spread != null ? fmtSigned(w.spread, 0) : "--"}</td>
              <td class="c">${fBadge}</td>
              <td class="c">${pBadge}</td>
              <td class="c num">${w.full_open_pct}%</td>
            </tr>`;
        })
        .join("");
    }

    const arbCodes = [
      "arb_eu_cn_uco", "arb_eu_cn_ucome", "arb_eu_cn_hvo2", "arb_eu_cn_saf",
      "arb_eu_sea_uco", "arb_eu_sea_ucome", "arb_eu_sea_hvo2", "arb_eu_sea_saf", "arb_eu_sea_pome",
      "arb_sea_cn_ucome", "arb_sea_cn_hvo2", "arb_sea_cn_saf",
      "arb_us_ar_sme", "arb_eu_ar_sme", "arb_us_cn_uco",
    ];
    const kpis = state.overview.kpis;
    renderArbThreeLayer(kpis);
    $("#globalArbMatrixBody").innerHTML = arbCodes
      .map((c) => kpis[c])
      .filter(Boolean)
      .map(
        (k) => `
        <tr class="clickable" data-modal-code="${k.code}">
          <td><b>${k.name_zh}</b></td>
          <td style="font-size:11.5px;color:#64748b;">${k.formula}</td>
          <td class="c">${k.latest_date}</td>
          <td class="r num ${chgClass(k.latest)}">${fmtSigned(k.latest, 1)}</td>
          <td class="r num ${chgClass(k.chg)}">${fmtSigned(k.chg, 1)}</td>
          <td class="r num">${fmtNum(k.avg30, 1)}</td>
          <td class="r num">${fmtNum(k.p50, 1)}</td>
          <td class="r num">${fmtNum(k.min, 0)} ~ ${fmtNum(k.max, 0)}</td>
          <td class="c">${pctBarHtml(k.pct)}</td>
        </tr>`
      )
      .join("");
    $("#globalArbMatrixBody").querySelectorAll("tr").forEach((tr) => {
      tr.addEventListener("click", () => openTrendModal([tr.dataset.modalCode]));
    });
  }

  function renderArbThreeLayer(kpis) {
    const tb = $("#arbThreeLayerBody");
    if (!tb || !kpis) return;
    const routes = [
      {
        label: "🇨🇳 中国 → 🇪🇺 欧洲 ARA · UCOME",
        origCode: "cn_ucome_fob", destCode: "eu_ucome_fob", modalCode: "arb_eu_cn_ucome",
        freight: 100, insPortFin: 20, mfnPct: 6.5, adPct: 23.7, certAdj: 0,
        policyNote: "EU MFN 6.5% + 对华反倾销加权 23.7%（10%–35.6%）；最低 10% 税率企业扣税约 $209/t 接近盈亏平衡",
      },
      {
        label: "🇨🇳 中国 → 🇪🇺 欧洲 ARA · HVO II",
        origCode: "cn_hvo2_fob", destCode: "eu_hvo2_fob", modalCode: "arb_eu_cn_hvo2",
        freight: 110, insPortFin: 25, mfnPct: 0.0, adPct: 23.7, certAdj: 0,
        policyNote: "HVO 豁免 MFN 但征对华反倾销 10%–35.6%（加权 23.7%）；10% 最低税率厂净利约 +$223/t，需关注 2027 德 RED III 认证",
      },
      {
        label: "🇨🇳 中国 → 🇪🇺 欧洲 ARA · SAF (HEFA)",
        origCode: "cn_saf_fob", destCode: "eu_saf_ara", modalCode: "arb_eu_cn_saf",
        freight: 115, insPortFin: 30, mfnPct: 0.0, adPct: 0.0, certAdj: 0,
        policyNote: "暂免关税，但 11-27 欧盟 SAF 反倾销立案 (C/2026/6262) 且 12-18 启动进口登记，存在追溯征税风险",
      },
      {
        label: "🇨🇳 中国 → 🇪🇺 欧洲 ARA · UCO (原料)",
        origCode: "cn_uco_fob", destCode: "eu_uco_fob_ara", modalCode: "arb_eu_cn_uco",
        freight: 95, insPortFin: 20, mfnPct: 0.0, adPct: 0.0, certAdj: 15,
        policyNote: "废油原料豁免反倾销税（0% 关税）；须具 ISCC EU + UDB 穿透认证（合规及检测约 $15/t）",
      },
      {
        label: "🇲🇾/🇸🇬 东南亚 → 🇪🇺 欧洲 ARA · UCOME",
        origCode: "sea_ucome_fob", destCode: "eu_ucome_fob", modalCode: "arb_eu_sea_ucome",
        freight: 82, insPortFin: 18, mfnPct: 6.5, adPct: 0.0, certAdj: 0,
        policyNote: "仅征 EU MFN 6.5%（无对华反倾销税），须具 ISCC EU / UDB 溯源认证",
      },
      {
        label: "🇲🇾/🇸🇬 东南亚 → 🇪🇺 欧洲 ARA · HVO II",
        origCode: "sea_hvo2_fob", destCode: "eu_hvo2_fob", modalCode: "arb_eu_sea_hvo2",
        freight: 90, insPortFin: 22, mfnPct: 0.0, adPct: 0.0, certAdj: 10,
        policyNote: "0% 关税且免受对华双反，新加坡具备 2027 德国 RED III 认证优势，认证/质检约 $10/t",
      },
      {
        label: "🇲🇾/🇸🇬 东南亚 → 🇪🇺 欧洲 ARA · SAF (RED)",
        origCode: "sea_saf_red_fob", destCode: "eu_saf_ara", modalCode: "arb_eu_sea_saf",
        freight: 95, insPortFin: 27, mfnPct: 0.0, adPct: 0.0, certAdj: 0,
        policyNote: "0% 关税，但新加坡同被纳入 11-27 欧盟 SAF 反倾销调查及 12-18 进口登记",
      },
      {
        label: "🇦🇷 阿根廷 → 🇪🇺 欧洲 ARA · SME (对标 FAME0)",
        origCode: "ar_sme_fob", destCode: "eu_fame0_fob", modalCode: "arb_eu_ar_sme",
        freight: 62, insPortFin: 16, mfnPct: 6.5, adPct: 0.0, certAdj: 25,
        policyNote: "120 万吨 MIP 配额内仅征 6.5% MFN + 冬季冷滤点 (-3°C) 调和折价 ~$25/t；超配额征 25%–33.4% 反补贴税即深亏",
      },
    ];
    let latestDt = "";
    const html = routes
      .map((r) => {
        const ko = kpis[r.origCode];
        const kd = kpis[r.destCode];
        if (!ko || !kd || ko.latest == null || kd.latest == null) return "";
        if (kd.latest_date && kd.latest_date > latestDt) latestDt = kd.latest_date;
        const origP = Number(ko.latest);
        const destP = Number(kd.latest);
        const gross = destP - origP;
        const logiCost = r.freight + r.insPortFin;
        const netCif = gross - logiCost;
        const cifBase = origP + r.freight;
        const dutyRate = (r.mfnPct + r.adPct) / 100.0;
        const dutyAdj = cifBase * dutyRate + r.certAdj;
        const execP = netCif - dutyAdj;
        const stBadge =
          execP >= 15
            ? `<span class="badge badge-open">实盘开启</span>`
            : execP > -15
              ? `<span class="badge badge-cn">临界/微利</span>`
              : `<span class="badge badge-closed">窗口关闭</span>`;
        const dutyLabel =
          (r.mfnPct + r.adPct > 0 ? `${(r.mfnPct + r.adPct).toFixed(1)}%` : "0%") +
          (r.certAdj > 0 ? `+$${r.certAdj}` : "");
        return `
          <tr class="clickable" data-modal-code="${r.modalCode}">
            <td><b>${r.label}</b></td>
            <td class="r num">${fmtNum(origP, 1)}</td>
            <td class="r num">${fmtNum(destP, 1)}</td>
            <td class="r num ${chgClass(gross)}"><b>${fmtSigned(gross, 1)}</b></td>
            <td class="r num" style="color:#64748b;">-${fmtNum(logiCost, 0)} <span style="font-size:10.5px;">(${r.freight}+${r.insPortFin})</span></td>
            <td class="r num ${chgClass(netCif)}">${fmtSigned(netCif, 1)}</td>
            <td class="r num" style="color:#991b1b;">-${fmtNum(dutyAdj, 1)} <span style="font-size:10.5px;">(${dutyLabel})</span></td>
            <td class="r num ${chgClass(execP)}"><b>${fmtSigned(execP, 1)}</b></td>
            <td class="c">${stBadge}</td>
            <td style="font-size:11.5px;color:#475569;max-width:290px;">${r.policyNote}</td>
          </tr>`;
      })
      .join("");
    tb.innerHTML = html;
    if (latestDt && $("#arbThreeLayerDate")) {
      $("#arbThreeLayerDate").textContent = `最新报价截至 ${latestDt} · 区分「纸面毛价差」与「扣海运费、双反关税及认证后可执行净利」（点击行弹出历史价差曲线）`;
    }
    tb.querySelectorAll("tr.clickable").forEach((tr) => {
      tr.addEventListener("click", () => openTrendModal([tr.dataset.modalCode]));
    });
  }

  async function loadTabGlobal() {
    renderGlobalBar();
    renderGlobalChips();
    renderArbTables();
    await Promise.all([renderGlobalLine(), renderArbHistory()]);
  }

  // ==================== TAB 2: EUROPE ====================
  async function loadTabEurope() {
    renderMiniStats("euStatsStrip", [
      { code: "eu_rme_fob", label: "RME 菜籽甲酯", dec: 1 },
      { code: "eu_fame0_fob", label: "FAME 0°C", dec: 1 },
      { code: "eu_ucome_fob", label: "UCOME 废油甲酯", dec: 1 },
      { code: "eu_hvo2_fob", label: "HVO II (UCO基)", dec: 1 },
      { code: "eu_saf_ara", label: "SAF 生物航煤", dec: 1 },
      { code: "eu_ice_gasoil", label: "ICE 柴油 7-28d", dec: 1 },
    ]);

    const priceCodes =
      state.euPriceMode === "outright"
        ? ["eu_rme_fob", "eu_ucome_fob", "eu_sme_fob", "eu_fame0_fob", "eu_hvo2_fob", "eu_saf_ara", "eu_ice_gasoil"]
        : ["eu_spread_rme_gasoil", "eu_spread_ucome_gasoil", "eu_spread_fame0_gasoil", "eu_hvo2_diff_go", "eu_saf_diff_go"];

    const marginCodes =
      state.euMarginMode === "margins"
        ? ["eu_margin_rme", "eu_margin_ucome", "eu_margin_hvo2", "eu_margin_saf"]
        : ["eu_spread_rme_fame0", "eu_spread_ucome_fame0", "eu_spread_saf_hvo2", "eu_spread_hvo4_hvo2"];

    const [dP, dM, dF, dT] = await Promise.all([
      fetchSeries(priceCodes),
      fetchSeries(marginCodes),
      fetchSeries(["eu_rso_usd", "eu_uco_fob_ara", "eu_uco_hydro_ara", "eu_pome_cif_ara", "eu_tallow_c12", "eu_tallow_c3", "eu_sfo_nwe"]),
      fetchSeries(["eu_de_ghg_conv", "eu_de_ghg_adv", "eu_de_ghg_ixb", "eu_nl_lre_g", "eu_uk_rtfc_other"]),
    ]);

    getChart("chartEuPrices").setOption(
      lineChartOpt(
        dP.dates,
        priceCodes.filter((c) => dP.series[c]).map((c) => ({ name: dP.series[c].meta.name_zh, data: dP.series[c].values })),
        { yName: "$/t" }
      ),
      true
    );

    getChart("chartEuMargins").setOption(
      lineChartOpt(
        dM.dates,
        marginCodes.filter((c) => dM.series[c]).map((c, idx) => ({ name: dM.series[c].meta.name_zh, data: dM.series[c].values, markZero: idx === 0 })),
        { yName: "$/t" }
      ),
      true
    );

    getChart("chartEuFeedstocks").setOption(
      lineChartOpt(
        dF.dates,
        ["eu_rso_usd", "eu_uco_fob_ara", "eu_uco_hydro_ara", "eu_pome_cif_ara", "eu_tallow_c3", "eu_tallow_c12", "eu_sfo_nwe"]
          .filter((c) => dF.series[c])
          .map((c) => ({ name: dF.series[c].meta.name_zh, data: dF.series[c].values })),
        { yName: "$/t" }
      ),
      true
    );

    const tSeries = [];
    ["eu_de_ghg_conv", "eu_de_ghg_adv", "eu_de_ghg_ixb"].forEach((c) => {
      if (dT.series[c]) tSeries.push({ name: dT.series[c].meta.name_zh + " (€/t)", data: dT.series[c].values, yAxisIndex: 0 });
    });
    ["eu_nl_lre_g", "eu_uk_rtfc_other"].forEach((c) => {
      if (dT.series[c]) tSeries.push({ name: dT.series[c].meta.name_zh, data: dT.series[c].values, yAxisIndex: 1, lineStyle: { width: 2, type: "dashed" } });
    });
    getChart("chartEuTickets").setOption(lineChartOpt(dT.dates, tSeries, { yName: "德国GHG (€/t)", y2Name: "LRE/RTFC" }), true);

    const riskStrip = $("#euDeRiskStrip");
    if (riskStrip) {
      const k = (state.overview && state.overview.kpis) || {};
      const ghgAdv = k.eu_de_ghg_adv || {};
      const ghgConv = k.eu_de_ghg_conv || {};
      const hvo2 = k.eu_hvo2_fob || {};
      riskStrip.innerHTML = `
        <div class="eu-risk-kpi">
          <div class="eu-risk-kpi-lbl">2024–2025 冻结碳票官方总量</div>
          <div class="eu-risk-kpi-val" style="color:#dc2626;">10.32 Mt CO₂e</div>
          <div class="eu-risk-kpi-sub">2024结转 ~6.70 + 2025新增 3.61 · 2027-01-01 解冻</div>
        </div>
        <div class="eu-risk-kpi">
          <div class="eu-risk-kpi-lbl">折合实体生柴替代冲击</div>
          <div class="eu-risk-kpi-val" style="color:#b45309;">≈ 300–350 万吨</div>
          <div class="eu-risk-kpi-sub">约占欧盟年需求 18%–21% · 压制票证与溢价</div>
        </div>
        <div class="eu-risk-kpi" style="cursor:pointer;" data-eu-risk-code="eu_de_ghg_adv" title="点击查看德国 GHG 碳票历史曲线">
          <div class="eu-risk-kpi-lbl">德国先进 GHG 碳票 (点击走势)</div>
          <div class="eu-risk-kpi-val">${fmtNum(ghgAdv.latest, 1)} €/t <small style="font-size:11px;color:#64748b;">常规 ${fmtNum(ghgConv.latest, 1)}</small></div>
          <div class="eu-risk-kpi-sub">日变动 ${fmtSigned(ghgAdv.chg, 1)} · 2026分位 P${ghgAdv.pct != null ? Math.round(ghgAdv.pct) : "--"}</div>
        </div>
        <div class="eu-risk-kpi" style="cursor:pointer;" data-eu-risk-code="eu_hvo2_fob" title="点击查看欧洲 HVO II 历史曲线">
          <div class="eu-risk-kpi-lbl">欧洲 HVO II ARA (点击走势)</div>
          <div class="eu-risk-kpi-val">$${fmtNum(hvo2.latest, 0)}/t</div>
          <div class="eu-risk-kpi-sub">日变动 ${fmtSigned(hvo2.chg, 1)} · 盯防碳票抛压传导</div>
        </div>`;
      riskStrip.querySelectorAll("[data-eu-risk-code]").forEach((el) => {
        el.addEventListener("click", () => openTrendModal([el.dataset.euRiskCode]));
      });
    }

    renderEuSwaps();
    if (typeof window.renderEuTransatlanticSection === "function") {
      window.renderEuTransatlanticSection();
    }
  }

  function renderEuSwaps() {
    const sw = state.swaps;
    if (!sw || !sw.latest) return;
    $("#euSwapSub").textContent = `最新曲线：${sw.latest_date}（实线）对比 1 个月前 ${sw.prev_date}（虚线）`;
    const prods = state.euSwapMode === "fame" ? ["RME", "UCOME", "SME", "FAME0"] : ["HVO_II", "SAF"];
    const baseTenors = (sw.latest[prods[0]] || []).map((x) => x.tenor);
    const sList = [];
    prods.forEach((p, idx) => {
      const cur = sw.latest[p] || [];
      const prv = sw.prev[p] || [];
      const col = PALETTE[idx % PALETTE.length];
      sList.push({
        name: `${p} (${sw.latest_date})`,
        data: baseTenors.map((t, ti) => cur[ti]?.mid ?? null),
        color: col,
        lineStyle: { width: 2.5 },
      });
      if (prv.length) {
        sList.push({
          name: `${p} (${sw.prev_date})`,
          data: baseTenors.map((t, ti) => prv[ti]?.mid ?? null),
          color: col,
          lineStyle: { width: 1.5, type: "dashed" },
        });
      }
    });
    getChart("chartEuSwaps").setOption(lineChartOpt(baseTenors, sList, { yName: "$/t" }), true);
  }

  // ==================== TAB 3: UNITED STATES ====================
  async function loadTabUs() {
    renderMiniStats("usStatsStrip", [
      { code: "us_rin_d4", label: "D4 RIN (生柴)", dec: 2 },
      { code: "us_rin_d6", label: "D6 RIN (乙醇)", dec: 2 },
      { code: "us_rvo", label: "RVO 合规成本", dec: 2 },
      { code: "us_lcfs_ca", label: "加州 LCFS", dec: 1 },
      { code: "us_boho_spread", label: "BOHO 价差", dec: 1 },
      { code: "us_rd_margin_avg", label: "USGC RD 利润", dec: 1 },
    ]);

    const rdCodes = ["us_rd_margin_avg", "us_rd_margin_uco", "us_rd_margin_tallow", "us_rd_margin_dco", "us_rd_margin_sbo", "us_margin_rd_canola"];
    const bohoCodes = ["us_boho_spread", "us_rin_d4", "us_rin_d6", "us_spread_d4_d6"];
    const fuelCodes =
      state.usFuelMode === "r100"
        ? ["us_r100_ca_uco", "us_r100_ca_tallow", "us_r100_ca_sbo", "us_saf100_ca_uco", "us_saf_uswc", "us_r99_la_hop"]
        : ["us_b100_nyh", "us_b100_hou", "us_b99_nyh", "us_nymex_ulsd", "us_margin_bd_sbo", "us_margin_bd_canola"];
    const feedCodes =
      state.usFeedMode === "feed"
        ? ["us_cbot_sbo", "us_sbo_crude_usgc", "us_canola_crude_usgc", "us_canola_rbd_chi", "us_uco_usgc", "us_bft_usgc", "us_dco_usgc", "us_yg_usgc"]
        : ["us_lcfs_ca", "us_lcfs_or", "us_lcfs_wa", "us_cca"];

    const [dRd, dBoho, dFuel, dFeed, dArb, dAttr, usTf] = await Promise.all([
      fetchSeries(rdCodes),
      fetchSeries(bohoCodes),
      fetchSeries(fuelCodes),
      fetchSeries(feedCodes),
      fetchSeries(["us_spread_rd_sbo_br_tallow", "arb_us_eu_rd", "us_rd_margin_avg"]),
      fetchSeries(["us_nymex_ulsd", "us_rin_d4", "us_lcfs_ca", "us_sbo_crude_usgc", "us_rd_margin_sbo", "us_margin_bd_sbo"]),
      state.usTradeflowCache
        ? Promise.resolve(state.usTradeflowCache)
        : fetch("./us_tradeflow.json?t=" + Date.now()).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    if (usTf) state.usTradeflowCache = usTf;

    getChart("chartUsRdMargin").setOption(
      lineChartOpt(
        dRd.dates,
        rdCodes.filter((c) => dRd.series[c]).map((c, idx) => ({ name: dRd.series[c].meta.name_zh, data: dRd.series[c].values, markZero: idx === 0 })),
        { yName: "¢/USG" }
      ),
      true
    );

    // Dedicated Chart: Other Oils minus Soybean Oil RD Margin Spread (¢/USG)
    const sboVals = (dRd.series.us_rd_margin_sbo && dRd.series.us_rd_margin_sbo.values) || [];
    const diffPairs = [
      { code: "us_rd_margin_uco", name: "废油 UCO − 豆油 (¢/USG)", color: "#0d9488", width: 2.4 },
      { code: "us_rd_margin_tallow", name: "牛油 Tallow − 豆油 (¢/USG)", color: "#d97706", width: 2.2 },
      { code: "us_rd_margin_dco", name: "玉米油 DCO − 豆油 (¢/USG)", color: "#7c3aed", width: 2.2 },
      { code: "us_margin_rd_canola", name: "菜籽油 Canola − 豆油 (估算)", color: "#2563eb", width: 1.8, type: "dashed" },
    ];
    const diffSeries = [];
    const diffChips = [];
    diffPairs.forEach((dp, idx) => {
      const src = dRd.series[dp.code];
      if (!src || !sboVals.length) return;
      const vals = src.values.map((v, i) => {
        const b = sboVals[i];
        return v !== null && v !== undefined && b !== null && b !== undefined ? Number((v - b).toFixed(2)) : null;
      });
      diffSeries.push({
        name: dp.name,
        data: vals,
        color: dp.color,
        lineStyle: { width: dp.width, type: dp.type || "solid" },
        markZero: idx === 0,
      });
      const valid = vals.filter((x) => x !== null);
      if (valid.length) {
        const last = valid[valid.length - 1];
        const avg = valid.reduce((s, x) => s + x, 0) / valid.length;
        const sign = last >= 0 ? "+" : "";
        diffChips.push(
          `<span class="ustf-feed-chip"><i style="display:inline-block;width:7px;height:7px;border-radius:2px;background:${dp.color};margin-right:4px;"></i>${dp.name.split(" ")[0]}−豆油 <b>${sign}${last.toFixed(1)}¢</b> (均值 ${avg >= 0 ? "+" : ""}${avg.toFixed(1)}¢)</span>`
        );
      }
    });
    if ($("#chartUsRdMarginDiff") && diffSeries.length) {
      getChart("chartUsRdMarginDiff").setOption(
        lineChartOpt(dRd.dates, diffSeries, { yName: "相对豆油利差 (¢/USG)" }),
        true
      );
      const stripEl = $("#usRdDiffStrip");
      if (stripEl) {
        diffChips.push(
          `<span class="ustf-feed-chip" style="background:#faf5e6;border-color:#d9cbb0;color:#4a3919;">2026 45Z 税抵差（去ILUC）：UCO/牛油 vs 豆油 <b>+11¢</b> · DCO <b>+21¢</b> · 菜油 <b>-32¢/USG</b>（菜油21¢ vs 豆油53¢）</span>`
        );
        stripEl.innerHTML = diffChips.join("");
      }
    }

    const bohoSeries = [];
    if (dBoho.series.us_boho_spread) {
      bohoSeries.push({ name: "BOHO 价差 (¢/USG 左)", data: dBoho.series.us_boho_spread.values, yAxisIndex: 0, color: "#163a5f", areaStyle: { opacity: 0.08 }, markZero: true });
    }
    if (dBoho.series.us_rin_d4) {
      bohoSeries.push({ name: "D4 RIN (¢/RIN 右)", data: dBoho.series.us_rin_d4.values, yAxisIndex: 1, color: "#d93025" });
    }
    if (dBoho.series.us_rin_d6) {
      bohoSeries.push({ name: "D6 RIN (¢/RIN 右)", data: dBoho.series.us_rin_d6.values, yAxisIndex: 1, color: "#0d9488", lineStyle: { width: 1.8, type: "dashed" } });
    }
    getChart("chartUsBohoRin").setOption(lineChartOpt(dBoho.dates, bohoSeries, { yName: "BOHO ¢/USG", y2Name: "RIN ¢/RIN" }), true);

    getChart("chartUsFuels").setOption(
      lineChartOpt(
        dFuel.dates,
        fuelCodes.filter((c) => dFuel.series[c]).map((c) => ({ name: dFuel.series[c].meta.name_zh, data: dFuel.series[c].values })),
        { yName: "¢/USG" }
      ),
      true
    );

    getChart("chartUsFeedLcfs").setOption(
      lineChartOpt(
        dFeed.dates,
        feedCodes.filter((c) => dFeed.series[c]).map((c) => ({ name: dFeed.series[c].meta.name_zh, data: dFeed.series[c].values })),
        { yName: state.usFeedMode === "feed" ? "¢/lb" : "$/t" }
      ),
      true
    );

    // Helpers for Monthly Tradeflow Verification inside the 2 Cross-Region RD Arbitrage Cards
    const MONTHS_26 = ["2026-01", "2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10", "2026-11", "2026-12"];
    const monthlyAvg26 = (dates, vals) => {
      const buckets = {};
      (dates || []).forEach((dt, i) => {
        if (!dt || !dt.startsWith("2026-")) return;
        const v = vals && vals[i];
        if (v === null || v === undefined || isNaN(v)) return;
        const ym = dt.slice(0, 7);
        if (!buckets[ym]) buckets[ym] = [];
        buckets[ym].push(Number(v));
      });
      return MONTHS_26.map((ym) => {
        const arr = buckets[ym];
        return arr && arr.length ? Number((arr.reduce((a, b) => a + b, 0) / arr.length).toFixed(2)) : null;
      });
    };
    const calcLagR = (xs, ys, lag) => {
      const ax = [];
      const ay = [];
      for (let i = lag; i < xs.length; i++) {
        if (xs[i - lag] !== null && xs[i - lag] !== undefined && ys[i] !== null && ys[i] !== undefined) {
          ax.push(xs[i - lag]);
          ay.push(ys[i]);
        }
      }
      if (ax.length < 4) return null;
      const mx = ax.reduce((a, b) => a + b, 0) / ax.length;
      const my = ay.reduce((a, b) => a + b, 0) / ay.length;
      let num = 0, dx = 0, dy = 0;
      for (let i = 0; i < ax.length; i++) {
        num += (ax[i] - mx) * (ay[i] - my);
        dx += (ax[i] - mx) * (ax[i] - mx);
        dy += (ay[i] - my) * (ay[i] - my);
      }
      return dx > 0 && dy > 0 ? num / Math.sqrt(dx * dy) : null;
    };
    const getTf26 = (chartId) => {
      const charts = (state.usTradeflowCache && state.usTradeflowCache.charts) || [];
      const hit = charts.find((c) => c.id === chartId);
      return (hit && hit.data && hit.data["2026"]) || [];
    };

    // Card 1: US SBO - Brazil Tallow RD Margin Diff (Daily OR Monthly vs US Tallow Imports)
    if ($("#chartUsBrTallowArb") && dArb.series.us_spread_rd_sbo_br_tallow) {
      const s1 = dArb.series.us_spread_rd_sbo_br_tallow;
      const valid1 = s1.values.filter((x) => x !== null && x !== undefined);
      const last1 = valid1.length ? valid1[valid1.length - 1] : null;
      const mode1 = state.usBrTallowMode || "daily";
      const strip1 = $("#usBrTallowStrip");

      if (mode1 === "daily") {
        getChart("chartUsBrTallowArb").setOption(
          lineChartOpt(dArb.dates, [{ name: "RD利润差：美豆油 − 巴西牛油 (¢/USG)", data: s1.values, color: "#dc2626", areaStyle: { opacity: 0.08 }, markZero: true }], { yName: "¢/USG" }),
          true
        );
        if ($("#usBrTallowSub") && last1 !== null) {
          $("#usBrTallowSub").textContent = `最新 ${last1 >= 0 ? "+" : ""}${last1.toFixed(1)} ¢/USG（0轴上美豆油胜出，0轴下巴西牛油优势 · 点右上角切进口验证）`;
        }
        if (strip1) {
          strip1.innerHTML = `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">政策净差：45Z本土豆油 <b>+53¢</b> vs 进口牛油LCFS <b>30¢</b> = <b>+23¢/USG</b></span><span class="ustf-feed-chip">逻辑链：深负值→美湾狂买巴西/海外牛油 · 回升近0轴→抑制2027Q1进口、托底豆油</span>`;
        }
      } else {
        const isBr = mode1 === "vs_br";
        const spMo = monthlyAvg26(dArb.dates, s1.values);
        const impMo = getTf26(isBr ? "tal_imp_br" : "tal_imp_world");
        const r0 = calcLagR(spMo, impMo, 0);
        const r1 = calcLagR(spMo, impMo, 1);
        const r2 = calcLagR(spMo, impMo, 2);
        const barName = isBr ? "美自巴西牛油进口 (万吨 左)" : "美全球牛油总进口 (万吨 左)";
        const barColor = isBr ? "rgba(13,148,136,0.72)" : "rgba(217,119,6,0.72)";
        getChart("chartUsBrTallowArb").setOption(
          {
            animation: false,
            tooltip: { trigger: "axis", axisPointer: { type: "cross" } },
            legend: { top: 2, textStyle: { fontSize: 11 } },
            grid: { left: 48, right: 54, top: 40, bottom: 26 },
            xAxis: { type: "category", data: MONTHS_26.map((m) => m.slice(5) + "月"), axisLabel: { fontSize: 10.5 } },
            yAxis: [
              { type: "value", name: "万吨", nameTextStyle: { fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
              { type: "value", name: "¢/USG", nameTextStyle: { fontSize: 10.5 }, splitLine: { show: false } },
            ],
            series: [
              { name: barName, type: "bar", yAxisIndex: 0, barMaxWidth: 24, itemStyle: { color: barColor, borderRadius: [3, 3, 0, 0] }, data: impMo },
              {
                name: "美豆油−巴牛油 RD利差月均 (¢/USG 右)",
                type: "line",
                yAxisIndex: 1,
                smooth: 0.15,
                symbolSize: 6,
                lineStyle: { color: "#dc2626", width: 2.5 },
                itemStyle: { color: "#dc2626" },
                markLine: { symbol: "none", silent: true, data: [{ yAxis: 0, lineStyle: { color: "#64748b", type: "dashed", width: 1.2 }, label: { formatter: "0¢ 切换线", position: "insideEndTop", fontSize: 10 } }] },
                data: spMo,
              },
            ],
          },
          true
        );
        if ($("#usBrTallowSub")) {
          const rTxt = r2 !== null ? `领先2月 r = ${r2 >= 0 ? "+" : ""}${r2.toFixed(3)}` : (r0 !== null ? `同月 r = ${r0 >= 0 ? "+" : ""}${r0.toFixed(3)}` : "");
          $("#usBrTallowSub").textContent = `2026月度验证 (${isBr ? "巴西牛油" : "全球牛油"}) · ${rTxt}（同月 ${r0 !== null ? r0.toFixed(2) : "--"} / 领先1月 ${r1 !== null ? r1.toFixed(2) : "--"}）· 利差深负→滞后1-2月进口冲高`;
        }
        if (strip1) {
          strip1.innerHTML = isBr
            ? `<span class="ustf-feed-chip" style="background:#ecfdf5;border-color:#a7f3d0;">3–8月利差深跌至 <b>-132¢</b> → 巴西进口飙至 <b>6.13万吨</b> (8月峰值)</span><span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">12月利差修复至 <b>${last1 !== null ? last1.toFixed(1) : "--"}¢</b> 逼近0轴 → 2027Q1巴西牛油进口承压</span>`
            : `<span class="ustf-feed-chip" style="background:#fffbeb;border-color:#fde68a;">领先2月强负相关 <b>r = ${r2 !== null ? r2.toFixed(3) : "--"}</b> · 美全球牛油进口由 4.8 → <b>16.34万吨</b> (10月)</span><span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">12月利差暴修 +131¢ 至 <b>${last1 !== null ? last1.toFixed(1) : "--"}¢</b> · 边际利多美豆油</span>`;
        }
      }
    }

    // Card 2: US RD Export to EU Arb Profit (Daily OR Monthly vs US RD Exports to EU+UK)
    if ($("#chartUsEuRdArb") && dArb.series.arb_us_eu_rd) {
      const s2 = dArb.series.arb_us_eu_rd;
      const valid2 = s2.values.filter((x) => x !== null && x !== undefined);
      const last2 = valid2.length ? valid2[valid2.length - 1] : null;
      const sDom = dArb.series.us_rd_margin_avg;
      const validDom = sDom ? sDom.values.filter((x) => x !== null && x !== undefined) : [];
      const lastDom = validDom.length ? validDom[validDom.length - 1] : null;
      const mode2 = state.usEuRdMode || "daily";
      const strip2 = $("#usEuRdStrip");

      if (mode2 === "daily") {
        getChart("chartUsEuRdArb").setOption(
          lineChartOpt(dArb.dates, [{ name: "美国 RD (CNUCO) 出口欧洲套利利润 (¢/USG)", data: s2.values, color: "#2563eb", areaStyle: { opacity: 0.08 }, markZero: true }], { yName: "¢/USG" }),
          true
        );
        if ($("#usEuRdSub") && last2 !== null) {
          $("#usEuRdSub").textContent = `最新 ${last2 >= 0 ? "+" : ""}${last2.toFixed(1)} ¢/USG（$${(last2 / 100).toFixed(2)}/gal · 点右上角切对欧RD出口验证与9月政策背离）`;
        }
        if (strip2) {
          strip2.innerHTML = `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">最新出口欧洲套利 <b>+${last2 !== null ? last2.toFixed(1) : "--"}¢</b> vs 美湾本土RD利润 <b>+${lastDom !== null ? lastDom.toFixed(1) : "--"}¢/USG</b></span><span class="ustf-feed-chip">9月起荷兰禁45Z申报ERE + 本土利润反超 → 美对欧RD实货归零</span>`;
        }
      } else {
        const isKt = mode2 === "vs_kt";
        const arbMo = monthlyAvg26(dArb.dates, s2.values);
        const domMo = sDom ? monthlyAvg26(dArb.dates, sDom.values) : [];
        const expMo = getTf26(isKt ? "us_rd_exp_eu" : "us_rd_exp_val_eu");
        const r2 = calcLagR(arbMo.slice(0, 9), expMo.slice(0, 9), 2);
        const barName = isKt ? "美对欧+英RD出口量 (万吨 左)" : "美对欧+英RD出口额 (MUSD 左)";
        const yUnit = isKt ? "万吨" : "MUSD";
        const seriesArr = [
          { name: barName, type: "bar", yAxisIndex: 0, barMaxWidth: 24, itemStyle: { color: "rgba(37,99,235,0.68)", borderRadius: [3, 3, 0, 0] }, data: expMo },
          { name: "美→欧RD出口套利月均 (¢/USG 右)", type: "line", yAxisIndex: 1, smooth: 0.15, symbolSize: 6, lineStyle: { color: "#1d4ed8", width: 2.5 }, itemStyle: { color: "#1d4ed8" }, data: arbMo },
        ];
        if (domMo.some((v) => v !== null)) {
          seriesArr.push({ name: "美湾本土RD综合利润 (¢/USG 右)", type: "line", yAxisIndex: 1, smooth: 0.15, symbolSize: 5, lineStyle: { color: "#f97316", width: 2, type: "dashed" }, itemStyle: { color: "#f97316" }, data: domMo });
        }
        getChart("chartUsEuRdArb").setOption(
          {
            animation: false,
            tooltip: { trigger: "axis", axisPointer: { type: "cross" } },
            legend: { top: 2, textStyle: { fontSize: 10.5 } },
            grid: { left: 48, right: 54, top: 44, bottom: 26 },
            xAxis: { type: "category", data: MONTHS_26.map((m) => m.slice(5) + "月"), axisLabel: { fontSize: 10.5 } },
            yAxis: [
              { type: "value", name: yUnit, nameTextStyle: { fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
              { type: "value", name: "¢/USG", nameTextStyle: { fontSize: 10.5 }, splitLine: { show: false } },
            ],
            series: seriesArr,
          },
          true
        );
        if ($("#usEuRdSub")) {
          $("#usEuRdSub").textContent = `2026月度验证：1–8月套利领先2月船期正相关 r = ${r2 !== null ? (r2 >= 0 ? "+" : "") + r2.toFixed(3) : "--"} · 9–10月因45Z/ERE封堵与本土利润反超致出口归零`;
        }
        if (strip2) {
          strip2.innerHTML = `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">3–5月套利冲顶 <b>+335¢</b> → 滞后2月 5/7月对欧出口放量 <b>6.3 / 8.6万吨</b></span><span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">9–10月背离：美本土RD升至 <b>${lastDom !== null ? lastDom.toFixed(0) : "--"}¢</b> 反超对欧套利 <b>${last2 !== null ? last2.toFixed(0) : "--"}¢</b> + 荷兰禁45Z申报ERE → 出口归零</span>`;
        }
      }
    }

    // Bank Research Upgrade: US Biofuel Profit Attribution (Diesel Energy Pulse vs Policy Credits)
    (function renderUsProfitAttribution() {
      const el = $("#chartUsProfitAttrib");
      if (!el || !dAttr || !dAttr.series) return;
      const firstLast = (code) => {
        const s = dAttr.series[code];
        if (!s || !s.values) return null;
        let f = null, l = null, fDt = "", lDt = "";
        for (let i = 0; i < s.values.length; i++) {
          const v = s.values[i];
          if (v !== null && v !== undefined && !isNaN(v)) {
            if (f === null) { f = Number(v); fDt = dAttr.dates[i]; }
            l = Number(v); lDt = dAttr.dates[i];
          }
        }
        return f === null ? null : { first: f, last: l, fDt, lDt };
      };
      const ulsd = firstLast("us_nymex_ulsd");
      const d4 = firstLast("us_rin_d4");
      const lcfs = firstLast("us_lcfs_ca");
      const sbo = firstLast("us_sbo_crude_usgc");
      const rdSbo = firstLast("us_rd_margin_sbo");
      const bdSbo = firstLast("us_margin_bd_sbo");

      const ulsdLast = ulsd ? (ulsd.last < 15 ? ulsd.last * 100 : ulsd.last) : 290;
      const ulsdFirst = ulsd ? (ulsd.first < 15 ? ulsd.first * 100 : ulsd.first) : 220;
      const d4Last = d4 ? (d4.last < 10 ? d4.last * 100 : d4.last) : 204;
      const d4First = d4 ? (d4.first < 10 ? d4.first * 100 : d4.first) : 115;
      const sboLast = sbo ? sbo.last : 71;
      const sboFirst = sbo ? sbo.first : 50;
      const lcfsLastVal = lcfs ? Number((lcfs.last * 0.288).toFixed(1)) : 23.0;
      const rin15Last = Number((d4Last * 1.5).toFixed(1));
      const rin17Last = Number((d4Last * 1.7).toFixed(1));
      const taxBd = 64.0;
      const taxRd = 53.0;
      const feedBd = Number((-7.6 * sboLast).toFixed(1));
      const feedRd = Number((-8.0 * sboLast).toFixed(1));
      const policyRd = Number((rin17Last + taxRd + lcfsLastVal).toFixed(1));
      const policyBd = Number((rin15Last + taxBd).toFixed(1));
      const dDiesel = Number((ulsdLast - ulsdFirst).toFixed(1));
      const dRin17 = Number(((d4Last - d4First) * 1.7).toFixed(1));
      const dFeed = Number((-8.0 * (sboLast - sboFirst)).toFixed(1));

      getChart("chartUsProfitAttrib").setOption({
        animation: false,
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true },
        legend: { top: 0, textStyle: { fontSize: 10.5 } },
        grid: { left: 54, right: 18, top: 38, bottom: 28 },
        xAxis: { type: "category", data: ["豆油 RD (含45Z+LCFS)", "豆油 BD (RFS+45Z)", "区间增量拆解 (RD)"], axisLabel: { fontSize: 10.5, color: "#334155" } },
        yAxis: { type: "value", name: "¢/USG", nameTextStyle: { fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [
          { name: "柴油基准价值 (能源端)", type: "bar", stack: "a", barMaxWidth: 42, itemStyle: { color: "#0f2942" }, data: [Number(ulsdLast.toFixed(1)), Number(ulsdLast.toFixed(1)), dDiesel] },
          { name: "D4 RIN 积分 (1.7x/1.5x)", type: "bar", stack: "a", barMaxWidth: 42, itemStyle: { color: "#dc2626" }, data: [rin17Last, rin15Last, dRin17] },
          { name: "45Z 税抵 + CA LCFS", type: "bar", stack: "a", barMaxWidth: 42, itemStyle: { color: "#0d9488" }, data: [Number((taxRd + lcfsLastVal).toFixed(1)), taxBd, 32.0] },
          { name: "豆油原料成本 (8.0/7.6 lb)", type: "bar", stack: "b", barMaxWidth: 42, itemStyle: { color: "#d97706" }, data: [feedRd, feedBd, dFeed] },
        ],
      }, true);

      if ($("#usAttribSub")) {
        $("#usAttribSub").textContent = `最新 ${(ulsd && ulsd.lDt) || "--"} · 柴油 ${ulsdLast.toFixed(0)}¢ + RD 政策积分池 ${policyRd.toFixed(0)}¢ vs 原料 -${Math.abs(feedRd).toFixed(0)}¢/USG`;
      }
      const stEl = $("#usAttribStrip");
      if (stEl) {
        const chips = [
          `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">政策积分池 (1.7x D4 + 45Z 53¢ + LCFS ${lcfsLastVal.toFixed(0)}¢) = <b>+${policyRd.toFixed(0)}¢/USG</b></span>`,
          `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">BD 政策池 (1.5x D4 + 45Z 64¢) = <b>+${policyBd.toFixed(0)}¢</b> · 柴油区间变动 <b>${dDiesel >= 0 ? "+" : ""}${dDiesel.toFixed(0)}¢</b></span>`,
          `<span class="ustf-feed-chip">交易提示：若油价/柴油回落 100¢，高利润能否守住取决于 D4 RIN 与 2028 RVO 能否托底</span>`,
        ];
        if (rdSbo && bdSbo) {
          chips.push(`<span class="ustf-feed-chip" style="background:#f0fdf4;border-color:#bbf7d0;">实测利润：豆油 RD <b>${rdSbo.last.toFixed(1)}¢</b> · 豆油 BD <b>${bdSbo.last.toFixed(1)}¢/USG</b></span>`);
        }
        stEl.innerHTML = chips.join("");
      }
    })();

    // Bank Research Upgrade: Global Oilseed Crush Divergence (2Q26 vs 3Q26) & PTU Refined SBO Spread Cap (JPM)
    (function renderUsCrushDivergence() {
      const el = $("#chartUsCrushDiv");
      if (!el) return;
      const cats = ["美国大豆\n现金压榨", "美国大豆\n盘面压榨", "加拿大\n菜籽压榨", "欧洲\n大豆压榨", "欧洲\n菜籽压榨", "巴西\n大豆现金", "阿根廷\n大豆现金"];
      const q2 = [169, 127, 262, 104, 171, 76, 36];
      const q3 = [129, 95, 221, 106, 223, 27, 11];
      getChart("chartUsCrushDiv").setOption({
        animation: false,
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true },
        legend: { top: 0, textStyle: { fontSize: 10.5 } },
        grid: { left: 48, right: 16, top: 38, bottom: 42 },
        xAxis: { type: "category", data: cats, axisLabel: { fontSize: 10, color: "#334155", interval: 0 } },
        yAxis: { type: "value", name: "$/MT", nameTextStyle: { fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [
          { name: "2Q26 均值 ($/MT)", type: "bar", barMaxWidth: 20, itemStyle: { color: "#94a3b8", borderRadius: [3, 3, 0, 0] }, data: q2 },
          {
            name: "3Q26 均值 ($/MT)",
            type: "bar",
            barMaxWidth: 20,
            itemStyle: { color: "#1d4ed8", borderRadius: [3, 3, 0, 0] },
            data: q3.map((v, idx) => ({ value: v, itemStyle: { color: v >= q2[idx] ? "#0d9488" : (v < 40 ? "#dc2626" : "#2563eb"), borderRadius: [3, 3, 0, 0] } })),
            label: { show: true, position: "top", fontSize: 9.5, fontWeight: 700, formatter: (p) => "$" + p.value },
          },
        ],
      }, true);
      const stEl = $("#usCrushDivStrip");
      if (stEl) {
        stEl.innerHTML = [
          `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">摩根大通实证：美豆现金压榨逆季节回落 <b>$169→$129/MT (-24%)</b> · 巴/阿骤降至 <b>$27 / $11/MT</b></span>`,
          `<span class="ustf-feed-chip" style="background:#f0fdf4;border-color:#bbf7d0;">欧洲独强：欧菜籽压榨 <b>$171→$223/MT (+30%，创 3Q22 来新高)</b></span>`,
          `<span class="ustf-feed-chip">结构压制：RD 厂普遍配齐 PTU 预处理压低精炼豆油溢价（8月 $23→$11/cwt）+ 北美新增压榨释放</span>`,
        ].join("");
      }
    })();
  }

  function renderUsRinBalance() {
    const k = (state.overview && state.overview.kpis) || {};
    const sboNow = k.us_cbot_sbo ? k.us_cbot_sbo.latest : null;
    const bohoNow = k.us_boho_spread ? k.us_boho_spread.latest : null;
    const d4Now = k.us_rin_d4 ? k.us_rin_d4.latest : null;
    const strip = $("#usRinKpiStrip");
    if (strip) {
      strip.innerHTML = `
        <div class="ustf-kpi-box kpi-clickable" id="usRinCliffBox" title="点击查看 2023–2027E 美国 RIN 结转库存情景对比图">
          <div class="ustf-kpi-lbl">🇺🇸 RIN 结转库存断崖 (2025 → 2026E) <span class="kpi-click-hint">📈 走势</span></div>
          <div class="ustf-kpi-val">8.0 亿加仑 <small class="neg">较 2025 (36.6亿) 骤降 -78%</small></div>
          <div class="ustf-kpi-note">净出口未被扭转 (26E出口 3.8亿 > 进口 2.8亿)，消耗速度超预期</div>
        </div>
        <div class="ustf-kpi-box kpi-clickable" id="usRinMargin27Box" title="点击查看 D4 / D6 RIN 与 RVO 历史走势">
          <div class="ustf-kpi-lbl">⚠️ 2027E RIN 结转安全边际 (基准 / SRE重分配) <span class="kpi-click-hint">📈 走势</span></div>
          <div class="ustf-kpi-val" style="color:#dc2626;">0.6 / 4.6 亿加仑</div>
          <div class="ustf-kpi-note">若 2025 SRE 全额重分配，2027 还需额外 +90 万吨原料增量</div>
        </div>
        <div class="ustf-kpi-box kpi-clickable" id="usRinAnchorSbo" title="点击查看 CBOT 豆油与美湾毛豆油历史走势">
          <div class="ustf-kpi-lbl">🎯 美豆油底部参考锚 · CBOT SBO <span class="kpi-click-hint">📈 走势</span></div>
          <div class="ustf-kpi-val">${sboNow != null ? sboNow.toFixed(2) : "--"} ¢/lb <small class="pos">政策底部锚 ~55¢/lb</small></div>
          <div class="ustf-kpi-note">2027E 豆油生柴需求 817 → 864 万吨 (+114~161万t)，需高价吸货</div>
        </div>
        <div class="ustf-kpi-box kpi-clickable" id="usRinAnchorBoho" title="点击查看 BOHO 价差与 D4 RIN 历史走势">
          <div class="ustf-kpi-lbl">⚖️ BOHO / D4 RIN 底部锚 <span class="kpi-click-hint">📈 走势</span></div>
          <div class="ustf-kpi-val">${bohoNow != null ? bohoNow.toFixed(1) : "--"} ¢/gal <small>D4 RIN ${d4Now != null ? d4Now.toFixed(1) : "--"}¢</small></div>
          <div class="ustf-kpi-note">BOHO 30¢/gal 基本锚定底部，RIN 缺口放大驱动向上修复</div>
        </div>`;
      $("#usRinCliffBox")?.addEventListener("click", () => {
        openCustomKpiModal({
          title: "🇺🇸 美国 D4/生柴 RIN 结转库存断崖情景 (2024–2027E)",
          sub: "亿加仑 · EPA EMTS 净可用结转 vs SRE 重分配冲击",
          formula: "口径：2025 结转 36.6 亿加仑 → 2026E 骤降至 8.0 亿加仑 (-78%) → 2027E 基准 4.6 亿 / 若全额 SRE 重分配压至 0.6 亿加仑安全边际极薄",
          stats: [
            { label: "2025 期末结转", val: "36.6 亿gal" },
            { label: "2026E 结转", val: "8.0 亿gal", cls: "neg" },
            { label: "2027E 基准", val: "4.6 亿gal", cls: "neg" },
            { label: "2027E SRE重分配", val: "0.6 亿gal", cls: "pos" },
          ],
          option: {
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
            grid: { left: 52, right: 24, top: 36, bottom: 36 },
            xAxis: { type: "category", data: ["2024 期末", "2025 期末", "2026E 预估", "2027E 基准", "2027E SRE全额重分配"] },
            yAxis: { type: "value", name: "亿加仑", splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
            series: [{
              name: "RIN 结转库存",
              type: "bar",
              barMaxWidth: 52,
              label: { show: true, position: "top", formatter: "{c} 亿" },
              data: [
                { value: 28.5, itemStyle: { color: "#94a3b8" } },
                { value: 36.6, itemStyle: { color: "#ca8a04" } },
                { value: 8.0, itemStyle: { color: "#f59e0b" } },
                { value: 4.6, itemStyle: { color: "#ea580c" } },
                { value: 0.6, itemStyle: { color: "#dc2626" } },
              ],
            }],
          },
        });
      });
      $("#usRinMargin27Box")?.addEventListener("click", () => openTrendModal(["us_rin_d4", "us_rin_d6", "us_rvo"]));
      if ($("#usRinAnchorSbo")) $("#usRinAnchorSbo").addEventListener("click", () => openTrendModal(["us_cbot_sbo"]));
      if ($("#usRinAnchorBoho")) $("#usRinAnchorBoho").addEventListener("click", () => openTrendModal(["us_boho_spread", "us_rin_d4"]));
    }

    const rows = [
      { sec: "一、D4 RIN 义务需求与实物净供给（单位：亿加仑体积）" },
      { name: "完成 D4 生物质柴油义务", v: [29.8, 30.5, 32.1, 54.0, 57.5, 57.5], d: "+3.5" },
      { name: "补充 D5 先进生物燃料义务", v: [2.6, 2.3, 2.5, 2.3, 2.0, 2.0], d: "-0.3" },
      { name: "补充 D6 传统可再生燃料义务", v: [6.4, 7.9, 0.1, 0.0, 0.0, 0.0], d: "0.0" },
      { name: "实际对 D4 燃料总需求", v: [38.8, 40.7, 34.7, 56.3, 59.5, 59.5], d: "+3.2", cls: "rin-hl-row" },
      { name: "生物质柴油 — 本国生产", v: [41.2, 48.5, 42.1, 50.3, 57.2, 59.6], d: "+9.3" },
      { name: "生物质柴油 — 进口", v: [10.0, 9.1, 1.9, 2.8, 3.5, 3.5], d: "+0.7" },
      { name: "生物质柴油 — 出口 (注销 D4/D6 RIN)", v: [6.9, 7.7, 3.5, 3.8, 3.5, 3.5], d: "-0.3", cls: "rin-danger-row" },
      { name: "当年 D4 燃料净供给", v: [44.3, 49.9, 40.5, 49.3, 57.2, 59.6], d: "+10.3" },
      { name: "前一年 D4 RIN 结余", v: [0.5, 7.3, 16.0, 8.4, 5.1, 5.1], d: "-3.3" },
      { name: "RIN 结转库存 (亿加仑 · 安全垫)", v: [null, 38.3, 36.6, 8.0, 0.6, 4.6], d: "-3.4", cls: "rin-danger-row" },
      { sec: "二、6 大油脂原料需求增量倒推（单位：万吨）" },
      { name: "油脂原料总需求 (万吨)", v: [1459, 1739, 1492, 1833, 2047, 2134], d: "+301", cls: "rin-hl-row" },
      { name: "  · 豆油 Soybean Oil", v: [591, 604, 497, 703, 817, 864], d: "+161", cls: "rin-hl-row" },
      { name: "  · 菜油 Canola Oil", v: [153, 219, 119, 178, 210, 220], d: "+42" },
      { name: "  · 废油 UCO", v: [313, 345, 235, 274, 280, 300], d: "+26" },
      { name: "  · 牛油 Tallow", v: [190, 330, 409, 373, 410, 420], d: "+47" },
      { name: "  · 玉米油 DCO", v: [175, 197, 207, 231, 250, 250], d: "+19" },
      { name: "  · 其他原料", v: [36, 44, 24, 75, 80, 80], d: "+5" },
      { name: "美豆年度压榨量 (万吨)", v: [6126, 6359, 6821, 7240, 7550, 7550], d: "+310" },
    ];
    const tbody = $("#usRinBalanceBody");
    if (tbody) {
      tbody.innerHTML = rows
        .map((r) => {
          if (r.sec) return `<tr class="rin-sec-row"><td colspan="8">${r.sec}</td></tr>`;
          const cells = r.v.map((x) => `<td class="r num">${x === null ? "--" : x}</td>`).join("");
          const dCls = String(r.d || "").startsWith("+") ? "pos" : (String(r.d || "").startsWith("-") ? "neg" : "");
          return `<tr class="${r.cls || ""}"><td>${r.name}</td>${cells}<td class="r num ${dCls}"><b>${r.d}</b></td></tr>`;
        })
        .join("");
    }
    if ($("#chartUsRinBank")) {
      getChart("chartUsRinBank").setOption({
        animation: false,
        title: { text: "油脂原料需求放量 vs RIN 结转库存断崖 (2023–2027E)", left: "center", top: 2, textStyle: { fontSize: 12.5, fontWeight: 700, color: "#0f2942" } },
        tooltip: { trigger: "axis", backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 11.5 } },
        legend: { top: 26, textStyle: { fontSize: 11 } },
        grid: { left: 48, right: 48, top: 64, bottom: 32 },
        xAxis: { type: "category", data: ["2023", "2024", "2025", "2026E", "27E基准", "27E重分配"], axisLabel: { fontSize: 11, color: "#334155" } },
        yAxis: [
          { type: "value", name: "原料(万吨)", nameTextStyle: { fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          { type: "value", name: "RIN结转(亿gal)", nameTextStyle: { color: "#dc2626", fontSize: 10.5 }, axisLabel: { color: "#dc2626" }, splitLine: { show: false } },
        ],
        series: [
          { name: "豆油原料需求(万吨)", type: "bar", stack: "feed", barMaxWidth: 28, itemStyle: { color: "#2563eb" }, data: [591, 604, 497, 703, 817, 864] },
          { name: "其他5类油脂原料(万吨)", type: "bar", stack: "feed", barMaxWidth: 28, itemStyle: { color: "#93c5fd" }, data: [868, 1135, 995, 1130, 1230, 1270] },
          { name: "RIN 结转库存 (亿加仑)", type: "line", yAxisIndex: 1, symbolSize: 8, lineStyle: { color: "#dc2626", width: 3 }, itemStyle: { color: "#dc2626" }, data: [null, 38.3, 36.6, 8.0, 0.6, 4.6] },
        ],
      }, true);
    }
  }

  // ==================== TAB 4: BRAZIL & ARGENTINA ====================
  async function loadTabLatam() {
    renderMiniStats("latamStatsStrip", [
      { code: "br_b100_paulinia", label: "巴西 Paulinia B100", dec: 1 },
      { code: "br_b100_araucaria", label: "巴西 Araucaria B100", dec: 1 },
      { code: "ar_sme_fob", label: "阿根廷 SME FOB", dec: 1 },
      { code: "br_sbo_paranagua", label: "巴拉那瓜豆油", dec: 1 },
      { code: "br_margin_b100_sbo", label: "巴西 B100 毛利", dec: 1 },
      { code: "ar_margin_sme_sbo", label: "阿根廷 SME 毛利", dec: 1 },
    ]);

    const pCodes = ["br_b100_paulinia", "br_b100_araucaria", "br_b100_senador", "ar_sme_fob", "br_sbo_paranagua", "ar_sbo_upriver"];
    const mCodes = ["br_spread_b100_sbo", "br_margin_b100_sbo", "ar_spread_sme_sbo", "ar_margin_sme_sbo"];
    const fCodes = state.latamFeedMode === "basis" ? ["br_sbo_paranagua_diff", "ar_sbo_diff"] : ["br_sbo_sp_brl", "br_tallow_sp_brl"];
    const eCodes = ["br_rd_south_40kt", "br_saf_south_40kt", "br_tallow_fob", "br_eth_anh_fob"];

    const [dP, dM, dF, dE] = await Promise.all([
      fetchSeries(pCodes, "usd_t"),
      fetchSeries(mCodes),
      fetchSeries(fCodes),
      fetchSeries(eCodes),
    ]);

    getChart("chartLatamPrices").setOption(
      lineChartOpt(
        dP.dates,
        pCodes.filter((c) => dP.series[c]).map((c) => ({ name: dP.series[c].meta.name_zh, data: dP.series[c].values })),
        { yName: "折算 $/t" }
      ),
      true
    );

    getChart("chartLatamMargins").setOption(
      lineChartOpt(
        dM.dates,
        mCodes.filter((c) => dM.series[c]).map((c, idx) => ({ name: dM.series[c].meta.name_zh, data: dM.series[c].values, markZero: idx === 0 })),
        { yName: "$/t" }
      ),
      true
    );

    getChart("chartLatamFeeds").setOption(
      lineChartOpt(
        dF.dates,
        fCodes.filter((c) => dF.series[c]).map((c, idx) => ({ name: dF.series[c].meta.name_zh, data: dF.series[c].values, markZero: state.latamFeedMode === "basis" && idx === 0 })),
        { yName: state.latamFeedMode === "basis" ? "¢/lb" : "BRL/t" }
      ),
      true
    );

    const eSeries = [];
    ["br_rd_south_40kt", "br_saf_south_40kt", "br_tallow_fob"].forEach((c) => {
      if (dE.series[c]) eSeries.push({ name: dE.series[c].meta.name_zh, data: dE.series[c].values, yAxisIndex: 0 });
    });
    if (dE.series.br_eth_anh_fob) {
      eSeries.push({ name: "巴西无水乙醇 ($/m³ 右)", data: dE.series.br_eth_anh_fob.values, yAxisIndex: 1, lineStyle: { width: 2, type: "dashed" } });
    }
    getChart("chartLatamExtra").setOption(lineChartOpt(dE.dates, eSeries, { yName: "$/t", y2Name: "乙醇 $/m³" }), true);
  }

  // ==================== TAB 5: CHINA ====================
  async function loadTabChina() {
    renderMiniStats("cnStatsStrip", [
      { code: "cn_ucome_fob", label: "中国 UCOME FOB", dec: 0 },
      { code: "cn_hvo2_fob", label: "中国 HVO II FOB", dec: 0 },
      { code: "cn_saf_fob", label: "中国 SAF FOB", dec: 0 },
      { code: "cn_uco_fob", label: "中国 UCO FOB", dec: 0 },
      { code: "cn_uco_dap_cny", label: "国内 UCO 含税", dec: 0 },
      { code: "cn_margin_hvo2", label: "中国 HVO II 毛利", dec: 1 },
    ]);

    const pCodes = ["cn_ucome_fob", "cn_hvo2_fob", "cn_hvo4_fob", "cn_saf_fob", "cn_b24_gz"];
    const mCodes = ["cn_margin_ucome", "cn_margin_hvo2", "cn_margin_saf", "cn_spread_saf_hvo2"];
    const fCodes =
      state.cnFeedMode === "usd"
        ? ["cn_uco_fob", "cn_uco_hydro_fob", "cn_uco_epa_fob", "cn_uco_dap_usd", "cn_uco_hydro_dap_usd", "cn_bg_dap_usd"]
        : ["cn_uco_dap_cny", "cn_uco_hydro_dap_cny", "cn_bg_dap_cny"];
    const aCodes = ["arb_eu_cn_hvo2", "arb_eu_cn_ucome", "arb_eu_cn_uco", "arb_eu_cn_saf", "cn_spread_uco_fob_dap"];

    const [dP, dM, dF, dA] = await Promise.all([
      fetchSeries(pCodes),
      fetchSeries(mCodes),
      fetchSeries(fCodes),
      fetchSeries(aCodes),
    ]);

    getChart("chartCnProducts").setOption(
      lineChartOpt(dP.dates, pCodes.filter((c) => dP.series[c]).map((c) => ({ name: dP.series[c].meta.name_zh, data: dP.series[c].values })), { yName: "$/t" }),
      true
    );
    getChart("chartCnMargins").setOption(
      lineChartOpt(dM.dates, mCodes.filter((c) => dM.series[c]).map((c, idx) => ({ name: dM.series[c].meta.name_zh, data: dM.series[c].values, markZero: idx === 0 })), { yName: "$/t" }),
      true
    );
    getChart("chartCnFeeds").setOption(
      lineChartOpt(dF.dates, fCodes.filter((c) => dF.series[c]).map((c) => ({ name: dF.series[c].meta.name_zh, data: dF.series[c].values })), { yName: state.cnFeedMode === "usd" ? "$/t" : "CNY/t" }),
      true
    );
    getChart("chartCnArb").setOption(
      lineChartOpt(dA.dates, aCodes.filter((c) => dA.series[c]).map((c, idx) => ({ name: dA.series[c].meta.name_zh, data: dA.series[c].values, markZero: idx === 0 })), { yName: "$/t" }),
      true
    );
  }

  // ==================== TAB 6: SOUTHEAST ASIA ====================
  async function loadTabSea() {
    renderMiniStats("seaStatsStrip", [
      { code: "sea_ucome_fob", label: "马六甲 UCOME", dec: 0 },
      { code: "sea_hvo2_fob", label: "马六甲 HVO II", dec: 0 },
      { code: "sea_saf_red_fob", label: "马六甲 RED SAF", dec: 0 },
      { code: "sea_pogo", label: "POGO (棕油−柴油)", dec: 1 },
      { code: "sea_bogo", label: "BOGO (豆油−柴油)", dec: 1 },
      { code: "sea_pome_my_fob", label: "马来 POME 废油", dec: 0 },
    ]);

    const pCodes = ["sea_ucome_fob", "sea_hvo2_fob", "sea_saf_red_fob", "sea_saf_corsia_fob", "sea_b24_sg", "sea_b30_sg"];
    const pogoCodes = ["sea_pogo", "sea_bogo"];
    const fCodes = ["sea_palm_olein_fob", "sea_bmd_palm_m3", "sea_uco_fob", "sea_uco_epa_fob", "sea_pome_my_fob", "sea_pome_id_ref_fob", "sea_pfad_my_fob"];
    const mCodes = ["sea_margin_ucome", "sea_margin_hvo2", "sea_margin_saf", "arb_sea_cn_hvo2", "arb_sea_cn_ucome"];

    const [dP, dPogo, dF, dM] = await Promise.all([
      fetchSeries(pCodes),
      fetchSeries(pogoCodes),
      fetchSeries(fCodes),
      fetchSeries(mCodes),
    ]);

    getChart("chartSeaProducts").setOption(
      lineChartOpt(dP.dates, pCodes.filter((c) => dP.series[c]).map((c) => ({ name: dP.series[c].meta.name_zh, data: dP.series[c].values })), { yName: "$/t" }),
      true
    );
    getChart("chartSeaPogo").setOption(
      lineChartOpt(
        dPogo.dates,
        [
          dPogo.series.sea_pogo ? { name: "POGO (棕榈油 − 柴油 $/t)", data: dPogo.series.sea_pogo.values, color: "#0d9488", areaStyle: { opacity: 0.1 }, markZero: true } : null,
          dPogo.series.sea_bogo ? { name: "BOGO (豆油 − 柴油 $/t)", data: dPogo.series.sea_bogo.values, color: "#d97706" } : null,
        ].filter(Boolean),
        { yName: "$/t" }
      ),
      true
    );
    getChart("chartSeaFeeds").setOption(
      lineChartOpt(dF.dates, fCodes.filter((c) => dF.series[c]).map((c) => ({ name: dF.series[c].meta.name_zh, data: dF.series[c].values })), { yName: "$/t" }),
      true
    );
    getChart("chartSeaMargins").setOption(
      lineChartOpt(dM.dates, mCodes.filter((c) => dM.series[c]).map((c, idx) => ({ name: dM.series[c].meta.name_zh, data: dM.series[c].values, markZero: idx === 0 })), { yName: "$/t" }),
      true
    );
  }

  // ==================== TAB 7: GLOBAL MARGINS & CALCULATOR ====================
  async function loadTabMargins() {
    const codes =
      state.marginCompMode === "hefa"
        ? ["eu_margin_hvo2", "us_rd_margin_avg", "us_rd_margin_uco", "us_margin_rd_canola", "cn_margin_hvo2", "sea_margin_hvo2", "eu_margin_saf", "cn_margin_saf"]
        : ["eu_margin_rme", "eu_margin_ucome", "us_margin_bd_sbo", "us_margin_bd_canola", "br_margin_b100_sbo", "ar_margin_sme_sbo", "cn_margin_ucome", "sea_margin_ucome"];

    const data = await fetchSeries(codes, "usd_t");
    getChart("chartGlobalMarginComp").setOption(
      lineChartOpt(
        data.dates,
        codes.filter((c) => data.series[c]).map((c, idx) => ({ name: data.series[c].meta.name_zh, data: data.series[c].values, markZero: idx === 0 })),
        { yName: "折算 $/t" }
      ),
      true
    );

    const rows = state.overview.catalog.filter((x) => x.category === "margin" || (x.category === "spread" && x.region !== "GLOBAL"));
    $("#allMarginsTableBody").innerHTML = rows
      .map(
        (k) => `
        <tr class="clickable" data-modal-code="${k.code}">
          <td>${regionBadge(k.region)}</td>
          <td><b>${k.name_zh}</b></td>
          <td style="font-size:11.5px;color:#64748b;">${k.formula || k.name_en}</td>
          <td class="c">${k.unit}</td>
          <td class="r num ${chgClass(k.latest)}">${fmtSigned(k.latest, 2)}</td>
          <td class="r num ${chgClass(k.chg)}">${fmtSigned(k.chg, 2)}</td>
          <td class="r num">${k.usd_t != null ? fmtSigned(k.usd_t, 1) : "--"}</td>
          <td class="r num">${fmtNum(k.avg30, 1)}</td>
          <td class="r num">${fmtNum(k.min, 1)} ~ ${fmtNum(k.max, 1)}</td>
          <td class="c">${pctBarHtml(k.pct)}</td>
        </tr>`
      )
      .join("");
    $("#allMarginsTableBody").querySelectorAll("tr").forEach((tr) => {
      tr.addEventListener("click", () => openTrendModal([tr.dataset.modalCode]));
    });
  }

  function applyCalcPreset(key) {
    const k = state.overview.kpis;
    const val = (code, def, usdt = false) => {
      const obj = k[code];
      if (!obj) return def;
      return Math.round(usdt && obj.usd_t != null ? obj.usd_t : obj.latest);
    };
    const presets = {
      eu_rme: { prod: val("eu_rme_fob", 1671), feed: val("eu_rso_usd", 1372), yield: 1.02, proc: 110, freight: 0, tariff: 0, byp: 45, sub: 0, pLbl: "欧洲 RME ARA", fLbl: "荷兰 RSO ($/t)" },
      eu_hvo: { prod: val("eu_hvo2_fob", 2145), feed: val("eu_uco_hydro_ara", 1335), yield: 1.18, proc: 180, freight: 0, tariff: 0, byp: 60, sub: 0, pLbl: "欧洲 HVO II ARA", fLbl: "欧洲加氢 UCO" },
      cn_ucome: { prod: val("cn_ucome_fob", 1150), feed: val("cn_uco_dap_usd", 996), yield: 1.05, proc: 110, freight: 0, tariff: 0, byp: 40, sub: 0, pLbl: "中国 UCOME FOB", fLbl: "国内 UCO 到港($)" },
      cn_hvo_eu: { prod: val("eu_hvo2_fob", 2145), feed: val("cn_uco_hydro_dap_usd", 1048), yield: 1.18, proc: 165, freight: 115, tariff: 23.7, byp: 55, sub: 0, pLbl: "欧洲 HVO II ARA", fLbl: "中国加氢 UCO 到港($)" },
      sea_hvo_eu: { prod: val("eu_hvo2_fob", 2145), feed: val("sea_uco_hydro_fob", 1100), yield: 1.18, proc: 170, freight: 105, tariff: 0, byp: 55, sub: 0, pLbl: "欧洲 HVO II ARA", fLbl: "马六甲加氢 UCO" },
      br_b100: { prod: val("br_b100_paulinia", 1196, true), feed: val("br_sbo_paranagua", 1172), yield: 1.02, proc: 95, freight: 0, tariff: 0, byp: 45, sub: 0, pLbl: "巴西 Paulinia B100($/t)", fLbl: "巴拉那瓜豆油" },
      ar_sme: { prod: val("ar_sme_fob", 1154), feed: val("ar_sbo_upriver", 1145), yield: 1.02, proc: 90, freight: 0, tariff: 0, byp: 45, sub: 0, pLbl: "阿根廷 SME FOB", fLbl: "阿根廷豆油 Upriver" },
    };
    const p = presets[key] || presets.eu_rme;
    $("#cProdPrice").value = p.prod;
    $("#cFeedPrice").value = p.feed;
    $("#cYield").value = p.yield;
    $("#cProcFee").value = p.proc;
    $("#cFreight").value = p.freight;
    $("#cTariffPct").value = p.tariff;
    $("#cByproduct").value = p.byp;
    $("#cSubsidy").value = p.sub;
    $("#lblProdHint").textContent = p.pLbl;
    $("#lblFeedHint").textContent = p.fLbl;
    recalcMargin();
  }

  function recalcMargin() {
    const prod = parseFloat($("#cProdPrice").value) || 0;
    const feed = parseFloat($("#cFeedPrice").value) || 0;
    const yld = parseFloat($("#cYield").value) || 1;
    const proc = parseFloat($("#cProcFee").value) || 0;
    const freight = parseFloat($("#cFreight").value) || 0;
    const tariff = parseFloat($("#cTariffPct").value) || 0;
    const byp = parseFloat($("#cByproduct").value) || 0;
    const sub = parseFloat($("#cSubsidy").value) || 0;

    const netRev = prod * (1 - tariff / 100.0) + byp + sub;
    const feedCost = feed * yld;
    const totalCost = feedCost + proc + freight;
    const netMargin = netRev - totalCost;
    const marginPct = prod > 0 ? (netMargin / prod) * 100 : 0;
    const beFeed = yld > 0 ? (netRev - proc - freight) / yld : 0;
    const safety = beFeed - feed;

    $("#calcNetMargin").textContent = fmtSigned(netMargin, 1);
    $("#calcNetMargin").className = `calc-metric-val num ${chgClass(netMargin)}`;
    $("#calcMarginPct").textContent = `净利率 ${fmtSigned(marginPct, 1)}% · 净营收 $${fmtNum(netRev, 0)}`;
    const box1 = $("#calcResBox1");
    box1.className = "calc-metric " + (netMargin >= 0 ? "highlight-pos" : "highlight-neg");

    $("#calcTotalCost").textContent = `$${fmtNum(totalCost, 1)}`;
    $("#calcFeedCostSub").textContent = `原料 $${fmtNum(feedCost, 0)} + 加工/运 $${fmtNum(proc + freight, 0)}`;
    $("#calcBreakevenFeed").textContent = `$${fmtNum(beFeed, 1)}`;
    $("#calcBreakevenSub").textContent = `原料安全边际 ${fmtSigned(safety, 1)} $/t`;
  }

  // ==================== TAB 8: DATA EXPLORER & NEWS ====================
  function buildQuoteParams() {
    const p = new URLSearchParams();
    p.set("region", $("#qRegion").value);
    p.set("category", $("#qCategory").value);
    p.set("keyword", $("#qKeyword").value.trim());
    p.set("date_from", $("#qFrom").value);
    p.set("date_to", $("#qTo").value);
    p.set("page", String(state.qPage));
    p.set("page_size", String(state.qPageSize));
    return p;
  }

  async function loadQuotes() {
    const p = buildQuoteParams();
    const res = await apiGet(`/api/quotes?${p.toString()}`);
    state.qTotal = res.total;
    const totalPages = Math.max(1, Math.ceil(res.total / state.qPageSize));
    $("#quoteTotalLabel").textContent = `共 ${res.total.toLocaleString()} 条日频记录`;
    $("#quotePagerInfo").textContent = `第 ${(state.qPage - 1) * state.qPageSize + 1} - ${Math.min(state.qPage * state.qPageSize, res.total)} 条 / 共 ${res.total.toLocaleString()} 条`;
    $("#quotePageNum").textContent = `${state.qPage} / ${totalPages}`;
    $("#btnPrevPage").disabled = state.qPage <= 1;
    $("#btnNextPage").disabled = state.qPage >= totalPages;

    $("#quoteTableBody").innerHTML = res.rows
      .map(
        (r) => `
        <tr class="clickable" data-modal-code="${r.code}">
          <td class="num">${r.trade_date}</td>
          <td>${regionBadge(r.region)}</td>
          <td><b>${r.name_zh}</b> <span style="font-size:11px;color:#94a3b8;">${r.name_en || ""}</span></td>
          <td class="r num">${r.bid != null ? fmtNum(r.bid, 2) : "--"}</td>
          <td class="r num">${r.ask != null ? fmtNum(r.ask, 2) : "--"}</td>
          <td class="r num"><b>${fmtNum(r.mid, 2)}</b></td>
          <td class="r num ${chgClass(r.chg)}">${fmtSigned(r.chg, 2)}</td>
          <td class="c">${r.unit}</td>
          <td class="r num">${r.usd_t != null ? fmtNum(r.usd_t, 1) : "--"}</td>
          <td style="font-size:11px;color:#64748b;">${r.source_report}</td>
        </tr>`
      )
      .join("");
    $("#quoteTableBody").querySelectorAll("tr").forEach((tr) => {
      tr.addEventListener("click", () => openTrendModal([tr.dataset.modalCode]));
    });
  }

  async function loadNews() {
    const p = new URLSearchParams();
    p.set("region", $("#nRegion").value);
    p.set("keyword", $("#nKeyword").value.trim());
    p.set("limit", "100");
    const res = await apiGet(`/api/news?${p.toString()}`);
    $("#newsTotalLabel").textContent = `共 ${res.total} 条市场要点（显示最新 ${res.rows.length} 条）`;
    $("#newsList").innerHTML = res.rows
      .map(
        (n) => `
        <div class="news-item">
          <div class="news-meta-col">
            <span class="news-date num">${n.trade_date}</span>
            ${regionBadge(n.region)}
            <span class="news-src-tag">${n.source}</span>
          </div>
          <div class="news-body-col">
            <div class="news-title">${n.headline}</div>
            <div class="news-summary">${n.summary || ""}</div>
          </div>
        </div>`
      )
      .join("");
  }

  // ==================== TAB 1: DAILY PRICE ACTION & ARGUS BRIEFING ====================
  function escHtml(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function shortCodeLabel(code) {
    const k = state.overview && state.overview.kpis ? state.overview.kpis[code] : null;
    if (!k) return code;
    return k.name_zh.replace(/\s*\([^)]*\)/g, "").trim();
  }

  function matrixSignalHtml(tab, row) {
    const chg = row.chg;
    const v = row.mid;
    if (chg === null || chg === undefined || chg === 0) {
      return '<span class="sig-pill sig-fl">持平</span>';
    }
    if (tab === "margins") {
      if (chg > 0) return v >= 0 ? '<span class="sig-pill sig-up">盈利扩张</span>' : '<span class="sig-pill sig-up">亏损收窄</span>';
      return v >= 0 ? '<span class="sig-pill sig-dn">利润压缩</span>' : '<span class="sig-pill sig-dn">亏损加深</span>';
    }
    if (tab === "credits") {
      return chg > 0 ? '<span class="sig-pill sig-up">票价走强</span>' : '<span class="sig-pill sig-dn">票价承压</span>';
    }
    return chg > 0 ? '<span class="sig-pill sig-up">价差走阔</span>' : '<span class="sig-pill sig-dn">价差收窄</span>';
  }

  function toneBadgeHtml(tone) {
    if (tone === "bullish") return '<span class="sig-pill sig-up">偏强</span>';
    if (tone === "bearish") return '<span class="sig-pill sig-dn">偏弱</span>';
    return '<span class="sig-pill sig-fl">分化</span>';
  }

  async function buildFallbackDailyFromApi(dt) {
    const [qRes, nRes] = await Promise.all([
      apiGet(`/api/quotes?date_from=${encodeURIComponent(dt)}&date_to=${encodeURIComponent(dt)}&page_size=200`),
      apiGet(`/api/news`),
    ]);
    const rows = qRes.rows || [];
    const kpis = (state.overview && state.overview.kpis) || {};
    const toItem = (r) => {
      const mid = r.mid !== null && r.mid !== undefined ? Number(r.mid) : null;
      const chg = r.chg !== null && r.chg !== undefined ? Number(r.chg) : null;
      const prev = mid !== null && chg !== null ? +(mid - chg).toFixed(2) : null;
      const pct_chg = chg !== null && prev && Math.abs(prev) > 1e-6 ? +((chg * 100) / Math.abs(prev)).toFixed(2) : null;
      const cat = r.category || "";
      const bucket = ["biodiesel", "hvo_rd", "saf", "marine", "ethanol"].includes(cat)
        ? "fuel"
        : ["feedstock", "energy"].includes(cat)
        ? "feedstock"
        : cat === "credit"
        ? "credit"
        : "margin_spread";
      return {
        code: r.code,
        name_zh: r.name_zh,
        name_en: r.name_en,
        region: r.region,
        category: cat,
        bucket,
        unit: r.unit,
        prev,
        mid,
        chg,
        pct_chg,
        usd_t: r.usd_t !== null && r.usd_t !== undefined ? Number(r.usd_t) : null,
        pct_2026: kpis[r.code] ? kpis[r.code].pct : null,
      };
    };
    const allItems = rows.map(toItem).filter((x) => x.mid !== null);
    const nonDerived = allItems.filter((x) => !["margin", "spread"].includes(x.category));
    const valid = nonDerived.filter((x) => x.chg !== null && x.pct_chg !== null);
    const up = valid.filter((x) => x.chg > 0).sort((a, b) => b.pct_chg - a.pct_chg);
    const dn = valid.filter((x) => x.chg < 0).sort((a, b) => a.pct_chg - b.pct_chg);
    const dayNews = (nRes.items || []).filter((n) => n.trade_date === dt);
    const idxEntry = (state.dailyIndex && state.dailyIndex.items || []).find((x) => x.trade_date === dt);
    return {
      trade_date: dt,
      weekday: idxEntry ? idxEntry.weekday : "",
      is_curated: false,
      sentiment: idxEntry ? idxEntry.sentiment : "mixed",
      sentiment_label: idxEntry ? idxEntry.sentiment_label : "历史日度快照",
      sources: ["Argus 2026 历史数据库"],
      headline: idxEntry ? idxEntry.headline : `${dt} 全球生物燃料日度快照`,
      executive_summary: `${dt} 历史交易日快照：共收录 ${allItems.length} 项报价与衍生指标，上涨 ${up.length} 项，下跌 ${dn.length} 项。`,
      pulse: {
        up_count: up.length,
        down_count: dn.length,
        flat_count: Math.max(0, nonDerived.length - up.length - dn.length),
        top_up: up[0] ? `${up[0].name_zh.split("(")[0].trim()} ${fmtSigned(up[0].chg)} (${fmtSigned(up[0].pct_chg, 1)}%)` : "--",
        top_down: dn[0] ? `${dn[0].name_zh.split("(")[0].trim()} ${fmtSigned(dn[0].chg)} (${fmtSigned(dn[0].pct_chg, 1)}%)` : "--",
        arb_full_open: 0,
        arb_part_open: 0,
        arb_total: 0,
        event_count: dayNews.length,
      },
      top_movers: [...valid].sort((a, b) => Math.abs(b.pct_chg) - Math.abs(a.pct_chg)).slice(0, 18),
      core_benchmarks: nonDerived,
      matrices: {
        margins: allItems.filter((x) => x.category === "margin"),
        spreads: allItems.filter((x) => x.category === "spread" && !x.code.startsWith("arb_")),
        arbs: allItems.filter((x) => x.code.startsWith("arb_")),
        credits: allItems.filter((x) => x.category === "credit"),
      },
      regional_commentary: [],
      events: dayNews.map((nw, i) => ({
        id: `ev-${dt}-${i}`,
        region: nw.region || "GLOBAL",
        category: nw.source || "Argus 要闻",
        impact: "neutral",
        impact_label: "Argus 原始要闻",
        title: nw.headline || "",
        detail: nw.summary || nw.headline || "",
        desk_takeaway: "点击下方全表任意品种行即可调出对应历史曲线。",
        related_codes: [],
      })),
    };
  }

  async function loadTabDaily() {
    if (!state.dailyIndex) {
      state.dailyIndex = await apiGet(`/briefings/index.json?t=${Date.now()}`);
    }
    const idx = state.dailyIndex;
    const items = idx.items || [];
    $("#dailyArchiveStat").textContent = `📚 已归档 ${idx.total_days} 个交易日 · 精编深度点评 ${idx.curated_days} 期`;

    const sel = $("#dailyDateSelect");
    sel.innerHTML = items
      .map((it) => `<option value="${it.trade_date}">${it.is_curated ? "★ " : ""}${it.trade_date} (${it.weekday}) ${it.is_curated ? "· 深度点评" : ""}</option>`)
      .join("");

    const targetDate = state.dailyDate && items.some((x) => x.trade_date === state.dailyDate)
      ? state.dailyDate
      : idx.latest_date;

    renderDailyArchiveTable();
    if (targetDate) {
      await selectDailyDate(targetDate);
    }
  }

  function renderDailyRecentPills() {
    const items = (state.dailyIndex && state.dailyIndex.items) || [];
    const recent = items.slice(0, 7);
    const wrap = $("#dailyRecentPills");
    wrap.innerHTML = recent
      .map((it) => {
        const cls = ["date-pill", it.is_curated ? "curated" : "", it.trade_date === state.dailyDate ? "active" : ""]
          .filter(Boolean)
          .join(" ");
        return `<button class="${cls}" data-dt="${it.trade_date}">${it.is_curated ? "★ " : ""}${it.trade_date}</button>`;
      })
      .join("");
    wrap.querySelectorAll(".date-pill").forEach((btn) => {
      btn.addEventListener("click", () => selectDailyDate(btn.dataset.dt));
    });
  }

  async function selectDailyDate(dt) {
    if (!dt) return;
    state.dailyDate = dt;
    $("#dailyDateSelect").value = dt;
    renderDailyRecentPills();

    const items = (state.dailyIndex && state.dailyIndex.items) || [];
    const pos = items.findIndex((x) => x.trade_date === dt);
    $("#btnDailyPrev").disabled = pos < 0 || pos >= items.length - 1;
    $("#btnDailyNext").disabled = pos <= 0;

    const meta = pos >= 0 ? items[pos] : null;
    try {
      if (meta && meta.has_static) {
        state.dailyData = await apiGet(`/briefings/${encodeURIComponent(dt)}.json?t=${Date.now()}`);
      } else {
        state.dailyData = await buildFallbackDailyFromApi(dt);
      }
      renderDailyView();
    } catch (e) {
      console.error(e);
      showToast("加载日度点评失败: " + e.message, 3200);
    }
  }

  function renderDailyView() {
    renderDailyHero();
    renderDailyMoversChart();
    renderDailyMatrix();
    renderDailyEvents();
    renderDailyRegionalDesk();
    renderDailyBenchTable();
    renderDailyArchiveTable();
  }

  function renderDailyHero() {
    const d = state.dailyData;
    if (!d) return;
    const toneCls = d.sentiment === "bullish" ? "hero-tone-bullish" : d.sentiment === "bearish" ? "hero-tone-bearish" : "hero-tone-mixed";
    const srcHtml = (d.sources || []).map((s) => `<span class="hero-src-tag">${escHtml(s)}</span>`).join("");
    $("#dailyHeroMeta").innerHTML = `
      <span class="hero-date-tag">📅 ${escHtml(d.trade_date)} · ${escHtml(d.weekday || "")}</span>
      ${d.is_curated ? '<span class="hero-curated-tag">★ Argus 精编深度点评</span>' : '<span class="hero-auto-tag">📊 历史自动快照</span>'}
      <span class="hero-tone-pill ${toneCls}">${escHtml(d.sentiment_label || "")}</span>
      ${srcHtml}
    `;
    $("#dailyHeroTitle").textContent = d.headline || "";
    $("#dailyHeroSummary").textContent = d.executive_summary || "";

    const p = d.pulse || {};
    const tot = Math.max(1, (p.up_count || 0) + (p.down_count || 0) + (p.flat_count || 0));
    const upPct = ((p.up_count || 0) * 100 / tot).toFixed(1);
    const flPct = ((p.flat_count || 0) * 100 / tot).toFixed(1);
    const dnPct = ((p.down_count || 0) * 100 / tot).toFixed(1);
    const arbTxt = p.arb_total
      ? `海运整船 ${p.arb_full_open}/${p.arb_total} 开启 · 拼船 ${p.arb_part_open}/${p.arb_total}`
      : `归档重点事件 ${p.event_count || 0} 条`;

    $("#dailyPulseGrid").innerHTML = `
      <div class="pulse-box">
        <div class="pulse-lbl">核心品种涨跌广度</div>
        <div class="pulse-val num"><span class="p-up">▲ ${p.up_count || 0} 涨</span> · <span class="p-dn">▼ ${p.down_count || 0} 跌</span> · <span class="p-fl">${p.flat_count || 0} 平</span></div>
        <div class="breadth-bar">
          <div class="breadth-up" style="width:${upPct}%"></div>
          <div class="breadth-flat" style="width:${flPct}%"></div>
          <div class="breadth-dn" style="width:${dnPct}%"></div>
        </div>
      </div>
      <div class="pulse-box">
        <div class="pulse-lbl">当日领涨品种</div>
        <div class="pulse-val num"><span class="p-up">${escHtml(p.top_up || "--")}</span></div>
      </div>
      <div class="pulse-box">
        <div class="pulse-lbl">当日领跌品种</div>
        <div class="pulse-val num"><span class="p-dn">${escHtml(p.top_down || "--")}</span></div>
      </div>
      <div class="pulse-box">
        <div class="pulse-lbl">跨区套利与事件监测</div>
        <div class="pulse-val num">${escHtml(arbTxt)}${p.arb_total ? ` · ${p.event_count || 0} 条事件` : ""}</div>
      </div>
    `;
  }

  function renderDailyMoversChart() {
    const d = state.dailyData;
    if (!d) return;
    const bucket = state.dailyMoverBucket;
    let pool = (d.core_benchmarks || []).filter((r) => r.chg !== null && r.pct_chg !== null);
    if (bucket !== "all") {
      pool = pool.filter((r) => r.bucket === bucket);
    }
    pool.sort((a, b) => Math.abs(b.pct_chg) - Math.abs(a.pct_chg));
    const top = pool.slice(0, 14).sort((a, b) => a.pct_chg - b.pct_chg);

    $("#dailyMoverSub").textContent = `${d.trade_date} 日涨跌幅(%) · 点击任意柱条查看历史走势`;
    const ch = getChart("chartDailyMovers");
    if (!ch) return;
    if (!top.length) {
      ch.clear();
      return;
    }

    ch.setOption({
      animationDuration: 300,
      tooltip: {
        trigger: "axis",
        axisPointer: { type: "shadow" },
        confine: true,
        backgroundColor: "rgba(15,23,42,0.94)",
        borderColor: "#334155",
        textStyle: { color: "#f8fafc", fontSize: 12 },
        formatter: (params) => {
          const item = top[params[0].dataIndex];
          const zStr = item.zscore_20d !== null && item.zscore_20d !== undefined ? ` · 20日波动: <b>${fmtSigned(item.zscore_20d, 2)}σ</b>` : "";
          return `<b>${item.name_zh}</b><br/>当日价: <b>${fmtNum(item.mid, 2)} ${item.unit}</b><br/>日变动: <b>${fmtSigned(item.chg, 2)} ${item.unit} (${fmtSigned(item.pct_chg, 2)}%)</b><br/>2026分位: ${item.pct_2026 !== null ? item.pct_2026 + "%" : "--"}${zStr}`;
        },
      },
      grid: { left: 156, right: 100, top: 14, bottom: 26 },
      xAxis: {
        type: "value",
        axisLabel: { color: "#64748b", fontSize: 11, formatter: "{value}%" },
        splitLine: { lineStyle: { color: "#f1f5f9" } },
      },
      yAxis: {
        type: "category",
        data: top.map((r) => {
          const clean = r.name_zh.replace(/\s*\([^)]*\)/g, "").trim();
          return clean.length > 13 ? clean.slice(0, 12) + "…" : clean;
        }),
        axisLabel: { color: "#1e293b", fontSize: 11.5, fontWeight: 600 },
        axisLine: { lineStyle: { color: "#cbd5e1" } },
      },
      series: [
        {
          type: "bar",
          barWidth: 16,
          data: top.map((r) => ({
            value: r.pct_chg,
            itemStyle: {
              color: r.pct_chg >= 0 ? "#d93025" : "#15803d",
              borderRadius: r.pct_chg >= 0 ? [0, 4, 4, 0] : [4, 0, 0, 4],
            },
          })),
          label: {
            show: true,
            position: "right",
            fontSize: 11,
            fontWeight: 700,
            color: "#334155",
            formatter: (p) => {
              const r = top[p.dataIndex];
              return `${r.pct_chg >= 0 ? "+" : ""}${r.pct_chg.toFixed(1)}% (${fmtSigned(r.chg, 1)})`;
            },
          },
        },
      ],
    }, true);

    ch.off("click");
    ch.on("click", (params) => {
      const r = top[params.dataIndex];
      if (r && r.code) openTrendModal([r.code]);
    });
  }

  function renderDailyMatrix() {
    const d = state.dailyData;
    if (!d) return;
    const tab = state.dailyMatrixTab;
    const rows = (d.matrices && d.matrices[tab]) || [];
    const tabNames = { margins: "加工利润", spreads: "核心价差", arbs: "跨区套利", credits: "碳票与 RIN" };
    $("#dailyMatrixSub").textContent = `${d.trade_date} ${tabNames[tab] || ""} · 共 ${rows.length} 项（点击行弹出历史走势）`;
    const tbody = $("#dailyMatrixBody");
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="c flat" style="padding:20px;">当日暂无该分类数据</td></tr>';
      return;
    }
    tbody.innerHTML = rows
      .map((r) => `
        <tr class="clickable" data-code="${r.code}">
          <td><strong>${escHtml(r.name_zh)}</strong> <span class="flat" style="font-size:10.5px;">${escHtml(r.unit)}</span></td>
          <td class="c">${regionBadge(r.region)}</td>
          <td class="r num"><b>${fmtNum(r.mid, 2)}</b></td>
          <td class="r num ${chgClass(r.chg)}">${fmtSigned(r.chg, 2)}</td>
          <td class="r num ${chgClass(r.pct_chg)}">${r.pct_chg !== null && r.pct_chg !== undefined ? fmtSigned(r.pct_chg, 1) + "%" : "--"}</td>
          <td class="c">${pctBarHtml(r.pct_2026)}</td>
          <td class="c">${matrixSignalHtml(tab, r)}</td>
        </tr>
      `)
      .join("");
    tbody.querySelectorAll("tr.clickable").forEach((tr) => {
      tr.addEventListener("click", () => openTrendModal([tr.dataset.code]));
    });
  }

  function renderDailyEvents() {
    const d = state.dailyData;
    if (!d) return;
    const f = state.dailyEventFilter;
    let evs = d.events || [];
    if (f === "bearish") evs = evs.filter((e) => e.impact === "bearish");
    else if (f === "bullish") evs = evs.filter((e) => e.impact === "bullish");
    else if (f === "mixed") evs = evs.filter((e) => e.impact === "mixed" || e.impact === "neutral");

    $("#dailyEventsSub").textContent = `${d.trade_date} 共 ${evs.length} 条重点事件 · 点击下方关联品种直接打开走势图`;
    const grid = $("#dailyEventsGrid");
    if (!evs.length) {
      grid.innerHTML = '<div class="flat" style="padding:18px;grid-column:1/-1;text-align:center;">该筛选条件下当日暂无归档事件</div>';
      return;
    }
    grid.innerHTML = evs
      .map((ev) => {
        const imp = ev.impact || "neutral";
        const pills = (ev.related_codes || [])
          .map((c) => `<button class="code-link-pill" data-code="${escHtml(c)}" title="查看 ${escHtml(c)} 历史曲线">📈 ${escHtml(shortCodeLabel(c))}</button>`)
          .join("");
        return `
          <article class="event-card imp-${imp}">
            <div class="event-top">
              ${regionBadge(ev.region || "GLOBAL")}
              <span class="ev-cat-tag">${escHtml(ev.category || "市场动态")}</span>
              <span class="ev-imp-tag ev-imp-${imp}">${escHtml(ev.impact_label || "重点关注")}</span>
            </div>
            <div class="event-title">${escHtml(ev.title)}</div>
            <div class="event-detail">${escHtml(ev.detail)}</div>
            ${ev.desk_takeaway ? `<div class="event-takeaway"><strong>🎯 交易台研判：</strong>${escHtml(ev.desk_takeaway)}</div>` : ""}
            ${pills ? `<div class="event-codes">${pills}</div>` : ""}
          </article>
        `;
      })
      .join("");
    grid.querySelectorAll(".code-link-pill").forEach((btn) => {
      btn.addEventListener("click", () => openTrendModal([btn.dataset.code]));
    });
  }

  function renderDailyRegionalDesk() {
    const d = state.dailyData;
    const grid = $("#dailyRegionalDesk");
    if (!d || !(d.regional_commentary && d.regional_commentary.length)) {
      grid.innerHTML = "";
      return;
    }
    grid.innerHTML = d.regional_commentary
      .map((rc) => {
        const pills = (rc.watch_codes || [])
          .map((c) => `<button class="code-link-pill" data-code="${escHtml(c)}">${escHtml(shortCodeLabel(c))}</button>`)
          .join("");
        return `
          <div class="reg-desk-card reg-${escHtml(rc.region)}">
            <div class="reg-desk-head">
              ${regionBadge(rc.region)}
              ${toneBadgeHtml(rc.tone)}
            </div>
            <div class="reg-desk-title">${escHtml(rc.title)}</div>
            <div class="reg-desk-body">${escHtml(rc.summary)}</div>
            ${pills ? `<div class="event-codes">${pills}</div>` : ""}
          </div>
        `;
      })
      .join("");
    grid.querySelectorAll(".code-link-pill").forEach((btn) => {
      btn.addEventListener("click", () => openTrendModal([btn.dataset.code]));
    });
  }

  function renderDailyBenchTable() {
    const d = state.dailyData;
    if (!d) return;
    const reg = state.dailyRegionFilter;
    let rows = d.core_benchmarks || [];
    if (reg !== "ALL") rows = rows.filter((r) => r.region === reg);
    $("#dailyBenchSub").textContent = `${d.trade_date} 共展示 ${rows.length} 个核心基准报价 · 点击任意行查看历史走势`;
    const tbody = $("#dailyBenchBody");
    if (!rows.length) {
      tbody.innerHTML = '<tr><td colspan="9" class="c flat" style="padding:18px;">当日无对应区域报价</td></tr>';
      return;
    }
    tbody.innerHTML = rows
      .map((r) => `
        <tr class="clickable" data-code="${r.code}">
          <td class="c">${regionBadge(r.region)}</td>
          <td><strong>${escHtml(r.name_zh)}</strong> <span class="flat" style="font-size:10.5px;">${escHtml(r.name_en || "")}</span></td>
          <td class="flat">${escHtml(r.unit)}</td>
          <td class="r num flat">${r.prev !== null && r.prev !== undefined ? fmtNum(r.prev, 2) : "--"}</td>
          <td class="r num"><b>${fmtNum(r.mid, 2)}</b></td>
          <td class="r num ${chgClass(r.chg)}">${fmtSigned(r.chg, 2)}</td>
          <td class="r num ${chgClass(r.pct_chg)}">${r.pct_chg !== null && r.pct_chg !== undefined ? fmtSigned(r.pct_chg, 2) + "%" : "--"}</td>
          <td class="r num">${r.usd_t !== null && r.usd_t !== undefined ? fmtNum(r.usd_t, 1) : "--"}</td>
          <td class="c">${pctBarHtml(r.pct_2026)}</td>
        </tr>
      `)
      .join("");
    tbody.querySelectorAll("tr.clickable").forEach((tr) => {
      tr.addEventListener("click", () => openTrendModal([tr.dataset.code]));
    });
  }

  function renderDailyArchiveTable() {
    const items = (state.dailyIndex && state.dailyIndex.items) || [];
    const mode = state.dailyArchiveMode;
    const q = (state.dailyArchiveQuery || "").trim().toLowerCase();
    let list = items;
    if (mode === "curated") list = list.filter((x) => x.is_curated);
    if (q) {
      list = list.filter((x) =>
        x.trade_date.toLowerCase().includes(q) ||
        (x.headline || "").toLowerCase().includes(q) ||
        (x.top_down || "").toLowerCase().includes(q) ||
        (x.top_up || "").toLowerCase().includes(q)
      );
    }
    if (mode === "recent" && !q) list = list.slice(0, 30);

    const tbody = $("#dailyArchiveTableBody");
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="7" class="c flat" style="padding:18px;">未检索到匹配的归档期次</td></tr>';
      return;
    }
    tbody.innerHTML = list
      .map((it) => {
        const activeCls = it.trade_date === state.dailyDate ? "selected-row" : "";
        const typeBadge = it.is_curated
          ? '<span class="badge badge-cn">★ 精编点评</span>'
          : '<span class="badge badge-neutral">日度快照</span>';
        const toneCls = it.sentiment === "bullish" ? "sig-up" : it.sentiment === "bearish" ? "sig-dn" : "sig-fl";
        const moverShort = it.sentiment === "bullish" ? it.top_up : it.top_down;
        return `
          <tr class="clickable ${activeCls}" data-dt="${it.trade_date}">
            <td class="num"><b>${it.trade_date}</b> <span class="flat">${it.weekday}</span></td>
            <td class="c">${typeBadge}</td>
            <td class="c"><span class="sig-pill ${toneCls}">${escHtml((it.sentiment_label || "").split("·")[0].trim())}</span></td>
            <td>${escHtml(it.headline || "")}</td>
            <td class="c num"><span class="pos">${it.up_count}</span> / <span class="neg">${it.down_count}</span></td>
            <td class="num" style="font-size:11.5px;">${escHtml(moverShort || "--")}</td>
            <td class="c num">${it.event_count || 0}</td>
          </tr>
        `;
      })
      .join("");
    tbody.querySelectorAll("tr.clickable").forEach((tr) => {
      tr.addEventListener("click", () => {
        selectDailyDate(tr.dataset.dt);
        const topEl = $("#tab-daily");
        if (topEl) topEl.scrollIntoView({ behavior: "smooth", block: "start" });
      });
    });
  }

  // ==================== TAB ROUTER ====================
  async function loadActiveTab(force = false) {
    const tab = state.activeTab;
    if (!force && state.loadedTabs[tab]) {
      setTimeout(resizeVisibleCharts, 40);
      return;
    }
    try {
      if (tab === "refined") {
        if (window.loadRefinedTab) await window.loadRefinedTab();
      } else if (tab === "daily") await loadTabDaily();
      else if (tab === "global") await loadTabGlobal();
      else if (tab === "europe") await loadTabEurope();
      else if (tab === "us") await loadTabUs();
      else if (tab === "latam") await loadTabLatam();
      else if (tab === "china") await loadTabChina();
      else if (tab === "sea") await loadTabSea();
      else if (tab === "margins") {
        await loadTabMargins();
        if (!state.loadedTabs._calcInit) {
          applyCalcPreset("eu_rme");
          state.loadedTabs._calcInit = true;
        }
      } else if (tab === "explorer") {
        await Promise.all([loadQuotes(), loadNews()]);
      }
      state.loadedTabs[tab] = true;
      setTimeout(resizeVisibleCharts, 60);
    } catch (e) {
      console.error(e);
      showToast("数据加载失败: " + e.message, 3500);
    }
  }

  // ==================== EVENT BINDINGS ====================
  function bindEvents() {
    // Global range buttons
    $$(".pill-btn[data-range]").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$(".pill-btn[data-range]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state.range = btn.dataset.range;
        state.loadedTabs = { _calcInit: state.loadedTabs._calcInit };
        loadActiveTab(true);
      });
    });

    // One-Click Multi-Source Update Center Modal (Argus Report Update + Feicui AI + Official & Empirical Data)
    const ocuModal = $("#oneClickUpdateModal");
    const refreshBtn = $("#btnOneClickRefresh") || $("#btnRebuild");
    const OCU_DEFAULT_STAGES = [
      { id: "argus_reports", name: "📄 Argus 报告更新（直连网站抓取 + PDF/ZIP 解析）" },
      { id: "feicui_db", name: "💎 翡翠AI 数据库同步（DCE P0 / 油脂快讯 / 相关性）" },
      { id: "official_energy", name: "⛽ 官方能源与裂解（CME/NYMEX 2027曲线 + EIA 官方现货）" },
      { id: "official_sd", name: "🏛️ 官方海关与全球供需（Eurostat / USDA / 中国海关 / 跨大西洋价差）" },
      { id: "empirical_market", name: "📰 实证市场信息与生柴龙头（30日实证快讯 + 10家龙头股价）" },
      { id: "zp_portal_sync", name: "🌐 生产门户脱敏同步（zp.jade23.com）" },
    ];
    let ocuPolling = false;
    const ocuQuickCodes = [
      "eu_rme_fob", "eu_fame0_fob", "eu_ucome_fob", "eu_hvo2_fob", "eu_saf_ara", "eu_ice_gasoil",
      "us_rin_d4", "us_r99_la_hop", "us_rd_margin_avg", "cn_hvo2_fob", "sea_hvo2_fob",
    ];

    function ocuSetUploadLog(msg, isErr) {
      const box = $("#ocuUploadLog");
      if (!box) return;
      if (!msg) { box.className = "ocu-upload-log"; box.textContent = ""; return; }
      box.className = "ocu-upload-log show" + (isErr ? " err" : "");
      box.textContent = msg;
    }

    function ocuRenderOverview(ov) {
      if (!ov) return;
      const setTxt = (id, val, cls) => {
        const el = $(id);
        if (!el) return;
        el.textContent = val || "--";
        el.classList.remove("ok", "warn");
        if (cls) el.classList.add(cls);
      };
      const argusDateTxt = ov.wechat_fallback_active && ov.wechat_argus_max
        ? `${ov.argus_max_date || "--"} (公号${ov.wechat_argus_max.slice(5)})`
        : (ov.argus_max_date || "--");
      setTxt("#ocuDateArgus", argusDateTxt, "ok");
      const wcBadge = $("#ocuWechatBadge");
      if (wcBadge) {
        if (ov.wechat_fallback_active) {
          wcBadge.className = "ocu-portal-badge warn";
          wcBadge.textContent = `暂代补位至 ${ov.wechat_argus_max}（待完整Argus核准）`;
        } else if (ov.wechat_argus_max && ov.wechat_argus_max !== "--") {
          wcBadge.className = "ocu-portal-badge ok";
          wcBadge.textContent = `已同步至 ${ov.wechat_argus_max}（以完整Argus为准）`;
        } else {
          wcBadge.className = "ocu-portal-badge";
          wcBadge.textContent = "待首次同步";
        }
      }
      const wcLink = $("#ocuWechatLink");
      if (wcLink && ov.wechat_argus_url) wcLink.href = ov.wechat_argus_url;
      const fcP0 = ov.feicui_p0_max ? `${ov.feicui_p0_max.slice(5)} / ${(ov.feicui_news_max || "--").slice(5)}` : "--";
      setTxt("#ocuDateFeicui", fcP0, "ok");
      setTxt("#ocuDateEnergy", ov.cracks_max_date || "--", "ok");
      setTxt("#ocuDateEu", `${ov.eu_comext_max || "--"} / ${ov.eu_oilm_max || "--"}`, "ok");
      setTxt("#ocuDateTa", ov.transatlantic_as_of || "--", "ok");
      setTxt("#ocuStateZ", ov.z_mounted ? "已挂载 (可同步)" : "未挂载 (仅暂存)", ov.z_mounted ? "ok" : "warn");
      const bt = $("#ocuBuiltAt");
      if (bt) bt.textContent = `上次构建：${ov.built_at || "--"}`;
      const pl = $("#ocuPortalLink");
      if (pl && ov.argus_portal_url) pl.href = ov.argus_portal_url;

      const rf = $("#ocuRecentFiles");
      if (rf) {
        const list = ov.agus_recent_files || [];
        rf.innerHTML = "";
        const lbl = document.createElement("span");
        lbl.textContent = list.length ? `D:\\agus 最近归档 (${list.length})：` : "D:\\agus 暂无最近归档文件";
        rf.appendChild(lbl);
        list.slice(0, 5).forEach((f) => {
          const pill = document.createElement("span");
          pill.className = "ocu-file-pill";
          pill.textContent = `${f.name} (${f.mtime})`;
          rf.appendChild(pill);
        });
      }
      const pd = $("#ocuPatchDate");
      if (pd && !pd.value) {
        const now = new Date();
        pd.value = now.toISOString().slice(0, 10);
      }
    }

    function ocuRenderStages(st) {
      const box = $("#ocuStageList");
      const fill = $("#ocuProgressFill");
      const sumBar = $("#ocuSummaryBar");
      if (!box) return;
      const doneMap = {};
      ((st && st.stages) || []).forEach((s) => { doneMap[s.id] = s; });
      const running = Boolean(st && st.running);
      const step = (st && st.step) || 0;
      const tot = (st && st.total_steps) || OCU_DEFAULT_STAGES.length;

      if (fill) {
        const pct = running ? Math.min(95, Math.round(((step - 0.35) / tot) * 100)) : (st && st.finished_at ? 100 : 0);
        fill.style.width = `${Math.max(0, pct)}%`;
      }
      if (sumBar) {
        sumBar.className = "ocu-summary-bar";
        if (running) {
          let elTxt = "";
          if (st.started_at) {
            const stMs = Date.parse(String(st.started_at).replace(" ", "T"));
            if (!Number.isNaN(stMs)) {
              const sec = Math.max(0, Math.round((Date.now() - stMs) / 1000));
              elTxt = `（已耗时 ${sec}s）`;
            }
          }
          sumBar.textContent = `⏳ 正在执行第 ${step}/${tot} 步${elTxt}：${st.stage_label || "更新中…"}`;
        } else if (st && st.summary) {
          sumBar.classList.add(st.ok ? "ok" : "warn");
          sumBar.textContent = `${st.ok ? "✅" : "⚠️"} ${st.summary}`;
        } else {
          sumBar.textContent = "就绪：可先上传最新 Argus 报告或快捷补录，再点击「⚡ 一键全源同步更新」联动刷新全部渠道。";
        }
      }

      box.innerHTML = "";
      OCU_DEFAULT_STAGES.forEach((def, idx) => {
        const rec = doneMap[def.id];
        let cls = "idle";
        let badge = "待执行";
        let asOf = "--";
        let detail = "等待触发同步";
        let elapsed = "";
        if (rec) {
          cls = rec.status || (rec.ok ? "ok" : "warn");
          badge = cls === "updated" ? "已更新" : (cls === "ok" ? "正常" : "需留意");
          asOf = rec.as_of || "--";
          detail = rec.detail || "";
          elapsed = rec.elapsed_s != null ? `${rec.elapsed_s}s` : "";
        } else if (running && step === idx + 1) {
          cls = "running";
          badge = "执行中";
          detail = st.stage_label || "正在拉取并重算…";
        }
        const row = document.createElement("div");
        row.className = `ocu-stage-row ${cls}`;
        const bEl = document.createElement("span"); bEl.className = "ocu-st-badge"; bEl.textContent = badge;
        const nEl = document.createElement("span"); nEl.className = "ocu-st-name"; nEl.textContent = def.name;
        const dEl = document.createElement("span"); dEl.className = "ocu-st-date num"; dEl.textContent = asOf;
        const tEl = document.createElement("span"); tEl.className = "ocu-st-detail"; tEl.textContent = detail; tEl.title = detail;
        const eEl = document.createElement("span"); eEl.className = "ocu-st-time num"; eEl.textContent = elapsed;
        row.append(bEl, nEl, dEl, tEl, eEl);
        box.appendChild(row);
      });
    }

    async function ocuLoadStatus() {
      try {
        const res = await fetch("/api/refresh_status?t=" + Date.now());
        const json = await res.json();
        if (json.overview) ocuRenderOverview(json.overview);
        if (json.state) ocuRenderStages(json.state);
        return json;
      } catch (e) {
        return null;
      }
    }

    async function ocuReloadDashboardViews() {
      state.usTradeflowCache = null;
      state.loadedTabs = {};
      await initApp();
      if (typeof window.loadCockpitModule === "function") {
        await window.loadCockpitModule(true);
      }
      if (typeof window.loadSdModule === "function" && document.getElementById("module-sd")?.classList.contains("active")) {
        await window.loadSdModule(true);
      }
      if (typeof window.loadTradingModule === "function" && document.getElementById("module-trading")?.classList.contains("active")) {
        await window.loadTradingModule(true);
      }
    }

    async function ocuPollUntilDone() {
      if (ocuPolling) return;
      ocuPolling = true;
      const runBtn = $("#btnOcuRunAll");
      if (runBtn) { runBtn.disabled = true; runBtn.textContent = "🔄 全源更新中…"; }
      if (refreshBtn) { refreshBtn.disabled = true; refreshBtn.textContent = "🔄 更新中…"; }
      let finalState = {};
      try {
        for (let i = 0; i < 220; i++) {
          await new Promise((r) => setTimeout(r, 1500));
          const data = await ocuLoadStatus();
          finalState = (data && data.state) || {};
          if (finalState.running) {
            const s = finalState.step || 1;
            const tot = finalState.total_steps || 6;
            if (runBtn) runBtn.textContent = `🔄 执行中 ${s}/${tot}…`;
            if (refreshBtn) refreshBtn.textContent = `🔄 ${s}/${tot}…`;
          } else {
            break;
          }
        }
        await ocuReloadDashboardViews();
        showToast(finalState.summary || "全源一键更新完成，看板已刷新！", 7000);
      } catch (e) {
        showToast("一键更新轮询异常: " + e.message, 5000);
      } finally {
        ocuPolling = false;
        if (runBtn) { runBtn.disabled = false; runBtn.textContent = "⚡ 一键全源同步更新"; }
        if (refreshBtn) { refreshBtn.disabled = false; refreshBtn.textContent = "🔄 一键更新"; }
      }
    }

    async function ocuTriggerFullSync(forceFull) {
      const fullChk = $("#ocuFullArgusChk");
      const fullArgus = Boolean(forceFull || (fullChk && fullChk.checked));
      try {
        const res = await fetch(`/api/refresh_all?full=${fullArgus ? "1" : "0"}`, { method: "POST" });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || "无法启动一键更新");
        if (json.overview) ocuRenderOverview(json.overview);
        if (json.state) ocuRenderStages(json.state);
        await ocuPollUntilDone();
      } catch (e) {
        showToast("启动更新失败: " + e.message, 5000);
      }
    }

    async function ocuUploadFiles(fileList) {
      const files = Array.from(fileList || []);
      if (!files.length) return;
      ocuSetUploadLog(`正在上传 ${files.length} 个 Argus 报告文件…`, false);
      let needFull = false;
      const okNames = [];
      try {
        for (const f of files) {
          const b64 = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const str = String(reader.result || "");
              const idx = str.indexOf(",");
              resolve(idx >= 0 ? str.slice(idx + 1) : str);
            };
            reader.onerror = () => reject(new Error("读取本地文件失败"));
            reader.readAsDataURL(f);
          });
          const res = await fetch("/api/upload_argus", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ filename: f.name, content_base64: b64 }),
          });
          const json = await res.json();
          if (!res.ok || !json.ok) throw new Error(`${f.name}: ${json.error || "上传失败"}`);
          if (json.needs_full_argus) needFull = true;
          if (json.overview) ocuRenderOverview(json.overview);
          okNames.push(`${json.saved_name} (${json.size_kb} KB)`);
        }
        if (needFull && $("#ocuFullArgusChk")) $("#ocuFullArgusChk").checked = true;
        ocuSetUploadLog(`✅ 已归档 ${okNames.length} 个文件：${okNames.join("、")}。点击下方「⚡ 一键全源同步更新」立即解析并同步全库！`, false);
        showToast(`已成功上传 ${okNames.length} 个 Argus 报告文件`, 4000);
      } catch (e) {
        ocuSetUploadLog(`❌ 上传失败：${e.message}`, true);
      }
    }

    function ocuSetPortalMsg(msg, isErr) {
      const box = $("#ocuPortalMsg");
      if (!box) return;
      if (!msg) { box.className = "ocu-upload-log"; box.textContent = ""; return; }
      box.className = "ocu-upload-log show" + (isErr ? " err" : "");
      box.textContent = msg;
    }

    function ocuRenderPortalStatus(st) {
      if (!st) return;
      const badge = $("#ocuPortalBadge");
      const loginBox = $("#ocuPortalLoginBox");
      const connBox = $("#ocuPortalConnectedBox");
      const connInfo = $("#ocuPortalConnInfo");
      const listBox = $("#ocuPortalReportList");
      const urlIn = $("#ocuPortalUrl");
      if (urlIn && st.portal_url && !urlIn.value) urlIn.value = st.portal_url;

      if (st.logged_in) {
        const newCnt = (st.new_dates || []).length;
        if (badge) {
          badge.className = "ocu-portal-badge ok";
          badge.textContent = newCnt > 0 ? `✅ 已直连 · 发现 ${newCnt} 期新报告` : "✅ 已直连 · 与源站同步";
        }
        loginBox?.classList.add("hidden");
        connBox?.classList.remove("hidden");
        if (connInfo) {
          connInfo.textContent = `已连接 ${st.portal_url}（${st.username || "已登录"}）· ${st.ocr_ready ? "本地 OCR 表格引擎就绪" : "文本解析模式"}`;
        }
        if (listBox) {
          listBox.innerHTML = "";
          const dates = (st.available_dates || []).slice(0, 5);
          if (!dates.length) {
            const empty = document.createElement("div");
            empty.className = "ocu-footer-note";
            empty.textContent = "未检索到近期 Argus 报告记录";
            listBox.appendChild(empty);
          } else {
            dates.forEach((item) => {
              const row = document.createElement("div");
              row.className = "ocu-pr-row" + (item.is_new ? " is-new" : "");
              const dEl = document.createElement("span"); dEl.className = "ocu-pr-date num"; dEl.textContent = item.issue_date;
              const tagEl = document.createElement("span"); tagEl.className = "ocu-pr-tag";
              const scopeTxt = (item.has_global && item.has_americas) ? "全球+美洲" : (item.has_global ? "全球日报" : "美洲日报");
              tagEl.textContent = item.is_new ? `🆕 ${scopeTxt}` : `已入库·${scopeTxt}`;
              const tEl = document.createElement("span"); tEl.className = "ocu-pr-title";
              tEl.textContent = item.title || `${item.issue_date} Argus 生物燃料日报`;
              tEl.title = tEl.textContent;
              const btn = document.createElement("button");
              btn.type = "button";
              btn.className = "ocu-pr-btn";
              btn.textContent = item.is_new ? "⚡ 抓取并同步" : "↻ 重抓此期";
              btn.addEventListener("click", () => ocuTriggerPortalSync(item.issue_date, !item.is_new));
              row.append(dEl, tagEl, tEl, btn);
              listBox.appendChild(row);
            });
          }
        }
        if (st.error) ocuSetPortalMsg(st.error, true);
      } else {
        if (badge) {
          badge.className = "ocu-portal-badge warn";
          badge.textContent = "未登录源网站";
        }
        loginBox?.classList.remove("hidden");
        connBox?.classList.add("hidden");
        if (st.error) ocuSetPortalMsg(st.error, true);
      }
    }

    async function ocuLoadPortalStatus() {
      try {
        const res = await fetch("/api/portal/status?t=" + Date.now());
        const json = await res.json();
        if (json && json.status) ocuRenderPortalStatus(json.status);
        return json && json.status;
      } catch (e) {
        return null;
      }
    }

    async function ocuTriggerPortalSync(issueDate, overwrite) {
      ocuSetPortalMsg(issueDate ? `正在直连抓取 ${issueDate} Argus 报告并联动全源同步…` : "正在直连抓取最新 Argus 报告并联动全源同步…", false);
      try {
        const res = await fetch("/api/portal/sync", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ issue_date: issueDate || "", overwrite: Boolean(overwrite) }),
        });
        const json = await res.json();
        if (!res.ok || !json.ok) throw new Error(json.error || "直连抓取启动失败");
        if (json.overview) ocuRenderOverview(json.overview);
        if (json.state) ocuRenderStages(json.state);
        await ocuPollUntilDone();
        await ocuLoadPortalStatus();
      } catch (e) {
        ocuSetPortalMsg(`❌ 直连抓取失败：${e.message}`, true);
      }
    }

    function openOcuModal() {
      if (!ocuModal) return;
      ocuModal.classList.add("open");
      ocuSetUploadLog("", false);
      ocuSetPortalMsg("", false);
      ocuLoadPortalStatus();
      ocuLoadStatus().then((data) => {
        if (data && data.state && data.state.running) ocuPollUntilDone();
      });
    }

    if (refreshBtn) {
      refreshBtn.addEventListener("click", openOcuModal);
    }
    try {
      const qs = new URLSearchParams(window.location.search || "");
      if (qs.get("open_update") === "1" || window.location.hash === "#one-click-update") {
        setTimeout(() => openOcuModal(), 180);
      }
    } catch (_e) {}
    if (ocuModal) {
      const closeOcu = () => ocuModal.classList.remove("open");
      $("#btnCloseOcuModal")?.addEventListener("click", closeOcu);
      $("#btnCloseOcuModalFoot")?.addEventListener("click", closeOcu);
      ocuModal.addEventListener("click", (e) => { if (e.target === ocuModal) closeOcu(); });
      $("#btnOcuCheckStatus")?.addEventListener("click", () => { ocuLoadStatus(); ocuLoadPortalStatus(); });
      $("#btnOcuRunAll")?.addEventListener("click", () => ocuTriggerFullSync(false));

      // Direct Portal Login / Cookie / Pull / Logout
      async function doPortalLogin(useCookie) {
        const btn = useCookie ? $("#btnOcuPortalCookieLogin") : $("#btnOcuPortalLogin");
        const portalUrl = ($("#ocuPortalUrl")?.value || "").trim();
        const username = ($("#ocuPortalUser")?.value || "").trim();
        const password = $("#ocuPortalPass")?.value || "";
        const cookie = ($("#ocuPortalCookie")?.value || "").trim();
        if (btn) btn.disabled = true;
        ocuSetPortalMsg("正在连接报告源网站并核验登录态…", false);
        try {
          const res = await fetch("/api/portal/login", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(useCookie ? { portal_url: portalUrl, cookie, remember: true } : { portal_url: portalUrl, username, password, remember: true }),
          });
          const json = await res.json();
          if (!res.ok || !json.ok) throw new Error(json.error || "登录失败");
          if ($("#ocuPortalPass")) $("#ocuPortalPass").value = "";
          if ($("#ocuPortalCookie")) $("#ocuPortalCookie").value = "";
          ocuRenderPortalStatus(json.status);
          const newCnt = ((json.status && json.status.new_dates) || []).length;
          if (json.auto_sync_started) {
            ocuSetPortalMsg(newCnt > 0 ? `✅ 登录成功！检测到 ${newCnt} 期未同步新报告，已自动启动全源同步更新…` : "✅ 登录成功！已自动启动全源一键同步更新…", false);
            showToast("登录成功，已自动启动同步更新", 3500);
            if (json.refresh_state) ocuRenderStages(json.refresh_state);
            await ocuPollUntilDone();
            await ocuLoadPortalStatus();
          } else {
            ocuSetPortalMsg(newCnt > 0 ? `✅ 登录成功！检测到 ${newCnt} 期未同步新报告，点击上方「🚀 一键直连抓取」立即更新全库。` : "✅ 登录成功！当前报告源网站与本地已是最新一致，可随时一键查新或重抓。", false);
            showToast("已直连报告源网站", 3500);
          }
        } catch (e) {
          ocuSetPortalMsg(`❌ ${e.message}`, true);
        } finally {
          if (btn) btn.disabled = false;
        }
      }
      $("#btnOcuPortalLogin")?.addEventListener("click", () => doPortalLogin(false));
      $("#ocuPortalPass")?.addEventListener("keydown", (e) => { if (e.key === "Enter") doPortalLogin(false); });
      $("#btnOcuPortalCookieLogin")?.addEventListener("click", () => doPortalLogin(true));
      $("#btnOcuPortalRefreshList")?.addEventListener("click", () => { ocuSetPortalMsg("正在核查源网站最新报告…", false); ocuLoadPortalStatus().then(() => ocuSetPortalMsg("", false)); });
      $("#btnOcuPortalPullLatest")?.addEventListener("click", () => ocuTriggerPortalSync("", false));
      $("#btnOcuPortalLogout")?.addEventListener("click", async () => {
        await fetch("/api/portal/logout", { method: "POST" });
        ocuSetPortalMsg("已退出报告源网站连接并清除本机登录态。", false);
        ocuLoadPortalStatus();
      });

      const dz = $("#ocuDropZone");
      const fi = $("#ocuFileInput");
      if (dz && fi) {
        dz.addEventListener("click", () => fi.click());
        dz.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fi.click(); } });
        fi.addEventListener("change", () => { ocuUploadFiles(fi.files); fi.value = ""; });
        dz.addEventListener("dragover", (e) => { e.preventDefault(); dz.classList.add("dragover"); });
        dz.addEventListener("dragleave", () => dz.classList.remove("dragover"));
        dz.addEventListener("drop", (e) => {
          e.preventDefault();
          dz.classList.remove("dragover");
          if (e.dataTransfer && e.dataTransfer.files) ocuUploadFiles(e.dataTransfer.files);
        });
      }

      $("#btnOcuQuickPatch")?.addEventListener("click", async () => {
        const td = ($("#ocuPatchDate")?.value || "").trim();
        const rawJson = ($("#ocuPatchJson")?.value || "").trim();
        const headline = ($("#ocuPatchHeadline")?.value || "").trim();
        const quotes = {};
        ocuQuickCodes.forEach((c) => {
          const v = ($(`#ocuQ_${c}`)?.value || "").trim();
          if (v !== "") quotes[c] = Number(v);
        });
        try {
          const res = await fetch("/api/quick_argus_patch", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ trade_date: td, quotes, headline, portal_json: rawJson, auto_refresh: true }),
          });
          const json = await res.json();
          if (!res.ok || !json.ok) throw new Error(json.error || "写入失败");
          ocuSetUploadLog(`✅ 已写入 ${json.trade_date} Argus 增量（${json.updated_count} 项），正在联动执行全源同步…`, false);
          if (json.overview) ocuRenderOverview(json.overview);
          if (json.state) ocuRenderStages(json.state);
          await ocuPollUntilDone();
        } catch (e) {
          ocuSetUploadLog(`❌ 快捷补录失败：${e.message}`, true);
        }
      });

      const setWcMsg = (msg, isErr) => {
        const box = $("#ocuWechatMsg");
        if (!box) return;
        if (!msg) { box.className = "ocu-upload-log"; box.textContent = ""; return; }
        box.className = "ocu-upload-log show" + (isErr ? " err" : "");
        box.textContent = msg;
      };
      $("#btnOcuWechatSync")?.addEventListener("click", async () => {
        const btn = $("#btnOcuWechatSync");
        const urlIn = ($("#ocuWechatUrl")?.value || "").trim();
        const titleIn = ($("#ocuWechatTitle")?.value || "").trim();
        const dateIn = ($("#ocuWechatDate")?.value || "").trim();
        const textIn = ($("#ocuWechatText")?.value || "").trim();
        if (btn) btn.disabled = true;
        setWcMsg(textIn ? "正在写入公众号市场评论并联动刷新快讯…" : "正在抓取阿格斯Argus 公众号生物燃料专栏评论…", false);
        try {
          const res = await fetch("/api/wechat_argus_sync", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ url: urlIn, title: titleIn, news_date: dateIn, text: textIn, auto_refresh: true }),
          });
          const json = await res.json();
          if (!res.ok || !json.ok) throw new Error(json.error || "公众号抓取失败");
          if ($("#ocuWechatText")) $("#ocuWechatText").value = "";
          if ($("#ocuWechatTitle")) $("#ocuWechatTitle").value = "";
          setWcMsg(`✅ ${(json.result && json.result.msg) || "公众号评论已入库"}，正在联动刷新全库与门户…`, false);
          if (json.overview) ocuRenderOverview(json.overview);
          if (json.state) ocuRenderStages(json.state);
          await ocuPollUntilDone();
        } catch (e) {
          setWcMsg(`❌ ${e.message}`, true);
        } finally {
          if (btn) btn.disabled = false;
        }
      });
    }

    // Clickable KPI cards (all modules with data-kpi-code)
    $$(".kpi-clickable[data-kpi-code]").forEach((el) => {
      el.addEventListener("click", () => {
        const primary = el.dataset.kpiCode;
        if (!primary) return;
        const extra = (el.dataset.kpiCompare || "").split(",").filter(Boolean);
        openTrendModal([primary, ...extra]);
      });
    });

    // Modal close & in-modal range switcher
    $("#btnCloseModal").addEventListener("click", () => $("#trendModal").classList.remove("open"));
    $("#trendModal").addEventListener("click", (e) => {
      if (e.target.id === "trendModal") $("#trendModal").classList.remove("open");
    });
    $("#modalRangeBar")?.addEventListener("click", (e) => {
      const btn = e.target.closest(".modal-range-btn");
      if (!btn || !modalState.codes) return;
      const rng = btn.dataset.mrange;
      if (rng && rng !== modalState.range) {
        openTrendModal(modalState.codes, rng);
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        $("#trendModal").classList.remove("open");
        $("#oneClickUpdateModal")?.classList.remove("open");
      }
    });

    // Main Tabs (scoped strictly to #module-price so S&D sub-tabs never collide)
    $$("#module-price .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        $$("#module-price .tab-btn").forEach((b) => b.classList.remove("active"));
        $$("#module-price .tab-panel").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        const tab = btn.dataset.tab;
        state.activeTab = tab;
        const panel = document.getElementById(`tab-${tab}`);
        if (panel) panel.classList.add("active");
        loadActiveTab(false);
      });
    });

    // Tab 1 (Daily Briefing) controls
    $("#dailyDateSelect").addEventListener("change", (e) => selectDailyDate(e.target.value));
    $("#btnDailyPrev").addEventListener("click", () => {
      const items = (state.dailyIndex && state.dailyIndex.items) || [];
      const pos = items.findIndex((x) => x.trade_date === state.dailyDate);
      if (pos >= 0 && pos < items.length - 1) selectDailyDate(items[pos + 1].trade_date);
    });
    $("#btnDailyNext").addEventListener("click", () => {
      const items = (state.dailyIndex && state.dailyIndex.items) || [];
      const pos = items.findIndex((x) => x.trade_date === state.dailyDate);
      if (pos > 0) selectDailyDate(items[pos - 1].trade_date);
    });
    $("#dailyMoverSwitch").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      $$("#dailyMoverSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.dailyMoverBucket = btn.dataset.mb;
      renderDailyMoversChart();
    });
    $("#dailyMatrixSwitch").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      $$("#dailyMatrixSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.dailyMatrixTab = btn.dataset.dm;
      renderDailyMatrix();
    });
    $("#dailyEventFilter").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      $$("#dailyEventFilter .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.dailyEventFilter = btn.dataset.ef;
      renderDailyEvents();
    });
    $("#dailyRegionFilter").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      $$("#dailyRegionFilter .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.dailyRegionFilter = btn.dataset.dr;
      renderDailyBenchTable();
    });
    $("#dailyArchiveMode").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      $$("#dailyArchiveMode .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.dailyArchiveMode = btn.dataset.am;
      renderDailyArchiveTable();
    });
    $("#dailyArchiveSearch").addEventListener("input", (e) => {
      state.dailyArchiveQuery = e.target.value;
      renderDailyArchiveTable();
    });

    // Tab 2 (Global) switches
    $("#globalSnapSwitch").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      $$("#globalSnapSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.globalSnapCat = btn.dataset.cat;
      const defaultSet = (GLOBAL_SNAP_GROUPS[state.globalSnapCat] || []).slice(0, 6).map((x) => x.code);
      state.globalLineCodes = defaultSet;
      renderGlobalBar();
      renderGlobalChips();
      renderGlobalLine();
    });

    $("#arbGroupSwitch").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      $$("#arbGroupSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.arbGroup = btn.dataset.ag;
      renderArbHistory();
    });

    // Tab 2 switches
    const bindSeg = (id, stateKey, attr, reloadFn) => {
      document.getElementById(id).addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$(`#${id} .seg-btn`).forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        state[stateKey] = btn.dataset[attr];
        reloadFn();
      });
    };
    bindSeg("euPriceMode", "euPriceMode", "mode", loadTabEurope);
    bindSeg("euMarginMode", "euMarginMode", "mode", loadTabEurope);
    bindSeg("euSwapMode", "euSwapMode", "sm", renderEuSwaps);
    bindSeg("usFuelMode", "usFuelMode", "fm", loadTabUs);
    bindSeg("usFeedMode", "usFeedMode", "fd", loadTabUs);
    bindSeg("usBrTallowMode", "usBrTallowMode", "btm", loadTabUs);
    bindSeg("usEuRdMode", "usEuRdMode", "erm", loadTabUs);
    bindSeg("latamFeedMode", "latamFeedMode", "lf", loadTabLatam);
    bindSeg("cnFeedMode", "cnFeedMode", "cf", loadTabChina);
    bindSeg("marginCompMode", "marginCompMode", "mm", loadTabMargins);

    // Tab 7 Calculator
    $("#calcPresets").addEventListener("click", (e) => {
      const btn = e.target.closest(".preset-btn");
      if (!btn) return;
      $$("#calcPresets .preset-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      applyCalcPreset(btn.dataset.preset);
    });
    ["#cProdPrice", "#cFeedPrice", "#cYield", "#cProcFee", "#cFreight", "#cTariffPct", "#cByproduct", "#cSubsidy"].forEach((sel) => {
      $(sel).addEventListener("input", recalcMargin);
    });

    // Tab 8 Explorer & News
    $("#btnSearchQuotes").addEventListener("click", () => { state.qPage = 1; loadQuotes(); });
    $("#qKeyword").addEventListener("keydown", (e) => { if (e.key === "Enter") { state.qPage = 1; loadQuotes(); } });
    $("#btnPrevPage").addEventListener("click", () => { if (state.qPage > 1) { state.qPage--; loadQuotes(); } });
    $("#btnNextPage").addEventListener("click", () => {
      const maxP = Math.max(1, Math.ceil(state.qTotal / state.qPageSize));
      if (state.qPage < maxP) { state.qPage++; loadQuotes(); }
    });
    $("#btnExportCsv").addEventListener("click", () => {
      const p = buildQuoteParams();
      window.location.href = `/api/quotes.csv?${p.toString()}`;
    });
    $("#btnSearchNews").addEventListener("click", loadNews);
    $("#nKeyword").addEventListener("keydown", (e) => { if (e.key === "Enter") loadNews(); });

    window.addEventListener("resize", resizeVisibleCharts);
  }

  // ==================== BOOTSTRAP ====================
  async function initApp() {
    const [overview, arbs, swaps] = await Promise.all([
      apiGet("/api/overview"),
      apiGet("/api/arbs"),
      apiGet("/api/swaps"),
    ]);
    state.overview = overview;
    state.arbs = arbs;
    state.swaps = swaps;
    state.loadedTabs = {};
    renderTopKpis();
    window.dispatchEvent(new CustomEvent("zp:overview-ready", { detail: state.overview }));
    await loadActiveTab(true);
  }

  window.ZpApp = {
    openTrend: (code) => openTrendModal(Array.isArray(code) ? code : [code]),
    renderUsRinBalance: () => renderUsRinBalance(),
    loadTab: async (tabName, force = false) => {
      state.activeTab = tabName;
      await loadActiveTab(!!force);
    },
    getOverview: () => state.overview,
    getSwaps: () => state.swaps,
    resizeVisibleCharts: () => resizeVisibleCharts(),
  };

  bindEvents();
  initApp().catch((e) => {
    console.error(e);
    showToast("系统初始化失败: " + e.message, 5000);
  });
})();
