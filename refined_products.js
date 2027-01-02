/* Global Biodiesel Panorama Monitor — Pillar 1 Tab 1: Refined Products Cracks & Structure */
(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  const refState = {
    data: null,
    charts: {},
    crackMode: "diesel",     // diesel | gas | rins
    seasonKey: "us_rbob_crack",
    curveProd: "rbob",       // rbob | ulsd
    cotKey: "rbob",          // rbob | ice_gasoil | ulsd
    bound: false,
  };

  function getChart(id) {
    const dom = document.getElementById(id);
    if (!dom) return null;
    if (!refState.charts[id]) {
      refState.charts[id] = window.echarts.init(dom);
    }
    return refState.charts[id];
  }

  function resizeRefCharts() {
    Object.values(refState.charts).forEach((c) => {
      try { c.resize(); } catch (e) {}
    });
  }

  function fmt(v, d = 2) {
    if (v === null || v === undefined || isNaN(v)) return "--";
    return Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function signedBadge(v, dec = 2, unit = "") {
    if (v === null || v === undefined || isNaN(v)) return '<span style="color:#94a3b8;">--</span>';
    const cls = v > 0 ? "pos" : v < 0 ? "neg" : "flat";
    return `<span class="num ${cls}" style="font-weight:700;">${v > 0 ? "+" : ""}${fmt(v, dec)}${unit}</span>`;
  }

  function renderHeroAndKpis() {
    const d = refState.data;
    if (!d) return;
    const k = d.kpis || {};
    const badges = $("#refHeroBadges");
    if (badges) {
      badges.innerHTML = `
        <span class="ustf-src-pill">CME/NYMEX 实时截至 ${k.as_of_futures || "--"}</span>
        <span class="ustf-src-pill">Argus 截至 ${k.as_of_argus || "--"}</span>
        <span class="ustf-src-pill">U.S. EIA 现货截至 ${k.as_of_eia || "--"}</span>
        <span class="ustf-src-pill">CFTC/ICE 持仓截至 ${k.as_of_cot || "--"}</span>`;
    }
    const strip = $("#refKpiStrip");
    if (!strip) return;
    const [wti, wtiC] = k.wti || [null, null];
    const [bz, bzC] = k.brent || [null, null];
    const [rc, rcC, rce] = k.us_rbob_crack || [null, null, null];
    const [dc, dcC, dce] = k.us_ulsd_crack || [null, null, null];
    const [eg, egC, goT] = k.eu_gasoil_crack || [null, null, null];
    const [gd, gdC] = k.us_gas_diesel || [null, null];
    const [d4, d4C, d6, rvoB] = k.rin_d4_d6 || [null, null, null, null];
    const [rbNet, rbChg, goNet, goChg] = k.cot_rb_go || [null, null, null, null];

    strip.innerHTML = `
      <div class="ustf-kpi-box kpi-clickable" data-ref-kpi="crude" title="点击查看 WTI 与 Brent 原油日度历史走势">
        <div class="ustf-kpi-lbl">🛢️ WTI / Brent 原油基准 <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">$${fmt(wti, 2)}<small>/ $${fmt(bz, 2)}</small></div>
        <div class="ustf-kpi-note">Brent-WTI +$${fmt((bz || 0) - (wti || 0), 2)}/b · WTI日变 ${wtiC >= 0 ? "+" : ""}${fmt(wtiC, 2)}</div>
      </div>
      <div class="ustf-kpi-box kpi-clickable" data-ref-kpi="rbob_crack" title="点击查看美 RBOB 汽油裂解（含/减 RINS）走势">
        <div class="ustf-kpi-lbl">⛽ 美 RBOB 汽油裂解 (含/减RINS) <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">$${fmt(rc, 2)}<small>净 $${fmt(rce, 2)}/b</small></div>
        <div class="ustf-kpi-note">日变 ${rcC >= 0 ? "+" : ""}${fmt(rcC, 2)} · 冬季淡季偏弱运行</div>
      </div>
      <div class="ustf-kpi-box kpi-clickable" data-ref-kpi="ulsd_crack" title="点击查看美 ULSD 柴油裂解（含/减 RINS）走势">
        <div class="ustf-kpi-lbl">🚛 美 ULSD 柴油裂解 (含/减RINS) <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">$${fmt(dc, 2)}<small>净 $${fmt(dce, 2)}/b</small></div>
        <div class="ustf-kpi-note">日变 ${dcC >= 0 ? "+" : ""}${fmt(dcC, 2)} · 炼厂盈利绝对支柱</div>
      </div>
      <div class="ustf-kpi-box kpi-clickable" data-ref-kpi="eu_crack" title="点击查看西北欧 ICE 柴油裂解与绝对价走势">
        <div class="ustf-kpi-lbl">🇪🇺 西北欧 ICE 柴油裂解 <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">$${fmt(eg, 2)}<small>/bbl</small></div>
        <div class="ustf-kpi-note">ICE Gasoil $${fmt(goT, 2)}/t · 日变 ${egC >= 0 ? "+" : ""}${fmt(egC, 2)}</div>
      </div>
      <div class="ustf-kpi-box kpi-clickable" data-ref-kpi="gas_diesel" title="点击查看美汽柴油价差 (RBOB - ULSD) 走势">
        <div class="ustf-kpi-lbl">⚖️ 美汽柴油价差 (RBOB - ULSD) <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">$${fmt(gd, 2)}<small>/bbl</small></div>
        <div class="ustf-kpi-note">日变 ${gdC >= 0 ? "+" : ""}${fmt(gdC, 2)} · 显著「柴强汽弱」结构</div>
      </div>
      <div class="ustf-kpi-box kpi-clickable" data-ref-kpi="rins_cot" title="点击查看 D4 / D6 RIN 与 RVO 历史走势">
        <div class="ustf-kpi-lbl">📜 美国 RINS &amp; 基金净多 <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">D4 ${fmt(d4, 1)}¢<small>RVO $${fmt(rvoB, 2)}/b</small></div>
        <div class="ustf-kpi-note">D6 ${fmt(d6, 1)}¢ · RBOB多 ${fmt(rbNet / 1000, 1)}k · 欧柴多 ${fmt(goNet / 1000, 1)}k</div>
      </div>
    `;
    strip.querySelectorAll("[data-ref-kpi]").forEach((el) => {
      el.addEventListener("click", () => {
        const key = el.dataset.refKpi;
        if (key === "rins_cot" && typeof window.openTrendModal === "function") {
          window.openTrendModal(["us_rin_d4", "us_rin_d6", "us_rvo"]);
          return;
        }
        const d26 = (d && d.daily_2026) || {};
        const dates = d26.dates || [];
        if (!dates.length || typeof window.openCustomKpiModal !== "function") return;
        const makeLineOpt = (yName, sArr) => ({
          tooltip: { trigger: "axis" },
          legend: { top: 4, textStyle: { fontSize: 11.5 } },
          grid: { left: 52, right: 24, top: 40, bottom: 48 },
          dataZoom: [{ type: "inside" }, { type: "slider", height: 18, bottom: 8 }],
          xAxis: { type: "category", data: dates, axisLabel: { color: "#64748b", fontSize: 10.5 } },
          yAxis: { type: "value", name: yName, scale: true, splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
          series: sArr,
        });
        if (key === "crude") {
          window.openCustomKpiModal({
            title: "🛢️ WTI / Brent 原油基准日度走势 ($/bbl)",
            sub: `CME/NYMEX 实时截至 ${k.as_of_futures || "--"}`,
            stats: [
              { label: "WTI 最新", val: `$${fmt(wti, 2)}/b` },
              { label: "Brent 最新", val: `$${fmt(bz, 2)}/b` },
              { label: "Brent-WTI", val: `+$${fmt((bz || 0) - (wti || 0), 2)}/b` },
            ],
            option: makeLineOpt("$/bbl", [
              { name: "Brent 原油", type: "line", showSymbol: false, lineStyle: { color: "#ca8a04", width: 2.3 }, data: d26.brent || [] },
              { name: "WTI 原油", type: "line", showSymbol: false, lineStyle: { color: "#dc2626", width: 2.1 }, data: d26.wti || [] },
            ]),
          });
        } else if (key === "rbob_crack") {
          window.openCustomKpiModal({
            title: "⛽ 美 RBOB 汽油裂解价差 (含/减 RINS · $/bbl)",
            sub: `CME/NYMEX × Argus RVO · 截至 ${k.as_of_futures || "--"}`,
            stats: [
              { label: "含 RINS 裂解", val: `$${fmt(rc, 2)}/b` },
              { label: "减 RINS 净裂解", val: `$${fmt(rce, 2)}/b` },
              { label: "日变动", val: `${rcC >= 0 ? "+" : ""}${fmt(rcC, 2)}` },
            ],
            option: makeLineOpt("$/bbl", [
              { name: "RBOB 裂解 (含RINS)", type: "line", showSymbol: false, lineStyle: { color: "#dc2626", width: 2.2 }, data: d26.us_rbob_crack || [] },
              { name: "RBOB 净裂解 (减RINS)", type: "line", showSymbol: false, lineStyle: { color: "#b45309", width: 2.2 }, data: d26.us_rbob_crack_ex_rins || [] },
            ]),
          });
        } else if (key === "ulsd_crack") {
          window.openCustomKpiModal({
            title: "🚛 美 ULSD 柴油裂解价差 (含/减 RINS · $/bbl)",
            sub: `CME/NYMEX × Argus RVO · 截至 ${k.as_of_futures || "--"}`,
            stats: [
              { label: "含 RINS 裂解", val: `$${fmt(dc, 2)}/b` },
              { label: "减 RINS 净裂解", val: `$${fmt(dce, 2)}/b` },
              { label: "日变动", val: `${dcC >= 0 ? "+" : ""}${fmt(dcC, 2)}` },
            ],
            option: makeLineOpt("$/bbl", [
              { name: "ULSD 裂解 (含RINS)", type: "line", showSymbol: false, lineStyle: { color: "#94a3b8", width: 1.6, type: "dashed" }, data: d26.us_ulsd_crack || [] },
              { name: "ULSD 净裂解 (减RINS)", type: "line", showSymbol: false, lineStyle: { color: "#ca8a04", width: 2.4 }, data: d26.us_ulsd_crack_ex_rins || [] },
            ]),
          });
        } else if (key === "eu_crack") {
          window.openCustomKpiModal({
            title: "🇪🇺 西北欧 ICE 柴油裂解走势 ($/bbl)",
            sub: `ICE Gasoil 对 Brent · 截至 ${k.as_of_argus || "--"}`,
            stats: [
              { label: "ICE 柴油裂解", val: `$${fmt(eg, 2)}/b` },
              { label: "ICE Gasoil 绝对价", val: `$${fmt(goT, 2)}/t` },
              { label: "日变动", val: `${egC >= 0 ? "+" : ""}${fmt(egC, 2)}` },
            ],
            option: makeLineOpt("$/bbl", [
              { name: "西北欧 ICE 柴油裂解", type: "line", showSymbol: false, lineStyle: { color: "#dc2626", width: 2.4 }, data: d26.eu_gasoil_crack || [] },
              { name: "美 ULSD 净裂解对照", type: "line", showSymbol: false, lineStyle: { color: "#ca8a04", width: 1.7, type: "dashed" }, data: d26.us_ulsd_crack_ex_rins || [] },
            ]),
          });
        } else if (key === "gas_diesel") {
          window.openCustomKpiModal({
            title: "⚖️ 美汽柴油价差 (RBOB − ULSD · $/bbl)",
            sub: `CME/NYMEX 截至 ${k.as_of_futures || "--"}`,
            stats: [
              { label: "最新价差", val: `$${fmt(gd, 2)}/b` },
              { label: "日变动", val: `${gdC >= 0 ? "+" : ""}${fmt(gdC, 2)}` },
            ],
            option: makeLineOpt("$/bbl", [
              { name: "RBOB − ULSD 价差", type: "line", showSymbol: false, lineStyle: { color: "#b45309", width: 2.3 }, areaStyle: { color: "rgba(234,179,8,0.14)" }, data: d26.us_gas_diesel || [] },
            ]),
          });
        }
      });
    });
  }

  // --- ROW 2 LEFT: 2026 Daily Cracks & RINs ---
  function renderCracks2026() {
    const d = refState.data;
    const chart = getChart("chartRefCracks2026");
    if (!d || !chart) return;
    const d26 = d.daily_2026;
    const mode = refState.crackMode;
    let series = [];
    let yAxes = [{ type: "value", name: "$/bbl", nameGap: 10, axisLabel: { color: "#64748b", fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } }];

    if (mode === "diesel") {
      series = [
        { name: "美 ULSD 柴油裂解 (含RINS)", type: "line", showSymbol: false, lineStyle: { color: "#94a3b8", width: 1.4, type: "dashed" }, itemStyle: { color: "#94a3b8" }, data: d26.us_ulsd_crack },
        { name: "美 ULSD 柴油净裂解 (减RINS)", type: "line", showSymbol: false, lineStyle: { color: "#1d4ed8", width: 2.4 }, itemStyle: { color: "#1d4ed8" }, data: d26.us_ulsd_crack_ex_rins },
        { name: "西北欧 ICE 柴油对 Brent 裂解", type: "line", showSymbol: false, lineStyle: { color: "#dc2626", width: 2.4 }, itemStyle: { color: "#dc2626" }, data: d26.eu_gasoil_crack },
      ];
    } else if (mode === "gas") {
      series = [
        { name: "美 RBOB 汽油裂解 (含RINS)", type: "line", showSymbol: false, lineStyle: { color: "#dc2626", width: 2.3 }, itemStyle: { color: "#dc2626" }, data: d26.us_rbob_crack },
        { name: "美 RBOB 汽油净裂解 (减RINS)", type: "line", showSymbol: false, lineStyle: { color: "#163a5f", width: 2.3 }, itemStyle: { color: "#163a5f" }, data: d26.us_rbob_crack_ex_rins },
        { name: "RVO 折算合规成本 ($/b)", type: "line", showSymbol: false, areaStyle: { color: "rgba(217, 119, 6, 0.14)" }, lineStyle: { color: "#d97706", width: 1.6 }, itemStyle: { color: "#d97706" }, data: d26.rvo_bbl },
      ];
    } else {
      yAxes = [
        { type: "value", name: "¢/gal", nameGap: 10, axisLabel: { color: "#64748b", fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        { type: "value", name: "$/bbl", nameGap: 10, axisLabel: { color: "#0d9488", fontSize: 10.5 }, splitLine: { show: false } },
      ];
      series = [
        { name: "美国 D4 RIN (生柴, 左)", type: "line", showSymbol: false, lineStyle: { color: "#1d4ed8", width: 2.3 }, itemStyle: { color: "#1d4ed8" }, data: d26.rin_d4 },
        { name: "美国 D6 RIN (乙醇, 左)", type: "line", showSymbol: false, lineStyle: { color: "#d97706", width: 2.1 }, itemStyle: { color: "#d97706" }, data: d26.rin_d6 },
        { name: "美汽柴油价差 (RB-HO, 右)", type: "line", yAxisIndex: 1, showSymbol: false, lineStyle: { color: "#0d9488", width: 2.0, type: "dashed" }, itemStyle: { color: "#0d9488" }, data: d26.us_gas_diesel },
      ];
    }

    chart.clear();
    chart.setOption({
      animation: false,
      legend: { top: 0, type: "scroll", itemWidth: 14, itemHeight: 8, textStyle: { fontSize: 11, color: "#334155" } },
      grid: { left: 48, right: mode === "rins" ? 50 : 16, top: 48, bottom: 28 },
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: "rgba(15,23,42,0.95)",
        textStyle: { color: "#f8fafc", fontSize: 11.5 },
        formatter: (ps) => {
          const rows = ps.filter((p) => p.value != null).map((p) => `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${p.marker}${p.seriesName}</span><b>${fmt(p.value, 2)}</b></div>`).join("");
          return `<div style="min-width:190px;"><div style="font-weight:700;color:#fef08a;margin-bottom:4px;">${ps[0].axisValue}</div>${rows}</div>`;
        },
      },
      xAxis: { type: "category", data: d26.dates, axisLabel: { color: "#475569", fontSize: 10.2, interval: 34 } },
      yAxis: yAxes,
      series,
    });
  }

  // --- ROW 2 RIGHT: 5-Year Seasonal Range Band vs 2026 ---
  const SEASON_META = {
    us_rbob_crack: { title: "美国 RBOB 汽油 WTI 裂解 · 5年季节性", unit: "$/bbl" },
    us_ulsd_crack: { title: "美国 ULSD 柴油 WTI 裂解 · 5年季节性", unit: "$/bbl" },
    us_gas_diesel: { title: "美国汽柴油价差 (RBOB - ULSD) · 5年季节性", unit: "$/bbl" },
    usgc_gas_basis: { title: "美湾汽油现货贴水 (EIA USGC - RBOB) · 5年季节性", unit: "¢/gal" },
    usgc_jet_diesel: { title: "美湾航煤 - 柴油价差 (EIA Jet - ULSD) · 5年季节性", unit: "$/bbl" },
  };

  function renderSeasonal() {
    const d = refState.data;
    const chart = getChart("chartRefSeasonal");
    if (!d || !chart) return;
    const key = refState.seasonKey;
    const s = (d.seasonal || {})[key];
    const meta = SEASON_META[key] || { title: key, unit: "$/bbl" };
    if (!s) return;
    $("#refSeasonTitle").textContent = meta.title;

    const diff = (s.band_min || []).map((v, i) => (v != null && s.band_max[i] != null ? Number((s.band_max[i] - v).toFixed(2)) : null));
    chart.clear();
    chart.setOption({
      animation: false,
      legend: { top: 0, itemWidth: 12, itemHeight: 7, data: ["2026 (当年)", "2025", "2024", "5年均值", "近5年区间"], textStyle: { fontSize: 10.8, color: "#475569" } },
      grid: { left: 48, right: 16, top: 48, bottom: 28 },
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: "rgba(15,23,42,0.95)",
        textStyle: { color: "#f8fafc", fontSize: 11.5 },
        formatter: (ps) => {
          const rows = ps.filter((p) => !p.seriesName.startsWith("_") && p.seriesName !== "近5年区间" && p.value != null)
            .map((p) => `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${p.marker}${p.seriesName}</span><b>${fmt(p.value, 2)} ${meta.unit}</b></div>`).join("");
          return `<div><div style="font-weight:700;color:#fef08a;margin-bottom:4px;">${meta.title.split("·")[0]} · ${ps[0].axisValue}</div>${rows}</div>`;
        },
      },
      xAxis: {
        type: "category",
        data: s.weeks,
        axisLabel: {
          color: "#475569",
          fontSize: 10,
          interval: 3,
          formatter: (v, i) => {
            const mMap = { 0: "1月", 4: "2月", 8: "3月", 13: "4月", 17: "5月", 21: "6月", 26: "7月", 30: "8月", 35: "9月", 39: "10月", 43: "11月", 48: "12月" };
            return mMap[i] || v;
          },
        },
      },
      yAxis: { type: "value", name: meta.unit, nameGap: 10, nameTextStyle: { color: "#64748b", fontSize: 10.5 }, axisLabel: { color: "#64748b", fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
      series: [
        { name: "_base", type: "line", stack: "b5", silent: true, symbol: "none", lineStyle: { opacity: 0 }, data: s.band_min, tooltip: { show: false } },
        { name: "近5年区间", type: "line", stack: "b5", silent: true, symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { color: "rgba(148,163,184,0.24)" }, data: diff, tooltip: { show: false } },
        { name: "5年均值", type: "line", showSymbol: false, lineStyle: { color: "#d97706", width: 1.5, type: "dashed" }, itemStyle: { color: "#d97706" }, data: s.band_avg },
        { name: "2024", type: "line", showSymbol: false, lineStyle: { color: "#0d9488", width: 1.3 }, itemStyle: { color: "#0d9488" }, data: s.y2024 },
        { name: "2025", type: "line", showSymbol: false, lineStyle: { color: "#475569", width: 1.7 }, itemStyle: { color: "#475569" }, data: s.y2025 },
        { name: "2026 (当年)", type: "line", z: 10, showSymbol: false, lineStyle: { color: "#dc2626", width: 2.6 }, itemStyle: { color: "#dc2626" }, data: s.y2026 },
      ],
    });
  }

  // --- ROW 3: Live 2027 Forward Curves (Timespreads & Forward Crack Curves) ---
  function renderForwardCurves() {
    const d = refState.data;
    if (!d) return;
    const fc = d.forward_curves;
    const prod = refState.curveProd;
    const dl = fc.dates_label || {};
    const isGas = prod === "rbob";
    const pName = isGas ? "美国 RBOB 汽油" : "美国 ULSD 柴油";

    $("#refCurveTsTitle").textContent = `${pName} 2027 月差远期曲线 (M_t - M_{t+1}, ¢/gal)`;
    $("#refCurveCrkTitle").textContent = `${pName} 2027 裂解远期曲线 (对 WTI, $/bbl)`;

    const months = fc.months || [];
    const tsLat = isGas ? fc.rbob_ts_latest : fc.ulsd_ts_latest;
    const tsPrv = isGas ? fc.rbob_ts_prev : fc.ulsd_ts_prev;
    const tsWk = isGas ? fc.rbob_ts_wk : fc.ulsd_ts_wk;
    const tsChg = isGas ? fc.rbob_ts_chg : fc.ulsd_ts_chg;

    const ckLat = isGas ? fc.rbob_crk_latest : fc.ulsd_crk_latest;
    const ckPrv = isGas ? fc.rbob_crk_prev : fc.ulsd_crk_prev;
    const ckWk = isGas ? fc.rbob_crk_wk : fc.ulsd_crk_wk;
    const ckChg = isGas ? fc.rbob_crk_chg : fc.ulsd_crk_chg;

    function drawCurve(domId, unit, lat, prv, wk, chg) {
      const chart = getChart(domId);
      if (!chart) return;
      chart.clear();
      chart.setOption({
        animation: false,
        legend: { top: 0, itemWidth: 14, itemHeight: 8, textStyle: { fontSize: 10.8, color: "#334155" } },
        grid: { left: 48, right: 46, top: 48, bottom: 28 },
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 11.5 },
          formatter: (ps) => {
            const rows = ps.filter((p) => p.value != null).map((p) => `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${p.marker}${p.seriesName}</span><b>${fmt(p.value, 2)} ${unit}</b></div>`).join("");
            return `<div><div style="font-weight:700;color:#fef08a;margin-bottom:4px;">合约 ${ps[0].axisValue}</div>${rows}</div>`;
          },
        },
        xAxis: { type: "category", data: months, axisLabel: { color: "#475569", fontSize: 10, interval: 0 } },
        yAxis: [
          { type: "value", name: unit, nameGap: 10, nameTextStyle: { color: "#64748b", fontSize: 10.5 }, axisLabel: { color: "#64748b", fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          { type: "value", name: "日变", nameGap: 10, nameTextStyle: { color: "#94a3b8", fontSize: 10 }, axisLabel: { color: "#94a3b8", fontSize: 10 }, splitLine: { show: false } },
        ],
        series: [
          { name: `日度变化 (右)`, type: "bar", yAxisIndex: 1, barMaxWidth: 14, itemStyle: { color: (p) => (p.value >= 0 ? "rgba(220,38,38,0.28)" : "rgba(21,128,61,0.28)") }, data: chg },
          { name: `${dl.week_ago || "一周前"}`, type: "line", symbol: "none", lineStyle: { color: "#94a3b8", width: 1.5, type: "dashed" }, itemStyle: { color: "#94a3b8" }, data: wk },
          { name: `${dl.prev || "前日"}`, type: "line", symbol: "none", lineStyle: { color: "#d97706", width: 1.9 }, itemStyle: { color: "#d97706" }, data: prv },
          { name: `${dl.latest || "最新"}`, type: "line", z: 10, symbol: "circle", symbolSize: 5, lineStyle: { color: "#163a5f", width: 2.6 }, itemStyle: { color: "#163a5f" }, data: lat },
        ],
      });
    }

    drawCurve("chartRefCurveTs", "¢/gal", tsLat, tsPrv, tsWk, tsChg);
    drawCurve("chartRefCurveCrk", "$/bbl", ckLat, ckPrv, ckWk, ckChg);
  }

  // --- ROW 4 LEFT: Weekly COT Managed Money vs Crack ---
  function renderCotChart() {
    const d = refState.data;
    const chart = getChart("chartRefCot");
    if (!d || !chart) return;
    const cot = d.cot_weekly;
    const key = refState.cotKey;
    const cfg = {
      rbob: { name: "美国 RBOB 汽油管理基金净多", crkName: "RBOB 汽油裂解 ($/b)", net: cot.rbob_net, crk: cot.rbob_crack, st: cot.stats.rbob, col: "#163a5f" },
      ice_gasoil: { name: "欧洲 ICE 柴油管理基金净多", crkName: "西北欧柴油裂解 ($/b)", net: cot.ice_gasoil_net, crk: cot.eu_gasoil_crack, st: cot.stats.ice_gasoil, col: "#dc2626" },
      ulsd: { name: "美国 ULSD 柴油管理基金净多", crkName: "美 ULSD 柴油裂解 ($/b)", net: cot.ulsd_net, crk: cot.ulsd_crack, st: cot.stats.ulsd, col: "#0d9488" },
    }[key];

    chart.clear();
    chart.setOption({
      animation: false,
      legend: { top: 0, itemWidth: 14, itemHeight: 8, textStyle: { fontSize: 11, color: "#334155" } },
      grid: { left: 56, right: 48, top: 48, bottom: 28 },
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: "rgba(15,23,42,0.95)",
        textStyle: { color: "#f8fafc", fontSize: 11.5 },
        formatter: (ps) => {
          const rows = ps.filter((p) => p.value != null).map((p) => `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${p.marker}${p.seriesName}</span><b>${fmt(p.value, p.seriesIndex === 0 ? 0 : 2)}</b></div>`).join("");
          return `<div><div style="font-weight:700;color:#fef08a;margin-bottom:4px;">周度截至 ${ps[0].axisValue}</div>${rows}</div>`;
        },
      },
      xAxis: { type: "category", data: cot.dates, axisLabel: { color: "#475569", fontSize: 10, interval: 7 } },
      yAxis: [
        { type: "value", name: "净多(张)", nameGap: 10, nameTextStyle: { color: "#64748b", fontSize: 10.5 }, axisLabel: { color: "#64748b", fontSize: 10, formatter: (v) => `${(v / 1000).toFixed(0)}k` }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        { type: "value", name: "$/bbl", nameGap: 10, nameTextStyle: { color: "#d97706", fontSize: 10.5 }, axisLabel: { color: "#d97706", fontSize: 10.5 }, splitLine: { show: false } },
      ],
      series: [
        { name: cfg.name, type: "bar", barMaxWidth: 10, itemStyle: { color: cfg.col, opacity: 0.72, borderRadius: [2, 2, 0, 0] }, data: cfg.net },
        { name: cfg.crkName, type: "line", yAxisIndex: 1, showSymbol: false, lineStyle: { color: "#d97706", width: 2.3 }, itemStyle: { color: "#d97706" }, data: cfg.crk },
      ],
    });

    const strip = $("#refCotStrip");
    if (strip && cfg.st) {
      const s = cfg.st;
      strip.innerHTML = `
        <span class="ustf-feed-chip">最新净多 (${s.date})：<b>${fmt(s.net, 0)} 张</b></span>
        <span class="ustf-feed-chip">周变动：${signedBadge(s.change, 0, " 张")}</span>
        <span class="ustf-feed-chip">5年分位：<b>${fmt(s.pctl_5y, 1)}%</b></span>
        <span class="ustf-feed-chip">净多占持仓比：<b>${fmt(s.net_pct_oi, 1)}%</b></span>
        <span class="ustf-feed-chip">同比去年：${signedBadge(s.yoy, 0, " 张")}</span>`;
    }
  }

  // --- ROW 4 RIGHT & ROW 5: Snapshot Matrix + Update Channels Table ---
  function renderSnapshotAndChannels() {
    const d = refState.data;
    if (!d) return;
    const mb = $("#refMatrixBody");
    if (mb) {
      mb.innerHTML = (d.snapshot_matrix || [])
        .map((r) => {
          const dec = r.unit === "张" ? 0 : 2;
          const pct = r.pctl == null ? "--" : `<div class="ustf-share-bar-wrap"><div class="ustf-share-track"><div class="ustf-share-fill" style="width:${Math.min(100, r.pctl)}%;background:${r.pctl >= 75 ? "#dc2626" : r.pctl <= 25 ? "#15803d" : "#2563eb"};"></div></div><span class="num" style="width:36px;text-align:right;">${r.pctl}%</span></div>`;
          return `
            <tr>
              <td><span class="badge badge-neutral">${r.group}</span></td>
              <td><b>${r.name}</b></td>
              <td class="c num" style="color:#64748b;">${r.date || "--"}</td>
              <td class="r num"><b>${fmt(r.val, dec)}</b> <span style="color:#94a3b8;font-size:10px;">${r.unit}</span></td>
              <td class="r">${signedBadge(r.chg, dec)}</td>
              <td>${pct}</td>
              <td style="font-size:11px;color:#0f2942;">${r.signal}</td>
              <td style="font-size:10.8px;color:#64748b;white-space:nowrap;">${r.source}</td>
            </tr>`;
        })
        .join("");
    }

    const cb = $("#refChannelsBody");
    if (cb) {
      cb.innerHTML = (d.update_channels || [])
        .map((r) => {
          const ok = r.status.includes("已接入");
          return `
            <tr>
              <td><b>${r.category}</b></td>
              <td style="font-size:11.5px;color:#334155;">${r.metrics}</td>
              <td style="font-size:11.5px;color:#1d4ed8;"><b>${r.channel}</b></td>
              <td style="font-size:11.5px;white-space:nowrap;">${r.freq}</td>
              <td style="font-size:11.5px;white-space:nowrap;">${r.cost}</td>
              <td class="c"><span class="badge ${ok ? "badge-latam" : "badge-cn"}">${r.status}</span></td>
            </tr>`;
        })
        .join("");
    }
  }

  function bindRefEvents() {
    if (refState.bound) return;
    refState.bound = true;

    const bind = (id, key, attr, fn) => {
      const el = document.getElementById(id);
      if (!el) return;
      el.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$(`#${id} .seg-btn`).forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        refState[key] = btn.dataset[attr];
        fn();
      });
    };

    bind("refCrackModeSwitch", "crackMode", "cm", renderCracks2026);
    bind("refSeasonSwitch", "seasonKey", "sk", renderSeasonal);
    bind("refCurveProdSwitch", "curveProd", "cp", renderForwardCurves);
    bind("refCotSwitch", "cotKey", "ck", renderCotChart);

    window.addEventListener("resize", () => {
      const panel = document.getElementById("tab-refined");
      if (panel && panel.classList.contains("active")) resizeRefCharts();
    });
  }

  window.loadRefinedTab = async function () {
    bindRefEvents();
    if (!refState.data) {
      const r = await fetch(`/refined_products.json?t=${Date.now()}`);
      refState.data = await r.json();
    }
    renderHeroAndKpis();
    renderCracks2026();
    renderSeasonal();
    renderForwardCurves();
    renderCotChart();
    renderSnapshotAndChannels();
    setTimeout(resizeRefCharts, 60);
  };
})();
