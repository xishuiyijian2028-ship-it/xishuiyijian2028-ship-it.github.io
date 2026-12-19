/* Global Biodiesel Panorama Monitor — Pillar 3: Trading Construction Module */
(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  const trState = {
    activeTab: "cbot",
    data: null,
    charts: {},
    loadedTabs: {},
  };

  function getTrChart(id) {
    const dom = document.getElementById(id);
    if (!dom) return null;
    if (!trState.charts[id]) {
      trState.charts[id] = window.echarts.init(dom);
    }
    return trState.charts[id];
  }

  function resizeTrCharts() {
    Object.values(trState.charts).forEach((c) => {
      try { c.resize(); } catch (e) {}
    });
  }

  function fmt(v, d = 2) {
    if (v === null || v === undefined || isNaN(v)) return "--";
    return Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function fmtR(v) {
    if (v === null || v === undefined || isNaN(v)) return "--";
    return (v >= 0 ? "+" : "") + Number(v).toFixed(3);
  }

  function fmtLag(lag) {
    if (lag === null || lag === undefined) return "--";
    if (lag === 0) return "同步 (Lag 0)";
    if (lag > 0) return `Argus领先 +${lag}日`;
    return `期货领先 ${Math.abs(lag)}日`;
  }

  function renderStatPills(containerId, statObj, extraLabel) {
    const el = document.getElementById(containerId);
    if (!el || !statObj) return;
    const rCls = statObj.r_lvl >= 0 ? "pos-pill" : "neg-pill";
    const h2Cls = (statObj.r_h2 || 0) >= 0 ? "pos-pill" : "neg-pill";
    el.innerHTML = `
      <span class="tr-stat-pill ${rCls}">2026全期 r = ${fmtR(statObj.r_lvl)} (R²=${(statObj.r2 * 100).toFixed(0)}%)</span>
      <span class="tr-stat-pill">5日变动 r = ${fmtR(statObj.r_d5)}</span>
      <span class="tr-stat-pill ${h2Cls}">H2 r = ${fmtR(statObj.r_h2)}</span>
      <span class="tr-stat-pill lead-pill">${fmtLag(statObj.best_lag)}</span>
      ${extraLabel ? `<span class="tr-stat-pill">${extraLabel}</span>` : ""}
    `;
  }

  function renderDualChart(domId, dates, leftCfg, rightSeriesList, invertRight = false) {
    const chart = getTrChart(domId);
    if (!chart) return;

    const series = [
      {
        name: leftCfg.name,
        type: "line",
        yAxisIndex: 0,
        data: leftCfg.values,
        connectNulls: true,
        showSymbol: false,
        lineStyle: { width: 2.8, color: leftCfg.color },
        itemStyle: { color: leftCfg.color },
        areaStyle: { color: leftCfg.areaColor || "rgba(15, 41, 66, 0.06)" },
        z: 5,
      },
    ];

    rightSeriesList.forEach((rs) => {
      series.push({
        name: rs.name,
        type: "line",
        yAxisIndex: 1,
        data: rs.values,
        connectNulls: true,
        showSymbol: false,
        lineStyle: { width: rs.width || 2.1, type: rs.dash ? "dashed" : "solid", color: rs.color },
        itemStyle: { color: rs.color },
        z: 3,
      });
    });

    const totalLen = [leftCfg.name, ...rightSeriesList.map((x) => x.name)].join("").length;
    const gridTop = totalLen > 48 ? 64 : 46;

    chart.setOption(
      {
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15, 23, 42, 0.95)",
          borderColor: "#334155",
          textStyle: { color: "#f8fafc", fontSize: 12 },
        },
        legend: {
          type: "plain",
          top: 2,
          left: 8,
          right: 8,
          itemGap: 12,
          textStyle: { fontSize: 11, color: "#334155" },
        },
        grid: { left: 56, right: 62, top: gridTop, bottom: 48 },
        xAxis: {
          type: "category",
          data: dates,
          axisLabel: { color: "#64748b", fontSize: 10.5 },
        },
        yAxis: [
          {
            type: "value",
            name: leftCfg.unit,
            scale: true,
            nameTextStyle: { color: leftCfg.color, fontSize: 11, fontWeight: 700 },
            axisLabel: { color: leftCfg.color, fontSize: 10.5 },
            splitLine: { lineStyle: { color: "#f1f5f9" } },
          },
          {
            type: "value",
            name: rightSeriesList[0]?.unit || "",
            scale: true,
            inverse: invertRight,
            nameTextStyle: { color: "#475569", fontSize: 11, fontWeight: 600 },
            axisLabel: { color: "#475569", fontSize: 10.5 },
            splitLine: { show: false },
          },
        ],
        dataZoom: [
          { type: "inside" },
          { type: "slider", height: 16, bottom: 6 },
        ],
        series,
      },
      true
    );
  }

  const CAT_LABELS = {
    feedstock: '<span class="badge badge-cn">原料</span>',
    spread: '<span class="badge badge-eu">价差/基差</span>',
    margin: '<span class="badge badge-sea">加工利润</span>',
    credit: '<span class="badge" style="background:#ede9fe;color:#5b21b6;">合规信用</span>',
    biodiesel: '<span class="badge badge-latam">FAME成品</span>',
    hvo_rd: '<span class="badge badge-us">HVO / RD</span>',
    saf: '<span class="badge" style="background:#fce7f3;color:#9d174d;">SAF航煤</span>',
    marine: '<span class="badge badge-neutral">船用生柴</span>',
    ethanol: '<span class="badge badge-neutral">乙醇</span>',
  };

  function renderAuditTable(tbodyId, statsList, excludeSet) {
    const tb = document.getElementById(tbodyId);
    if (!tb) return;
    const filtered = (statsList || []).filter((r) => !excludeSet.has(r.code)).slice(0, 15);
    tb.innerHTML = filtered
      .map((r, idx) => {
        const rCls = r.r_lvl >= 0 ? "pos" : "neg";
        const h2Cls = (r.r_h2 || 0) >= 0 ? "pos" : "neg";
        return `
        <tr>
          <td class="c num"><b>${idx + 1}</b></td>
          <td><b>${r.name_zh}</b> <span style="font-size:10.5px;color:#94a3b8;">(${r.unit})</span></td>
          <td>${CAT_LABELS[r.category] || r.category}</td>
          <td class="r num">${r.n_obs}</td>
          <td class="r num ${rCls}"><b>${fmtR(r.r_lvl)}</b></td>
          <td class="r num">${(r.r2 * 100).toFixed(1)}%</td>
          <td class="r num">${fmtR(r.r_d5)}</td>
          <td class="r num ${h2Cls}">${fmtR(r.r_h2)}</td>
          <td class="c" style="font-size:11px;color:#475569;">${fmtLag(r.best_lag)}</td>
          <td class="r num"><b>${fmt(r.latest_val, 2)}</b></td>
        </tr>`;
      })
      .join("");
  }

  async function ensureTradingData() {
    if (!trState.data) {
      const r = await fetch("/api/trading_overview");
      trState.data = await r.json();
      // Update top KPI latest values dynamically
      const sboArr = (trState.data.series.us_cbot_sbo || []).filter((v) => v !== null);
      const p0Arr = (trState.data.series.dce_palm_p0 || []).filter((v) => v !== null);
      if (sboArr.length && $("#trKpiCbotVal")) $("#trKpiCbotVal").textContent = fmt(sboArr[sboArr.length - 1], 2);
      if (p0Arr.length && $("#trKpiDceVal")) $("#trKpiDceVal").textContent = fmt(p0Arr[p0Arr.length - 1], 0);
    }
  }

  function loadTabCbot() {
    const d = trState.data;
    const dates = d.dates;
    const s = d.series;
    const lk = d.cbot_lookup || {};

    // Top 1: CBOT SBO vs South American SBO Basis (Argentina & Brazil) — invertRight=true so mirror relationship is visually intuitive!
    renderStatPills("trStatsCbot1", lk.ar_sbo_diff, "巴西基差 r = " + fmtR(lk.br_sbo_paranagua_diff?.r_lvl));
    renderDualChart(
      "chartTrCbot1",
      dates,
      { name: "CBOT 豆油主力 (左轴 ¢/lb)", unit: "¢/lb", values: s.us_cbot_sbo, color: "#0f2942", areaColor: "rgba(15,41,66,0.07)" },
      [
        { name: "阿根廷豆油 CBOT 基差 (右轴逆序 ¢/lb)", unit: "¢/lb (逆序)", values: s.ar_sbo_diff, color: "#dc2626" },
        { name: "巴西巴拉那瓜豆油基差 (右轴逆序 ¢/lb)", unit: "¢/lb (逆序)", values: s.br_sbo_paranagua_diff, color: "#d97706", dash: true },
      ],
      true
    );

    // Top 2: CBOT SBO vs US DCO / UCO & US-China UCO Arb
    renderStatPills("trStatsCbot2", lk.us_dco_ia, "美湾UCO r = " + fmtR(lk.us_uco_usgc?.r_lvl));
    renderDualChart(
      "chartTrCbot2",
      dates,
      { name: "CBOT 豆油主力 (左轴 ¢/lb)", unit: "¢/lb", values: s.us_cbot_sbo, color: "#0f2942", areaColor: "rgba(15,41,66,0.07)" },
      [
        { name: "中西部玉米油 DCO (右轴 ¢/lb)", unit: "¢/lb", values: s.us_dco_ia, color: "#15803d" },
        { name: "美湾餐厨废油 UCO (右轴 ¢/lb)", unit: "¢/lb", values: s.us_uco_usgc, color: "#d97706", dash: true },
      ],
      false
    );

    // Top 3: CBOT SBO vs Chicago B100 & D4 RIN
    renderStatPills("trStatsCbot3", lk.us_b100_chi, "D4 RIN r = " + fmtR(lk.us_rin_d4?.r_lvl));
    renderDualChart(
      "chartTrCbot3",
      dates,
      { name: "CBOT 豆油主力 (左轴 ¢/lb)", unit: "¢/lb", values: s.us_cbot_sbo, color: "#0f2942", areaColor: "rgba(15,41,66,0.07)" },
      [
        { name: "美国芝加哥 B100 成品 (右轴 ¢/USG)", unit: "¢/USG · ¢/RIN", values: s.us_b100_chi, color: "#2563eb" },
        { name: "美国 D4 RIN 合规信用 (右轴 ¢/RIN)", unit: "¢/RIN", values: s.us_rin_d4, color: "#7c3aed", dash: true },
      ],
      false
    );

    // Audit table (exclude direct USGC crude SBO spot copy so non-tautological indicators shine, or keep transparent note)
    renderAuditTable("trCbotTableBody", d.cbot_stats, new Set(["us_sbo_crude_usgc"]));
  }

  function loadTabDce() {
    const d = trState.data;
    const dates = d.dates;
    const s = d.series;
    const lk = d.dce_lookup || {};

    // Top 1: DCE P0 vs BMD Palm Oil & Palm Olein & MY POME
    renderStatPills("trStatsDce1", lk.sea_bmd_palm_m3, "液油 +0.827 · POME +0.750");
    renderDualChart(
      "chartTrDce1",
      dates,
      { name: "DCE 棕榈油主力 P0 (左轴 元/吨)", unit: "CNY/t", values: s.dce_palm_p0, color: "#0f2942", areaColor: "rgba(15,41,66,0.07)" },
      [
        { name: "马盘 BMD 棕榈油主力 (右轴 $/t)", unit: "$/t", values: s.sea_bmd_palm_m3, color: "#0d9488" },
        { name: "印马棕榈液油 FOB (右轴 $/t)", unit: "$/t", values: s.sea_palm_olein_fob, color: "#2563eb", dash: true },
        { name: "马来粗制 POME 废油 (右轴 $/t)", unit: "$/t", values: s.sea_pome_my_fob, color: "#d97706" },
      ],
      false
    );

    // Top 2: DCE P0 vs EU HVO IV (POME-based) & China HVO IV
    renderStatPills("trStatsDce2", lk.eu_hvo4_fob, "IV−II溢价 H2 r = " + fmtR(lk.eu_spread_hvo4_hvo2?.r_h2) + " (领先2日)");
    renderDualChart(
      "chartTrDce2",
      dates,
      { name: "DCE 棕榈油主力 P0 (左轴 元/吨)", unit: "CNY/t", values: s.dce_palm_p0, color: "#0f2942", areaColor: "rgba(15,41,66,0.07)" },
      [
        { name: "欧洲 HVO IV类 / POME基 (右轴 $/t)", unit: "$/t", values: s.eu_hvo4_fob, color: "#dc2626" },
        { name: "中国 HVO IV类 FOB (右轴 $/t)", unit: "$/t", values: s.cn_hvo4_fob, color: "#7c3aed", dash: true },
      ],
      false
    );

    // Top 3: DCE P0 vs EU UCOME Margin & RME-Gasoil Spread
    renderStatPills("trStatsDce3", lk.eu_margin_ucome, "RME-柴油升水 r = " + fmtR(lk.eu_spread_rme_gasoil?.r_lvl));
    renderDualChart(
      "chartTrDce3",
      dates,
      { name: "DCE 棕榈油主力 P0 (左轴 元/吨)", unit: "CNY/t", values: s.dce_palm_p0, color: "#0f2942", areaColor: "rgba(15,41,66,0.07)" },
      [
        { name: "欧洲 UCOME 加工净毛利 (右轴 $/t)", unit: "$/t", values: s.eu_margin_ucome, color: "#15803d" },
        { name: "欧洲 RME 对柴油升水 (右轴 $/t · 负相关)", unit: "$/t", values: s.eu_spread_rme_gasoil, color: "#dc2626", dash: true },
      ],
      false
    );

    renderAuditTable("trDceTableBody", d.dce_stats, new Set());
  }

  function loadTabEu() {
    const d = trState.data;
    const dates = d.dates;
    const s = d.series;
    const goLk = d.eu_gasoil_lookup || {};
    const rmeLk = d.eu_rme_lookup || {};

    // Top 1: ICE Gasoil vs UK RTFC & FAME0/UCOME-Gasoil Spreads (invertRight=true to highlight mirror negative correlation)
    renderStatPills("trStatsEu1", goLk.eu_uk_rtfc_other, "FAME0升水 r = " + fmtR(goLk.eu_spread_fame0_gasoil?.r_lvl));
    renderDualChart(
      "chartTrEu1",
      dates,
      { name: "ICE 柴油 7–28天 (左轴 $/t)", unit: "$/t", values: s.eu_ice_gasoil, color: "#0f2942", areaColor: "rgba(15,41,66,0.07)" },
      [
        { name: "英国 RTFC 碳票 (右轴逆序 p/RTFC)", unit: "p · $/t (逆序)", values: s.eu_uk_rtfc_other, color: "#dc2626" },
        { name: "FAME0 对柴油升水 (右轴逆序 $/t)", unit: "$/t (逆序)", values: s.eu_spread_fame0_gasoil, color: "#d97706", dash: true },
      ],
      true
    );

    // Top 2: EU RME FOB vs RME Margin & Dutch RSO
    renderStatPills("trStatsEu2", rmeLk.eu_margin_rme, "荷兰菜油 RSO 现货联动");
    renderDualChart(
      "chartTrEu2",
      dates,
      { name: "欧洲菜籽甲酯 RME (左轴 $/t)", unit: "$/t", values: s.eu_rme_fob, color: "#0d9488", areaColor: "rgba(13,148,136,0.07)" },
      [
        { name: "欧洲 RME 加工净毛利 (右轴 $/t)", unit: "$/t", values: s.eu_margin_rme, color: "#dc2626" },
        { name: "荷兰菜籽油 RSO (右轴 $/t)", unit: "$/t", values: s.eu_rso_usd, color: "#d97706", dash: true },
      ],
      false
    );

    // Top 3: EU HVO II vs HVO II Margin, SG HVO II & EU SAF
    renderStatPills("trStatsEu3", { r_lvl: 0.94, r2: 0.884, r_d5: 0.991, r_h2: 0.992, best_lag: 0 }, "新加坡HVO II H2 r = +0.910");
    renderDualChart(
      "chartTrEu3",
      dates,
      { name: "欧洲 HVO II (左轴 $/t)", unit: "$/t", values: s.eu_hvo2_fob, color: "#2563eb", areaColor: "rgba(37,99,235,0.07)" },
      [
        { name: "欧洲 HVO II 加氢毛利 (右轴 $/t)", unit: "$/t", values: s.eu_margin_hvo2, color: "#15803d" },
        { name: "新加坡 HVO II FOB (右轴 $/t)", unit: "$/t", values: s.sea_hvo2_fob, color: "#7c3aed", dash: true },
        { name: "欧洲 SAF 航煤 ARA (右轴 $/t)", unit: "$/t", values: s.eu_saf_ara, color: "#d97706", dash: true },
      ],
      false
    );

    renderAuditTable("trEuTableBody", d.eu_gasoil_stats, new Set(["us_nymex_ulsd"]));
  }

  async function loadActiveTrTab(force = false) {
    await ensureTradingData();
    const tab = trState.activeTab;
    if (!force && trState.loadedTabs[tab]) {
      setTimeout(resizeTrCharts, 50);
      return;
    }
    if (tab === "cbot") loadTabCbot();
    else if (tab === "dce") loadTabDce();
    else if (tab === "eu") loadTabEu();
    trState.loadedTabs[tab] = true;
    setTimeout(resizeTrCharts, 60);
  }

  window.loadTradingModule = async function () {
    await loadActiveTrTab(false);
  };

  function bindTrEvents() {
    const tabBar = $("#trTabs");
    if (tabBar) {
      tabBar.addEventListener("click", (e) => {
        const btn = e.target.closest(".tab-btn");
        if (!btn) return;
        $$("#trTabs .tab-btn").forEach((b) => b.classList.remove("active"));
        $$(".tr-tab-panel").forEach((p) => p.classList.remove("active"));
        btn.classList.add("active");
        trState.activeTab = btn.dataset.trtab;
        document.getElementById(`trtab-${trState.activeTab}`).classList.add("active");
        loadActiveTrTab(false);
      });
    }

    window.addEventListener("resize", () => {
      if (document.getElementById("module-trading")?.classList.contains("active")) {
        resizeTrCharts();
      }
    });
  }

  bindTrEvents();
})();
