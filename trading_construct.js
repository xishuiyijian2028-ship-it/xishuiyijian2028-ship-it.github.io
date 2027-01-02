/* Global Biodiesel Panorama Monitor — Pillar 3: Trading Construction Module */
(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  const trState = {
    activeTab: "cbot",
    data: null,
    eqData: null,
    eqTier: "core_eu_us",
    eqTicker: "DAR",
    eqMode: "price",
    eqQMode: "yoy",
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

  async function ensureEqData() {
    if (!trState.eqData) {
      const r = await fetch("./biofuel_equities.json?t=" + Date.now());
      trState.eqData = await r.json();
    }
    return trState.eqData;
  }

  function eqCurSym(currency) {
    if (currency === "EUR") return "€";
    if (currency === "CNY") return "¥";
    return "$";
  }

  function eqFlag(region) {
    if (region === "EU") return "🇪🇺";
    if (region === "CN") return "🇨🇳";
    return "🇺🇸";
  }

  function eqRegionZh(region) {
    if (region === "EU") return "欧洲";
    if (region === "CN") return "中国 A 股";
    return "美国";
  }

  function renderEqTab() {
    const eq = trState.eqData;
    if (!eq || !eq.companies || !eq.companies.length) return;
    const allCompanies = eq.companies;
    const tierId = trState.eqTier || "core_eu_us";
    const tierCompanies = allCompanies.filter((c) => (c.tier || "core_eu_us") === tierId);
    const companies = tierCompanies.length ? tierCompanies : allCompanies;
    let active = companies.find((c) => c.ticker === trState.eqTicker);
    if (!active) {
      active = companies[0];
      trState.eqTicker = active.ticker;
    }
    const mode = trState.eqMode || "price";
    const dates = eq.dates || [];
    const s = eq.series || {};

    // Sync tier buttons & rebuild company switcher for active tier
    $$("#trEqTierSwitch .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.eqt === tierId));
    const coSw = $("#trEqCompanySwitch");
    if (coSw) {
      coSw.innerHTML = companies
        .map((c) => `<button class="seg-btn${c.ticker === active.ticker ? " active" : ""}" data-eqc="${c.ticker}" type="button">${eqFlag(c.region)} ${c.short_zh || c.ticker}</button>`)
        .join("");
    }

    // 1. Top Leader KPI Cards for Active Tier (3 or 4 cards)
    const strip = $("#trEqKpiStrip");
    if (strip) {
      strip.innerHTML = companies
        .map((c) => {
          const q = c.quote || {};
          const st = c.stats || {};
          const lq = c.latest_quarter || {};
          const curSym = eqCurSym(c.currency);
          const ytdCls = (q.ytd_pct || 0) >= 0 ? "pos" : "neg";
          const selCls = c.ticker === active.ticker ? " style=\"border-color:#2563eb;box-shadow:0 0 0 1px #2563eb;\"" : "";
          const flag = eqFlag(c.region);
          const bestPartVal = Math.abs(st.secondary_r_partial || 0) > Math.abs(st.primary_r_partial || 0) ? st.secondary_r_partial : st.primary_r_partial;
          const partLbl = `扣裂解偏相关 <b>${fmtR(bestPartVal)}</b>`;
          const yoyTxt = lq.vol_yoy_pct != null ? `(${lq.vol_yoy_pct >= 0 ? "+" : ""}${fmt(lq.vol_yoy_pct, 1)}% YoY)` : "";
          const isFin = c.quarter_mode_type === "financial";
          const qMetricTxt = isFin
            ? `${lq.q || "26Q3"} 营收 <b>${fmt(lq.vol_wt, 2)}${c.bar_unit || "亿"}</b> ${yoyTxt}`
            : `${lq.q || "26Q3"} 产销 <b>${fmt(lq.vol_wt, 1)} 万吨</b> ${yoyTxt}`;
          return `
            <div class="ustf-kpi-box" data-eq-card="${c.ticker}"${selCls}>
              <div class="ustf-kpi-lbl">${flag} ${c.name_zh} · ${c.ticker} (${q.as_of || "--"})</div>
              <div class="ustf-kpi-val">${curSym}${fmt(q.price, 2)}<small class="${ytdCls}">YTD ${q.ytd_pct >= 0 ? "+" : ""}${fmt(q.ytd_pct, 1)}% · 比价 ${fmt(q.ratio_index_last, 1)}</small></div>
              <div class="ustf-kpi-note">${qMetricTxt} · ${lq.unit_margin_str || "--"} · ${partLbl}</div>
            </div>`;
        })
        .join("");
      strip.querySelectorAll("[data-eq-card]").forEach((el) => {
        el.style.cursor = "pointer";
        el.addEventListener("click", () => {
          trState.eqTicker = el.dataset.eqCard;
          renderEqTab();
        });
      });
    }

    // 2. Main Chart Header, Pills & Analysis Box
    const isRatio = mode === "ratio";
    const curSym = eqCurSym(active.currency);
    const q = active.quote || {};
    const st = active.stats || {};
    const prim = active.spot_primary || {};
    const sec = active.spot_secondary || {};
    const leftVals = isRatio ? s[active.ratio_key] : s[active.ticker];
    const leftName = isRatio ? `${active.ratio_label} (26-01=100)` : `${active.ticker} 复权股价 (${active.currency})`;
    const leftUnit = isRatio ? "比价指数(基期100)" : active.currency;

    if ($("#trEqRankTag")) $("#trEqRankTag").textContent = `${eqRegionZh(active.region)}生柴龙头 · ${active.exchange}:${active.ticker}`;
    if ($("#trEqChartTitle")) {
      $("#trEqChartTitle").textContent = `${active.name_zh} · ${isRatio ? active.ratio_label : "日线股价"} vs ${prim.name} & ${sec.name}`;
    }
    if ($("#trEqChartSub")) {
      $("#trEqChartSub").textContent = `2026 区间：${curSym}${fmt(q.low_2026, 2)}–${curSym}${fmt(q.high_2026, 2)}（峰值 ${q.high_2026_date || "--"}，较峰值回撤 ${fmt(q.drawdown_pct, 1)}%）· 提纯比价剥离板块/原油/柴油裂解 Beta`;
    }

    const pillsEl = $("#trStatsEq");
    if (pillsEl) {
      const useSec = Math.abs(st.secondary_r_partial || 0) > Math.abs(st.primary_r_partial || 0);
      const partMax = useSec
        ? { lbl: `${sec.name} 扣裂解偏相关`, v: st.secondary_r_partial }
        : { lbl: `${prim.name} 扣裂解偏相关`, v: st.primary_r_partial };
      const lvlCls = (st.primary_r_lvl || 0) >= 0 ? "pos-pill" : "neg-pill";
      pillsEl.innerHTML = `
        <span class="tr-stat-pill ${lvlCls}">${prim.name} 水平 r = ${fmtR(st.primary_r_lvl)}</span>
        <span class="tr-stat-pill">20日变动 r = ${fmtR(st.primary_r_d20)}</span>
        <span class="tr-stat-pill lead-pill">${partMax.lbl} = ${fmtR(partMax.v)}</span>
        <span class="tr-stat-pill">${sec.name} 水平 r = ${fmtR(st.secondary_r_lvl)}</span>
        <span class="tr-stat-pill">2026 股价见顶：${q.high_2026_date || "--"}</span>`;
    }

    renderDualChart(
      "chartTrEqMain",
      dates,
      { name: leftName, unit: leftUnit, values: leftVals, color: isRatio ? "#7c3aed" : "#0f2942", areaColor: isRatio ? "rgba(124,58,237,0.08)" : "rgba(15,41,66,0.07)" },
      [
        { name: `${prim.name} (右轴 ${prim.unit})`, unit: `${prim.unit} · ${sec.unit}`, values: s[prim.code], color: "#dc2626" },
        { name: `${sec.name} (右轴 ${sec.unit})`, unit: sec.unit, values: s[sec.code], color: "#0d9488", dash: true },
      ],
      false
    );

    const aBox = $("#trEqAnalysisBox");
    if (aBox) {
      aBox.innerHTML = `
        <div class="tr-analysis-sec">
          <h4>🏭 核心生柴资产与产能布局</h4>
          <p><b>${active.biofuel_asset}</b><br/>${active.capacity_note}</p>
        </div>
        <div class="tr-analysis-sec">
          <h4>📌 2026 拐点领先性与真生柴纯度实证</h4>
          <p>${active.turning_point_note}</p>
        </div>
        <div class="tr-analysis-sec tr-signal-box">
          <h4>🎯 实盘参考信号（提纯比价用法）</h4>
          <p>${active.signal_note}</p>
        </div>`;
    }

    // 3. Quarterly Volume / Financial & YoY / Margin Chart (selected company)
    const qs = active.quarters || [];
    const qMode = trState.eqQMode || "yoy";
    const isYoy = qMode === "yoy";
    const isFin = active.quarter_mode_type === "financial";
    const barUnit = active.bar_unit || "万吨";
    const barLabel = active.bar_label || "生柴季度销量 (万吨)";
    const spanLbl = qs.length ? `${qs[0].q}–${qs[qs.length - 1].q}` : "2022Q1–2026Q3";

    if ($("#trEqQBtnYoy")) $("#trEqQBtnYoy").textContent = isFin ? "营收 + 季度同比%" : "销量 + 季度同比%";
    if ($("#trEqQBtnMargin")) $("#trEqQBtnMargin").textContent = isFin ? "营收 + 盈利指标" : "销量 + 单位盈利";
    if ($("#trEqQChartTitle")) {
      $("#trEqQChartTitle").textContent = isYoy
        ? `${active.name_zh} · ${barLabel} 与季度同比 % (${spanLbl})`
        : `${active.name_zh} · ${barLabel} 与 ${active.unit_margin_label} (${spanLbl})`;
    }
    if ($("#trEqQChartSub")) {
      $("#trEqQChartSub").textContent = isYoy
        ? `官方季报/翡翠AI 披露 · 左柱为 ${barLabel}，右线为季度同比增速 (%) · 共 ${qs.length} 季`
        : `官方季报/翡翠AI 披露 · 左柱为 ${barLabel}，右线为 ${active.unit_margin_label} · 直观验证盈利周期`;
    }
    const qChart = getTrChart("chartTrEqQuarter");
    if (qChart && qs.length) {
      qChart.setOption(
        {
          animation: false,
          tooltip: {
            trigger: "axis",
            confine: true,
            backgroundColor: "rgba(15, 23, 42, 0.95)",
            textStyle: { color: "#f8fafc", fontSize: 12 },
            formatter: (ps) => {
              const idx = ps[0].dataIndex;
              const row = qs[idx];
              if (!row) return "";
              const yoyStr = row.vol_yoy_pct == null ? "--" : `${row.vol_yoy_pct >= 0 ? "+" : ""}${fmt(row.vol_yoy_pct, 1)}%`;
              const barFmt = isFin ? `${fmt(row.vol_wt, 2)} ${barUnit}` : `${fmt(row.vol_wt, 1)} 万吨 (${row.vol_native})`;
              return `<b>${active.ticker} · ${row.q}</b><br/>${isFin ? "单季营收" : "生柴产销"}：<b>${barFmt}</b><br/>季度同比：<b>${yoyStr}</b><br/>${active.unit_margin_label}：<b>${row.unit_margin_str}</b><br/><span style="color:#93c5fd;font-size:11px;">${row.note}</span>`;
            },
          },
          legend: { top: 2, textStyle: { fontSize: 11, color: "#334155" } },
          grid: { left: 50, right: 54, top: 42, bottom: 48 },
          dataZoom: [{ type: "inside" }, { type: "slider", height: 15, bottom: 4 }],
          xAxis: { type: "category", data: qs.map((r) => r.q), axisLabel: { color: "#334155", fontSize: 10, rotate: 30 } },
          yAxis: [
            { type: "value", name: barUnit, nameTextStyle: { color: "#1d4ed8", fontSize: 10.5 }, axisLabel: { color: "#64748b", fontSize: 10 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
            {
              type: "value",
              name: isYoy ? "同比 %" : active.unit_margin_unit,
              nameTextStyle: { color: isYoy ? "#0d9488" : "#dc2626", fontSize: 10.5 },
              axisLabel: { color: isYoy ? "#0d9488" : "#dc2626", fontSize: 10, formatter: isYoy ? "{value}%" : "{value}" },
              splitLine: { show: false },
            },
          ],
          series: [
            {
              name: barLabel,
              type: "bar",
              barMaxWidth: 24,
              itemStyle: { color: "#2563eb", borderRadius: [3, 3, 0, 0] },
              data: qs.map((r) => ({
                value: r.vol_wt,
                itemStyle: { color: r.q.startsWith("2026") ? "#1d4ed8" : "#93c5fd" },
              })),
            },
            isYoy
              ? {
                  name: isFin ? "营收季度同比 (%)" : "销量季度同比 (%)",
                  type: "line",
                  yAxisIndex: 1,
                  connectNulls: true,
                  symbol: "circle",
                  symbolSize: 6,
                  lineStyle: { color: "#0d9488", width: 2.4 },
                  itemStyle: { color: "#0d9488" },
                  data: qs.map((r) => r.vol_yoy_pct),
                }
              : {
                  name: active.unit_margin_label,
                  type: "line",
                  yAxisIndex: 1,
                  connectNulls: true,
                  symbol: "circle",
                  symbolSize: 6,
                  lineStyle: { color: "#dc2626", width: 2.4 },
                  itemStyle: { color: "#dc2626" },
                  data: qs.map((r) => r.unit_margin),
                },
          ],
        },
        true
      );
    }

    // 4. Quarterly Table for Active Tier (selected company first, then tier peers)
    const tierObj = (eq.tiers || []).find((t) => t.id === tierId);
    if ($("#trEqTableTitle")) {
      $("#trEqTableTitle").textContent = `📊 ${tierObj ? tierObj.label : "全球生柴龙头"} · 季度产销同比与盈利台账`;
    }
    if ($("#trEqThVol")) {
      $("#trEqThVol").textContent = tierId === "cn_ashare" ? "单季营收 (亿元)" : (tierId === "us_majors" ? "产量(万吨)/营收" : "销量 (万吨)");
    }
    const tbody = $("#trEqFinTableBody");
    if (tbody) {
      const ordered = [active, ...companies.filter((c) => c.ticker !== active.ticker)];
      const rowsHtml = [];
      ordered.forEach((c) => {
        const isSel = c.ticker === active.ticker;
        const cFin = c.quarter_mode_type === "financial";
        (c.quarters || []).slice().reverse().forEach((r) => {
          const yoyCls = r.vol_yoy_pct == null ? "" : (r.vol_yoy_pct >= 0 ? "pos" : "neg");
          const yoyTxt = r.vol_yoy_pct == null ? "--" : `${r.vol_yoy_pct >= 0 ? "+" : ""}${fmt(r.vol_yoy_pct, 1)}%`;
          const valTxt = cFin ? `${fmt(r.vol_wt, 2)}${c.bar_unit || "亿"}` : fmt(r.vol_wt, 1);
          rowsHtml.push(`
            <tr${isSel ? ' class="selected-row"' : ""}>
              <td><b>${c.ticker}</b> <span style="color:#64748b;font-size:10.5px;">${c.name_zh.split(" ")[0]}</span></td>
              <td class="c num"><b>${r.q}</b></td>
              <td class="r num"><b>${valTxt}</b></td>
              <td class="r num ${yoyCls}"><b>${yoyTxt}</b></td>
              <td style="font-size:11px;color:#475569;">${r.vol_native} · ${r.saf_note}</td>
              <td class="r num"><b>${r.unit_margin_str}</b></td>
            </tr>`);
        });
      });
      tbody.innerHTML = rowsHtml.join("");
    }
  }

  async function loadTabEquities() {
    await ensureEqData();
    renderEqTab();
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
    else if (tab === "equities") await loadTabEquities();
    trState.loadedTabs[tab] = true;
    setTimeout(resizeTrCharts, 60);
  }

  window.loadTradingModule = async function (subTab, force) {
    if (subTab) trState.activeTab = subTab;
    await loadActiveTrTab(!!force);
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

    const eqTierSw = $("#trEqTierSwitch");
    if (eqTierSw) {
      eqTierSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        trState.eqTier = btn.dataset.eqt;
        trState.eqTicker = "";
        renderEqTab();
      });
    }

    const eqCoSw = $("#trEqCompanySwitch");
    if (eqCoSw) {
      eqCoSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        trState.eqTicker = btn.dataset.eqc;
        renderEqTab();
      });
    }
    const eqModeSw = $("#trEqModeSwitch");
    if (eqModeSw) {
      eqModeSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#trEqModeSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        trState.eqMode = btn.dataset.eqm;
        renderEqTab();
      });
    }

    const eqQModeSw = $("#trEqQModeSwitch");
    if (eqQModeSw) {
      eqQModeSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#trEqQModeSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        trState.eqQMode = btn.dataset.eqqm;
        renderEqTab();
      });
    }

    window.addEventListener("resize", () => {
      resizeTrCharts();
    });
  }

  bindTrEvents();

  // ==================== 30-SECOND TRADER COCKPIT (一眼达驾驶舱) ====================
  const ckState = {
    loaded: false,
    overview: null,
    arbs: null,
    briefIndex: null,
    briefings: {},
    equities: null,
    oilworld: null,
    matrixFilter: "all",
    wireMode: "today",
  };

  const CK_MATRIX_SPEC = [
    { code: "us_rd_margin_avg", name: "🇺🇸 美湾 RD 综合利润", group: "margin", unit: "¢/USG", showUsdT: true },
    { code: "us_rd_margin_uco", name: "🇺🇸 美湾 RD 废油利润", group: "margin", unit: "¢/USG", showUsdT: true },
    { code: "us_rd_margin_sbo", name: "🇺🇸 美湾 RD 豆油利润", group: "margin", unit: "¢/USG", showUsdT: true },
    { code: "us_rd_margin_dco", name: "🇺🇸 美湾 RD 玉米油利润", group: "margin", unit: "¢/USG", showUsdT: true },
    { code: "us_rd_margin_tallow", name: "🇺🇸 美湾 RD 牛油利润", group: "margin", unit: "¢/USG", showUsdT: true },
    { code: "us_rd_margin_sbo_nosub", name: "🇺🇸 美RD纯商业裸利润(豆油·不含补贴)", group: "margin", unit: "¢/USG", showUsdT: true },
    { code: "us_rd_margin_uco_nosub", name: "🇺🇸 美RD纯商业裸利润(UCO·不含补贴)", group: "margin", unit: "¢/USG", showUsdT: true },
    { code: "us_bd_blend_margin", name: "🇺🇸 一代生柴纯掺混利润", group: "margin", unit: "$/USG" },
    { code: "us_bd_integrated_margin", name: "🇺🇸 一代生柴全产业链利润", group: "margin", unit: "$/USG" },
    { code: "eu_margin_rme", name: "🇪🇺 欧洲 RME 加工净毛利", group: "margin", unit: "$/t" },
    { code: "eu_margin_ucome", name: "🇪🇺 欧洲 UCOME 加工毛利", group: "margin", unit: "$/t" },
    { code: "eu_margin_hvo2", name: "🇪🇺 欧洲 HVO II 加氢毛利", group: "margin", unit: "$/t" },
    { code: "eu_margin_saf", name: "🇪🇺 欧洲 SAF 加氢毛利", group: "margin", unit: "$/t" },
    { code: "cn_margin_saf", name: "🇨🇳 中国 SAF 出口毛利", group: "margin", unit: "$/t" },
    { code: "cn_margin_hvo2", name: "🇨🇳 中国 HVO II 出口毛利", group: "margin", unit: "$/t" },
    { code: "us_boho_spread", name: "🇺🇸 美盘 BOHO 价差", group: "spread", unit: "¢/USG" },
    { code: "us_roho_spread", name: "🇨🇦 美盘 ROHO (菜油−ULSD)", group: "spread", unit: "$/t" },
    { code: "sea_poho_spread", name: "🇲🇾 东南亚 POHO (棕油−美ULSD)", group: "spread", unit: "$/t" },
    { code: "sea_uco_minus_cpo", name: "🇲🇾 马来 UCO − BMD 棕榈油", group: "spread", unit: "$/t" },
    { code: "us_ar_sbo_fob_spread", name: "🇺🇸−🇦🇷 美湾 − 阿根廷豆油 FOB", group: "spread", unit: "$/t" },
    { code: "arb_us_eu_sme_rme_nosub", name: "🇺🇸−🇪🇺 美SME−欧RME(不含补贴)", group: "spread", unit: "$/t" },
    { code: "arb_us_eu_sme_rme_incl", name: "🇺🇸−🇪🇺 美SME−欧RME(含RIN&LCFS)", group: "spread", unit: "$/t" },
    { code: "us_imp_eu_bd_margin", name: "🇪🇺→🇺🇸 美国进口欧洲生柴利润", group: "spread", unit: "$/t" },
    { code: "arb_us_eu_hvo_veg_nosub", name: "🇺🇸−🇪🇺 美欧HVO植物基(不含补贴)", group: "spread", unit: "$/t" },
    { code: "arb_us_eu_hvo_veg_incl", name: "🇺🇸−🇪🇺 美欧HVO植物基(含RIN&LCFS)", group: "spread", unit: "$/t" },
    { code: "arb_us_eu_hvo_uco_nosub", name: "🇺🇸−🇪🇺 美欧HVO UCO基(不含补贴)", group: "spread", unit: "$/t" },
    { code: "arb_us_eu_hvo_uco_incl", name: "🇺🇸−🇪🇺 美欧HVO UCO基(含RIN&LCFS)", group: "spread", unit: "$/t" },
    { code: "us_spread_rd_sbo_br_tallow", name: "🇺🇸−🇧🇷 RD利差(美豆油−巴牛油)", group: "spread", unit: "¢/USG" },
    { code: "arb_us_eu_rd", name: "🇺🇸→🇪🇺 美RD出口欧洲利润", group: "spread", unit: "¢/USG" },
    { code: "sea_pogo", name: "🇲🇾 东南亚 POGO (棕油−柴油)", group: "spread", unit: "$/t" },
    { code: "eu_spread_rme_gasoil", name: "🇪🇺 欧洲 RME − ICE 柴油", group: "spread", unit: "$/t" },
    { code: "arb_eu_cn_ucome", name: "🚢 欧中 UCOME 套利 (ARA−中)", group: "spread", unit: "$/t" },
    { code: "arb_eu_cn_saf", name: "✈️ 欧中 SAF 套利 (ARA−中)", group: "spread", unit: "$/t" },
    { code: "us_rin_d4", name: "🇺🇸 美国 D4 RIN", group: "bench", unit: "¢/RIN" },
    { code: "us_rvo", name: "🇺🇸 美国 RVO 合规成本", group: "bench", unit: "¢/USG" },
    { code: "us_cbot_sbo", name: "🇺🇸 CBOT 豆油主力", group: "bench", unit: "¢/lb" },
    { code: "dce_palm_p0", name: "🇨🇳 DCE 棕榈油主力 P0", group: "bench", unit: "元/吨" },
    { code: "eu_rso_usd", name: "🇪🇺 荷兰菜籽油 RSO", group: "bench", unit: "$/t" },
    { code: "eu_ice_gasoil", name: "🇪🇺 ICE 柴油 7–28天", group: "bench", unit: "$/t" },
    { code: "cn_uco_dap_cny", name: "🇨🇳 中国 UCO 含税到厂", group: "bench", unit: "CNY/t" },
  ];

  function ckPctlMeta(pct) {
    if (pct === null || pct === undefined || isNaN(pct)) return { cls: "ck-pctl-mid", bar: "#94a3b8", lamp: "ck-lamp-warn", txt: "—" };
    const p = Number(pct);
    if (p >= 85) return { cls: "ck-pctl-hi", bar: "#dc2626", lamp: "ck-lamp-closed", txt: "过热" };
    if (p >= 68) return { cls: "ck-pctl-hi", bar: "#f97316", lamp: "ck-lamp-warn", txt: "偏高" };
    if (p <= 15) return { cls: "ck-pctl-lo", bar: "#16a34a", lamp: "ck-lamp-open", txt: "冰点" };
    if (p <= 32) return { cls: "ck-pctl-lo", bar: "#0d9488", lamp: "ck-lamp-open", txt: "偏低" };
    return { cls: "ck-pctl-mid", bar: "#3b82f6", lamp: "ck-lamp-warn", txt: "中性" };
  }

  function ckFmtChg(chg, dec = 1) {
    if (chg === null || chg === undefined || isNaN(chg)) return { txt: "--", cls: "" };
    const v = Number(chg);
    return { txt: `${v >= 0 ? "+" : ""}${fmt(v, dec)}`, cls: v > 0 ? "pos" : (v < 0 ? "neg" : "") };
  }

  function ckOpenCode(code) {
    if (!code) return;
    if (window.ZpApp && typeof window.ZpApp.openTrend === "function") {
      window.ZpApp.openTrend(code);
    }
  }

  async function ensureCockpitData(force) {
    if (ckState.overview && !force) return;
    if (force) ckState.briefings = {};
    const q = force ? ("?t=" + Date.now()) : "";
    const [ov, arbs, bIdx, sdOv] = await Promise.all([
      fetch("/api/overview" + q).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/arbs" + q).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("./briefings/index.json?t=" + Date.now()).then((r) => (r.ok ? r.json() : null)).catch(() => null),
      fetch("/api/sd_overview" + q).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    ]);
    ckState.overview = ov || { kpis: {} };
    ckState.arbs = arbs || { windows: [] };
    ckState.briefIndex = bIdx || { items: [] };
    ckState.sdOverview = sdOv || {};
    ckState.oilworld = (sdOv && sdOv.oilworld_biodiesel) || null;
    const recentDates = (ckState.briefIndex.items || []).slice(0, 3).map((x) => x.trade_date).filter(Boolean);
    await Promise.all(
      recentDates.map(async (dt) => {
        try {
          const r = await fetch(`./briefings/${dt}.json?t=` + Date.now());
          if (r.ok) ckState.briefings[dt] = await r.json();
        } catch (e) {}
      })
    );
  }

  function renderCockpitPulse() {
    const items = (ckState.briefIndex && ckState.briefIndex.items) || [];
    const latestMeta = items[0] || {};
    const latestFull = ckState.briefings[latestMeta.trade_date] || {};
    const ov = ckState.overview || {};
    const dt = latestMeta.trade_date || ov.max_date || "--";
    if ($("#ckAsOf")) $("#ckAsOf").textContent = `最新交易日：${dt}${latestMeta.weekday ? " (" + latestMeta.weekday + ")" : ""}`;
    const sp = $("#ckSentPill");
    if (sp) {
      const sent = latestFull.sentiment || latestMeta.sentiment || "mixed";
      sp.className = `ck-sent-pill ck-sent-${sent === "bullish" ? "bullish" : sent === "bearish" ? "bearish" : "mixed"}`;
      sp.textContent = latestFull.sentiment_label || latestMeta.sentiment_label || "全球生柴日度快照";
    }
    const br = $("#ckBreadth");
    if (br) {
      const up = latestMeta.up_count != null ? latestMeta.up_count : "--";
      const dn = latestMeta.down_count != null ? latestMeta.down_count : "--";
      const topUp = latestMeta.top_up ? ` · 领涨：${latestMeta.top_up}` : "";
      br.textContent = `全库涨跌：↑${up} / ↓${dn}${topUp}`;
    }
    if ($("#ckHeadline")) {
      $("#ckHeadline").textContent = latestFull.headline || latestMeta.headline || "全球生物柴油价格、价差、加工利润与跨区套利实时监测";
    }
  }

  function renderCockpitPillars() {
    const grid = $("#ckPillarsGrid");
    if (!grid) return;
    const k = (ckState.overview && ckState.overview.kpis) || {};
    const tileHtml = (code, label, dec = 1) => {
      const it = k[code] || {};
      const ch = ckFmtChg(it.chg, dec);
      const pm = ckPctlMeta(it.pct);
      const pVal = it.pct != null ? Math.max(4, Math.min(100, Number(it.pct))) : 0;
      return `
        <div class="ck-hero-tile" data-ck-code="${code}" title="点击查看 ${label} 历史曲线">
          <div class="ck-tile-lbl">${label}</div>
          <div class="ck-tile-val">${fmt(it.latest, dec)}<small>${it.unit || ""}</small></div>
          <div class="ck-tile-foot">
            <span class="${ch.cls}">${ch.txt}</span>
            <span style="color:#64748b;font-weight:700;">P${it.pct != null ? Math.round(it.pct) : "--"}</span>
          </div>
          <div class="ck-pctl-bar"><div class="ck-pctl-fill" style="width:${pVal}%;background:${pm.bar};"></div></div>
        </div>`;
    };
    const rowHtml = (code, label, dec = 1) => {
      const it = k[code] || {};
      const ch = ckFmtChg(it.chg, dec);
      const pm = ckPctlMeta(it.pct);
      return `
        <div class="ck-row" data-ck-code="${code}" title="点击查看 ${label} 历史曲线">
          <span class="ck-row-name">${label}</span>
          <span class="ck-row-right">
            <span class="ck-row-val">${fmt(it.latest, dec)}</span>
            <span class="ck-row-chg ${ch.cls}">${ch.txt}</span>
            <span class="ck-pctl-tag ${pm.cls}">${it.pct != null ? Math.round(it.pct) + "%" : "--"}</span>
          </span>
        </div>`;
    };

    // Pillar 4: Extreme Signals + Arb Windows
    const scanCodes = ["us_rd_margin_avg", "us_rin_d4", "us_boho_spread", "sea_pogo", "eu_margin_rme", "eu_margin_ucome", "eu_margin_hvo2", "eu_margin_saf", "cn_margin_saf", "cn_margin_hvo2", "cn_uco_dap_cny", "eu_rso_usd"];
    const extremes = scanCodes
      .map((c) => ({ code: c, it: k[c] }))
      .filter((x) => x.it && x.it.pct != null)
      .sort((a, b) => Math.abs(b.it.pct - 50) - Math.abs(a.it.pct - 50))
      .slice(0, 4);

    const wins = ((ckState.arbs && ckState.arbs.windows) || []).slice(0, 5);

    grid.innerHTML = `
      <div class="ck-pillar-card pillar-us">
        <div class="ck-pillar-head">
          <span class="ck-pillar-title">🇺🇸 美豆油 · 美国 RIN / RD 利润</span>
          <button class="ck-mini-link" data-jump-mod="trading" data-jump-tab="cbot" type="button">深挖 →</button>
        </div>
        <div class="ck-hero-pair">
          ${tileHtml("us_cbot_sbo", "CBOT 豆油主力", 2)}
          ${tileHtml("us_rd_margin_avg", "美湾 RD 综合利润", 1)}
        </div>
        <div class="ck-rows">
          ${rowHtml("us_rin_d4", "美国 D4 RIN (¢/RIN)", 1)}
          ${rowHtml("us_rin_d6", "美国 D6 RIN (¢/RIN)", 1)}
          ${rowHtml("us_rvo", "美国 RVO 义务成本 (¢/USG)", 2)}
          ${rowHtml("us_lcfs_ca", "加州 LCFS 碳积分 ($/t)", 1)}
          ${rowHtml("us_uco_usgc", "美国 UCO 废油 (¢/lb)", 1)}
          ${rowHtml("us_bft_usgc", "美国牛羊油 BFT (¢/lb)", 1)}
          ${rowHtml("us_dco_usgc", "美湾蒸馏玉米油 DCO (¢/lb)", 1)}
          ${rowHtml("us_boho_spread", "BOHO 豆油−柴油价差", 1)}
          ${rowHtml("us_spread_rd_sbo_br_tallow", "RD利差 (美豆油−巴西牛油)", 1)}
          ${rowHtml("arb_us_eu_rd", "美 RD 出口欧洲利润 (¢/USG)", 1)}
        </div>
      </div>

      <div class="ck-pillar-card pillar-palm">
        <div class="ck-pillar-head">
          <span class="ck-pillar-title">🇲🇾🇨🇳🇦🇷 DCE/BMD 棕榈油 · 亚太 & 南美</span>
          <button class="ck-mini-link" data-jump-mod="trading" data-jump-tab="dce" type="button">深挖 →</button>
        </div>
        <div class="ck-hero-pair">
          ${tileHtml("dce_palm_p0", "DCE 棕榈油 P0", 0)}
          ${tileHtml("sea_bmd_palm_m3", "BMD 马棕 M3", 0)}
        </div>
        <div class="ck-rows">
          ${rowHtml("sea_pogo", "POGO 棕油−柴油 ($/t)", 1)}
          ${rowHtml("sea_hvo2_fob", "马六甲 HVO II FOB ($/t)", 0)}
          ${rowHtml("sea_ucome_fob", "东南亚 UCOME FOB ($/t)", 0)}
          ${rowHtml("sea_pome_my_fob", "马来 POME 废油 ($/t)", 0)}
          ${rowHtml("cn_uco_dap_cny", "中国 UCO 含税到厂 (¥/t)", 0)}
          ${rowHtml("cn_ucome_fob", "中国 UCOME FOB ($/t)", 0)}
          ${rowHtml("cn_saf_fob", "中国 SAF 航煤 FOB ($/t)", 0)}
          ${rowHtml("cn_margin_saf", "中国 SAF 出口毛利 ($/t)", 1)}
          ${rowHtml("ar_sme_fob", "阿根廷 SME FOB ($/t)", 0)}
        </div>
      </div>

      <div class="ck-pillar-card pillar-eu">
        <div class="ck-pillar-head">
          <span class="ck-pillar-title">🇪🇺 欧洲柴油 · 菜油 & ARA 生柴/碳票</span>
          <button class="ck-mini-link" data-jump-mod="trading" data-jump-tab="eu" type="button">深挖 →</button>
        </div>
        <div class="ck-hero-pair">
          ${tileHtml("eu_ice_gasoil", "ICE 柴油 7–28d", 1)}
          ${tileHtml("eu_rso_usd", "荷兰菜籽油 RSO", 1)}
        </div>
        <div class="ck-rows">
          ${rowHtml("eu_rme_fob", "欧洲 RME ARA ($/t)", 0)}
          ${rowHtml("eu_fame0_fob", "欧洲 FAME 0 ARA ($/t)", 0)}
          ${rowHtml("eu_ucome_fob", "欧洲 UCOME ARA ($/t)", 0)}
          ${rowHtml("eu_margin_rme", "RME 加工净毛利 ($/t)", 1)}
          ${rowHtml("eu_margin_ucome", "UCOME 加工毛利 ($/t)", 1)}
          ${rowHtml("eu_hvo2_fob", "欧洲 HVO II ARA ($/t)", 0)}
          ${rowHtml("eu_margin_hvo2", "HVO II 加氢毛利 ($/t)", 1)}
          ${rowHtml("eu_saf_ara", "欧洲 SAF 航煤 ARA ($/t)", 0)}
          ${rowHtml("eu_de_ghg_conv", "德国 THG 常规碳票 (€/t)", 0)}
          ${rowHtml("eu_de_ghg_ixb", "德国 THG IX-B 废油票 (€/t)", 0)}
        </div>
      </div>

      <div class="ck-pillar-card pillar-sig">
        <div class="ck-pillar-head">
          <span class="ck-pillar-title">📡 极值异动 · 海运套利开关</span>
          <button class="ck-mini-link" data-jump-mod="price" data-jump-tab="global" type="button">套利表 →</button>
        </div>
        <div class="ck-subsec-lbl">2026 分位极值报警 (点击看走势)</div>
        <div class="ck-rows">
          ${extremes.map((x) => {
            const pm = ckPctlMeta(x.it.pct);
            const nm = (x.it.name_zh || x.code).replace(/\s*\([^)]*\)/g, "").slice(0, 12);
            return `<div class="ck-row" data-ck-code="${x.code}"><span class="ck-row-name">${nm}</span><span class="ck-row-right"><span class="ck-row-val">${fmt(x.it.latest, 1)}</span><span class="ck-pctl-tag ${pm.cls}">P${Math.round(x.it.pct)} ${pm.txt}</span></span></div>`;
          }).join("")}
        </div>
        <div class="ck-subsec-lbl">海运套利窗口开关 (${(ckState.arbs && ckState.arbs.trade_date) || "--"})</div>
        <div class="ck-rows">
          ${wins.map((w) => {
            const open = Number(w.full_cargo_open) > 0 || Number(w.part_cargo_open) > 0;
            const tk = w.tank_type ? ` (${String(w.tank_type).replace(/\s*\(.*?\)/g, "").slice(0, 7)})` : "";
            return `<div class="ck-row" data-jump-mod="price" data-jump-tab="global" title="${w.origin}→${w.destination} ${w.product} · ${w.tank_type || ""}"><span class="ck-row-name">${w.origin}→${w.destination} ${w.product}${tk}</span><span class="ck-row-right"><span class="ck-row-val">$${fmt(w.spread, 0)}</span><span class="ck-lamp ${open ? "ck-lamp-open" : "ck-lamp-closed"}">${open ? "开启" : "关闭"}</span></span></div>`;
          }).join("")}
        </div>
      </div>`;
  }

  function renderCockpitMatrix() {
    const tbody = $("#ckMatrixBody");
    if (!tbody) return;
    const k = (ckState.overview && ckState.overview.kpis) || {};
    const f = ckState.matrixFilter || "all";
    const rows = CK_MATRIX_SPEC.filter((r) => f === "all" || r.group === f);
    tbody.innerHTML = rows
      .map((spec) => {
        const it = k[spec.code];
        if (!it) return "";
        const dec = spec.unit === "¢/lb" || spec.unit === "$/USG" || spec.code === "us_rvo" ? 2 : (spec.unit === "元/吨" || spec.unit === "CNY/t" ? 0 : 1);
        const ch = ckFmtChg(it.chg, dec);
        const pm = ckPctlMeta(it.pct);
        const pVal = it.pct != null ? Math.max(4, Math.min(100, Number(it.pct))) : 0;
        const usdSub = (spec.showUsdT && it.latest_usd_t != null)
          ? `<div style="color:#64748b;font-size:10px;font-weight:600;">≈ ${fmt(it.latest_usd_t, 0)} $/t</div>`
          : (spec.showUsdT && it.latest != null ? `<div style="color:#64748b;font-size:10px;font-weight:600;">≈ ${fmt(Number(it.latest) * 3.3868, 0)} $/t</div>` : "");
        return `
          <tr data-ck-code="${spec.code}" style="cursor:pointer;" title="点击查看历史走势与分位">
            <td><b>${spec.name}</b> <span style="color:#64748b;font-size:10.5px;">${it.unit || spec.unit}</span></td>
            <td class="r num"><b>${fmt(it.latest, dec)}</b>${usdSub}</td>
            <td class="r num ${ch.cls}"><b>${ch.txt}</b></td>
            <td class="r num" style="color:#64748b;">${fmt(it.avg30, dec)}</td>
            <td class="r num">
              <div class="ck-pctl-cell">
                <div class="ck-pctl-track"><div class="ck-pctl-track-fill" style="width:${pVal}%;background:${pm.bar};"></div></div>
                <span style="min-width:34px;font-weight:700;">${it.pct != null ? Math.round(it.pct) + "%" : "--"}</span>
              </div>
            </td>
            <td class="c"><span class="ck-lamp ${pm.lamp}">${pm.txt}</span></td>
          </tr>`;
      })
      .join("");
  }

  function ckTrim(txt, maxLen) {
    const s = String(txt || "").replace(/\s+/g, " ").trim();
    if (!s) return "";
    return s.length > maxLen ? s.slice(0, maxLen) + "…" : s;
  }

  const CK_TRADE_SD_CAT_RE = /贸易流|海关|供需|产能|原料流向|平衡表/;
  const CK_TRADE_SD_TXT_RE = /海关|出口环比|进口环比|大豆压榨|压榨量|MPOB|GAPKI|EPA EMTS|EIA月度|USDA|Eurostat|Census|重塑.*贸易流|剔除.*POME/;

  function ckPartitionBriefing(b) {
    const events = (b && Array.isArray(b.events)) ? b.events : [];
    const explicit = (b && Array.isArray(b.data_updates) && b.data_updates.length) ? b.data_updates : null;

    if (explicit) {
      const usedIds = new Set(explicit.map((u) => u.event_id).filter(Boolean));
      const usedTitles = explicit.map((u) => String(u.title || "").slice(0, 14)).filter(Boolean);
      const wireEvents = events.filter((ev) => {
        if (ev.id && usedIds.has(ev.id)) return false;
        const t = String(ev.title || "");
        if (usedTitles.some((ut) => ut && t.includes(ut))) return false;
        if (CK_TRADE_SD_CAT_RE.test(ev.category || "")) return false;
        return true;
      });
      return { wireEvents, dataUpdates: explicit };
    }

    const wireEvents = [];
    const dataUpdates = [];
    events.forEach((ev) => {
      const cat = String(ev.category || "");
      const txt = `${cat} ${ev.title || ""} ${ev.detail || ""}`;
      const isPriceOnly = /价格异动|利润|价差|套利/.test(cat) && !/海关|压榨|出口激增|供需/.test(ev.title || "");
      if (!isPriceOnly && (CK_TRADE_SD_CAT_RE.test(cat) || CK_TRADE_SD_TXT_RE.test(txt))) {
        dataUpdates.push({
          event_id: ev.id || "",
          region: ev.region || "GLB",
          tag: cat || "贸易流与供需",
          impact: ev.impact || "mixed",
          title: ev.title || "",
          data_point: ev.detail || "",
          meaning: ev.desk_takeaway || ev.impact_label || "",
          jump_mod: "sd",
          jump_tab: "map",
          related_codes: ev.related_codes || [],
        });
      } else {
        wireEvents.push(ev);
      }
    });
    return { wireEvents, dataUpdates };
  }

  function renderCockpitWire() {
    const listEl = $("#ckWireList");
    if (!listEl) return;
    const k = (ckState.overview && ckState.overview.kpis) || {};
    const mode = ckState.wireMode || "today";
    const items = (ckState.briefIndex && ckState.briefIndex.items) || [];

    if (mode === "oilworld") {
      const ow = ckState.oilworld || {};
      const reps = (ow.reports || []).slice(0, 5);
      listEl.innerHTML = reps
        .map(
          (r) => `
          <div class="ck-bullet ev-mix">
            <div class="ck-b-head">
              <span class="ck-lamp ck-lamp-warn">油世界</span>
              <span class="badge badge-eu">${(r.date || "").slice(5)}</span>
              <span class="ck-b-title">${r.title || ""}</span>
            </div>
            ${r.headline ? `<div class="ck-b-detail">${r.headline}</div>` : ""}
            ${r.commentary ? `<div class="ck-b-takeaway"><b>→</b> ${r.commentary}</div>` : ""}
          </div>`
        )
        .join("");
      return;
    }

    const datesToShow = mode === "recent3" ? items.slice(0, 3).map((x) => x.trade_date) : items.slice(0, 1).map((x) => x.trade_date);
    const evs = [];
    datesToShow.forEach((dt) => {
      const b = ckState.briefings[dt];
      if (!b || !b.events) return;
      const { wireEvents } = ckPartitionBriefing(b);
      const src = wireEvents.length ? wireEvents : b.events;
      const sliceN = mode === "recent3" ? 2 : src.length;
      src.slice(0, sliceN).forEach((ev) => evs.push({ ...ev, _dt: dt }));
    });

    listEl.innerHTML = evs
      .map((ev) => {
        const impCls = ev.impact === "bullish" ? "ev-bull" : (ev.impact === "bearish" ? "ev-bear" : "ev-mix");
        const impLbl = ev.impact === "bullish" ? "偏多" : (ev.impact === "bearish" ? "偏空" : "分化");
        const impBadge = ev.impact === "bullish" ? "ck-lamp-closed" : (ev.impact === "bearish" ? "ck-lamp-open" : "ck-lamp-warn");
        const chips = (ev.related_codes || [])
          .slice(0, 3)
          .map((c) => {
            const nm = (k[c] && k[c].name_zh) ? k[c].name_zh.replace(/\s*\([^)]*\)/g, "").slice(0, 10) : c;
            return `<button class="ck-chip-btn" data-ck-code="${c}" type="button">${nm}</button>`;
          })
          .join("");
        const fullDetail = String(ev.detail || "").trim();
        const fullTakeaway = String(ev.desk_takeaway || ev.impact_label || "").trim();
        const dateTag = mode === "recent3" && ev._dt ? `<span class="badge" style="background:#f1f5f9;color:#475569;">${ev._dt.slice(5)}</span>` : "";
        return `
          <div class="ck-bullet ${impCls}">
            <div class="ck-b-head">
              <span class="ck-lamp ${impBadge}">${impLbl}</span>
              <span class="badge badge-eu">${ev.region || "GLB"}</span>
              ${dateTag}
              <span class="ck-b-title">${ev.title || ""}</span>
              ${chips}
            </div>
            ${fullDetail && mode === "today" ? `<div class="ck-b-detail">${fullDetail}</div>` : ""}
            ${fullTakeaway ? `<div class="ck-b-takeaway"><b>→</b> ${fullTakeaway}</div>` : ""}
          </div>`;
      })
      .join("");
  }

  function renderCockpitDataUpdates() {
    const listEl = $("#ckDataUpdatesList");
    const freshEl = $("#ckDataFreshness");
    if (!listEl) return;
    const k = (ckState.overview && ckState.overview.kpis) || {};
    const items = (ckState.briefIndex && ckState.briefIndex.items) || [];
    const latestMeta = items[0] || {};
    const dt = latestMeta.trade_date || (ckState.overview && ckState.overview.max_date) || "--";
    const latestFull = ckState.briefings[dt] || {};

    const { dataUpdates: updates } = ckPartitionBriefing(latestFull);

    if ($("#ckDataUpdatesSub")) {
      $("#ckDataUpdatesSub").textContent = updates.length
        ? `${dt} 重要贸易和供需数据更新（${updates.length} 项）· 简述核心数据并给出评论`
        : `${dt} 当日暂无重要贸易或供需官方数据发布（下方为全库核心官方数据最新期数）`;
    }

    if (!updates.length) {
      listEl.innerHTML = `<div class="ck-du-empty">当日（${dt}）暂无新的重磅海关贸易流或供需平衡官方数据发布，市场以盘面价格与政策预期交易为主。</div>`;
    } else {
      listEl.innerHTML = updates
        .map((u) => {
          const impCls = u.impact === "bullish" ? "ev-bull" : (u.impact === "bearish" ? "ev-bear" : "ev-mix");
          const impLbl = u.impact === "bullish" ? "偏多" : (u.impact === "bearish" ? "偏空" : "分化");
          const impBadge = u.impact === "bullish" ? "ck-lamp-closed" : (u.impact === "bearish" ? "ck-lamp-open" : "ck-lamp-warn");
          const chips = (u.related_codes || [])
            .slice(0, 3)
            .map((c) => {
              const nm = (k[c] && k[c].name_zh) ? k[c].name_zh.replace(/\s*\([^)]*\)/g, "").slice(0, 10) : c;
              return `<button class="ck-chip-btn" data-ck-code="${c}" type="button">${nm}</button>`;
            })
            .join("");
          const jumpBtn = u.jump_mod
            ? `<button class="ck-mini-link" data-jump-mod="${u.jump_mod}" data-jump-tab="${u.jump_tab || ""}" type="button">看数据 →</button>`
            : "";
          return `
            <div class="ck-du-item ${impCls}">
              <div class="ck-du-head">
                <span class="ck-lamp ${impBadge}">${impLbl}</span>
                <span class="badge badge-eu">${u.region || "GLB"}</span>
                <span class="ck-du-tag">${u.tag || "贸易流/供需"}</span>
                <span class="ck-du-title">${u.title || ""}</span>
                ${chips}
                ${jumpBtn}
              </div>
              ${u.data_point ? `<div class="ck-du-data"><b>核心数据：</b>${u.data_point}</div>` : ""}
              ${u.meaning ? `<div class="ck-du-meaning"><b>数据评论：</b>${u.meaning}</div>` : ""}
            </div>`;
        })
        .join("");
    }

    // Live official S&D & customs freshness pills
    if (freshEl) {
      const sd = ckState.sdOverview || {};
      const euWk = sd.eu_customs_weekly || [];
      const euWkMax = euWk.length ? euWk.reduce((m, r) => ((r.obs_date || "") > m ? r.obs_date : m), "") : "2026-12-10";
      const cnMo = sd.argus_cn_monthly || [];
      const cnMax = cnMo.length ? cnMo[cnMo.length - 1].ym : "2026-11";
      const d4Mo = sd.us_d4_monthly || [];
      const d4Max = d4Mo.length ? d4Mo[d4Mo.length - 1].ym : "2026-11";
      const gapki = sd.gapki_monthly || [];
      const gapkiMax = gapki.length ? gapki.reduce((m, r) => ((r.ym || "") > m ? r.ym : m), "") : "2026-10";
      const mpob = (sd.mpob_monthly || []).filter((r) => Number(r.is_forecast || 0) === 0);
      const mpobMax = mpob.length ? mpob.reduce((m, r) => ((r.ym || "") > m ? r.ym : m), "") : "2026-11";
      const taAsOf = (sd.eu_us_transatlantic && sd.eu_us_transatlantic.as_of) || dt;
      freshEl.innerHTML = [
        `<span class="ck-du-fpill">🇪🇺 欧盟周度海关：<b>${euWkMax}</b></span>`,
        `<span class="ck-du-fpill">🇨🇳 中国SAF/HVO/UCO：<b>${cnMax}</b></span>`,
        `<span class="ck-du-fpill">🇺🇸 EPA D4月度：<b>${d4Max}</b></span>`,
        `<span class="ck-du-fpill">🇲🇾 MPOB官方：<b>${mpobMax}</b></span>`,
        `<span class="ck-du-fpill">🇮🇩 GAPKI官方：<b>${gapkiMax}</b></span>`,
        `<span class="ck-du-fpill">🌊 跨大西洋价差：<b>${taAsOf}</b></span>`,
      ].join("");
    }
  }

  function bindCockpitEvents() {
    const mod = $("#module-cockpit");
    if (!mod || mod.dataset.ckBound) return;
    mod.dataset.ckBound = "1";

    mod.addEventListener("click", (e) => {
      const jumpBtn = e.target.closest("[data-jump-mod]");
      if (jumpBtn) {
        if (window.jumpToBoard) window.jumpToBoard(jumpBtn.dataset.jumpMod, jumpBtn.dataset.jumpTab || "");
        return;
      }
      const codeEl = e.target.closest("[data-ck-code]");
      if (codeEl) {
        ckOpenCode(codeEl.dataset.ckCode);
      }
    });

    const mf = $("#ckMatrixFilter");
    if (mf) {
      mf.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#ckMatrixFilter .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        ckState.matrixFilter = btn.dataset.ckf;
        renderCockpitMatrix();
      });
    }

    const ws = $("#ckWireSwitch");
    if (ws) {
      ws.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#ckWireSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        ckState.wireMode = btn.dataset.ckw;
        renderCockpitWire();
      });
    }
  }

  window.loadCockpitModule = async function (force) {
    bindCockpitEvents();
    await ensureCockpitData(!!force);
    renderCockpitPulse();
    renderCockpitPillars();
    renderCockpitMatrix();
    renderCockpitDataUpdates();
    renderCockpitWire();
  };

  window.loadCockpitModule().catch((err) => console.error("Cockpit init error:", err));
})();

