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

  async function fetchSeries(codes, unitMode = "native") {
    const qs = `codes=${encodeURIComponent(codes.join(","))}&range=${state.range}&unit_mode=${unitMode}`;
    return apiGet(`/api/series?${qs}`);
  }

  function lineChartOpt(dates, seriesList, opts = {}) {
    const yName = opts.yName || "";
    const y2Name = opts.y2Name || "";
    const hasY2 = seriesList.some((s) => s.yAxisIndex === 1);
    const totalLegendChars = seriesList.reduce((acc, s) => acc + (s.name || "").length + 4, 0);
    const estRows = Math.max(1, Math.min(4, Math.ceil(totalLegendChars / 46)));
    const topPad = 36 + estRows * 22;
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
        type: "plain",
        selectedMode: true,
        top: 2,
        left: 6,
        right: 6,
        itemWidth: 13,
        itemHeight: 9,
        itemGap: 10,
        textStyle: { fontSize: 11.5, color: "#334155" },
      },
      grid: { left: 58, right: hasY2 ? 62 : 22, top: topPad, bottom: opts.zoom ? 54 : 30 },
      xAxis: {
        type: "category",
        data: dates,
        axisLabel: { color: "#64748b", fontSize: 11 },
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
  async function openTrendModal(codes) {
    const modal = $("#trendModal");
    modal.classList.add("open");
    const primary = state.overview.kpis[codes[0]];
    $("#modalTitle").textContent = primary ? `${primary.name_zh} (${primary.unit})` : "历史走势";
    $("#modalSub").textContent = primary ? `${primary.name_en} · ${primary.source_report}` : "";
    if (primary && primary.formula) {
      $("#modalFormula").style.display = "block";
      $("#modalFormula").textContent = `口径/公式：${primary.formula}`;
    } else {
      $("#modalFormula").style.display = "none";
    }

    const data = await fetchSeries(codes, "native");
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

    const [dRd, dBoho, dFuel, dFeed] = await Promise.all([
      fetchSeries(rdCodes),
      fetchSeries(bohoCodes),
      fetchSeries(fuelCodes),
      fetchSeries(feedCodes),
    ]);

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
          `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">2026 45Z 税抵差参考：UCO/牛油 vs 豆油 <b>+11¢</b> · DCO vs 豆油 <b>+21¢/USG</b></span>`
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
          return `<b>${item.name_zh}</b><br/>当日价: <b>${fmtNum(item.mid, 2)} ${item.unit}</b><br/>日变动: <b>${fmtSigned(item.chg, 2)} ${item.unit} (${fmtSigned(item.pct_chg, 2)}%)</b><br/>2026分位: ${item.pct_2026 !== null ? item.pct_2026 + "%" : "--"}`;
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

    // Rebuild DB
    $("#btnRebuild").addEventListener("click", async () => {
      const btn = $("#btnRebuild");
      btn.disabled = true;
      btn.textContent = "↻ 解析 D:\\agus 中...";
      showToast("正在重新解析 D:\\agus 下的全部 Argus PDF 报告，请稍候约 35 秒...", 6000);
      try {
        const res = await fetch("/api/rebuild", { method: "POST" });
        const json = await res.json();
        if (json.ok) {
          showToast("数据库重建成功！正在刷新全景看板...", 3000);
          await initApp();
        } else {
          showToast("重载失败: " + (json.error || "未知错误"), 5000);
        }
      } catch (e) {
        showToast("重载异常: " + e.message, 4000);
      } finally {
        btn.disabled = false;
        btn.textContent = "↻ 重载数据库";
      }
    });

    // Clickable KPI cards
    $$(".kpi-clickable").forEach((el) => {
      el.addEventListener("click", () => {
        const primary = el.dataset.kpiCode;
        const extra = (el.dataset.kpiCompare || "").split(",").filter(Boolean);
        openTrendModal([primary, ...extra]);
      });
    });

    // Modal close
    $("#btnCloseModal").addEventListener("click", () => $("#trendModal").classList.remove("open"));
    $("#trendModal").addEventListener("click", (e) => {
      if (e.target.id === "trendModal") $("#trendModal").classList.remove("open");
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") $("#trendModal").classList.remove("open");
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
    await loadActiveTab(true);
  }

  bindEvents();
  initApp().catch((e) => {
    console.error(e);
    showToast("系统初始化失败: " + e.message, 5000);
  });
})();