/* ==================== MODULE 5: GLOBAL BIOFUEL (ETHANOL x BIODIESEL TOPIC) ==================== */
(function () {
  "use strict";

  var beState = {
    data: null,
    activeTab: "us_chain",
    usC1Mode: "rins",
    usC2Mode: "epa_rin",
    brMode: "ethanol",
    corrMode: "return",
    tradeMode: "arb",
    hlCarbonMode: "us_lcfs",
    hlSugarMode: "sugar_eth",
    bound: false,
    renderedTabs: {},
    charts: {},
  };

  function be$(sel) { return document.querySelector(sel); }
  function be$$(sel) { return Array.prototype.slice.call(document.querySelectorAll(sel)); }

  function beClear(node) {
    if (!node) return;
    while (node.firstChild) node.removeChild(node.firstChild);
  }

  function beEl(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = String(text);
    return n;
  }

  function beGetChart(id) {
    var dom = document.getElementById(id);
    if (!dom || !window.echarts) return null;
    if (!beState.charts[id]) {
      beState.charts[id] = window.echarts.init(dom);
    }
    return beState.charts[id];
  }

  function beResizeAll() {
    Object.keys(beState.charts).forEach(function (k) {
      try { beState.charts[k].resize(); } catch (e) {}
    });
  }

  function renderBeHero(d) {
    var meta = d.meta || {};
    var tEl = be$("#beHeroTitle");
    var sEl = be$("#beHeroSub");
    if (tEl && meta.title) tEl.textContent = "🌽 " + meta.title;
    if (sEl && meta.subtitle) sEl.textContent = meta.subtitle + " · 数据截止 " + (meta.as_of || "--");

    var badgesEl = be$("#beHeroBadges");
    if (badgesEl) {
      beClear(badgesEl);
      var srcs = (meta.sources || []).slice();
      srcs.unshift("数据截止：" + (meta.as_of || "--"));
      srcs.forEach(function (txt) {
        badgesEl.appendChild(beEl("span", "ow-stat-pill", txt));
      });
    }

    var kpiEl = be$("#beKpiStrip");
    if (kpiEl) {
      beClear(kpiEl);
      (d.kpis || []).forEach(function (k) {
        var card = beEl("div", "be-kpi-card tone-" + (k.tone || "neutral") + (k.code ? " is-clickable" : ""));
        if (k.code) {
          card.dataset.beCode = k.code;
          card.title = "点击查看历史日频走势弹窗";
        }
        card.appendChild(beEl("div", "be-kpi-lbl", k.label || ""));
        var vrow = beEl("div", "be-kpi-val-row");
        vrow.appendChild(beEl("span", "be-kpi-val", k.value || "--"));
        vrow.appendChild(beEl("span", "be-kpi-unit", k.unit || ""));
        card.appendChild(vrow);
        card.appendChild(beEl("div", "be-kpi-sub", k.sub || ""));
        var foot = beEl("div", "be-kpi-foot");
        foot.appendChild(beEl("span", "", "截至 " + (k.date || "--")));
        if (k.code) foot.appendChild(beEl("span", "", "点击看走势 →"));
        card.appendChild(foot);
        kpiEl.appendChild(card);
      });
    }
  }

  function renderBeUsDaily(d) {
    var ch = beGetChart("chartBeUsDaily");
    if (!ch || !d.daily) return;
    var mode = beState.usC1Mode;
    var tEl = be$("#beUsChart1Title");
    var sEl = be$("#beUsChart1Sub");

    if (mode === "rins") {
      var r = d.daily.us_rins || {};
      if (tEl) tEl.textContent = "美国 D4 / D5 / D6 RIN 日频走势与 D4−D6 嵌套价差（2026 实测）";
      if (sEl) sEl.textContent = "¢/RIN · 2026 日波动相关性 r=+0.93；E15 放开预期曾引发 D6 急挫、D4−D6 创阶段高位";
      ch.setOption({
        tooltip: { trigger: "axis" },
        legend: { top: 4, textStyle: { fontSize: 11 } },
        grid: { left: 48, right: 48, top: 36, bottom: 28 },
        xAxis: { type: "category", data: r.dates || [], axisLabel: { fontSize: 10 } },
        yAxis: [
          { type: "value", name: "¢/RIN", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
          { type: "value", name: "D4−D6", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 }, splitLine: { show: false } },
        ],
        series: [
          { name: "D4 RIN (生柴)", type: "line", data: r.d4 || [], showSymbol: false, lineStyle: { width: 2.2, color: "#be2a1e" }, itemStyle: { color: "#be2a1e" } },
          { name: "D5 RIN (先进/甘蔗醇)", type: "line", data: r.d5 || [], showSymbol: false, lineStyle: { width: 1.4, type: "dashed", color: "#b45309" }, itemStyle: { color: "#b45309" } },
          { name: "D6 RIN (玉米乙醇)", type: "line", data: r.d6 || [], showSymbol: false, lineStyle: { width: 2.2, color: "#1d4ed8" }, itemStyle: { color: "#1d4ed8" } },
          { name: "D4−D6 价差 (右轴)", type: "bar", yAxisIndex: 1, data: r.d4_minus_d6 || [], itemStyle: { color: "rgba(180,83,9,0.22)" } },
        ],
      }, true);
    } else if (mode === "fuels") {
      var f = d.daily.us_fuels || {};
      if (tEl) tEl.textContent = "美国 NYMEX 汽油 (RBOB) / 柴油 (ULSD) / 芝加哥乙醇日频走势";
      if (sEl) sEl.textContent = "¢/USG · 芝加哥乙醇与 RBOB / ULSD 2026 水平相关均达 +0.85，受能源裂解共同牵引";
      ch.setOption({
        tooltip: { trigger: "axis" },
        legend: { top: 4, textStyle: { fontSize: 11 } },
        grid: { left: 48, right: 48, top: 36, bottom: 28 },
        xAxis: { type: "category", data: f.dates || [], axisLabel: { fontSize: 10 } },
        yAxis: [
          { type: "value", name: "¢/USG", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
          { type: "value", name: "RBOB−乙醇", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 }, splitLine: { show: false } },
        ],
        series: [
          { name: "NYMEX ULSD 柴油", type: "line", data: f.ulsd || [], showSymbol: false, lineStyle: { width: 2, color: "#1c1917" }, itemStyle: { color: "#1c1917" } },
          { name: "NYMEX RBOB 汽油", type: "line", data: f.rbob || [], showSymbol: false, lineStyle: { width: 2, color: "#d97706" }, itemStyle: { color: "#d97706" } },
          { name: "芝加哥燃料乙醇", type: "line", data: f.eth_chi || [], showSymbol: false, lineStyle: { width: 2.2, color: "#15803d" }, itemStyle: { color: "#15803d" } },
          { name: "RBOB−乙醇 (右轴)", type: "bar", yAxisIndex: 1, data: f.rbob_minus_eth || [], itemStyle: { color: "rgba(21,128,61,0.18)" } },
        ],
      }, true);
    } else {
      var o = d.daily.us_oils || {};
      if (tEl) tEl.textContent = "美国生柴核心油脂原料日频对比：豆油 / 菜籽油 / 玉米油 DCO / 牛油 / UCO";
      if (sEl) sEl.textContent = "¢/lb · 乙醇副产 DCO 与 CBOT 豆油水平相关 +0.94 且享 45Z 低CI溢价；菜油受 45Z 抵免差距制约";
      ch.setOption({
        tooltip: { trigger: "axis" },
        legend: { top: 4, textStyle: { fontSize: 10.5 } },
        grid: { left: 48, right: 24, top: 36, bottom: 28 },
        xAxis: { type: "category", data: o.dates || [], axisLabel: { fontSize: 10 } },
        yAxis: { type: "value", name: "¢/lb", scale: true, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
        series: [
          { name: "CBOT 豆油", type: "line", data: o.sbo || [], showSymbol: false, lineStyle: { width: 2.2, color: "#be2a1e" }, itemStyle: { color: "#be2a1e" } },
          { name: "美湾玉米油 DCO", type: "line", data: o.dco || [], showSymbol: false, lineStyle: { width: 2.2, color: "#15803d" }, itemStyle: { color: "#15803d" } },
          { name: "美菜籽油 RBD", type: "line", data: o.canola_rbd || [], showSymbol: false, lineStyle: { width: 1.8, color: "#d97706" }, itemStyle: { color: "#d97706" } },
          { name: "美湾牛油 BFT", type: "line", data: o.tallow || [], showSymbol: false, lineStyle: { width: 1.5, type: "dashed", color: "#6d28d9" }, itemStyle: { color: "#6d28d9" } },
          { name: "美湾 UCO", type: "line", data: o.uco || [], showSymbol: false, lineStyle: { width: 1.5, type: "dotted", color: "#0284c7" }, itemStyle: { color: "#0284c7" } },
        ],
      }, true);
    }
  }

  function renderBeUsOfficial(d) {
    var ch = beGetChart("chartBeUsOfficial");
    if (!ch) return;
    var mode = beState.usC2Mode;
    var tEl = be$("#beUsChart2Title");
    var sEl = be$("#beUsChart2Sub");

    if (mode === "epa_rin") {
      var rows = (d.epa_rin_gen && d.epa_rin_gen.annual) || [];
      if (tEl) tEl.textContent = "US EPA 官方历年 RIN 生成量（2016–2026.11，亿枚）";
      if (sEl) sEl.textContent = (d.epa_rin_gen && d.epa_rin_gen.source) || "";
      ch.setOption({
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        legend: { top: 4, textStyle: { fontSize: 11 } },
        grid: { left: 48, right: 20, top: 36, bottom: 32 },
        xAxis: { type: "category", data: rows.map(function (r) { return r.year; }), axisLabel: { fontSize: 10, rotate: 20 } },
        yAxis: { type: "value", name: "亿枚 RIN", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
        series: [
          { name: "D6 常规乙醇", type: "bar", stack: "rin", data: rows.map(function (r) { return r.d6; }), itemStyle: { color: "#2563eb" } },
          { name: "D4 生物质基柴油", type: "bar", stack: "rin", data: rows.map(function (r) { return r.d4; }), itemStyle: { color: "#be2a1e" } },
          { name: "D3 纤维素/RNG", type: "bar", stack: "rin", data: rows.map(function (r) { return r.d3; }), itemStyle: { color: "#15803d" } },
          { name: "D5 先进(含巴醇)", type: "bar", stack: "rin", data: rows.map(function (r) { return r.d5; }), itemStyle: { color: "#d97706" } },
        ],
      }, true);
    } else if (mode === "eia_feed") {
      var fs = (d.eia_feedstocks && d.eia_feedstocks.annual_kt) || [];
      if (tEl) tEl.textContent = "US EIA 官方生柴原料年度投料结构（豆油 / 菜油 / 玉米油 DCO / 牛油 / UCO）";
      if (sEl) sEl.textContent = (d.eia_feedstocks && d.eia_feedstocks.source) || "";
      ch.setOption({
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        legend: { top: 4, textStyle: { fontSize: 10.5 } },
        grid: { left: 54, right: 20, top: 36, bottom: 28 },
        xAxis: { type: "category", data: fs.map(function (r) { return r.year; }), axisLabel: { fontSize: 10 } },
        yAxis: { type: "value", name: "千吨 (kt)", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
        series: [
          { name: "豆油 SBO", type: "bar", stack: "f", data: fs.map(function (r) { return r.sbo_kt; }), itemStyle: { color: "#be2a1e" } },
          { name: "牛油 Tallow", type: "bar", stack: "f", data: fs.map(function (r) { return r.tallow_kt; }), itemStyle: { color: "#7c3aed" } },
          { name: "黄油脂/UCO", type: "bar", stack: "f", data: fs.map(function (r) { return r.yg_kt; }), itemStyle: { color: "#0284c7" } },
          { name: "玉米油 DCO (乙醇副产)", type: "bar", stack: "f", data: fs.map(function (r) { return r.dco_kt; }), itemStyle: { color: "#15803d" } },
          { name: "菜籽油 Canola", type: "bar", stack: "f", data: fs.map(function (r) { return r.canola_kt; }), itemStyle: { color: "#d97706" } },
        ],
      }, true);
    } else {
      var ea = (d.eia_ethanol && d.eia_ethanol.annual) || [];
      var cap = (d.eia_ethanol && d.eia_ethanol.capacity_100mgal) || 184.4;
      if (tEl) tEl.textContent = "US EIA 官方燃料乙醇产量、国内消费与净出口（2015–2026E，亿加仑）";
      if (sEl) sEl.textContent = (d.eia_ethanol && d.eia_ethanol.source) || "";
      ch.setOption({
        tooltip: { trigger: "axis" },
        legend: { top: 4, textStyle: { fontSize: 11 } },
        grid: { left: 48, right: 44, top: 36, bottom: 28 },
        xAxis: { type: "category", data: ea.map(function (r) { return r.year; }), axisLabel: { fontSize: 10 } },
        yAxis: [
          { type: "value", name: "亿加仑", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
          { type: "value", name: "净出口(亿加仑)", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 }, splitLine: { show: false } },
        ],
        series: [
          {
            name: "美国乙醇产量", type: "bar", data: ea.map(function (r) { return r.prod_100mgal; }), itemStyle: { color: "#15803d" },
            markLine: { silent: true, symbol: "none", lineStyle: { type: "dashed", color: "#991b1b" }, data: [{ yAxis: cap, name: "在运产能 " + cap }] },
          },
          { name: "美国国内消费", type: "line", data: ea.map(function (r) { return r.cons_100mgal; }), lineStyle: { width: 2.2, color: "#1d4ed8" }, itemStyle: { color: "#1d4ed8" } },
          { name: "美国净出口 (右轴)", type: "line", yAxisIndex: 1, data: ea.map(function (r) { return r.net_exp_100mgal; }), lineStyle: { width: 2.2, color: "#b45309" }, itemStyle: { color: "#b45309" } },
        ],
      }, true);
    }
  }

  function renderBeUsTable(d) {
    var srcEl = be$("#beE15Source");
    if (srcEl && d.us_e15_scenarios && d.us_e15_scenarios.source) {
      srcEl.textContent = d.us_e15_scenarios.source;
    }
    var tb = be$("#beE15Body");
    if (tb) {
      beClear(tb);
      ((d.us_e15_scenarios && d.us_e15_scenarios.rows) || []).forEach(function (r) {
        var tr = beEl("tr");
        [r.stage, r.blend_rate, r.us_cons_delta, r.us_prod_delta, r.us_exp_delta, r.br_prod_delta, r.oil_spillover].forEach(function (txt, idx) {
          tr.appendChild(beEl("td", idx === 0 ? "fw-b" : "", txt));
        });
        tb.appendChild(tr);
      });
    }
    var callout = be$("#beUsCallout");
    if (callout && d.snapshots) {
      var sp = d.snapshots;
      var gapCan = (sp.us_rd_margin_sbo !== null && sp.us_rd_margin_canola !== null)
        ? (sp.us_rd_margin_sbo - sp.us_rd_margin_canola).toFixed(1)
        : "33.0";
      callout.textContent =
        "💡 核心解读（为何菜油与乙醇都能帮你看懂美豆油）：" +
        "① 在 45Z 新口径取消北美豆油农业 ILUC 惩罚后，美湾豆油制 RD 利润（" + (sp.us_rd_margin_sbo || "--") + "¢/USG）显著领先菜油路径（" + (sp.us_rd_margin_canola || "--") + "¢/USG，差值约 " + gapCan + "¢），EIA 2026 年 1–9 月美国生柴豆油投料已达 545.8 万吨（9 个月即超 2025 全年！）；" +
        "② 乙醇副产玉米油 DCO 投料稳步攀升至年化 ~220 万吨，美湾 DCO 报价（" + (sp.us_dco_usgc || "--") + "¢/lb）凭借低 CI 溢价站稳 CBOT 豆油上方；" +
        "③ 2026-12 全年 E15 放开后，短期通过 D6 过剩预期拉阔 D4−D6 RIN 价差，中期打满 184 亿加仑产能并额外释放 9–18 万吨美本土 DCO，同时抽紧全球乙醇出口池。";
    }
  }

  function renderBeBrazilChart(d) {
    var ch = beGetChart("chartBeBrazil");
    if (!ch || !d.brazil_ethanol) return;
    var mode = beState.brMode;
    var tEl = be$("#beBrChartTitle");
    var sEl = be$("#beBrChartSub");
    if (mode === "ethanol") {
      var rows = d.brazil_ethanol.seasons || [];
      if (tEl) tEl.textContent = "巴西中南部乙醇结构演化：甘蔗 vs 玉米乙醇（十亿升 / 百万 m³）";
      if (sEl) sEl.textContent = d.brazil_ethanol.source || "";
      ch.setOption({
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        legend: { top: 4, textStyle: { fontSize: 11 } },
        grid: { left: 48, right: 48, top: 36, bottom: 28 },
        xAxis: { type: "category", data: rows.map(function (r) { return r.season; }), axisLabel: { fontSize: 10 } },
        yAxis: [
          { type: "value", name: "十亿升", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
          { type: "value", name: "玉米占比%", max: 40, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 }, splitLine: { show: false } },
        ],
        series: [
          { name: "甘蔗乙醇", type: "bar", stack: "br", data: rows.map(function (r) { return r.cane_bnl; }), itemStyle: { color: "#15803d" } },
          { name: "玉米乙醇 (全年开工)", type: "bar", stack: "br", data: rows.map(function (r) { return r.corn_bnl; }), itemStyle: { color: "#d97706" } },
          { name: "玉米乙醇占比% (右轴)", type: "line", yAxisIndex: 1, data: rows.map(function (r) { return r.corn_share_pct; }), lineStyle: { width: 2.5, color: "#be2a1e" }, itemStyle: { color: "#be2a1e" } },
        ],
      }, true);
    } else {
      var psd = d.brazil_ethanol.br_corn_psd || [];
      if (tEl) tEl.textContent = "巴西玉米产量 vs 工业/食用消费（乙醇主引擎，USDA PSD 百万吨）";
      if (sEl) sEl.textContent = "源自翡翠数据 USDA PSD：巴西玉米工业消费 4 年翻倍（18.5 → 37.0 百万吨），持续挤压内陆过剩粮并释放 TCO + DDGS";
      ch.setOption({
        tooltip: { trigger: "axis" },
        legend: { top: 4, textStyle: { fontSize: 11 } },
        grid: { left: 48, right: 44, top: 36, bottom: 28 },
        xAxis: { type: "category", data: psd.map(function (r) { return r.my; }), axisLabel: { fontSize: 10.5 } },
        yAxis: [
          { type: "value", name: "百万吨", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
          { type: "value", name: "工业消费", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 }, splitLine: { show: false } },
        ],
        series: [
          { name: "巴西玉米总产量", type: "bar", data: psd.map(function (r) { return r.prod_mt; }), itemStyle: { color: "#cbd5e1" } },
          { name: "巴西玉米出口量", type: "bar", data: psd.map(function (r) { return r.exp_mt; }), itemStyle: { color: "#3b82f6" } },
          { name: "食用/种用/工业消费 (右轴)", type: "line", yAxisIndex: 1, data: psd.map(function (r) { return r.ind_use_mt; }), lineStyle: { width: 2.8, color: "#be2a1e" }, itemStyle: { color: "#be2a1e" } },
        ],
      }, true);
    }
  }

  function renderBeGlobalTop(d) {
    var ch = beGetChart("chartBeGlobalTop");
    if (!ch || !d.global_countries) return;
    var rows = d.global_countries.rows || [];
    ch.setOption({
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
      legend: { top: 4, textStyle: { fontSize: 11 } },
      grid: { left: 88, right: 24, top: 34, bottom: 42 },
      xAxis: { type: "value", name: "百万加仑 (Million Gallons)", nameLocation: "middle", nameGap: 24, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
      yAxis: { type: "category", inverse: true, data: rows.map(function (r) { return r.country; }), axisLabel: { fontSize: 11 } },
      series: [
        { name: "2024 实绩", type: "bar", data: rows.map(function (r) { return r.p2024_mgal; }), itemStyle: { color: "#cbd5e1" } },
        { name: "2025 实绩", type: "bar", data: rows.map(function (r) { return r.p2025_mgal; }), itemStyle: { color: "#2d6a4f" } },
      ],
    }, true);

    var chainsEl = be$("#beBrChainsGrid");
    if (chainsEl) {
      beClear(chainsEl);
      ((d.brazil_ethanol && d.brazil_ethanol.ethanol_to_soyoil_chains) || []).forEach(function (c) {
        var card = beEl("div", "be-chain-card tone-" + (c.tone || "neutral"));
        var hd = beEl("div", "be-chain-head");
        hd.appendChild(beEl("span", "be-chain-tag", c.tag));
        hd.appendChild(beEl("span", "be-chain-dir tone-" + (c.tone || "neutral"), c.direction));
        card.appendChild(hd);
        card.appendChild(beEl("div", "be-chain-text", c.logic));
        chainsEl.appendChild(card);
      });
    }

    var srcEl = be$("#beGlobalSource");
    if (srcEl && d.global_countries.source) srcEl.textContent = d.global_countries.source;

    var tb = be$("#beGlobalCountriesBody");
    if (tb) {
      beClear(tb);
      rows.forEach(function (r) {
        var tr = beEl("tr");
        tr.appendChild(beEl("td", "c", r.rank));
        tr.appendChild(beEl("td", "fw-b", r.country));
        tr.appendChild(beEl("td", "r", Number(r.p2024_mgal).toLocaleString()));
        tr.appendChild(beEl("td", "r fw-b", Number(r.p2025_mgal).toLocaleString()));
        tr.appendChild(beEl("td", "r", r.share_pct + "%"));
        tr.appendChild(beEl("td", "", r.feedstock));
        tr.appendChild(beEl("td", "", r.mandate));
        tr.appendChild(beEl("td", "", r.trade_role));
        tr.appendChild(beEl("td", "", r.biodiesel_link));
        tb.appendChild(tr);
      });
    }
  }

  function renderBeCorrChart(d) {
    var ch = beGetChart("chartBeCorr");
    if (!ch || !d.correlations) return;
    var cor = d.correlations;
    var mode = beState.corrMode;
    var labels = cor.labels || [];
    var raw = mode === "return" ? (cor.return_matrix || []) : (cor.level_matrix || []);
    var data = raw.map(function (c) { return [c[0], c[1], Number(c[2].toFixed(2))]; });
    var sEl = be$("#beCorrSub");
    if (sEl) {
      sEl.textContent = (cor.window || "") + " (" + (cor.sample_days_range || "") + ") · 当前：" + (mode === "return" ? "日收益率相关（剔除共同趋势，反映真实日内共振）" : "绝对价格水平相关（反映中期大周期同向度）");
    }
    ch.setOption({
      tooltip: {
        position: "top",
        formatter: function (p) {
          var x = labels[p.value[0]] || "";
          var y = labels[p.value[1]] || "";
          return y + " × " + x + "<br/>Pearson r = <b>" + (p.value[2] >= 0 ? "+" : "") + p.value[2].toFixed(2) + "</b>";
        },
      },
      grid: { left: 96, right: 20, top: 14, bottom: 72 },
      xAxis: { type: "category", data: labels, axisLabel: { fontSize: 10, rotate: 38 }, splitArea: { show: true } },
      yAxis: { type: "category", data: labels, inverse: true, axisLabel: { fontSize: 10 }, splitArea: { show: true } },
      visualMap: {
        min: -1, max: 1, calculable: false, orient: "horizontal", left: "center", bottom: 4, itemHeight: 140, itemWidth: 10,
        inRange: { color: ["#1e40af", "#60a5fa", "#f8fafc", "#fca5a5", "#b91c1c"] },
        textStyle: { fontSize: 10 },
      },
      series: [{
        type: "heatmap",
        data: data,
        label: { show: true, fontSize: 9.5, formatter: function (p) { return p.value[2].toFixed(2); } },
        emphasis: { itemStyle: { shadowBlur: 6, shadowColor: "rgba(0,0,0,0.25)" } },
      }],
    }, true);
  }

  function renderBeTradeChart(d) {
    var ch = beGetChart("chartBeTrade");
    if (!ch) return;
    var mode = beState.tradeMode;
    var tEl = be$("#beTradeChartTitle");
    var sEl = be$("#beTradeChartSub");

    if (mode === "arb") {
      var a = (d.daily && d.daily.br_us_eth) || {};
      if (tEl) tEl.textContent = "巴西无水乙醇 FOB vs 美国芝加哥乙醇折算价及跨洋价差（2026 日频，$/m³）";
      if (sEl) sEl.textContent = "当巴美价差拉宽并覆盖运费与巴西 18% 关税时，美湾→巴西东北部套利开启，并顺带抽紧欧洲供给";
      ch.setOption({
        tooltip: { trigger: "axis" },
        legend: { top: 2, textStyle: { fontSize: 11 } },
        grid: { left: 50, right: 54, top: 48, bottom: 28 },
        xAxis: { type: "category", data: a.dates || [], axisLabel: { fontSize: 10 } },
        yAxis: [
          { type: "value", name: "$/m³", scale: true, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
          { type: "value", name: "价差", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 }, splitLine: { show: false } },
        ],
        series: [
          { name: "巴西无水乙醇 FOB", type: "line", data: a.br_fob_m3 || [], showSymbol: false, lineStyle: { width: 2.2, color: "#15803d" }, itemStyle: { color: "#15803d" } },
          { name: "美芝加哥乙醇 (折$/m³)", type: "line", data: a.us_chi_m3 || [], showSymbol: false, lineStyle: { width: 2.2, color: "#1d4ed8" }, itemStyle: { color: "#1d4ed8" } },
          { name: "巴−美价差 (右轴)", type: "bar", yAxisIndex: 1, data: a.spread_br_us_m3 || [], itemStyle: { color: "rgba(190,42,30,0.2)" } },
        ],
      }, true);
    } else {
      var rows = (d.trade_flows && d.trade_flows.us_2025_exports_top) || [];
      if (tEl) tEl.textContent = "美国 2025 燃料乙醇出口目的地实绩（USDA FAS，总计 21.8 亿加仑）";
      if (sEl) sEl.textContent = "加拿大稳居第一 (38%)，欧盟 + 英国合计占 25% 以上；美 E15 若回吸出口，欧洲首当其冲";
      ch.setOption({
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        grid: { left: 108, right: 42, top: 20, bottom: 42 },
        xAxis: { type: "value", name: "百万加仑 (Million Gallons)", nameLocation: "middle", nameGap: 24, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
        yAxis: { type: "category", inverse: true, data: rows.map(function (r) { return r.dest; }), axisLabel: { fontSize: 11 } },
        series: [{
          name: "2025 进口美醇量",
          type: "bar",
          data: rows.map(function (r) { return r.vol_mgal; }),
          itemStyle: { color: "#1d4ed8" },
          label: { show: true, position: "right", fontSize: 10.5, formatter: "{c}" },
        }],
      }, true);
    }
  }

  function renderBeCorrTradeTables(d) {
    var fEl = be$("#beCorrFindings");
    if (fEl) {
      beClear(fEl);
      ((d.correlations && d.correlations.key_findings) || []).forEach(function (f) {
        var card = beEl("div", "be-finding-card");
        card.appendChild(beEl("div", "be-finding-pair", f.pair));
        var pills = beEl("div", "be-finding-pills");
        var clsR = Math.abs(f.r_ret) >= 0.35 ? "hi" : (Math.abs(f.r_ret) < 0.1 ? "zero" : "");
        pills.appendChild(beEl("span", "be-r-pill " + clsR, "日波动 r = " + (f.r_ret >= 0 ? "+" : "") + f.r_ret.toFixed(2)));
        pills.appendChild(beEl("span", "be-r-pill", "水平 r = " + (f.r_level >= 0 ? "+" : "") + f.r_level.toFixed(2)));
        card.appendChild(pills);
        card.appendChild(beEl("div", "be-finding-desc", f.insight));
        fEl.appendChild(card);
      });
    }

    var tsEl = be$("#beTradeSource");
    if (tsEl && d.trade_flows && d.trade_flows.source) tsEl.textContent = d.trade_flows.source;

    var cEl = be$("#beCorridorsGrid");
    if (cEl) {
      beClear(cEl);
      ((d.trade_flows && d.trade_flows.corridors) || []).forEach(function (c) {
        var card = beEl("div", "be-chain-card tone-neutral");
        var hd = beEl("div", "be-chain-head");
        hd.appendChild(beEl("span", "be-chain-tag", c.route));
        hd.appendChild(beEl("span", "be-chain-dir", c.direction));
        card.appendChild(hd);
        card.appendChild(beEl("div", "be-tf-sig", "实证量级：" + c.volume));
        card.appendChild(beEl("div", "be-chain-text", c.biodiesel_impact));
        cEl.appendChild(card);
      });
    }

    var pBody = be$("#bePolicyBody");
    if (pBody) {
      beClear(pBody);
      (d.policy_barriers || []).forEach(function (p) {
        var tr = beEl("tr");
        tr.appendChild(beEl("td", "fw-b", p.economy));
        tr.appendChild(beEl("td", "", p.ethanol_barrier));
        tr.appendChild(beEl("td", "", p.biodiesel_barrier));
        tr.appendChild(beEl("td", "", p.cross_impact));
        pBody.appendChild(tr);
      });
    }
  }

  function renderBeTradingEdu(d) {
    var tfEl = be$("#beTradingGrid");
    if (tfEl) {
      beClear(tfEl);
      (d.trading_frameworks || []).forEach(function (t) {
        var card = beEl("div", "be-tf-card");
        card.appendChild(beEl("div", "be-tf-title", t.title));
        card.appendChild(beEl("div", "be-tf-sig", "实时锚点：" + t.signal));
        var r1 = beEl("div", "be-tf-row");
        r1.appendChild(beEl("b", "", "触发观测："));
        r1.appendChild(document.createTextNode(t.trigger));
        card.appendChild(r1);
        var r2 = beEl("div", "be-tf-row");
        r2.appendChild(beEl("b", "", "推导逻辑："));
        r2.appendChild(document.createTextNode(t.logic));
        card.appendChild(r2);
        card.appendChild(beEl("div", "be-tf-risk", "⚠️ 证伪风险：" + t.risk));
        tfEl.appendChild(card);
      });
    }

    var gEl = be$("#beGlossaryGrid");
    if (gEl) {
      beClear(gEl);
      (d.glossary || []).forEach(function (g) {
        var card = beEl("div", "be-gloss-card");
        var hd = beEl("div", "be-gloss-head");
        hd.appendChild(beEl("span", "be-gloss-term", g.term));
        hd.appendChild(beEl("span", "be-gloss-badge", g.badge));
        card.appendChild(hd);
        card.appendChild(beEl("div", "be-gloss-body", g.plain));
        gEl.appendChild(card);
      });
    }

    var aEl = be$("#beAuditNote");
    if (aEl && d.meta) {
      aEl.textContent =
        "📌 实证数据溯源与合规说明（翡翠数据支持）：本专题所有日频曲线与相关系数均由 2026 年实测日度数据库直接算得，历年美乙醇产需/原料投料/RIN 生成量直接解析自 US EIA（MER Table 10.3 / Form 819）与 US EPA EMTS 官方原表，巴西及全球分国别供需取自 UNICA / CONAB / ANP / EPE / RFA 及翡翠数据 USDA PSD 公开统计；情景推演与交易建构框架仅供投研参考，不构成投资建议。";
    }
  }

  function renderBeHlLamps(hl) {
    var el = be$("#beLampsStrip");
    if (!el) return;
    beClear(el);
    (hl.lamps || []).forEach(function (lp) {
      var card = beEl("div", "be-lamp-card tone-" + (lp.tone || "neutral"));
      var top = beEl("div", "be-lamp-top");
      top.appendChild(beEl("span", "be-lamp-title", lp.title));
      top.appendChild(beEl("span", "be-lamp-dt", lp.as_of || "--"));
      card.appendChild(top);
      card.appendChild(beEl("div", "be-lamp-metric", lp.metric || "--"));
      card.appendChild(beEl("div", "be-lamp-unit", lp.unit || ""));
      card.appendChild(beEl("div", "be-lamp-chip", lp.signal || ""));
      el.appendChild(card);
    });
  }

  function renderBeHlSoyCorn(hl) {
    var sc = hl.soy_corn || {};
    var subEl = be$("#beHlScSub");
    var tkEl = be$("#beHlScTakeaway");
    if (subEl && sc.source) subEl.textContent = sc.source;
    if (tkEl && sc.takeaway) tkEl.textContent = "💡 生柴结论：" + sc.takeaway;
    var ch = beGetChart("chartBeSoyCorn");
    if (!ch) return;
    ch.setOption({
      tooltip: { trigger: "axis" },
      legend: { top: 2, textStyle: { fontSize: 11 } },
      grid: { left: 46, right: 52, top: 44, bottom: 28 },
      xAxis: { type: "category", data: sc.dates || [], axisLabel: { fontSize: 10 } },
      yAxis: [
        { type: "value", name: "ZS/ZC", min: 2.1, max: 3.1, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
        { type: "value", name: "玉米¢/bu", scale: true, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 }, splitLine: { show: false } },
      ],
      series: [
        {
          name: "美豆/美玉米比价 (左轴)", type: "line", data: sc.ratio || [], showSymbol: false,
          lineStyle: { width: 2.4, color: "#15803d" }, itemStyle: { color: "#15803d" },
          markLine: {
            silent: true, symbol: "none",
            data: [
              { yAxis: 2.55, lineStyle: { type: "dashed", color: "#0284c7" }, label: { position: "insideEndTop", formatter: "2.55 利豆", fontSize: 9.5, color: "#0284c7" } },
              { yAxis: 2.25, lineStyle: { type: "dashed", color: "#be2a1e" }, label: { position: "insideEndTop", formatter: "2.25 抢地线", fontSize: 9.5, color: "#be2a1e" } },
            ],
          },
        },
        { name: "CBOT 玉米 ZC (右轴)", type: "line", yAxisIndex: 1, data: sc.zc || [], showSymbol: false, lineStyle: { width: 1.8, color: "#d97706" }, itemStyle: { color: "#d97706" } },
      ],
    }, true);
  }

  function renderBeHlDcoFaucet(hl) {
    var df = hl.dco_faucet || {};
    var subEl = be$("#beHlDcoSub");
    var tkEl = be$("#beHlDcoTakeaway");
    if (subEl && df.source) subEl.textContent = df.source;
    if (tkEl && df.takeaway) tkEl.textContent = "💡 生柴结论：" + df.takeaway;
    var ch = beGetChart("chartBeDcoFaucet");
    if (!ch) return;
    ch.setOption({
      tooltip: { trigger: "axis" },
      legend: { top: 2, textStyle: { fontSize: 11 } },
      grid: { left: 56, right: 48, top: 44, bottom: 28 },
      xAxis: { type: "category", data: df.months || [], axisLabel: { fontSize: 10 } },
      yAxis: [
        { type: "value", name: "玉米(百万磅)", scale: true, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
        { type: "value", name: "DCO(百万磅)", scale: true, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 }, splitLine: { show: false } },
      ],
      series: [
        { name: "玉米制乙醇投料 (左轴)", type: "bar", data: df.corn_mnlb || [], itemStyle: { color: "rgba(21,128,61,0.28)" } },
        { name: "生柴/RD 玉米油 DCO 投料 (右轴)", type: "line", yAxisIndex: 1, data: df.dco_mnlb || [], showSymbol: false, lineStyle: { width: 2.4, color: "#be2a1e" }, itemStyle: { color: "#be2a1e" } },
      ],
    }, true);
  }

  function renderBeHlCarbonPool(hl) {
    var cp = hl.carbon_pool || {};
    var mode = beState.hlCarbonMode;
    var tEl = be$("#beHlCarbonTitle");
    var sEl = be$("#beHlCarbonSub");
    var tkEl = be$("#beHlCarbonTakeaway");
    if (tkEl && cp.takeaway) tkEl.textContent = "💡 生柴结论：" + cp.takeaway;
    var ch = beGetChart("chartBeCarbonPool");
    if (!ch) return;
    if (mode === "us_lcfs") {
      if (tEl) tEl.textContent = "🏷️ 暗线 3 · 同碳池挤出（美国加州 LCFS vs 美湾 RD 利润）";
      if (sEl) sEl.textContent = "2026 实测：LCFS 年内大涨支撑 RD 利润，警惕未来 CCS 低碳玉米乙醇冲入碳池稀释票价";
      ch.setOption({
        tooltip: { trigger: "axis" },
        legend: { top: 2, textStyle: { fontSize: 11 } },
        grid: { left: 48, right: 50, top: 44, bottom: 28 },
        xAxis: { type: "category", data: cp.us_dates || [], axisLabel: { fontSize: 10 } },
        yAxis: [
          { type: "value", name: "LCFS $/t", scale: true, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
          { type: "value", name: "RD利润¢", scale: true, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 }, splitLine: { show: false } },
        ],
        series: [
          { name: "加州 LCFS 碳积分 (左轴)", type: "line", data: cp.us_lcfs || [], showSymbol: false, lineStyle: { width: 2.4, color: "#1d4ed8" }, itemStyle: { color: "#1d4ed8" } },
          { name: "美湾 RD 综合均利 (右轴)", type: "line", yAxisIndex: 1, data: cp.us_rd_margin || [], showSymbol: false, lineStyle: { width: 1.8, color: "#be2a1e" }, itemStyle: { color: "#be2a1e" } },
        ],
      }, true);
    } else {
      if (tEl) tEl.textContent = "🏷️ 暗线 3 · 同碳池挤出（德国 THG & 荷兰 LRE 碳票实测）";
      if (sEl) sEl.textContent = "2026 实测：德 IX-B THG 与荷 LRE-G 同步腰斩，实证交通碳池配额结余对生柴合规溢价的压制";
      ch.setOption({
        tooltip: { trigger: "axis" },
        legend: { top: 2, textStyle: { fontSize: 10.5 } },
        grid: { left: 48, right: 48, top: 44, bottom: 28 },
        xAxis: { type: "category", data: cp.eu_dates || [], axisLabel: { fontSize: 10 } },
        yAxis: [
          { type: "value", name: "德THG €/t", scale: true, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
          { type: "value", name: "荷LRE €c", scale: true, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 }, splitLine: { show: false } },
        ],
        series: [
          { name: "德国先进 THG (左)", type: "line", data: cp.de_adv || [], showSymbol: false, lineStyle: { width: 2, color: "#1c1917" }, itemStyle: { color: "#1c1917" } },
          { name: "德国 IX-B THG (左)", type: "line", data: cp.de_ixb || [], showSymbol: false, lineStyle: { width: 2.2, color: "#be2a1e" }, itemStyle: { color: "#be2a1e" } },
          { name: "荷兰 LRE-G (右)", type: "line", yAxisIndex: 1, data: cp.nl_lre_g || [], showSymbol: false, lineStyle: { width: 1.9, type: "dashed", color: "#0284c7" }, itemStyle: { color: "#0284c7" } },
        ],
      }, true);
    }
  }

  function renderBeHlSugarE20(hl) {
    var se = hl.sugar_e20 || {};
    var mode = beState.hlSugarMode;
    var tEl = be$("#beHlSugarTitle");
    var sEl = be$("#beHlSugarSub");
    var tkEl = be$("#beHlSugarTakeaway");
    if (tkEl && se.takeaway) tkEl.textContent = "💡 生柴结论：" + se.takeaway;
    var ch = beGetChart("chartBeSugarE20");
    if (!ch) return;
    if (mode === "sugar_eth") {
      if (tEl) tEl.textContent = "🍬 暗线 4 · ICE 原糖 #11 vs 巴西无水乙醇（近 5 月日频）";
      if (sEl) sEl.textContent = "翡翠数据 SB=F × 巴西 FOB 无水乙醇：原糖拉升吸引糖厂切糖减醇，抽紧巴西淡季乙醇";
      ch.setOption({
        tooltip: { trigger: "axis" },
        legend: { top: 2, textStyle: { fontSize: 11 } },
        grid: { left: 48, right: 52, top: 44, bottom: 28 },
        xAxis: { type: "category", data: se.dates || [], axisLabel: { fontSize: 10 } },
        yAxis: [
          { type: "value", name: "原糖¢/lb", scale: true, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
          { type: "value", name: "巴醇$/m³", scale: true, nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 }, splitLine: { show: false } },
        ],
        series: [
          { name: "ICE 原糖 #11 (左轴)", type: "line", data: se.sb || [], showSymbol: false, lineStyle: { width: 2.3, color: "#be2a1e" }, itemStyle: { color: "#be2a1e" } },
          { name: "巴西无水乙醇 FOB (右轴)", type: "line", yAxisIndex: 1, data: se.br_eth || [], showSymbol: false, lineStyle: { width: 2.1, color: "#15803d" }, itemStyle: { color: "#15803d" } },
        ],
      }, true);
    } else {
      if (tEl) tEl.textContent = "🍬 暗线 4 · 巴印食糖产量 & 印度玉米工业耗用（USDA PSD 百万吨）";
      if (sEl) sEl.textContent = "翡翠数据 USDA PSD：印度 E20 推动玉米工业耗用 4 年增 49%（14.1→21.0 百万吨）并收紧全球糖源";
      ch.setOption({
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        legend: { top: 2, textStyle: { fontSize: 10.5 } },
        grid: { left: 46, right: 44, top: 44, bottom: 28 },
        xAxis: { type: "category", data: se.psd_years || [], axisLabel: { fontSize: 10.5 } },
        yAxis: [
          { type: "value", name: "食糖(百万吨)", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 } },
          { type: "value", name: "印玉米工业", nameTextStyle: { fontSize: 10 }, axisLabel: { fontSize: 10 }, splitLine: { show: false } },
        ],
        series: [
          { name: "巴西食糖产量", type: "bar", data: se.br_sugar_mt || [], itemStyle: { color: "#15803d" } },
          { name: "印度食糖产量", type: "bar", data: se.in_sugar_mt || [], itemStyle: { color: "#d97706" } },
          { name: "印度玉米工业消费 (右轴)", type: "line", yAxisIndex: 1, data: se.in_corn_ind_mt || [], lineStyle: { width: 2.6, color: "#be2a1e" }, itemStyle: { color: "#be2a1e" } },
        ],
      }, true);
    }
  }

  function renderBeHiddenLenses(d) {
    var hl = d.hidden_lenses;
    if (!hl) return;
    renderBeHlLamps(hl);
    renderBeHlSoyCorn(hl);
    renderBeHlDcoFaucet(hl);
    renderBeHlCarbonPool(hl);
    renderBeHlSugarE20(hl);
  }

  function renderActiveBeTab() {
    var d = beState.data;
    if (!d) return;
    var tab = beState.activeTab;
    if (tab === "us_chain") {
      renderBeUsDaily(d);
      renderBeUsOfficial(d);
      if (!beState.renderedTabs.us_chain) renderBeUsTable(d);
    } else if (tab === "br_global") {
      renderBeBrazilChart(d);
      renderBeGlobalTop(d);
    } else if (tab === "corr_trade") {
      renderBeCorrChart(d);
      renderBeTradeChart(d);
      if (!beState.renderedTabs.corr_trade) renderBeCorrTradeTables(d);
    } else if (tab === "trading_edu") {
      if (!beState.renderedTabs.trading_edu) renderBeTradingEdu(d);
    } else if (tab === "hidden_lenses") {
      renderBeHiddenLenses(d);
    }
    beState.renderedTabs[tab] = true;
    setTimeout(beResizeAll, 60);
  }

  function bindBeEventsOnce() {
    if (beState.bound) return;
    beState.bound = true;

    var tabBar = be$("#beTabs");
    if (tabBar) {
      tabBar.addEventListener("click", function (e) {
        var btn = e.target.closest(".tab-btn");
        if (!btn) return;
        var tab = btn.dataset.betab;
        if (!tab) return;
        beState.activeTab = tab;
        be$$("#beTabs .tab-btn").forEach(function (b) { b.classList.toggle("active", b.dataset.betab === tab); });
        be$$(".be-tab-panel").forEach(function (p) { p.classList.toggle("active", p.id === "be-tab-" + tab); });
        renderActiveBeTab();
      });
    }

    var kpiStrip = be$("#beKpiStrip");
    if (kpiStrip) {
      kpiStrip.addEventListener("click", function (e) {
        var card = e.target.closest("[data-be-code]");
        if (!card) return;
        var code = card.dataset.beCode;
        if (code && window.ZpApp && typeof window.ZpApp.openTrend === "function") {
          window.ZpApp.openTrend(code);
        }
      });
    }

    function bindSwitch(sel, attr, prop, cb) {
      var el = be$(sel);
      if (!el) return;
      el.addEventListener("click", function (e) {
        var btn = e.target.closest(".seg-btn");
        if (!btn) return;
        be$$(sel + " .seg-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        beState[prop] = btn.dataset[attr];
        if (beState.data) cb(beState.data);
      });
    }

    bindSwitch("#beUsC1Switch", "beusc1", "usC1Mode", renderBeUsDaily);
    bindSwitch("#beUsC2Switch", "beusc2", "usC2Mode", renderBeUsOfficial);
    bindSwitch("#beBrSwitch", "bebr", "brMode", renderBeBrazilChart);
    bindSwitch("#beCorrSwitch", "becorr", "corrMode", renderBeCorrChart);
    bindSwitch("#beTradeSwitch", "betrade", "tradeMode", renderBeTradeChart);
    bindSwitch("#beHlCarbonSwitch", "behlc", "hlCarbonMode", function (d) { if (d.hidden_lenses) renderBeHlCarbonPool(d.hidden_lenses); });
    bindSwitch("#beHlSugarSwitch", "behls", "hlSugarMode", function (d) { if (d.hidden_lenses) renderBeHlSugarE20(d.hidden_lenses); });
  }

  window.loadBiofuelEthanolModule = async function (data, subTabs) {
    bindBeEventsOnce();
    var payload = (data && data.meta) ? data : beState.data;
    if (!payload || !payload.meta) {
      try {
        var resp = await fetch("/biofuel_ethanol.json?t=" + Date.now());
        if (resp.ok) payload = await resp.json();
      } catch (e) {}
    }
    if (!payload || !payload.meta) return;
    if (!beState.data) {
      beState.data = payload;
      beState.renderedTabs = {};
      renderBeHero(payload);
    }
    var targets = Array.isArray(subTabs) ? subTabs : (subTabs ? [subTabs] : [beState.activeTab]);
    targets.forEach(function (t) {
      beState.activeTab = t;
      renderActiveBeTab();
    });
  };

  window.resizeBiofuelEthanolCharts = beResizeAll;
})();
