/* Global Biodiesel Panorama Monitor — Supply/Demand & World Trade Flow Module */
(function () {
  "use strict";

  const $ = (s) => document.querySelector(s);
  const $$ = (s) => Array.from(document.querySelectorAll(s));

  const GROUP_COLORS = {
    SAF: "#7c3aed",
    HVO: "#dc2626",
    FAME: "#2563eb",
    UCO_WASTE: "#d97706",
    VEGOIL: "#0d9488",
  };
  const GROUP_BADGES = {
    SAF: '<span class="badge" style="background:#ede9fe;color:#6d28d9;border:1px solid #c4b5fd;">✈️ SAF 航煤</span>',
    HVO: '<span class="badge badge-us">HVO 柴油</span>',
    FAME: '<span class="badge badge-eu">FAME 生柴</span>',
    UCO_WASTE: '<span class="badge badge-cn">UCO / 废油</span>',
    VEGOIL: '<span class="badge badge-sea">植物油原料</span>',
  };

  const sdState = {
    activeModule: "cockpit",
    activeSdTab: "map",
    data: null,
    worldRegistered: false,
    charts: {},
    loadedTabs: {},
    mapFlowGroup: "ALL",
    selectedCountry: null,
    selectedFlowId: null,
    argusEuUcoDim: "dest",
    diesel2026Mode: "top5",
    euTfData: null,
    euCyComm: "fame",
    euOrigProd: "hvo",
    euOrigPeriod: "databar",
    euSafView: "monthly",
    monthlyCountry: "ALL",
    euUsSeasonYears: ["2025", "2024"],
    euUsSeasonShowBand: true,
    euUsCorrView: "hist",
    euUsHistUnit: "wt",
    euUsHistSrc: "eia",
    euUsSpreadBench: "ucome",
    euUsLag: "lead1",
    euMonthlyDem: "ranking",
    euCoreCountry: "eu27",
    euCoreMetric: "kt",
    idLeftMode: "gapki",
    idHipMetric: "subsidy",
    brMetric: "consumption",
    brAgg: "monthly",
    brShareMode: "history",
    usMonthlySub: "cons",
    usConsFuel: "bdrd",
    usConsUnit: "wt",
    usD4BalYear: "2026",
    usFeedTR: "shares",
    usFeedDrill: "sbo",
    usEpaSea: "d4_gen",
    usEpaUnit: "wt",
    usOpsYear: "2026",
    usD4Mode: "sd",
    usSreMode: "base",
    usCapLedgerMode: "rd",
    idStressMode: "base",
    otherMonthly: "sg_mpa",
    usTfData: null,
    usTfMap: {},
    usTfGroup: "all",
    usTfSearch: "",
    usTfBalanceMode: "rd",
    usTfOriginComm: "uco",
    usTfOriginUnit: "abs",
    usTfEiaFeedMode: "cy_tot",
    usTfRightMode: "rin_util",
    usTfHeatmapMetric: "eia_feed_sbo",
    usTfActiveModalSpec: null,
    usTfCharts: {},
    usTfModalChart: null,
    mnwTier: "ALL",
    mnwRegion: "ALL",
    mnwWired: false,
  };

  function getSdChart(id) {
    const dom = document.getElementById(id);
    if (!dom) return null;
    if (!sdState.charts[id]) {
      sdState.charts[id] = window.echarts.init(dom);
    }
    return sdState.charts[id];
  }

  function resizeSdCharts() {
    Object.values(sdState.charts).forEach((c) => {
      try { c.resize(); } catch (e) {}
    });
    Object.values(sdState.usTfCharts).forEach((c) => {
      try { c.resize(); } catch (e) {}
    });
    if (sdState.usTfModalChart) {
      try { sdState.usTfModalChart.resize(); } catch (e) {}
    }
  }

  function fmt(v, d = 1) {
    if (v === null || v === undefined || isNaN(v)) return "--";
    return Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  async function ensureData() {
    if (!sdState.data) {
      const r = await fetch("/api/sd_overview");
      sdState.data = await r.json();
    }
    if (!sdState.worldRegistered) {
      const r = await fetch("/world.json");
      const geo = await r.json();
      window.echarts.registerMap("world", geo);
      sdState.worldRegistered = true;
    }
  }

  // ==================== SD TAB 1: INTERACTIVE WORLD TRADE FLOW MAP ====================
  function filteredFlows() {
    let flows = sdState.data.trade_flows || [];
    if (sdState.mapFlowGroup !== "ALL") {
      flows = flows.filter((f) => f.product_group === sdState.mapFlowGroup);
    }
    if (sdState.selectedCountry) {
      const c = sdState.selectedCountry;
      flows = flows.filter((f) => f.origin_zh.includes(c) || f.dest_zh.includes(c));
    }
    return flows;
  }

  function renderWorldMap() {
    const flows = filteredFlows();
    const countries = sdState.data.countries || [];
    const chart = getSdChart("chartWorldMap");

    // Build flow lines grouped by product_group so legend & colors stay clean
    const groups = ["SAF", "HVO", "FAME", "UCO_WASTE", "VEGOIL"];
    const groupNames = {
      SAF: "SAF 可持续航煤",
      HVO: "HVO 加氢柴油",
      FAME: "FAME 生物柴油",
      UCO_WASTE: "UCO / POME / 牛油",
      VEGOIL: "植物油原料",
    };

    const series = [];
    groups.forEach((g) => {
      const gFlows = flows.filter((f) => f.product_group === g);
      if (!gFlows.length) return;
      const col = GROUP_COLORS[g];
      series.push({
        name: groupNames[g],
        type: "lines",
        coordinateSystem: "geo",
        zlevel: 2,
        effect: {
          show: true,
          period: 5,
          trailLength: 0.35,
          symbol: "arrow",
          symbolSize: 6,
          color: col,
        },
        lineStyle: {
          color: col,
          curveness: 0.22,
          opacity: 0.72,
        },
        emphasis: {
          lineStyle: { width: 4.5, opacity: 1 },
        },
        data: gFlows.map((f) => {
          const w = Math.max(1.4, Math.min(5.5, 1.0 + Math.sqrt(f.vol_kt || 50) * 0.11));
          const isSel = sdState.selectedFlowId === f.flow_id;
          return {
            name: `${f.origin_zh} → ${f.dest_zh}`,
            coords: [
              [f.origin_lon, f.origin_lat],
              [f.dest_lon, f.dest_lat],
            ],
            value: f.vol_kt,
            flow: f,
            lineStyle: {
              width: isSel ? 5.5 : w,
              opacity: isSel ? 1 : 0.72,
            },
          };
        }),
      });
    });

    // Country Hub Bubbles (sized by 2026 biodiesel consumption + hub role)
    const labelPosMap = {
      "英国": "left",
      "欧盟 (EU27)": "top",
      "马来西亚": "top",
      "新加坡": "left",
      "泰国": "top",
      "印度尼西亚": "bottom",
      "哥伦比亚": "left",
      "巴西": "right",
      "阿根廷": "right",
    };
    const hubData = countries.map((c) => {
      const isHighlight = sdState.selectedCountry && c.country_zh.includes(sdState.selectedCountry);
      const sz = Math.max(11, Math.min(34, 8 + Math.sqrt(c.cons_mt) * 5.2));
      return {
        name: c.country_zh,
        value: [c.lon, c.lat, c.cons_mt],
        country: c,
        symbolSize: isHighlight ? sz + 6 : sz,
        label: { position: labelPosMap[c.country_zh] || "right" },
        itemStyle: {
          color: isHighlight ? "#ef4444" : c.region === "EU" ? "#1d4ed8" : c.region === "US" ? "#dc2626" : c.region === "LATAM" ? "#15803d" : c.region === "CN" ? "#d97706" : "#0d9488",
          borderColor: "#ffffff",
          borderWidth: 2,
        },
      };
    });

    series.push({
      name: "核心消费/枢纽国",
      type: "effectScatter",
      coordinateSystem: "geo",
      zlevel: 3,
      rippleEffect: { brushType: "stroke", scale: 2.6, period: 4 },
      label: {
        show: true,
        position: "right",
        formatter: (p) => p.name.replace(" (EU27)", ""),
        fontSize: 11,
        fontWeight: 600,
        color: "#0f2942",
        backgroundColor: "rgba(255,255,255,0.78)",
        padding: [1, 4],
        borderRadius: 3,
      },
      data: hubData,
    });

    chart.setOption(
      {
        backgroundColor: "#f0f6fc",
        tooltip: {
          trigger: "item",
          confine: true,
          backgroundColor: "rgba(15, 23, 42, 0.95)",
          borderColor: "#334155",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (params) => {
            if (params.seriesType === "lines" && params.data && params.data.flow) {
              const f = params.data.flow;
              const sh = f.share_pct ? ` · 占目的国该品类进口份额 <b>${f.share_pct}%</b>` : "";
              const valStr = f.value_meur ? `<br/>贸易额：<b>${fmt(f.value_meur, 1)} 百万€</b>` : "";
              return `
                <div style="max-width:340px;white-space:normal;">
                  <div style="font-weight:700;font-size:13px;margin-bottom:4px;color:#fef08a;">${f.origin_zh} → ${f.dest_zh} (${f.product_label})</div>
                  <div>年度贸易量：<b>${fmt(f.vol_kt, 1)} 千吨 (kt)</b>${sh}${valStr}</div>
                  <div style="margin-top:4px;color:#93c5fd;">2026 动态：${f.trend_2026}</div>
                  <div style="margin-top:3px;color:#cbd5e1;font-size:11px;">${f.note}</div>
                  <div style="margin-top:4px;color:#94a3b8;font-size:10.5px;">来源：${f.source}</div>
                </div>`;
            }
            if (params.seriesType === "effectScatter" && params.data && params.data.country) {
              const c = params.data.country;
              return `
                <div style="max-width:330px;white-space:normal;">
                  <div style="font-weight:700;font-size:13px;margin-bottom:4px;color:#fef08a;">${c.country_zh} (全球第 ${c.rank} 位)</div>
                  <div>2026 生柴消费量：<b>${fmt(c.cons_mt, 2)} 百万吨 (Mt)</b> · 原料耗量 ${fmt(c.feed_mt, 2)} Mt</div>
                  <div style="margin-top:3px;">强制掺混：${c.mandate_2026}</div>
                  <div style="margin-top:3px;color:#93c5fd;">贸易角色：${c.net_trade_role}</div>
                  <div style="margin-top:3px;color:#cbd5e1;font-size:11px;">原料结构：${c.main_feedstock}</div>
                  <div style="margin-top:4px;color:#86efac;font-size:11px;">点击气泡筛选该国相关贸易航线</div>
                </div>`;
            }
            return params.name;
          },
        },
        geo: {
          map: "world",
          roam: true,
          zoom: 1.22,
          center: [22, 18],
          scaleLimit: { min: 1.0, max: 6.0 },
          itemStyle: {
            areaColor: "#e2ebf4",
            borderColor: "#94a3b8",
            borderWidth: 0.7,
          },
          emphasis: {
            label: { show: false },
            itemStyle: { areaColor: "#cbd5e1" },
          },
        },
        series,
      },
      true
    );

    chart.off("click");
    chart.on("click", (params) => {
      if (params.seriesType === "effectScatter" && params.data && params.data.country) {
        const key = params.data.country.country_zh.replace(" (EU27)", "");
        sdState.selectedCountry = sdState.selectedCountry === key ? null : key;
        sdState.selectedFlowId = null;
        updateMapFilterUi();
        renderWorldMap();
        renderTradeFlowTable();
      } else if (params.seriesType === "lines" && params.data && params.data.flow) {
        sdState.selectedFlowId = params.data.flow.flow_id;
        renderWorldMap();
        renderTradeFlowTable();
      }
    });
  }

  function updateMapFilterUi() {
    const flows = filteredFlows();
    const btn = $("#btnResetMapFilter");
    if (sdState.selectedCountry) {
      btn.style.display = "inline-block";
      $("#mapFilterStatus").innerHTML = `<span class="filter-pill-active">已筛选国家：${sdState.selectedCountry}</span> · 共 ${flows.length} 条相关航线`;
    } else {
      btn.style.display = "none";
      $("#mapFilterStatus").textContent = `当前显示：全球 ${flows.length} 条核心双边贸易航线（支持鼠标滚轮缩放与拖拽）`;
    }
  }

  // ==================== RECONSTRUCTED EUROPEAN TRADEFLOW INSTITUTIONAL DESK (TAB 1) ====================
  const EU_CY_MONTHS = ["10月", "11月", "12月", "1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月"];
  const EU_COMM_LABELS = {
    fame: "FAME 生物柴油 (38260010)",
    uco: "UCO 废食用油 (151800)",
    eth: "燃料乙醇 (2207)",
    bd_oth: "其他生柴混合物 (38260090)",
    hvo: "HVO 加氢柴油 (27101942)",
    animal: "动物油脂 (1501–1506)",
  };
  const EU_ORIG_COLORS = ["#163a5f", "#dc2626", "#2563eb", "#d97706", "#0d9488", "#7c3aed", "#94a3b8"];

  function renderEuTfKpis() {
    const d = sdState.euTfData;
    const strip = $("#euTfKpiStrip");
    if (!d || !strip) return;
    const k = d.kpis || {};
    const ytdM = k.ytd_months_2026 || (k.as_of_ext ? parseInt(String(k.as_of_ext).split("-")[1], 10) : 10);
    const hvoPxChg = k.hvo_25_fy_px ? (((k.hvo_26_9m_px - k.hvo_25_fy_px) / k.hvo_25_fy_px) * 100).toFixed(1) : "--";
    const ucoTop = ((d.partners || {}).uco && d.partners.uco.y2026_9m && d.partners.uco.y2026_9m[0]) || null;
    const fameTop = ((d.partners || {}).fame && d.partners.fame.y2026_9m && d.partners.fame.y2026_9m[0]) || null;
    const fameTop3 = ((d.partners || {}).fame && d.partners.fame.y2026_9m && d.partners.fame.y2026_9m[2]) || null;
    const ucoNote = ucoTop ? `${ucoTop.partner_zh}占 ${fmt(ucoTop.share_pct, 1)}% (${fmt(ucoTop.kt, 1)}kt)` : "中国居首";
    const fameNote = fameTop ? `${fameTop.partner_zh}(${fmt(fameTop.kt, 0)}kt)登顶${fameTop3 ? ` · ${fameTop3.partner_zh}(${fmt(fameTop3.kt, 0)}kt)居第三` : ""}` : "";
    strip.innerHTML = `
      <div class="ustf-kpi-box kpi-clickable" data-eu-kpi="hvo" title="点击查看欧盟域外 HVO 月度量价历史走势">
        <div class="ustf-kpi-lbl">🔥 2026 前${ytdM}月 HVO 域外进口 (27101942) <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">${fmt(k.hvo_26_9m_kt / 10, 1)}<small>万吨 (${fmt(k.hvo_26_9m_meur, 0)} M€)</small></div>
        <div class="ustf-kpi-note">大幅超越25全年(251.2万t) · 均价 <b>${fmt(k.hvo_26_9m_px, 0)} €/t (+${hvoPxChg}%)</b></div>
      </div>
      <div class="ustf-kpi-box kpi-clickable" data-eu-kpi="uco" title="点击查看欧盟域外 UCO 月度量价历史走势">
        <div class="ustf-kpi-lbl">♻️ 2026 前${ytdM}月 UCO 域外进口 (151800) <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">${fmt(k.uco_26_9m_kt / 10, 1)}<small>万吨 (${fmt(k.uco_26_9m_meur, 0)} M€)</small></div>
        <div class="ustf-kpi-note">均价 ${fmt(k.uco_26_9m_px, 0)} €/t · ${ucoNote} · 奔向300万t</div>
      </div>
      <div class="ustf-kpi-box kpi-clickable" data-eu-kpi="fame" title="点击查看欧盟域外 FAME 月度量价历史走势">
        <div class="ustf-kpi-lbl">⛽ 2026 前${ytdM}月 FAME 域外进口 (38260010) <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">${fmt(k.fame_26_9m_kt / 10, 1)}<small>万吨 (${fmt(k.fame_26_9m_meur, 0)} M€)</small></div>
        <div class="ustf-kpi-note">均价 ${fmt(k.fame_26_9m_px, 0)} €/t · ${fameNote}</div>
      </div>
      <div class="ustf-kpi-box kpi-clickable" data-eu-kpi="animal" title="点击查看欧盟域外动物油脂与乙醇月度进口走势">
        <div class="ustf-kpi-lbl">🥩 动物油脂 &amp; 🌽 乙醇 (2026 前${ytdM}月域外) <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">${fmt(k.animal_26_9m_kt, 1)}<small>kt 动物油</small> · ${fmt(k.eth_26_9m_kt / 10, 1)}<small>万t 乙醇</small></div>
        <div class="ustf-kpi-note">动物油 ${fmt(k.animal_26_9m_meur, 0)} M€ (英/挪/乌拉圭) · 域外截至 ${k.as_of_ext || "2026-10"}</div>
      </div>
    `;
    strip.querySelectorAll("[data-eu-kpi]").forEach((box) => {
      box.addEventListener("click", () => openEuTfKpiModal(box.dataset.euKpi));
    });
  }

  function openEuTfKpiModal(commKey) {
    const d = sdState.euTfData;
    if (!d || typeof window.openCustomKpiModal !== "function") return;
    const m = d.ext_monthly || {};
    const rawMonths = m.months || [];
    const ser = m[commKey] || { kt: [], px: [] };
    let startIdx = 0;
    while (startIdx < rawMonths.length && ser.kt[startIdx] == null) startIdx++;
    const months = rawMonths.slice(startIdx);
    const kts = (ser.kt || []).slice(startIdx);
    const pxs = (ser.px || []).slice(startIdx);
    const lbl = EU_COMM_LABELS[commKey] || commKey;
    const lastK = kts.length ? kts[kts.length - 1] : null;
    const lastP = pxs.length ? pxs[pxs.length - 1] : null;
    const maxK = kts.filter((v) => v != null).reduce((a, b) => Math.max(a, b), 0);
    window.openCustomKpiModal({
      title: `🇪🇺 欧盟-27 ${lbl} 域外月度进口量价走势`,
      sub: `Eurostat Comext DS-045409 · ${months[0] || "--"} 至 ${months[months.length - 1] || "--"}`,
      stats: [
        { label: `最新月度 (${months[months.length - 1] || "--"})`, val: `${fmt(lastK, 1)} kt` },
        { label: "最新折算 CIF", val: lastP != null ? `${fmt(lastP, 0)} €/t` : "--" },
        { label: "区间月度峰值", val: `${fmt(maxK, 1)} kt`, cls: "pos" },
      ],
      option: {
        tooltip: { trigger: "axis" },
        legend: { top: 4, textStyle: { fontSize: 11.5 } },
        grid: { left: 52, right: 56, top: 42, bottom: 48 },
        dataZoom: [{ type: "inside" }, { type: "slider", height: 18, bottom: 8 }],
        xAxis: { type: "category", data: months, axisLabel: { color: "#64748b", fontSize: 10.5 } },
        yAxis: [
          { type: "value", name: "进口量 (kt)", splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
          { type: "value", name: "CIF (€/t)", scale: true, splitLine: { show: false } },
        ],
        series: [
          { name: "域外月度进口 (kt)", type: "bar", barMaxWidth: 18, itemStyle: { color: "#eab308" }, data: kts },
          { name: "折算 CIF 均价 (€/t)", type: "line", yAxisIndex: 1, showSymbol: false, lineStyle: { color: "#dc2626", width: 2.2 }, data: pxs },
        ],
      },
    });
  }

  function renderEuCropYearCharts() {
    const d = sdState.euTfData;
    if (!d) return;
    const comm = sdState.euCyComm;
    const pack = ((d.crop_year && d.crop_year.ext) || {})[comm];
    if (!pack) return;

    const scopeLbl = "EU27 域外净进口";
    const commLbl = EU_COMM_LABELS[comm] || comm;
    const commShort = commLbl.split(" ")[0];
    const allCy = pack.crop_years || {};
    const curCyKey = pack.current_cy || "25/26";
    const prevCyKey = pack.prev_cy || "24/25";
    const prev2CyKey = pack.prev2_cy || "23/24";
    const curMonths = pack.current_months || 0;
    const isNewSeason = curMonths > 0 && curMonths < 3;
    const yoyLbl = pack.yoy_period_label || "10–9月全年";
    const bandLbl = pack.band_label || "近5年";
    const latestYm = pack.latest_ym || (d.kpis && d.kpis.as_of_ext) || "--";

    const cyCur = allCy[curCyKey] || { monthly: [], cum: [] };
    const cyPrev = allCy[prevCyKey] || { monthly: [], cum: [] };
    const cyPrev2 = allCy[prev2CyKey] || { monthly: [], cum: [] };
    const band = pack.band_5y || {};

    // Latest non-null month in current crop year
    let lastMIdx = -1;
    for (let i = 11; i >= 0; i--) {
      if (cyCur.monthly[i] !== null && cyCur.monthly[i] !== undefined) { lastMIdx = i; break; }
    }
    const lastMLbl = lastMIdx >= 0 ? EU_CY_MONTHS[lastMIdx] : "--";
    const lastMVal = lastMIdx >= 0 ? cyCur.monthly[lastMIdx] : null;
    const lastCVal = lastMIdx >= 0 ? cyCur.cum[lastMIdx] : null;

    const yoyHist = pack.yoy_history || [];
    const firstYoy = yoyHist.length ? yoyHist[0] : null;
    const lastYoy = yoyHist.length ? yoyHist[yoyHist.length - 1] : null;

    const curLegend = isNewSeason ? `${curCyKey} (新季)` : `${curCyKey} (当年)`;
    const prevLegend = isNewSeason ? `${prevCyKey} (完整)` : prevCyKey;

    const subEl = $("#euCySub");
    if (subEl) {
      subEl.textContent = `最新 Eurostat 官方数据截至 ${latestYm}（${scopeLbl}）· ${curLegend}红线对比 ${prevCyKey}、${prev2CyKey} 与近 5 年区间阴影带 (${bandLbl}) · 右图展示 ${firstYoy ? firstYoy.cy : "12/13"}–${lastYoy ? lastYoy.cy : curCyKey} 连续 ${yoyHist.length || 14} 个作物年度 ${yoyLbl} 累计与同比增幅`;
    }
    $("#euCyT1").textContent = `${commShort} 当月进口量 (${scopeLbl})`;
    $("#euCyT2").textContent = `${commShort} 作物年度累计 (${scopeLbl})`;
    $("#euCyT3").textContent = `${commShort} ${yoyLbl}作物年度累计与同比`;
    $("#euCyTag1").textContent = lastMVal != null ? `${curCyKey} ${lastMLbl}: ${fmt(lastMVal, 1)} 万吨` : "--";
    $("#euCyTag2").textContent = lastCVal != null ? `${curCyKey} 累计至${lastMLbl}: ${fmt(lastCVal, 1)} 万吨` : "--";
    $("#euCyTag3").textContent = lastYoy
      ? `${lastYoy.cy}: ${fmt(lastYoy.cum_wt, 1)}万t (${lastYoy.yoy_pct != null ? (lastYoy.yoy_pct >= 0 ? "+" : "") + lastYoy.yoy_pct + "%" : "--"})`
      : "--";

    // Helper for 5-Year Range Band + Seasonal Lines
    function buildSeasonOpt(mode) {
      const isCum = mode === "cum";
      const lo = isCum ? band.c_min : band.m_min;
      const hi = isCum ? band.c_max : band.m_max;
      const avg = isCum ? band.c_avg : band.m_avg;
      const diff = (lo || []).map((v, i) => (v != null && hi[i] != null ? Number((hi[i] - v).toFixed(2)) : null));
      const vCur = isCum ? cyCur.cum : cyCur.monthly;
      const vPrev = isCum ? cyPrev.cum : cyPrev.monthly;
      const vPrev2 = isCum ? cyPrev2.cum : cyPrev2.monthly;

      const series = [
        { name: "_5y_base", type: "line", stack: "band5y", silent: true, symbol: "none", lineStyle: { opacity: 0 }, data: lo || [], tooltip: { show: false } },
        { name: "近5年区间", type: "line", stack: "band5y", silent: true, symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { color: "rgba(148, 163, 184, 0.24)" }, data: diff, tooltip: { show: false } },
        { name: "5年均值", type: "line", symbol: "none", lineStyle: { color: "#d97706", width: 1.5, type: "dashed" }, itemStyle: { color: "#d97706" }, data: avg || [] },
        { name: prev2CyKey, type: "line", symbol: "none", lineStyle: { color: "#0d9488", width: 1.4 }, itemStyle: { color: "#0d9488" }, data: vPrev2 || [] },
        {
          name: prevLegend,
          type: "line",
          z: 8,
          symbol: "none",
          lineStyle: { color: isNewSeason ? "#2563eb" : "#475569", width: isNewSeason ? 2.2 : 1.6 },
          itemStyle: { color: isNewSeason ? "#2563eb" : "#475569" },
          data: vPrev || [],
        },
        {
          name: curLegend,
          type: "line",
          z: 10,
          symbol: "circle",
          symbolSize: isNewSeason ? 7 : 5,
          lineStyle: { color: "#dc2626", width: 2.6 },
          itemStyle: { color: "#dc2626" },
          data: vCur || [],
        },
      ];

      return {
        animation: false,
        legend: {
          top: 0,
          itemWidth: 12,
          itemHeight: 7,
          itemGap: 8,
          data: [curLegend, prevLegend, prev2CyKey, "5年均值", "近5年区间"],
          textStyle: { fontSize: 10, color: "#475569" },
        },
        grid: { left: 46, right: 14, top: 44, bottom: 24 },
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 11.5 },
          formatter: (ps) => {
            const m = ps[0].axisValue;
            const rows = ps
              .filter((p) => !p.seriesName.startsWith("_") && p.seriesName !== "近5年区间" && p.value != null)
              .map((p) => `<div style="display:flex;justify-content:space-between;gap:12px;"><span>${p.marker}${p.seriesName}</span><b>${fmt(p.value, 1)} 万吨</b></div>`)
              .join("");
            return `<div><div style="font-weight:700;color:#fef08a;margin-bottom:4px;">${commShort} · ${m}</div>${rows}</div>`;
          },
        },
        xAxis: { type: "category", data: EU_CY_MONTHS, axisLabel: { color: "#475569", fontSize: 10, interval: 0 } },
        yAxis: {
          type: "value",
          name: "万吨",
          nameGap: 8,
          nameTextStyle: { color: "#64748b", fontSize: 10 },
          axisLabel: { color: "#64748b", fontSize: 10 },
          splitLine: { lineStyle: { color: "#f1f5f9" } },
        },
        series,
      };
    }

    const c1 = getSdChart("chartEuCyMonthly");
    const c2 = getSdChart("chartEuCyCum");
    const c3 = getSdChart("chartEuCyYoy");
    if (c1) { c1.clear(); c1.setOption(buildSeasonOpt("monthly"), true); }
    if (c2) { c2.clear(); c2.setOption(buildSeasonOpt("cum"), true); }
    if (c3) {
      c3.clear();
      c3.setOption(
        {
          animation: false,
          legend: { top: 0, itemWidth: 12, itemHeight: 7, textStyle: { fontSize: 10, color: "#475569" } },
          grid: { left: 46, right: 44, top: 44, bottom: 26 },
          tooltip: {
            trigger: "axis",
            confine: true,
            backgroundColor: "rgba(15,23,42,0.95)",
            textStyle: { color: "#f8fafc", fontSize: 11.5 },
            formatter: (ps) => {
              const row = yoyHist[ps[0].dataIndex];
              if (!row) return "";
              const yTxt = row.yoy_pct == null ? "--" : `${row.yoy_pct >= 0 ? "+" : ""}${row.yoy_pct}%`;
              return `<b>作物年度 ${row.cy} (${yoyLbl})</b><br/>累计进口：<b>${fmt(row.cum_wt, 1)} 万吨</b><br/>同比增幅：<b>${yTxt}</b>`;
            },
          },
          xAxis: {
            type: "category",
            data: yoyHist.map((x) => x.cy),
            axisLabel: { color: "#475569", fontSize: 9.8, interval: 1 },
          },
          yAxis: [
            { type: "value", name: "万吨", nameGap: 8, nameTextStyle: { color: "#64748b", fontSize: 10 }, axisLabel: { color: "#64748b", fontSize: 10 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
            { type: "value", name: "同比%", nameGap: 8, nameTextStyle: { color: "#0d9488", fontSize: 10 }, axisLabel: { color: "#0d9488", fontSize: 10, formatter: "{value}%" }, splitLine: { show: false } },
          ],
          series: [
            {
              name: `${yoyLbl}累计(万吨)`,
              type: "bar",
              barMaxWidth: 18,
              data: yoyHist.map((x, idx) => ({
                value: x.cum_wt,
                itemStyle: { color: idx === yoyHist.length - 1 ? "#dc2626" : "#2563eb", borderRadius: [3, 3, 0, 0] },
              })),
            },
            {
              name: "同比增幅%",
              type: "line",
              yAxisIndex: 1,
              smooth: 0.2,
              symbol: "circle",
              symbolSize: 4,
              lineStyle: { color: "#0d9488", width: 2 },
              itemStyle: { color: "#0d9488" },
              data: yoyHist.map((x) => x.yoy_pct),
            },
          ],
        },
        true
      );
    }
  }

  function renderEuVolPriceChart() {
    const d = sdState.euTfData;
    const chart = getSdChart("chartEuVolPrice");
    if (!d || !chart) return;
    const key = sdState.euCyComm || "fame";
    const m = d.ext_monthly || {};
    const rawMonths = m.months || [];
    const ser = m[key] || { kt: [], px: [] };
    // Filter out leading nulls (so HVO starts at 2025-01 cleanly)
    let startIdx = 0;
    while (startIdx < rawMonths.length && ser.kt[startIdx] == null) startIdx++;
    const months = rawMonths.slice(startIdx);
    const kts = ser.kt.slice(startIdx);
    const pxs = ser.px.slice(startIdx);
    const titleEl = $("#euVolPxTitle");
    if (titleEl) {
      const startYm = months.length ? months[0].slice(0, 4) : "2020";
      const endYm = months.length ? months[months.length - 1] : ((d.kpis && d.kpis.as_of_ext) || "2026-10");
      titleEl.textContent = `${(EU_COMM_LABELS[key] || key).split(" ")[0]} 域外月度进口「量价」双轴验证 (${startYm}–${endYm})`;
    }
    const tagEl = $("#euVolPxTag");
    if (tagEl && months.length) {
      const lastK = kts[kts.length - 1];
      const lastP = pxs[pxs.length - 1];
      tagEl.textContent = `${months[months.length - 1]}: ${fmt(lastK, 1)} kt` + (lastP != null ? ` · ${fmt(lastP, 0)} €/t` : "");
    }

    chart.clear();
    chart.setOption(
      {
        animation: false,
        legend: { top: 0, itemWidth: 14, itemHeight: 8, textStyle: { fontSize: 11, color: "#334155" } },
        grid: { left: 50, right: 56, top: 48, bottom: 28 },
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 11.5 },
          formatter: (ps) => {
            const idx = ps[0].dataIndex;
            return `<b>${months[idx]} · ${EU_COMM_LABELS[key] || key}</b><br/>域外进口量：<b>${fmt(kts[idx], 1)} kt</b><br/>折算 CIF 均价：<b>${pxs[idx] == null ? "--" : fmt(pxs[idx], 0) + " €/t"}</b>`;
          },
        },
        xAxis: {
          type: "category",
          data: months,
          axisLabel: { color: "#475569", fontSize: 10.2, interval: key === "hvo" ? 2 : 8 },
        },
        yAxis: [
          { type: "value", name: "kt", nameGap: 10, nameTextStyle: { color: "#64748b", fontSize: 10.5 }, axisLabel: { color: "#64748b", fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          { type: "value", name: "€/t", nameGap: 10, scale: true, nameTextStyle: { color: "#dc2626", fontSize: 10.5 }, axisLabel: { color: "#dc2626", fontSize: 10.5 }, splitLine: { show: false } },
        ],
        series: [
          {
            name: "月度域外进口量 (kt)",
            type: "bar",
            barMaxWidth: key === "hvo" ? 18 : 9,
            itemStyle: { color: "#93c5fd", borderColor: "#2563eb", borderWidth: 0.6, borderRadius: [2, 2, 0, 0] },
            data: kts,
          },
          {
            name: "折算均价 (€/t，右轴)",
            type: "line",
            yAxisIndex: 1,
            symbol: key === "hvo" ? "circle" : "none",
            symbolSize: 5,
            smooth: 0.15,
            lineStyle: { color: "#dc2626", width: 2.4 },
            itemStyle: { color: "#dc2626" },
            data: pxs,
          },
        ],
      },
      true
    );
  }

  function renderEuAnnualSummaryTable() {
    const tbody = $("#euAnnualSummaryBody");
    const d = sdState.euTfData;
    if (!tbody || !d) return;
    tbody.innerHTML = (d.annual_summary || [])
      .slice()
      .reverse()
      .map((r) => {
        const is26 = r.period.includes("2026");
        const hvoCell = r.hvo_kt == null ? '<span style="color:#94a3b8;">2025起单列</span>' : `<b>${fmt(r.hvo_kt, 1)}</b> <span style="color:#64748b;">/ ${fmt(r.hvo_meur, 0)}</span>`;
        const hvoPx = r.hvo_px == null ? "--" : `<b class="${is26 ? "pos" : ""}">${fmt(r.hvo_px, 0)} €</b>`;
        return `
          <tr${is26 ? ' class="selected-row"' : ""}>
            <td class="c num"><b>${r.period}</b></td>
            <td class="r num">${hvoCell}</td>
            <td class="r num">${hvoPx}</td>
            <td class="r num"><b>${fmt(r.uco_kt, 1)}</b> <span style="color:#64748b;">/ ${fmt(r.uco_meur, 0)}</span></td>
            <td class="r num"><b>${fmt(r.fame_kt, 1)}</b> <span style="color:#64748b;">/ ${fmt(r.fame_meur, 0)}</span></td>
            <td class="r num">${fmt(r.animal_kt, 1)}</td>
            <td class="r num">${fmt(r.eth_kt, 1)}</td>
          </tr>`;
      })
      .join("");
  }

  function renderEuOriginsSection() {
    const d = sdState.euTfData;
    const chart = getSdChart("chartEuOrigins");
    const tbody = $("#euOrigRankBody");
    if (!d || !chart || !tbody) return;

    const prod = sdState.euOrigProd;
    const per = sdState.euOrigPeriod;

    // Special Argus GTT EU UCO Destination view
    if (prod === "argus_uco") {
      $("#euOrigStackTitle").textContent = "🇪🇺 Argus GTT 2026 欧盟-27 废油/UCO 进口目的国拆分";
      $("#euOrigStackSub").textContent = "HS 151800 · 2026前9月累计 2,258.4kt (+18% YoY) · 荷兰 60.6% / 西班牙 19.3% / 意大利 (+85%)";
      const rows = (sdState.data.argus_eu_uco_trade || []).filter((r) => r.dim === "dest");
      chart.clear();
      chart.setOption(
        {
          animation: false,
          legend: { top: 0, textStyle: { fontSize: 11 } },
          grid: { left: 52, right: 20, top: 48, bottom: 32 },
          tooltip: {
            trigger: "axis",
            confine: true,
            backgroundColor: "rgba(15,23,42,0.95)",
            textStyle: { color: "#f8fafc", fontSize: 11.5 },
            formatter: (ps) => {
              const r = rows[ps[0].dataIndex];
              if (!r) return "";
              return `<b>${r.entity_zh}</b><br/>2026前9月：<b>${fmt(r.ytd_9m_2026_kt, 1)} kt</b> (占 ${r.ytd_share_pct}%，同比 ${r.ytd_yoy_pct >= 0 ? "+" : ""}${r.ytd_yoy_pct}%)<br/>9月单月：<b>${fmt(r.sep_2026_kt, 1)} kt</b><br/><span style="color:#93c5fd;">${r.note}</span>`;
            },
          },
          xAxis: { type: "category", data: rows.map((r) => r.entity_zh.split(" ")[0]), axisLabel: { color: "#334155", fontSize: 11.5, fontWeight: 600 } },
          yAxis: { type: "value", name: "kt", nameGap: 10, axisLabel: { color: "#64748b", fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          series: [
            { name: "2026 1–9月累计 (kt)", type: "bar", barMaxWidth: 32, itemStyle: { color: "#1d4ed8", borderRadius: [4, 4, 0, 0] }, data: rows.map((r) => r.ytd_9m_2026_kt), label: { show: true, position: "top", formatter: (p) => `${fmt(p.value, 0)}\n(${rows[p.dataIndex].ytd_share_pct}%)`, fontSize: 10 } },
            { name: "2026年9月单月 (kt)", type: "bar", barMaxWidth: 26, itemStyle: { color: "#60a5fa", borderRadius: [4, 4, 0, 0] }, data: rows.map((r) => r.sep_2026_kt), label: { show: true, position: "top", formatter: (p) => `${fmt(p.value, 0)}`, fontSize: 10 } },
          ],
        },
        true
      );
    }

    const pKey = prod === "argus_uco" ? "uco" : prod;
    const pObj = (d.partners || {})[pKey];
    if (!pObj) return;

    const euYtdM = (d.kpis && (d.kpis.ytd_months_2026 || (d.kpis.as_of_ext ? parseInt(String(d.kpis.as_of_ext).split("-")[1], 10) : 10))) || 10;
    if (prod !== "argus_uco") {
      $("#euOrigStackTitle").textContent = `欧盟 ${EU_COMM_LABELS[pKey]} Top 6 来源国月度演变`;
      $("#euOrigStackSub").textContent = `Eurostat DS-045409 域外分国别月度实绩 (kt) · 2026前${euYtdM}月总计 ${fmt(pObj.tot_2026_9m_kt, 1)} kt vs 2025全年 ${fmt(pObj.tot_2025_fy_kt, 1)} kt`;
      const sMonths = pObj.stack_months || [];
      const sList = pObj.stack_series || [];
      chart.clear();
      chart.setOption(
        {
          animation: false,
          legend: { top: 0, type: "scroll", itemWidth: 14, itemHeight: 8, textStyle: { fontSize: 11, color: "#334155" } },
          grid: { left: 48, right: 16, top: 50, bottom: 28 },
          tooltip: {
            trigger: "axis",
            confine: true,
            backgroundColor: "rgba(15,23,42,0.95)",
            textStyle: { color: "#f8fafc", fontSize: 11.5 },
            formatter: (ps) => {
              const tot = ps.reduce((s, p) => s + (Number(p.value) || 0), 0);
              const rows = ps.map((p) => `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${p.marker}${p.seriesName}</span><b>${fmt(p.value, 1)} kt</b></div>`).join("");
              return `<div style="min-width:170px;"><div style="font-weight:700;color:#fef08a;margin-bottom:4px;">${ps[0].axisValue} · 合计 ${fmt(tot, 1)} kt</div>${rows}</div>`;
            },
          },
          xAxis: { type: "category", boundaryGap: false, data: sMonths, axisLabel: { color: "#475569", fontSize: 10.2, interval: pKey === "hvo" ? 2 : 4 } },
          yAxis: { type: "value", name: "kt", nameGap: 10, axisLabel: { color: "#64748b", fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          series: sList.map((s, idx) => ({
            name: s.name,
            type: "line",
            stack: "euorig",
            smooth: 0.15,
            showSymbol: false,
            lineStyle: { width: 1.2, color: EU_ORIG_COLORS[idx % EU_ORIG_COLORS.length] },
            areaStyle: { opacity: 0.78, color: EU_ORIG_COLORS[idx % EU_ORIG_COLORS.length] },
            itemStyle: { color: EU_ORIG_COLORS[idx % EU_ORIG_COLORS.length] },
            data: s.data,
          })),
        },
        true
      );
    }

    // Institutional 13-Column Excel Data-Bar Trade Table Builder (shared by EU & US origin tables)
    const thead = $("#euOrigTableHead");
    const subEl = $("#euOrigTableSub");
    if (per === "databar" && prod !== "argus_uco" && pObj.stack_months && pObj.stack_series) {
      const sMonths = pObj.stack_months || [];
      const curYm = sMonths[sMonths.length - 1] || "2026-10";
      const [cY, cM] = curYm.split("-").map(Number);
      const prevYm = cM > 1 ? `${cY}-${String(cM - 1).padStart(2, "0")}` : `${cY - 1}-12`;
      const lyYm = `${cY - 1}-${String(cM).padStart(2, "0")}`;
      const idxCur = sMonths.indexOf(curYm);
      const idxPrev = sMonths.indexOf(prevYm);
      const idxLy = sMonths.indexOf(lyYm);
      const curYtdIdxs = [];
      const lyYtdIdxs = [];
      sMonths.forEach((ym, i) => {
        if (ym >= `${cY}-01` && ym <= curYm) curYtdIdxs.push(i);
        if (ym >= `${cY - 1}-01` && ym <= lyYm) lyYtdIdxs.push(i);
      });
      const items = (pObj.stack_series || []).map((s, idx) => {
        const arr = s.data || [];
        return {
          name: s.name,
          color: EU_ORIG_COLORS[idx % EU_ORIG_COLORS.length],
          isOther: s.name.indexOf("其他") >= 0,
          vLy: idxLy >= 0 ? Number(arr[idxLy] || 0) : null,
          vPrev: idxPrev >= 0 ? Number(arr[idxPrev] || 0) : null,
          vCur: idxCur >= 0 ? Number(arr[idxCur] || 0) : 0,
          ytdLy: lyYtdIdxs.reduce((a, i) => a + Number(arr[i] || 0), 0),
          ytdCur: curYtdIdxs.reduce((a, i) => a + Number(arr[i] || 0), 0),
        };
      });
      $("#euOrigTableTitle").textContent = `${cY}年${cM}月欧盟 ${EU_COMM_LABELS[pKey].split(" ")[0]} 月度分国别进口量（单位：kt）`;
      if (subEl) subEl.textContent = `数据来源：Eurostat DS-045409 · 截至 ${curYm} · 含当月/环比/同比与 1–${cM} 月累计数据条`;
      renderDataBarTradeMatrix(thead, tbody, {
        curY: cY, curM: cM, lyY: cY - 1, prevYm, lyYm, curYm,
        unit: "kt", dec: 1, items,
      });
      return;
    }

    // Legacy Top 12 Value & Unit Price Ranking View
    const perKey = per === "databar" ? "y2026_9m" : per;
    const perLbl = perKey === "y2026_9m" ? `2026 前${euYtdM}月` : "2025 全年";
    const totKt = perKey === "y2026_9m" ? pObj.tot_2026_9m_kt : pObj.tot_2025_fy_kt;
    $("#euOrigTableTitle").textContent = `${EU_COMM_LABELS[pKey].split(" ")[0]} 原产国 Top 12 排名 (${perLbl} · 合计 ${fmt(totKt, 1)} kt)`;
    if (subEl) subEl.textContent = "数量 kt · 份额占比 · 进口额 M€ · 折算均价 €/t";
    if (thead) {
      thead.innerHTML = `<tr><th class="c" style="width:42px;">#</th><th>原产国 / 地区</th><th class="r">进口量 (kt)</th><th style="width:130px;">份额占比</th><th class="r">进口额 (M€)</th><th class="r">均价 (€/t)</th></tr>`;
    }
    const rows = pObj[perKey] || [];
    tbody.innerHTML = rows
      .map((r, i) => {
        const col = EU_ORIG_COLORS[i % EU_ORIG_COLORS.length];
        return `
          <tr>
            <td class="c num" style="color:#64748b;font-weight:700;">${i + 1}</td>
            <td><span class="kft-dot" style="background:${col};"></span><b>${r.partner_zh}</b> <span style="color:#94a3b8;font-size:10.5px;">${r.iso}</span></td>
            <td class="r num"><b>${fmt(r.kt, 1)}</b></td>
            <td class="kft-bar-cell"><div class="kft-bar-bg is-share" style="width:${Math.min(100, r.share_pct).toFixed(1)}%;"></div><span class="kft-bar-val">${fmt(r.share_pct, 2)}%</span></td>
            <td class="r num">${fmt(r.meur, 1)}</td>
            <td class="r num" style="color:#0f2942;font-weight:600;">${r.px == null ? "--" : fmt(r.px, 0)}</td>
          </tr>`;
      })
      .join("");
  }

  function renderDataBarTradeMatrix(thead, tbody, opt) {
    if (!thead || !tbody) return;
    const { curY, curM, lyY, prevYm, curYm, dec, items, totalOverride, onRowClick } = opt;
    const prevParts = prevYm.split("-").map(Number);
    const lyLbl = `${lyY}年${curM}月`;
    const prevLbl = `${prevParts[0]}年${prevParts[1]}月`;
    const curLbl = `${curY}年${curM}月`;
    const ytdLyLbl = `${lyY}年1-${curM}月`;
    const ytdCurLbl = `${curY}年1-${curM}月`;

    thead.innerHTML = `
      <tr>
        <th rowspan="2" style="min-width:112px;text-align:left;">来源国 / 区域</th>
        <th rowspan="2">${lyLbl}</th>
        <th rowspan="2">${prevLbl}</th>
        <th colspan="2">${curLbl}</th>
        <th rowspan="2">环比增量</th>
        <th rowspan="2">环比(%)</th>
        <th rowspan="2">同比增量</th>
        <th rowspan="2">同比(%)</th>
        <th colspan="2">${ytdLyLbl}</th>
        <th colspan="2">${ytdCurLbl}</th>
        <th colspan="2">同比变化</th>
      </tr>
      <tr class="kft-sub-row">
        <th>当月值</th>
        <th>占比</th>
        <th>累计值</th>
        <th>占比</th>
        <th>累计值</th>
        <th>占比</th>
        <th>同比增量</th>
        <th>同比(%)</th>
      </tr>`;

    const mainRows = items.filter((r) => !r.isOther).sort((a, b) => (b.vCur || 0) - (a.vCur || 0));
    const otherRows = items.filter((r) => r.isOther);
    const ordered = mainRows.concat(otherRows);

    const tot = totalOverride || {
      name: "总量",
      isTotal: true,
      vLy: ordered.reduce((s, r) => s + (r.vLy || 0), 0),
      vPrev: ordered.reduce((s, r) => s + (r.vPrev || 0), 0),
      vCur: ordered.reduce((s, r) => s + (r.vCur || 0), 0),
      ytdLy: ordered.reduce((s, r) => s + (r.ytdLy || 0), 0),
      ytdCur: ordered.reduce((s, r) => s + (r.ytdCur || 0), 0),
    };

    const allRows = ordered.concat([tot]);
    const calc = (r) => {
      const mom = r.vPrev != null ? r.vCur - r.vPrev : null;
      const momPct = r.vPrev && Math.abs(r.vPrev) > 1e-4 ? (mom / r.vPrev) * 100 : null;
      const yoy = r.vLy != null ? r.vCur - r.vLy : null;
      const yoyPct = r.vLy && Math.abs(r.vLy) > 1e-4 ? (yoy / r.vLy) * 100 : null;
      const ytdDiff = r.ytdLy != null ? r.ytdCur - r.ytdLy : null;
      const ytdPct = r.ytdLy && Math.abs(r.ytdLy) > 1e-4 ? (ytdDiff / r.ytdLy) * 100 : null;
      const shCur = !r.isTotal && tot.vCur > 0 ? (r.vCur / tot.vCur) * 100 : null;
      const shYtdLy = !r.isTotal && tot.ytdLy > 0 ? (r.ytdLy / tot.ytdLy) * 100 : null;
      const shYtdCur = !r.isTotal && tot.ytdCur > 0 ? (r.ytdCur / tot.ytdCur) * 100 : null;
      return { mom, momPct, yoy, yoyPct, ytdDiff, ytdPct, shCur, shYtdLy, shYtdCur };
    };
    const enriched = allRows.map((r) => ({ r, m: calc(r) }));

    const maxShCur = Math.max(1, ...enriched.map((x) => x.m.shCur || 0));
    const maxShYtdLy = Math.max(1, ...enriched.map((x) => x.m.shYtdLy || 0));
    const maxShYtdCur = Math.max(1, ...enriched.map((x) => x.m.shYtdCur || 0));
    const maxAbsMom = Math.max(0.01, ...enriched.map((x) => Math.abs(x.m.mom || 0)));
    const maxAbsYoy = Math.max(0.01, ...enriched.map((x) => Math.abs(x.m.yoy || 0)));
    const maxAbsYtd = Math.max(0.01, ...enriched.map((x) => Math.abs(x.m.ytdDiff || 0)));

    const fmtVal = (v) => (v == null || (Math.abs(v) < 0.005 && v === 0) ? "--" : fmt(v, dec));
    const fmtDeltaVal = (v) => (v == null || Math.abs(v) < 0.001 ? "--" : `${v > 0 ? "+" : ""}${fmt(v, dec)}`);
    const shareCell = (pct, maxP) => {
      if (pct == null) return `<td></td>`;
      const w = Math.max(2, Math.min(96, (pct / maxP) * 92));
      return `<td class="kft-bar-cell"><div class="kft-bar-bg is-share" style="width:${w.toFixed(1)}%;"></div><span class="kft-bar-val">${pct.toFixed(2)}%</span></td>`;
    };
    const deltaBarCell = (val, maxAbs) => {
      if (val == null || Math.abs(val) < 0.001) return `<td class="r num" style="color:#94a3b8;">--</td>`;
      const w = Math.max(3, Math.min(96, (Math.abs(val) / maxAbs) * 92));
      const cls = val >= 0 ? "is-pos" : "is-neg";
      return `<td class="kft-bar-cell"><div class="kft-bar-bg ${cls}" style="width:${w.toFixed(1)}%;"></div><span class="kft-bar-val">${fmtDeltaVal(val)}</span></td>`;
    };
    const pctArrowCell = (pct) => {
      if (pct == null || !isFinite(pct)) return `<td class="kft-pct-cell" style="color:#94a3b8;">--</td>`;
      const arr = pct > 0 ? `<span class="kft-arr up">▲</span>` : (pct < 0 ? `<span class="kft-arr dn">▼</span>` : "");
      return `<td class="kft-pct-cell">${arr}${pct.toFixed(2)}%</td>`;
    };

    tbody.innerHTML = enriched
      .map(({ r, m }, idx) => {
        const clsList = [];
        if (r.isTotal) clsList.push("kft-total-row");
        if (r.clickId) clsList.push("clickable");
        const dot = r.color ? `<span class="kft-dot" style="background:${r.color};"></span>` : "";
        return `
          <tr class="${clsList.join(" ")}" ${r.clickId ? `data-open-cid="${r.clickId}" title="点击查看 ${r.name} 完整月度曲线"` : ""}>
            <td>${dot}<b>${r.name}</b></td>
            <td class="r num">${fmtVal(r.vLy)}</td>
            <td class="r num">${fmtVal(r.vPrev)}</td>
            <td class="r num"><b>${fmtVal(r.vCur)}</b></td>
            ${shareCell(m.shCur, maxShCur)}
            ${deltaBarCell(m.mom, maxAbsMom)}
            ${pctArrowCell(m.momPct)}
            ${deltaBarCell(m.yoy, maxAbsYoy)}
            ${pctArrowCell(m.yoyPct)}
            <td class="r num">${fmtVal(r.ytdLy)}</td>
            ${shareCell(m.shYtdLy, maxShYtdLy)}
            <td class="r num"><b>${fmtVal(r.ytdCur)}</b></td>
            ${shareCell(m.shYtdCur, maxShYtdCur)}
            ${deltaBarCell(m.ytdDiff, maxAbsYtd)}
            ${pctArrowCell(m.ytdPct)}
          </tr>`;
      })
      .join("");

    if (onRowClick) {
      tbody.querySelectorAll("[data-open-cid]").forEach((tr) => {
        tr.addEventListener("click", () => onRowClick(tr.dataset.openCid));
      });
    }
  }

  function renderTradeFlowTable() {
    const flows = filteredFlows();
    $("#flowTableCount").textContent = `共 ${flows.length} 条航线 · 点击行高亮地图`;
    $("#tradeFlowTableBody").innerHTML = flows
      .map(
        (f) => `
        <tr class="clickable ${sdState.selectedFlowId === f.flow_id ? "selected-row" : ""}" data-fid="${f.flow_id}">
          <td>${GROUP_BADGES[f.product_group] || f.product_label}</td>
          <td><b>${f.origin_zh}</b> → <b>${f.dest_zh}</b><div style="font-size:11px;color:#64748b;">${f.product_label}</div></td>
          <td class="r num"><b>${fmt(f.vol_kt, 1)}</b></td>
          <td class="r num">${f.share_pct ? f.share_pct + "%" : "--"}</td>
          <td style="font-size:11.5px;line-height:1.4;"><div><b>${f.trend_2026}</b></div><div style="color:#64748b;">${f.note}</div></td>
          <td style="font-size:11px;color:#64748b;white-space:nowrap;">${f.source}</td>
        </tr>`
      )
      .join("");
    $("#tradeFlowTableBody").querySelectorAll("tr").forEach((tr) => {
      tr.addEventListener("click", () => {
        sdState.selectedFlowId = sdState.selectedFlowId === tr.dataset.fid ? null : tr.dataset.fid;
        renderWorldMap();
        renderTradeFlowTable();
      });
    });
  }

  function renderArgusEuKplerTable() {
    const tbody = $("#argusEuKplerBody");
    if (!tbody) return;
    tbody.innerHTML = (sdState.data.argus_eu_kpler_flows || [])
      .map(
        (r) => `
        <tr>
          <td><span class="badge ${r.category.includes("需求") ? "badge-eu" : r.category.includes("逆流") ? "badge-us" : r.category.includes("废油") ? "badge-cn" : "badge-sea"}">${r.category}</span></td>
          <td><b>${r.corridor}</b></td>
          <td style="font-size:11.5px;white-space:nowrap;">${r.period}</td>
          <td class="r num pos"><b>${r.volume_text}</b></td>
          <td style="font-size:11.5px;color:#0f2942;">${r.yoy_or_rank}</td>
          <td style="font-size:11.5px;color:#475569;line-height:1.4;">${r.driver_note}</td>
          <td style="font-size:11px;color:#64748b;white-space:nowrap;">${r.argus_ref}</td>
        </tr>`
      )
      .join("");
  }

  function renderEuSafSection() {
    const all = (sdState.data && sdState.data.eu_saf_imports) || [];
    const chart = getSdChart("chartEuSafImports");
    const tbody = $("#euSafSummaryBody");
    const strip = $("#euSafKpiStrip");
    if (!all.length) return;

    const monthly = all.filter((r) => r.section === "cn_monthly");
    const origins = all.filter((r) => r.section === "origin");
    const dests = all.filter((r) => r.section === "dest");
    const benches = all.filter((r) => r.section === "benchmark");

    if (chart) {
      if (sdState.euSafView === "monthly") {
        $("#euSafChartTitle").textContent = "✈️ 中国 → 欧洲 SAF 月度出口实测 (2026-01~10 · HS 27101913)";
        $("#euSafChartSub").textContent = "Argus GTT + 翡翠AI海关实测 · 1–10月合计 832.6kt，其中 99.93% 发往欧洲（EU27 791.8kt + 英国 40.2kt）";
        chart.clear();
        chart.setOption(
          {
            animation: false,
            legend: { top: 0, textStyle: { fontSize: 11 } },
            grid: { left: 50, right: 54, top: 48, bottom: 32 },
            tooltip: {
              trigger: "axis",
              confine: true,
              backgroundColor: "rgba(15,23,42,0.95)",
              textStyle: { color: "#f8fafc", fontSize: 11.5 },
              formatter: (ps) => {
                const r = monthly[ps[0].dataIndex];
                if (!r) return "";
                const px = r.vol_kt > 0 && r.val_musd ? `$${Math.round((r.val_musd * 1000) / r.vol_kt)}/t` : "--";
                return `<div style="max-width:300px;white-space:normal;">
                  <b>✈️ 中国 SAF 出口 · ${r.period}</b><br/>
                  总出口：<b>${fmt(r.vol_kt, 1)} kt</b>（EU27 <b>${fmt(r.eu27_kt, 1)} kt</b> · 英国 <b>${fmt(r.uk_kt || 0, 1)} kt</b>）<br/>
                  出口额：<b>$${fmt(r.val_musd, 1)}M</b>（隐含均价 ${px}）<br/>
                  <span style="color:#93c5fd;font-size:11px;">${r.note}</span>
                </div>`;
              },
            },
            xAxis: { type: "category", data: monthly.map((r) => r.period), axisLabel: { color: "#334155", fontSize: 10.5 } },
            yAxis: [
              { type: "value", name: "kt", nameTextStyle: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
              { type: "value", name: "百万美元", nameTextStyle: { color: "#7c3aed", fontSize: 11 }, splitLine: { show: false } },
            ],
            series: [
              { name: "发往欧盟 EU27 (kt)", type: "bar", stack: "saf", barMaxWidth: 28, data: monthly.map((r) => r.eu27_kt || 0), itemStyle: { color: "#7c3aed" } },
              { name: "发往英国 UK (kt)", type: "bar", stack: "saf", barMaxWidth: 28, data: monthly.map((r) => r.uk_kt || 0), itemStyle: { color: "#2563eb", borderRadius: [3, 3, 0, 0] } },
              { name: "出口额 MUSD (右轴)", type: "line", yAxisIndex: 1, symbolSize: 6, data: monthly.map((r) => r.val_musd), itemStyle: { color: "#d97706" }, lineStyle: { width: 2.2 } },
            ],
          },
          true
        );
      } else {
        $("#euSafChartTitle").textContent = "✈️ 欧洲 SAF 进口来源结构 vs 欧陆总需求基准 (kt)";
        $("#euSafChartSub").textContent = "Argus Kpler / GTT / Consulting · 2026 前10月进口已超 2025 全年，中国单国配额 1.70Mt 超全欧需求";
        const cats = ["2025欧盟总进口\n(Kpler)", "2026前10月总进口\n(Kpler)", "中国→欧英\n(1-10月)", "新加坡→欧\n(1-10月)", "泰国→欧\n(5-10月)", "2026E欧总需求\n(Argus)", "2027E欧总需求\n(Argus)"];
        const vals = [900, 1100, 832.0, 270.0, 92.0, 1420, 1520];
        const cols = ["#94a3b8", "#163a5f", "#7c3aed", "#0d9488", "#d97706", "#dc2626", "#991b1b"];
        chart.clear();
        chart.setOption(
          {
            animation: false,
            grid: { left: 52, right: 20, top: 38, bottom: 48 },
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
            xAxis: { type: "category", data: cats, axisLabel: { interval: 0, color: "#334155", fontSize: 10, lineHeight: 13 } },
            yAxis: { type: "value", name: "千吨 (kt)", nameTextStyle: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
            series: [
              {
                type: "bar",
                barMaxWidth: 36,
                data: vals.map((v, i) => ({ value: v, itemStyle: { color: cols[i], borderRadius: [4, 4, 0, 0] } })),
                label: { show: true, position: "top", fontSize: 10.5, fontWeight: 700, color: "#0f2942", formatter: (p) => `${fmt(p.value, 0)}` },
              },
            ],
          },
          true
        );
      }
    }

    if (strip) {
      strip.innerHTML = [
        `<span class="ustf-feed-chip" style="background:#f5f3ff;border-color:#c4b5fd;">Kpler 欧盟SAF进口：2025 <b>900kt</b> → 2026前10月 <b>1,100kt</b></span>`,
        `<span class="ustf-feed-chip">中国占外部核心流 <b>69.7%</b> (832kt) · 新加坡 <b>22.6%</b> (270kt) · 泰国 <b>7.7%</b> (92kt)</span>`,
        `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">⚠️ 11-27 欧盟 C/2026/6262 反倾销立案（12-10 抽样嘉澳/易思莱/君恒）</span>`,
      ].join("");
    }

    if (tbody) {
      const tableRows = [...benches, ...origins, ...dests];
      tbody.innerHTML = tableRows
        .map((r) => {
          const badge =
            r.section === "benchmark"
              ? '<span class="badge badge-eu">总盘基准</span>'
              : r.section === "origin"
              ? '<span class="badge badge-cn">进口来源</span>'
              : '<span class="badge badge-sea">欧洲接卸</span>';
          const volDisp =
            r.section === "benchmark" && r.label.includes("总进口")
              ? `<b>1,100</b> <span style="color:#64748b;font-size:10.5px;">(25年900)</span>`
              : r.section === "benchmark"
              ? `<b>1,420</b> <span style="color:#64748b;font-size:10.5px;">(27E 1,520)</span>`
              : `<b>${fmt(r.vol_kt, 1)}</b>`;
          return `<tr>
            <td>${badge}</td>
            <td><b>${r.label}</b></td>
            <td style="font-size:11px;white-space:nowrap;">${r.period}</td>
            <td class="r num pos">${volDisp}</td>
            <td class="r num">${r.share_pct != null ? fmt(r.share_pct, 1) + "%" : "--"}</td>
            <td style="font-size:11.5px;color:#475569;line-height:1.38;">${r.note}</td>
            <td style="font-size:10.5px;color:#64748b;white-space:nowrap;">${r.source}</td>
          </tr>`;
        })
        .join("");
    }
  }

  async function loadSdTabMap() {
    updateMapFilterUi();
    renderWorldMap();
    if (!sdState.euTfData) {
      const r = await fetch(`/eu_tradeflow.json?t=${Date.now()}`);
      sdState.euTfData = await r.json();
    }
    renderEuTfKpis();
    renderEuCropYearCharts();
    renderEuVolPriceChart();
    renderEuAnnualSummaryTable();
    renderEuOriginsSection();
    renderEuSafSection();
    renderArgusEuKplerTable();
    renderTradeFlowTable();
  }

  // ==================== SD TAB 2: ANNUAL SUPPLY & DEMAND ====================
  function loadSdTabAnnual() {
    // 0. Argus 5-Region S&D Priority Summary Table
    renderDiesel2026Chart();
    renderBrazilAnnualChart();
    renderSc27ScenarioMatrix();
    const regBody = $("#argusRegionalSdBody");
    if (regBody) {
      regBody.innerHTML = (sdState.data.argus_regional_sd || [])
        .map(
          (r) => `
          <tr>
            <td style="white-space:nowrap;"><b>${r.region_zh}</b></td>
            <td style="font-size:11.5px;color:#1d4ed8;white-space:nowrap;"><b>${r.agency_source}</b><div style="color:#64748b;font-size:10.5px;">${r.argus_date}</div></td>
            <td style="font-size:12px;"><b>${r.indicator_zh}</b></td>
            <td style="font-size:11.5px;color:#475569;line-height:1.4;">${r.val_2025}</td>
            <td style="font-size:11.5px;color:#0f2942;line-height:1.4;"><b>${r.val_2026}</b></td>
            <td style="font-size:11.5px;color:#991b1b;line-height:1.4;">${r.val_2027_outlook}</td>
            <td style="font-size:11.5px;color:#334155;line-height:1.4;">${r.key_takeaway}</td>
          </tr>`
        )
        .join("");
    }

    // 0a. Argus US EIA Dec 2026 STEO Forecast (2026E vs 2027E, kb/d)
    const steo = sdState.data.argus_us_steo || [];
    const steoChart = getSdChart("chartArgusUsSteo");
    if (steoChart && steo.length) {
      steoChart.setOption(
        {
          tooltip: {
            trigger: "axis",
            confine: true,
            axisPointer: { type: "shadow" },
            backgroundColor: "rgba(15,23,42,0.94)",
            textStyle: { color: "#f8fafc", fontSize: 12 },
            formatter: (ps) => {
              const r = steo[ps[0].dataIndex];
              return `<div style="max-width:320px;white-space:normal;">
                <b>${r.fuel_zh} · ${r.metric_zh}</b><br/>
                2026E：<b>${r.y2026_kbd} kb/d</b> (${r.mom_rev_2026})<br/>
                2027E：<b>${r.y2027_kbd} kb/d</b> (${r.mom_rev_2027})<br/>
                <span style="color:#93c5fd;font-size:11px;">${r.note}</span>
              </div>`;
            },
          },
          legend: { type: "plain", top: 2, textStyle: { fontSize: 11.5 } },
          grid: { left: 50, right: 20, top: 52, bottom: 56 },
          xAxis: {
            type: "category",
            data: steo.map((r) => `${r.fuel_zh.split(" ")[0]}\n${r.metric_zh.split(" ")[0]}`),
            axisLabel: { fontSize: 10.5, color: "#334155" },
          },
          yAxis: { type: "value", name: "千桶/日 (kb/d)", nameTextStyle: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          series: [
            { name: "2026E (EIA 12月STEO)", type: "bar", data: steo.map((r) => r.y2026_kbd), itemStyle: { color: "#2563eb", borderRadius: [3, 3, 0, 0] }, label: { show: true, position: "top", fontSize: 10, color: "#1e3a8a" } },
            { name: "2027E (EIA 12月STEO)", type: "bar", data: steo.map((r) => r.y2027_kbd), itemStyle: { color: "#dc2626", borderRadius: [3, 3, 0, 0] }, label: { show: true, position: "top", fontSize: 10, color: "#991b1b" } },
          ],
        },
        true
      );
    }

    // 0b. Argus Indonesia ESDM B40 -> B50 Allocation & Realization (mn kl)
    const indo = sdState.data.argus_indo_b50 || [];
    const indoChart = getSdChart("chartArgusIndoB50");
    if (indoChart && indo.length) {
      indoChart.setOption(
        {
          tooltip: {
            trigger: "axis",
            confine: true,
            axisPointer: { type: "shadow" },
            backgroundColor: "rgba(15,23,42,0.94)",
            textStyle: { color: "#f8fafc", fontSize: 12 },
            formatter: (ps) => {
              const r = indo[ps[0].dataIndex];
              return `<div style="max-width:320px;white-space:normal;">
                <b>${r.stage} (${r.mandate})</b><br/>
                合计：<b>${fmt(r.total_mnkl, 2)} mn kl</b>（PSO 补贴 ${fmt(r.pso_mnkl, 2)} + Non-PSO ${fmt(r.non_pso_mnkl, 2)}）<br/>
                <span style="color:#93c5fd;font-size:11px;">${r.note}</span>
              </div>`;
            },
          },
          legend: { type: "plain", top: 2, textStyle: { fontSize: 11.5 } },
          grid: { left: 50, right: 20, top: 52, bottom: 44 },
          xAxis: { type: "category", data: indo.map((r) => `${r.stage}\n(${r.mandate})`), axisLabel: { fontSize: 10.5, color: "#334155" } },
          yAxis: { type: "value", name: "百万千升 (mn kl)", max: 23, nameTextStyle: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          series: [
            {
              name: "PSO 补贴配额 (BPDP)",
              type: "bar",
              stack: "indo",
              barMaxWidth: 44,
              data: indo.map((r) => r.pso_mnkl),
              itemStyle: { color: "#0d9488" },
            },
            {
              name: "Non-PSO 市场化配额",
              type: "bar",
              stack: "indo",
              barMaxWidth: 44,
              data: indo.map((r) => r.non_pso_mnkl),
              itemStyle: { color: "#d97706", borderRadius: [4, 4, 0, 0] },
              label: { show: true, position: "top", formatter: (p) => `${fmt(indo[p.dataIndex].total_mnkl, 1)}`, fontSize: 11, fontWeight: 700, color: "#0f2942" },
              markLine: {
                symbol: "none",
                data: [
                  { yAxis: 21.5, lineStyle: { color: "#64748b", type: "dashed", width: 1.5 }, label: { formatter: "名义装机产能 21.5 mn kl", position: "insideEndTop", color: "#475569", fontSize: 10.5 } },
                  { yAxis: 16.7, lineStyle: { color: "#dc2626", type: "dashed", width: 1.8 }, label: { formatter: "实际有效产出上限 16.7 mn kl", position: "insideStartTop", color: "#b91c1c", fontSize: 10.5 } },
                ],
              },
            },
          ],
        },
        true
      );
    }

    const countries = (sdState.data.countries || []).filter((c) => c.rank <= 12);
    // 1. Global Top 12 Bar
    getSdChart("chartGlobalTop12").setOption(
      {
        tooltip: { trigger: "axis", confine: true, axisPointer: { type: "shadow" }, backgroundColor: "rgba(15,23,42,0.94)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { type: "plain", top: 2, textStyle: { fontSize: 11.5 } },
        grid: { left: 48, right: 20, top: 52, bottom: 54 },
        xAxis: { type: "category", data: countries.map((c) => c.country_zh.replace(" (EU27)", "")), axisLabel: { rotate: 28, fontSize: 11, color: "#334155" } },
        yAxis: { type: "value", name: "百万吨 (Mt)", nameTextStyle: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [
          { name: "生柴消费量 (含HVO)", type: "bar", data: countries.map((c) => c.cons_mt), itemStyle: { color: "#163a5f", borderRadius: [3, 3, 0, 0] } },
          { name: "植物油/废油原料耗量", type: "bar", data: countries.map((c) => c.feed_mt), itemStyle: { color: "#0d9488", borderRadius: [3, 3, 0, 0] } },
        ],
      },
      true
    );

    // 2. USDA PSD 4-Year Industrial Biofuel Consumption
    const usda = sdState.data.usda_vegoil || [];
    const years = [2023, 2024, 2025, 2026];
    const pairs = [
      { cc: "ID", lbl: "印尼棕榈油", col: "#0d9488" },
      { cc: "US", lbl: "美国豆油", col: "#dc2626" },
      { cc: "EU", lbl: "欧盟菜籽油", col: "#1d4ed8" },
      { cc: "BR", lbl: "巴西豆油", col: "#15803d" },
      { cc: "MY", lbl: "马来棕榈油", col: "#14b8a6" },
      { cc: "AR", lbl: "阿根廷豆油", col: "#d97706" },
    ];
    getSdChart("chartUsdaIndustrial").setOption(
      {
        tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.94)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { type: "plain", top: 2, left: 6, right: 6, textStyle: { fontSize: 11.5 } },
        grid: { left: 56, right: 20, top: 68, bottom: 32 },
        xAxis: { type: "category", data: years.map((y) => `${y}/${String(y + 1).slice(2)}`), axisLabel: { color: "#334155", fontSize: 11.5 } },
        yAxis: { type: "value", name: "千吨 (kt)", nameTextStyle: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: pairs.map((p) => ({
          name: p.lbl,
          type: "line",
          smooth: false,
          symbolSize: 7,
          itemStyle: { color: p.col },
          lineStyle: { width: 2.4 },
          data: years.map((y) => {
            const row = usda.find((r) => r.country_code === p.cc && r.market_year === y);
            return row ? row.industrial_biofuel : null;
          }),
        })),
      },
      true
    );

    // 3. EU RED III Feedstock Demand Stacked Bar (2021-2030E)
    const red3 = sdState.data.eu_red3 || [];
    const rCats = ["2021", "2022", "2023", "2024", "2025", "2026E", "2030E中枢"];
    const rKeys = ["y2021", "y2022", "y2023", "y2024", "y2025", "y2026e", "y2030e_mid"];
    const rCols = ["#1d4ed8", "#d97706", "#dc2626", "#f59e0b", "#7c3aed", "#0d9488", "#64748b", "#15803d"];
    getSdChart("chartEuRed3").setOption(
      {
        tooltip: { trigger: "axis", confine: true, axisPointer: { type: "shadow" }, backgroundColor: "rgba(15,23,42,0.94)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { type: "plain", top: 2, left: 6, right: 6, textStyle: { fontSize: 11 } },
        grid: { left: 52, right: 20, top: 88, bottom: 32 },
        xAxis: { type: "category", data: rCats, axisLabel: { color: "#334155", fontSize: 11.5 } },
        yAxis: { type: "value", name: "万吨", nameTextStyle: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: red3.map((row, idx) => ({
          name: row.feedstock_zh,
          type: "bar",
          stack: "eu_feed",
          itemStyle: { color: rCols[idx % rCols.length] },
          data: rKeys.map((k) => row[k]),
        })),
      },
      true
    );

    // 4. Eurostat 6-Year Annual EU Imports
    const es = sdState.data.eurostat_annual || [];
    getSdChart("chartEurostatAnnual").setOption(
      {
        tooltip: { trigger: "axis", confine: true, axisPointer: { type: "shadow" }, backgroundColor: "rgba(15,23,42,0.94)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { type: "plain", top: 2, textStyle: { fontSize: 11.5 } },
        grid: { left: 56, right: 20, top: 56, bottom: 32 },
        xAxis: { type: "category", data: es.map((r) => r.period), axisLabel: { color: "#334155", fontSize: 11.5 } },
        yAxis: { type: "value", name: "千吨 (kt)", nameTextStyle: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [
          { name: "FAME 生物柴油", type: "bar", data: es.map((r) => r.fame_kt), itemStyle: { color: "#2563eb" } },
          { name: "UCO 废食用油", type: "bar", data: es.map((r) => r.uco_kt), itemStyle: { color: "#d97706" } },
          { name: "HVO (2025独立成码)", type: "bar", data: es.map((r) => r.hvo_kt), itemStyle: { color: "#dc2626" } },
          { name: "动物油脂", type: "bar", data: es.map((r) => r.animal_kt), itemStyle: { color: "#0d9488" } },
        ],
      },
      true
    );

    // Tables
    $("#top12TableBody").innerHTML = (sdState.data.countries || [])
      .map(
        (c) => `
        <tr>
          <td class="c num"><b>${c.rank}</b></td>
          <td><b>${c.country_zh}</b></td>
          <td>${c.mandate_2026}</td>
          <td class="r num pos"><b>${fmt(c.cons_mt, 2)}</b></td>
          <td class="r num">${fmt(c.feed_mt, 2)}</td>
          <td style="font-size:12px;">${c.main_feedstock}</td>
          <td style="font-size:11.5px;color:#475569;">${c.net_trade_role}</td>
        </tr>`
      )
      .join("");

    const latestUsda = usda.filter((r) => r.market_year === 2026);
    $("#usdaBalanceTableBody").innerHTML = latestUsda
      .map((r) => {
        const share = r.production > 0 ? ((r.industrial_biofuel * 100) / r.production).toFixed(1) : "--";
        return `
        <tr>
          <td><b>${r.country_zh}</b></td>
          <td>${r.oil_zh}</td>
          <td class="r num">${fmt(r.production, 0)}</td>
          <td class="r num">${fmt(r.imports, 0)}</td>
          <td class="r num">${fmt(r.exports, 0)}</td>
          <td class="r num">${fmt(r.dom_total, 0)}</td>
          <td class="r num pos"><b>${fmt(r.industrial_biofuel, 0)}</b></td>
          <td class="r num"><b>${share}%</b></td>
          <td class="r num">${fmt(r.food_use, 0)}</td>
          <td class="r num">${fmt(r.ending_stocks, 0)}</td>
        </tr>`;
      })
      .join("");
  }

  // ==================== SD TAB 4: MAJOR COUNTRIES MONTHLY BIODIESEL DEMAND ====================
  function pearsonR(xs, ys) {
    const pairs = [];
    for (let i = 0; i < xs.length; i++) {
      if (xs[i] !== null && xs[i] !== undefined && ys[i] !== null && ys[i] !== undefined && !isNaN(xs[i]) && !isNaN(ys[i])) {
        pairs.push([Number(xs[i]), Number(ys[i])]);
      }
    }
    const n = pairs.length;
    if (n < 3) return { r: null, n };
    const mx = pairs.reduce((s, p) => s + p[0], 0) / n;
    const my = pairs.reduce((s, p) => s + p[1], 0) / n;
    let num = 0, dx = 0, dy = 0;
    pairs.forEach(([x, y]) => {
      num += (x - mx) * (y - my);
      dx += (x - mx) ** 2;
      dy += (y - my) ** 2;
    });
    const den = Math.sqrt(dx * dy);
    return { r: den > 0 ? num / den : 0, n };
  }

  const CALDAY_MONTH_STARTS = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
  const CALDAY_MONTH_LABELS = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];
  const SEASON_YEAR_COLORS = {
    "2025": "#64748b",
    "2024": "#0d9488",
    "2023": "#2563eb",
    "2022": "#7c3aed",
    "2021": "#0284c7",
    "2020": "#ea580c",
    "2019": "#65a30d",
  };

  function caldayToMd(x) {
    const d = new Date(Date.UTC(2025, 0, 1 + Number(x)));
    const m = String(d.getUTCMonth() + 1).padStart(2, "0");
    const day = String(d.getUTCDate()).padStart(2, "0");
    return `${m}-${day}`;
  }

  function renderEuUsSpreadSeasonalChart() {
    const ta = sdState.data && sdState.data.eu_us_transatlantic;
    const sea = ta && ta.seasonal;
    const chart = getSdChart("chartEuUsSpreadSeasonal");
    const strip = $("#euUsSeasonStrip");
    if (!chart || !sea || !sea.years) return;

    const band = sea.band || [];
    const years = sea.years || {};
    const stats = sea.stats || {};
    const bandByX = {};
    band.forEach((b) => { bandByX[b[0]] = b; });

    const series = [];

    // 1. 5-year range shaded polygon (handles negative-to-positive span cleanly)
    if (sdState.euUsSeasonShowBand && band.length) {
      series.push({
        name: "近5年区间 (2021–2025)",
        type: "custom",
        silent: true,
        z: 1,
        itemStyle: { color: "rgba(148,163,184,0.22)" },
        renderItem: function (params, api) {
          if (params.dataIndex !== 0) return null;
          const up = [];
          const dn = [];
          for (let i = 0; i < band.length; i++) {
            const b = band[i];
            up.push(api.coord([b[0], b[2]]));
            dn.push(api.coord([b[0], b[1]]));
          }
          dn.reverse();
          return {
            type: "polygon",
            shape: { points: up.concat(dn) },
            style: { fill: "rgba(148,163,184,0.22)", stroke: "rgba(148,163,184,0.38)", lineWidth: 0.8 },
          };
        },
        data: [0],
      });

      // 5-year mean dashed line
      series.push({
        name: "近5年均值",
        type: "line",
        z: 2,
        symbol: "none",
        smooth: 0.15,
        lineStyle: { color: "#d97706", width: 1.7, type: "dashed" },
        itemStyle: { color: "#d97706" },
        data: band.map((b) => [b[0], b[3]]),
      });
    }

    // 2. Selected historical comparison years
    const selectedYrs = (sdState.euUsSeasonYears || []).slice().sort();
    selectedYrs.forEach((yr) => {
      const pts = years[yr];
      if (!pts || !pts.length) return;
      const col = SEASON_YEAR_COLORS[yr] || "#475569";
      series.push({
        name: `${yr}年`,
        type: "line",
        z: 3,
        symbol: "none",
        smooth: 0.12,
        lineStyle: { color: col, width: 1.65, opacity: 0.88 },
        itemStyle: { color: col },
        data: pts,
      });
    });

    // 3. 2026 Current Year (bold crimson with peak & latest callout)
    const cur26 = years["2026"] || [];
    const lastPt = stats.latest;
    const peakPt = stats.peak_2026;
    const markPts = [];
    if (peakPt) {
      markPts.push({
        coord: [peakPt.x, peakPt.value],
        value: `+$${fmt(peakPt.value, 0)}`,
        symbol: "circle",
        symbolSize: 8,
        itemStyle: { color: "#dc2626", borderColor: "#ffffff", borderWidth: 2 },
        label: {
          show: true,
          position: "top",
          distance: 6,
          formatter: () => `${peakPt.date.slice(5)} 高点 +$${fmt(peakPt.value, 0)}`,
          backgroundColor: "#fef2f2",
          borderColor: "#fca5a5",
          borderWidth: 1,
          borderRadius: 4,
          padding: [2, 6],
          color: "#991b1b",
          fontSize: 10.5,
          fontWeight: 700,
        },
      });
    }
    if (lastPt) {
      markPts.push({
        coord: [lastPt.x, lastPt.value],
        value: fmt(lastPt.value, 2),
        symbol: "circle",
        symbolSize: 8,
        itemStyle: { color: "#dc2626", borderColor: "#ffffff", borderWidth: 2 },
        label: {
          show: true,
          position: "bottom",
          distance: 10,
          formatter: () => `${lastPt.date.slice(5)} ${lastPt.value >= 0 ? "+" : ""}$${fmt(lastPt.value, 1)}`,
          backgroundColor: "#dc2626",
          borderRadius: 4,
          padding: [3, 7],
          color: "#ffffff",
          fontSize: 10.5,
          fontWeight: 700,
        },
      });
    }

    series.push({
      name: "2026 (当年)",
      type: "line",
      z: 6,
      symbol: "none",
      smooth: 0.1,
      lineStyle: { color: "#dc2626", width: 2.8 },
      itemStyle: { color: "#dc2626" },
      data: cur26,
      markPoint: { data: markPts },
      markLine: {
        symbol: "none",
        silent: true,
        data: [
          { yAxis: 0, lineStyle: { color: "#64748b", type: "solid", width: 1.1 }, label: { show: false } },
          { yAxis: 400, lineStyle: { color: "#059669", type: "dashed", width: 1.3 }, label: { formatter: "套利开启参考 +$400/t", position: "insideStartTop", color: "#047857", fontSize: 10 } },
        ],
      },
    });

    if (lastPt) {
      $("#euUsSeasonSub").textContent = `美元/吨 · 数据更新至 ${lastPt.date}（最新 ${lastPt.value >= 0 ? "+" : ""}$${fmt(lastPt.value, 2)}/t）· 点击年份自由叠加`;
    }

    chart.clear();
    chart.setOption(
      {
        animation: false,
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "line", lineStyle: { color: "#94a3b8", type: "dashed" } },
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (ps) => {
            if (!ps || !ps.length) return "";
            const xVal = Math.round(ps[0].axisValue);
            const md = caldayToMd(xVal);
            const lines = [`<b>📅 ${md} · 美国 SME − 欧洲 RME 价差 ($/t)</b>`];
            ps.forEach((p) => {
              if (p.seriesType === "custom") return;
              const v = Array.isArray(p.value) ? p.value[1] : p.value;
              if (v === null || v === undefined || isNaN(v)) return;
              lines.push(`${p.marker}${p.seriesName}：<b style="color:${p.seriesName.startsWith("2026") ? "#fca5a5" : "#e2e8f0"};">${v >= 0 ? "+" : ""}$${fmt(v, 2)}/t</b>`);
            });
            const b = bandByX[xVal];
            if (b) {
              lines.push(`<span style="color:#94a3b8;font-size:11px;">近5年区间 (2021–2025)：$${fmt(b[1], 0)} ~ $${fmt(b[2], 0)}/t</span>`);
            }
            return lines.join("<br/>");
          },
        },
        legend: { type: "scroll", top: 4, left: 6, right: 6, textStyle: { fontSize: 11 } },
        grid: { left: 58, right: 24, top: 58, bottom: 30 },
        xAxis: {
          type: "value",
          min: 0,
          max: 364,
          interval: 30,
          axisLine: { lineStyle: { color: "#cbd5e1" } },
          splitLine: { show: false },
          axisLabel: {
            color: "#475569",
            fontSize: 10.5,
            formatter: (val) => {
              const idx = CALDAY_MONTH_STARTS.findIndex((m) => Math.abs(m - val) <= 14);
              return idx >= 0 && Math.abs(CALDAY_MONTH_STARTS[idx] - val) <= 10 ? CALDAY_MONTH_LABELS[idx] : "";
            },
          },
        },
        yAxis: {
          type: "value",
          name: "美元/吨",
          nameGap: 12,
          nameTextStyle: { color: "#475569", fontSize: 11, align: "left" },
          splitLine: { lineStyle: { color: "#f1f5f9" } },
          axisLabel: { color: "#475569", fontSize: 10.5 },
        },
        series,
      },
      true
    );

    if (strip && lastPt) {
      strip.innerHTML = [
        `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">最新 (${lastPt.date})：<b>${lastPt.value >= 0 ? "+" : ""}$${fmt(lastPt.value, 2)}/t</b>（5年 ${fmt(stats.pctl_5y, 1)}% 分位）</span>`,
        peakPt ? `<span class="ustf-feed-chip" style="background:#ecfdf5;border-color:#a7f3d0;">2026 峰值：<b>+$${fmt(peakPt.value, 1)}/t</b>（${peakPt.date.slice(5)}）· 全年均值 <b>+$${fmt(stats.avg_2026, 0)}/t</b></span>` : "",
        stats.hist_max && stats.hist_min ? `<span class="ustf-feed-chip">2016–2026 极值：低 <b>$${fmt(stats.hist_min.value, 0)}</b> (${stats.hist_min.date.slice(0, 7)}) ~ 高 <b>+$${fmt(stats.hist_max.value, 0)}</b> (${stats.hist_max.date.slice(0, 7)})</span>` : "",
      ].join("");
    }
  }

  function renderEuUsArbCorrChart() {
    const chart = getSdChart("chartEuUsArbCorr");
    const strip = $("#euUsCorrStrip");
    if (!chart) return;

    const histCtrl = $("#euUsHistControls");
    const taxudCtrl = $("#euUsTaxudControls");
    const isHist = sdState.euUsCorrView !== "taxud2026";
    if (histCtrl) histCtrl.style.display = isHist ? "flex" : "none";
    if (taxudCtrl) taxudCtrl.style.display = isHist ? "none" : "flex";

    // MODE A: 2019–2026 Historical Panorama (US SME - EU RME Spread vs US Biodiesel Imports from Europe)
    if (isHist) {
      const ta = sdState.data && sdState.data.eu_us_transatlantic;
      const rows = (ta && ta.monthly) || [];
      if (!rows.length) return;

      const isKbbl = sdState.euUsHistUnit === "kbbl";
      const isCensus = sdState.euUsHistSrc === "census";
      const unitLabel = isKbbl ? "千桶" : "万吨";
      const srcLabel = isCensus ? "美海关 Census HS 3826 (2019-01~2026-10)" : "EIA 美国自欧洲生柴进口 (2019-01~2026-09)";

      const xLabels = rows.map((r) => r.ym);
      const spVals = rows.map((r) => r.spread);
      const impVals = rows.map((r) => {
        if (isCensus) return isKbbl ? r.census_kbbl : r.census_wt;
        return isKbbl ? r.imp_kbbl : r.imp_wt;
      });

      const lagCorr = (lag) => {
        const xs = [];
        const ys = [];
        for (let i = lag; i < rows.length; i++) {
          if (spVals[i - lag] !== null && spVals[i - lag] !== undefined && impVals[i] !== null && impVals[i] !== undefined) {
            xs.push(spVals[i - lag]);
            ys.push(impVals[i]);
          }
        }
        return pearsonR(xs, ys);
      };
      const c0 = lagCorr(0);
      const c1 = lagCorr(1);
      const c2 = lagCorr(2);
      const c3 = lagCorr(3);

      let maxImp = -1;
      let maxYm = "";
      rows.forEach((r, i) => {
        if (impVals[i] != null && impVals[i] > maxImp) {
          maxImp = impVals[i];
          maxYm = r.ym;
        }
      });

      $("#euUsCorrSub").textContent = `${srcLabel} · 价差领先船期相关性：领先3月 r = +${c3.r != null ? c3.r.toFixed(3) : "--"}（领先2月 +${c2.r != null ? c2.r.toFixed(3) : "--"} / 同月 +${c0.r != null ? c0.r.toFixed(3) : "--"}）`;

      chart.clear();
      chart.setOption(
        {
          animation: false,
          tooltip: {
            trigger: "axis",
            axisPointer: { type: "cross", lineStyle: { color: "#94a3b8", type: "dashed" } },
            confine: true,
            backgroundColor: "rgba(15,23,42,0.95)",
            textStyle: { color: "#f8fafc", fontSize: 12 },
            formatter: (ps) => {
              if (!ps || !ps.length) return "";
              const idx = ps[0].dataIndex;
              const r = rows[idx];
              const spPrev2 = idx >= 2 ? rows[idx - 2].spread : null;
              const vKbbl = isCensus ? r.census_kbbl : r.imp_kbbl;
              const vWt = isCensus ? r.census_wt : r.imp_wt;
              return `<div style="max-width:340px;white-space:normal;">
                <b>🇪🇺→🇺🇸 ${r.ym} 跨大西洋价差 vs 美自欧进口</b><br/>
                美国 SME − 欧洲 RME 价差：<b style="color:#93c5fd;">${r.spread != null ? (r.spread >= 0 ? "+" : "") + "$" + fmt(r.spread, 2) + "/t" : "--"}</b><br/>
                ${isCensus ? "美海关自欧进口 (HS 3826)" : "EIA 自欧生柴进口"}：<b style="color:#5eead4;">${vWt != null ? fmt(vWt, 2) + " 万吨" : "--"}</b>${vKbbl != null ? `（${fmt(vKbbl, 0)} 千桶）` : ""}<br/>
                ${spPrev2 != null ? `<span style="color:#cbd5e1;font-size:11px;">提前2月船期价差 (${rows[idx - 2].ym})：${spPrev2 >= 0 ? "+" : ""}$${fmt(spPrev2, 1)}/t</span>` : ""}
              </div>`;
            },
          },
          legend: { type: "plain", top: 2, textStyle: { fontSize: 11 } },
          grid: { left: 54, right: 54, top: 44, bottom: 54 },
          dataZoom: [
            { type: "inside", start: 0, end: 100 },
            {
              type: "slider",
              height: 18,
              bottom: 6,
              borderColor: "#e2e8f0",
              fillerColor: "rgba(37,99,235,0.12)",
              handleStyle: { color: "#2563eb" },
              textStyle: { fontSize: 10, color: "#64748b" },
            },
          ],
          xAxis: {
            type: "category",
            data: xLabels,
            axisLabel: { color: "#475569", fontSize: 10, interval: 7 },
          },
          yAxis: [
            {
              type: "value",
              name: "美元/吨",
              nameTextStyle: { color: "#2563eb", fontSize: 11 },
              splitLine: { lineStyle: { color: "#f1f5f9" } },
              axisLabel: { color: "#475569", fontSize: 10.5 },
            },
            {
              type: "value",
              name: unitLabel,
              min: 0,
              nameTextStyle: { color: "#0d9488", fontSize: 11 },
              splitLine: { show: false },
              axisLabel: { color: "#0f766e", fontSize: 10.5 },
            },
          ],
          series: [
            {
              name: `美国自欧洲生柴进口 (${unitLabel})`,
              type: "bar",
              yAxisIndex: 1,
              barMaxWidth: 11,
              z: 2,
              itemStyle: {
                borderRadius: [2, 2, 0, 0],
                color: new window.echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: "#0d9488" },
                  { offset: 1, color: "#5eead4" },
                ]),
              },
              data: impVals,
            },
            {
              name: "美国SME − 欧洲RME 价差 ($/t)",
              type: "line",
              yAxisIndex: 0,
              z: 5,
              symbol: "none",
              smooth: 0.25,
              lineStyle: { color: "#2563eb", width: 2.3 },
              itemStyle: { color: "#2563eb" },
              areaStyle: {
                color: new window.echarts.graphic.LinearGradient(0, 0, 0, 1, [
                  { offset: 0, color: "rgba(37,99,235,0.16)" },
                  { offset: 1, color: "rgba(37,99,235,0.01)" },
                ]),
              },
              data: spVals,
              markLine: {
                symbol: "none",
                silent: true,
                data: [
                  { yAxis: 0, lineStyle: { color: "#94a3b8", type: "solid", width: 1 }, label: { show: false } },
                  { yAxis: 400, lineStyle: { color: "#d97706", type: "dashed", width: 1.3 }, label: { formatter: "+$400/t 窗口线", position: "insideEndTop", color: "#b45309", fontSize: 10 } },
                ],
              },
            },
          ],
        },
        true
      );

      if (strip) {
        const lastSp = rows[rows.length - 1];
        strip.innerHTML = [
          `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">2019–2026 船期传导：<b>领先3月 r = +${c3.r != null ? c3.r.toFixed(3) : "--"}</b>（领先2月 +${c2.r != null ? c2.r.toFixed(3) : "--"} · 领先1月 +${c1.r != null ? c1.r.toFixed(3) : "--"}）</span>`,
          `<span class="ustf-feed-chip" style="background:#f0fdfa;border-color:#99f6e4;">历史峰值 (${maxYm})：<b>${fmt(maxImp, isKbbl ? 0 : 2)} ${unitLabel}</b> · 2022–2024 价差持续 &gt;$400/t 触发巨量跨洋套利</span>`,
          lastSp ? `<span class="ustf-feed-chip" style="background:${lastSp.spread < 0 ? "#fef2f2;border-color:#fecaca" : (lastSp.spread >= 400 ? "#ecfdf5;border-color:#a7f3d0" : "#fffbeb;border-color:#fde68a")};">2026-10 美海关放量至 <b>8.26 万吨</b>，最新 (${lastSp.ym}) 价差${lastSp.spread < 0 ? `已转负至 <b>$${fmt(lastSp.spread, 1)}/t</b>（套利窗口关闭）` : (lastSp.spread >= 400 ? `走阔至 <b>+$${fmt(lastSp.spread, 1)}/t</b>（跨洋套利开启）` : `回正至 <b>+$${fmt(lastSp.spread, 1)}/t</b>（仍低于 $400 放量门槛）`)}</span>` : "",
        ].join("");
      }
      return;
    }

    // MODE B: 2026 Granular EU Taxud Exports vs Multi-Benchmark Spreads
    const raw = (sdState.data && sdState.data.eu_us_export_spread) || [];
    if (!raw.length) return;

    const full = raw.filter((r) => !r.is_partial);
    const benchMap = {
      ucome: { key: "sp_nyh_ucome", label: "NYH B100 − 欧洲 UCOME ($/t)", color: "#0d9488" },
      fame0: { key: "sp_nyh_fame0", label: "NYH B100 − 欧洲 FAME0 ($/t)", color: "#2563eb" },
      sme: { key: "sp_nyh_sme", label: "NYH B100 − 欧洲 SME ($/t)", color: "#d97706" },
    };
    const bm = benchMap[sdState.euUsSpreadBench] || benchMap.ucome;
    const isLead1 = sdState.euUsLag === "lead1";

    const xLabels = full.map((r) => r.ym);
    const expVals = full.map((r) => r.eu_to_us_wt);
    const spVals = full.map((r, idx) => (isLead1 ? (idx > 0 ? full[idx - 1][bm.key] : null) : r[bm.key]));

    const corrCurr = pearsonR(spVals, expVals);
    const corrSame = pearsonR(full.map((r) => r[bm.key]), expVals);
    const corrLead = pearsonR(full.map((r, i) => (i > 0 ? full[i - 1][bm.key] : null)), expVals);

    const rTxt = corrCurr.r !== null ? `${corrCurr.r >= 0 ? "+" : ""}${corrCurr.r.toFixed(3)}` : "--";
    $("#euUsCorrSub").textContent = `2026完整月 (1–11月，n=${corrCurr.n}) · ${bm.label} (${isLead1 ? "领先1月匹配船期" : "同月"}) vs 欧盟对美出口相关系数 r = ${rTxt}`;

    chart.clear();
    chart.setOption(
      {
        animation: false,
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (ps) => {
            const idx = ps[0].dataIndex;
            const r = full[idx];
            const prev = idx > 0 ? full[idx - 1] : null;
            const spVal = isLead1 ? (prev ? prev[bm.key] : null) : r[bm.key];
            const spPeriod = isLead1 ? (prev ? prev.ym : "--") : r.ym;
            return `<div style="max-width:320px;white-space:normal;">
              <b>🇪🇺→🇺🇸 ${r.ym} 跨大西洋套利实证</b><br/>
              欧盟对美生柴出口 (Taxud)：<b style="color:#fca5a5;">${fmt(r.eu_to_us_wt, 2)} 万吨</b><br/>
              ${bm.label}（${spPeriod}）：<b style="color:#93c5fd;">${spVal != null ? "$" + fmt(spVal, 1) + "/t" : "--"}</b><br/>
              <span style="color:#cbd5e1;font-size:11px;">当月 NYH B100 $${fmt(r.nyh_b100_usdt, 0)}/t vs 欧 FAME0 $${fmt(r.eu_fame0_usdt, 0)}/t / UCOME $${fmt(r.eu_ucome_usdt, 0)}/t</span>
            </div>`;
          },
        },
        legend: { type: "plain", top: 2, textStyle: { fontSize: 11 } },
        grid: { left: 50, right: 56, top: 48, bottom: 32 },
        xAxis: { type: "category", data: xLabels, axisLabel: { color: "#334155", fontSize: 10.5 } },
        yAxis: [
          { type: "value", name: "对美出口 (万吨)", nameTextStyle: { color: "#dc2626", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          { type: "value", name: "美欧价差 ($/t)", nameTextStyle: { color: bm.color, fontSize: 11 }, splitLine: { show: false } },
        ],
        series: [
          {
            name: "欧盟出口至美国 (万吨/月)",
            type: "bar",
            barMaxWidth: 26,
            data: expVals,
            itemStyle: { color: "#dc2626", borderRadius: [3, 3, 0, 0] },
            label: { show: true, position: "top", fontSize: 10, color: "#991b1b", formatter: (p) => (p.value > 0 ? fmt(p.value, 2) : "") },
          },
          {
            name: `${bm.label}${isLead1 ? " (领先1月)" : ""}`,
            type: "line",
            yAxisIndex: 1,
            symbolSize: 7,
            data: spVals,
            itemStyle: { color: bm.color },
            lineStyle: { width: 2.6 },
            markLine: {
              symbol: "none",
              data: [{ yAxis: 500, lineStyle: { color: "#d97706", type: "dashed", width: 1.5 }, label: { formatter: "套利开启阈值 ~$500/t", position: "insideEndTop", color: "#b45309", fontSize: 10 } }],
            },
          },
        ],
      },
      true
    );

    if (strip) {
      const partDec = raw.find((r) => r.is_partial);
      strip.innerHTML = [
        `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">领先1月相关系数 <b>r = ${corrLead.r != null ? (corrLead.r >= 0 ? "+" : "") + corrLead.r.toFixed(3) : "--"}</b> (同月 r = ${corrSame.r != null ? (corrSame.r >= 0 ? "+" : "") + corrSame.r.toFixed(3) : "--"})</span>`,
        `<span class="ustf-feed-chip">传导实证：1–2月价差 &lt;$200/t 零出口 → 3月破 $522/t → 4月开窗并放量至 11月 <b>7.36 万吨</b></span>`,
        partDec ? `<span class="ustf-feed-chip">12月首周 (W49) 已报关 <b>${fmt(partDec.eu_to_us_wt, 2)} 万吨</b></span>` : "",
      ].join("");
    }
  }

  async function ensureSdDataOnly() {
    if (!sdState.data) {
      const r = await fetch("/api/sd_overview", { cache: "no-cache" });
      if (!r.ok) throw new Error("sd_overview HTTP " + r.status);
      sdState.data = await r.json();
    }
  }

  window.renderEuTransatlanticSection = async function () {
    try {
      await ensureSdDataOnly();
      renderEuUsSpreadSeasonalChart();
      renderEuUsArbCorrChart();
      setTimeout(() => {
        ["chartEuUsSpreadSeasonal", "chartEuUsArbCorr"].forEach((id) => {
          if (sdState.charts[id]) {
            try { sdState.charts[id].resize(); } catch (err) {}
          }
        });
      }, 60);
    } catch (e) {
      console.error("renderEuTransatlanticSection failed:", e);
    }
  };

  function renderGlobalMonthlyPulse() {
    const tb = $("#globalMonthlyPulseBody");
    if (!tb || !sdState.data) return;
    const um = sdState.data.us_monthly || {};
    const bdrdWt = um.consumption && um.consumption.bdrd && um.consumption.bdrd.wt;
    const bdrd26 = (bdrdWt && bdrdWt.years && bdrdWt.years["2026"]) || [];
    const bdrd25 = (bdrdWt && bdrdWt.years && bdrdWt.years["2025"]) || [];
    const usLast = bdrd26.slice(-1)[0];
    const usYtd26 = bdrd26.reduce((s, p) => s + p[1], 0);
    const usYtd25 = bdrd26.reduce((s, p) => { const f = bdrd25.find((x) => x[0] === p[0]); return s + (f ? f[1] : 0); }, 0);
    const usYoy = usYtd25 ? (((usYtd26 - usYtd25) / usYtd25) * 100).toFixed(1) : "--";
    const usBl = ((um.consumption && um.consumption.bdrd && um.consumption.bdrd.blend && um.consumption.bdrd.blend.years && um.consumption.bdrd.blend.years["2026"]) || []).slice(-1)[0];

    const br = sdState.data.br_id_monthly && sdState.data.br_id_monthly.brazil;
    const brCons = br && br.metrics && br.metrics.consumption;
    const brLast = ((brCons && brCons.monthly && brCons.monthly.years && brCons.monthly.years["2026"]) || []).slice(-1)[0];
    const brYtd26 = ((brCons && brCons.ytd && brCons.ytd.years && brCons.ytd.years["2026"]) || []).slice(-1)[0];
    const brYtd25 = brYtd26 ? ((brCons.ytd.years["2025"] || []).find((p) => p[0] === brYtd26[0])) : null;
    const brYoy = brYtd26 && brYtd25 && brYtd25[1] ? (((brYtd26[1] - brYtd25[1]) / brYtd25[1]) * 100).toFixed(1) : "--";

    const idRows = (sdState.data.monthly_demand_country || []).filter((r) => r.country_key === "id_gapki");
    const idLast = idRows.slice(-1)[0];
    const idYtd26 = idRows.reduce((s, r) => s + (r.val_primary || 0), 0);
    const gm = sdState.data.global_monthly_additions || {};
    const id25 = (gm.indonesia_gapki_2025 && gm.indonesia_gapki_2025.months) || [];
    const idYtd25 = idRows.reduce((s, r, i) => s + ((id25[i] && id25[i].val_wt) || 0), 0);
    const idYoy = idYtd25 ? (((idYtd26 - idYtd25) / idYtd25) * 100).toFixed(1) : "--";

    const arRows = (gm.argentina_monthly_2026 && gm.argentina_monthly_2026.rows) || [];
    const arProd = arRows.reduce((s, r) => s + (r.prod_kt || 0), 0);
    const arDom = arRows.reduce((s, r) => s + (r.dom_kt || 0), 0);
    const arExp = arRows.reduce((s, r) => s + (r.exp_kt || 0), 0);

    const sgRows = (sdState.data.monthly_demand_country || []).filter((r) => r.country_key === "sg_mpa");
    const sgLast = sgRows.slice(-1)[0];
    const sgTot = sgRows.reduce((s, r) => s + (r.val_primary || 0), 0);

    const euOilmC = (sdState.data.eurostat_oilm && sdState.data.eurostat_oilm.countries) || {};
    const eu27 = euOilmC.eu27;
    const euDe = euOilmC.de;
    const euNl = euOilmC.nl;
    const euSe = euOilmC.se;
    const euPl = euOilmC.pl;

    const pulseRows = [
      {
        reg: "🇺🇸 美国",
        metric: "EIA BD+RD 国内消费",
        ym: usLast ? `2026-${String(usLast[0]).padStart(2, "0")}` : "2026-09",
        cur: usLast ? `${fmt(usLast[1], 1)} 万吨` : "--",
        ytd: `1–${usLast ? usLast[0] : 9}月 ${fmt(usYtd26, 0)} 万吨（同比 +${usYoy}%）`,
        sig: `添加率升至 ${usBl ? fmt(usBl[1], 2) + "%" : "8.89%"}；2026 RVO 90.7 亿 RINs 强拉动`,
        pos: true,
      },
      {
        reg: "🇮🇩 印尼",
        metric: "GAPKI 生柴棕榈油消费",
        ym: idLast ? idLast.ym : "2026-09",
        cur: idLast ? `${fmt(idLast.val_primary, 1)} 万吨` : "--",
        ytd: `1–9月 ${fmt(idYtd26, 1)} 万吨（同比 +${idYoy}%，Q3 +22.4%）`,
        sig: "7月 B50 启动阶跃 + 负补贴零失血（ESDM 配额已完成 82.6%）",
        pos: true,
      },
      {
        reg: "🇧🇷 巴西",
        metric: "ANP 国内生柴消费",
        ym: brLast ? `2026-${String(brLast[0]).padStart(2, "0")}` : "2026-10",
        cur: brLast ? `${fmt(brLast[1], 1)} 千m³` : "--",
        ytd: `1–10月 ${brYtd26 ? fmt(brYtd26[1] / 1000, 2) : "--"} 百万m³（同比 +${brYoy}%）`,
        sig: "B15 全年强制掺混稳健扩张；1–10月豆油投料占比 73.15%",
        pos: true,
      },
      {
        reg: "🇪🇺 欧盟 EU27",
        metric: "Eurostat nrg_cb_oilm 混合生柴",
        ym: eu27 ? eu27.latest_ym : "2026-08",
        cur: eu27 ? `${fmt(eu27.latest_kt, 1)} kt（掺混 ${fmt(eu27.latest_blend_pct, 2)}%）` : "德 217kt (+16.7%)",
        ytd: eu27
          ? `1–${eu27.n_months_2026}月 ${fmt(eu27.ytd_2026_kt / 10, 1)} 万吨（同比 ${eu27.ytd_yoy_pct >= 0 ? "+" : ""}${fmt(eu27.ytd_yoy_pct, 1)}%）`
          : "德HVO +403% · 法~275万吨",
        sig: euDe && euNl && euSe && euPl
          ? `德1–9月 ${euDe.ytd_yoy_pct >= 0 ? "+" : ""}${fmt(euDe.ytd_yoy_pct, 1)}% · 荷 +${fmt(euNl.ytd_yoy_pct, 1)}% · 瑞 +${fmt(euSe.ytd_yoy_pct, 1)}% · 波 +${fmt(euPl.ytd_yoy_pct, 1)}% 驱动 EU27 同比转正`
          : "德法意西+英占欧洲近75%需求；德国 GHG 12% 与意大利 Eni HVO 引领废油消费",
        pos: eu27 ? eu27.ytd_yoy_pct >= 0 : true,
      },
      {
        reg: "🇹🇭 泰国",
        metric: "EPPO/DOEB B100 + USDA PSD",
        ym: "2026-08",
        cur: "1–8月日均产 4.83 百万升/日",
        ytd: "2026f 消费 18.85 亿升（同比 +22.0%）",
        sig: "3月14日由 B5 升至 B7 + 4月收紧 CPO 出口；东南亚三强工业耗棕首触 30% 产油占比",
        pos: true,
      },
      {
        reg: "🇦🇷 阿根廷",
        metric: "能源部 B7.5 内销 + INDEC 出口",
        ym: "2026-09/10",
        cur: "9月内销 67.2kt · 10月出口 118.1kt",
        ytd: `1–9月产 ${fmt(arProd, 0)}kt / 内销 ${fmt(arDom, 0)}kt · 1–10月出 ${fmt(arExp, 0)}kt`,
        sig: "2026年12月底立法正式由 B7.5 升至 B10，2027 内需再增约 25–30 万吨",
        pos: true,
      },
      {
        reg: "🇰🇷 韩国",
        metric: "MOTIE/KBA RFS 4.0% 生柴",
        ym: "2026E",
        cur: "年产销 ~120–122 万千升",
        ytd: "2024–2026 维持 4.0%（2027 阶跃 4.5%）",
        sig: "东亚最大进口型生柴国：棕榈/PFAD 占原料近 70%（印尼/马来直供）+ 2026/27 SAF 起步",
        pos: true,
      },
      {
        reg: "🇸🇬 新加坡",
        metric: "MPA 船用生物燃料销量",
        ym: sgLast ? sgLast.ym : "2026-11",
        cur: sgLast ? `${fmt(sgLast.val_primary, 1)} kt` : "--",
        ytd: `1–11月累计 ${fmt(sgTot, 1)} kt（11月环比 +57.9%）`,
        sig: "FuelEU Maritime 年末履约驱动亚洲 UCOME/B24/B30 船燃冲量",
        pos: true,
      },
    ];
    tb.innerHTML = pulseRows.map((r) => `<tr>
      <td><b>${r.reg}</b></td>
      <td style="color:#475569;">${r.metric}</td>
      <td class="c num">${r.ym}</td>
      <td class="r num"><b>${r.cur}</b></td>
      <td class="r num ${r.pos ? "pos" : ""}"><b>${r.ytd}</b></td>
      <td style="font-size:11.5px;color:#334155;">${r.sig}</td>
    </tr>`).join("");
  }

  function renderEuCoreDomesticChart() {
    const euOilm = sdState.data && sdState.data.eurostat_oilm;
    const euCore = sdState.data && sdState.data.global_monthly_additions && sdState.data.global_monthly_additions.eu_core_domestic;
    const chart = getSdChart("chartEuCoreDomestic");
    const strip = $("#euCoreDomStrip");
    const metricSw = $("#euCoreMetricSwitch");
    if (!chart) return;

    const ec = sdState.euCoreCountry || "eu27";
    const metric = sdState.euCoreMetric || "kt";
    const oilmC = euOilm && euOilm.countries && euOilm.countries[ec];

    if (oilmC) {
      if (metricSw) metricSw.style.display = "";
      const isBlend = metric === "blend";
      const sea = isBlend ? oilmC.seasonal_blend : oilmC.seasonal_kt;
      const flags = { eu27: "🇪🇺", de: "🇩🇪", fr: "🇫🇷", it: "🇮🇹", es: "🇪🇸", pl: "🇵🇱", nl: "🇳🇱", se: "🇸🇪", be: "🇧🇪" };
      const flag = flags[ec] || "🇪🇺";
      $("#euCoreDomTitle").textContent = isBlend
        ? `${flag} ${oilmC.geo_zh} 生柴道路掺混率 · 5年季节性 (Eurostat nrg_cb_oilm)`
        : `${flag} ${oilmC.geo_zh} 月度生柴消费 · 5年季节性 (Eurostat nrg_cb_oilm)`;
      $("#euCoreDomSub").textContent = isBlend
        ? `R5220B 混合生柴 / O46711 道路柴油 (%) · GID_OBS 官方实测（截至 ${oilmC.latest_ym}，API 自动落库）`
        : `Eurostat R5220B 混合生柴实测表观消费 (kt) · 2026红线 vs 2024/2025 & 近5年区间（截至 ${oilmC.latest_ym}）`;

      chart.clear();
      chart.setOption(
        buildSeasonalChartOption(sea, {
          dec: isBlend ? 2 : 1,
          unit: isBlend ? "%" : "kt",
          suffix: isBlend ? "%" : "",
          title: sea.title,
        }),
        true
      );

      if (strip) {
        const ySign = oilmC.ytd_yoy_pct >= 0 ? "+" : "";
        const mSign = oilmC.latest_yoy_pct != null && oilmC.latest_yoy_pct >= 0 ? "+" : "";
        const yBg = oilmC.ytd_yoy_pct >= 0 ? "background:#f0fdf4;border-color:#bbf7d0;" : "background:#fef2f2;border-color:#fecaca;";
        const extraEs = ec === "es"
          ? `<span class="ustf-feed-chip" style="background:#fffbeb;border-color:#fde68a;">口径说明：Eurostat R5220B 仅计混合生柴；西班牙纯 HVO/B100 放量请点右侧「🇪🇸 西班牙Cores」</span>`
          : `<span class="ustf-feed-chip">2025全年 <b>${fmt(oilmC.fy2025_kt, 0)} kt</b>（2024: ${fmt(oilmC.fy2024_kt, 0)} kt）· 同期道路柴油 ${fmt(oilmC.latest_diesel_kt, 0)} kt</span>`;
        strip.innerHTML = [
          `<span class="ustf-feed-chip" style="${yBg}">最新 ${oilmC.latest_ym}：<b>${fmt(oilmC.latest_kt, 1)} kt</b>（同比 ${oilmC.latest_yoy_pct != null ? mSign + fmt(oilmC.latest_yoy_pct, 1) + "%" : "--"}）· 道路掺混率 <b>${oilmC.latest_blend_pct != null ? fmt(oilmC.latest_blend_pct, 2) + "%" : "--"}</b></span>`,
          `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">2026 1–${oilmC.n_months_2026}月累计 <b>${fmt(oilmC.ytd_2026_kt, 1)} kt</b> vs 2025同期 ${fmt(oilmC.ytd_2025_kt, 1)} kt（<b>${ySign}${fmt(oilmC.ytd_yoy_pct, 1)}%</b>）</span>`,
          extraEs,
        ].join("");
      }
      return;
    }

    // Fallback: UK RTFO (non-EU27 post-Brexit)
    if (metricSw) metricSw.style.display = "none";
    if (!euCore || !euCore.uk_rtfo) return;
    const obj = euCore.uk_rtfo;
    const rows = obj.benchmarks || [];
    $("#euCoreDomTitle").textContent = obj.title;
    $("#euCoreDomSub").textContent = `${obj.source} · 脱欧后独立统计 · 单位：百万升 (mn L)`;

    chart.clear();
    chart.setOption({
      animation: false,
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: "rgba(15,23,42,0.95)",
        textStyle: { color: "#f8fafc", fontSize: 12 },
        formatter: (ps) => {
          const r = rows[ps[0].dataIndex];
          if (!r) return "";
          return `<div style="max-width:320px;white-space:normal;"><b>${r.label}</b><br/>2025同期：<b>${fmt(r.y2025_mnl, 1)} mn L</b><br/>2026实绩：<b style="color:#fca5a5;">${fmt(r.y2026_mnl, 1)} mn L</b>（同比 <b>${r.yoy_pct >= 0 ? "+" : ""}${fmt(r.yoy_pct, 1)}%</b>）<br/><span style="color:#93c5fd;font-size:11px;">${r.note}</span></div>`;
        },
      },
      legend: { type: "plain", top: 0, left: "center", textStyle: { fontSize: 11 } },
      grid: { left: 56, right: 48, top: 52, bottom: 32 },
      xAxis: { type: "category", data: rows.map((r) => r.label), axisLabel: { color: "#334155", fontSize: 10.5 } },
      yAxis: [
        { type: "value", name: "百万升", nameGap: 14, nameTextStyle: { color: "#64748b", fontSize: 10.5 }, splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" } } },
        { type: "value", name: "同比%", nameGap: 14, axisLabel: { formatter: "{value}%" }, splitLine: { show: false } },
      ],
      series: [
        { name: "2025 同期", type: "bar", barMaxWidth: 24, itemStyle: { color: "#94a3b8", borderRadius: [3, 3, 0, 0] }, data: rows.map((r) => r.y2025_mnl) },
        { name: "2026 实绩", type: "bar", barMaxWidth: 24, itemStyle: { color: "#2563eb", borderRadius: [3, 3, 0, 0] }, data: rows.map((r) => r.y2026_mnl), label: { show: true, position: "top", fontSize: 9.8, fontWeight: 700, color: "#0f2942", formatter: (p) => fmt(p.value, 0) } },
        { name: "同比增幅 (%)", type: "line", yAxisIndex: 1, symbolSize: 7, lineStyle: { color: "#dc2626", width: 2.3 }, itemStyle: { color: "#dc2626" }, data: rows.map((r) => r.yoy_pct), label: { show: true, position: "top", fontSize: 9.5, fontWeight: 700, color: "#b91c1c", formatter: (p) => `${p.value >= 0 ? "+" : ""}${fmt(p.value, 0)}%` } },
      ],
    }, true);

    if (strip) {
      strip.innerHTML = [
        `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">${obj.policy_note}</span>`,
        `<span class="ustf-feed-chip">英国 2025 全年 RTFO 认证低碳燃料总量 <b>3,388 mn L</b>（占道路燃料 <b>7.0%</b>，减排 6,751 ktCO2e）</span>`,
      ].join("");
    }
  }

  function renderEuMonthlyDemandChart() {
    const chart = getSdChart("chartEuMonthlyDemand");
    const strip = $("#euMonthlyDemStrip");
    if (!chart) return;
    const mode = sdState.euMonthlyDem || "ranking";

    if (mode === "ranking") {
      const euOilm = sdState.data && sdState.data.eurostat_oilm;
      const rows = (euOilm && euOilm.ranking_2026) || [];
      if (rows.length) {
        $("#euMonthlyDemTitle").textContent = "🇪🇺 欧盟核心 8 国 2026 vs 2025 累计生柴消费与同比增速";
        $("#euMonthlyDemSub").textContent = `Eurostat nrg_cb_oilm (R5220B 混合生柴，kt) · 同口径对比（最新截至 ${euOilm.as_of || "2026-09"}）`;
        chart.clear();
        chart.setOption({
          animation: false,
          legend: { type: "plain", top: 0, left: "center", textStyle: { fontSize: 11 } },
          grid: { left: 54, right: 48, top: 52, bottom: 34 },
          tooltip: {
            trigger: "axis",
            axisPointer: { type: "shadow" },
            confine: true,
            backgroundColor: "rgba(15,23,42,0.95)",
            textStyle: { color: "#f8fafc", fontSize: 12 },
            formatter: (ps) => {
              const r = rows[ps[0].dataIndex];
              if (!r) return "";
              const sgn = r.ytd_yoy_pct >= 0 ? "+" : "";
              return `<div style="max-width:320px;white-space:normal;"><b>🇪🇺 ${r.geo_zh} (${r.geo}) · 2026 1–${r.n_months}月</b><br/>2026 累计消费：<b style="color:#93c5fd;">${fmt(r.ytd_2026_kt, 1)} kt</b>（2025同期 ${fmt(r.ytd_2025_kt, 1)} kt）<br/>累计同比：<b style="color:${r.ytd_yoy_pct >= 0 ? "#86efac" : "#fca5a5"};">${sgn}${fmt(r.ytd_yoy_pct, 1)}%</b><br/>最新月 (${r.latest_ym})：<b>${fmt(r.latest_kt, 1)} kt</b> · 掺混率 <b>${r.latest_blend_pct != null ? fmt(r.latest_blend_pct, 2) + "%" : "--"}</b><br/><span style="color:#94a3b8;font-size:10.5px;">2025 全年累计：${fmt(r.fy2025_kt, 0)} kt（Eurostat nrg_cb_oilm）</span></div>`;
            },
          },
          xAxis: {
            type: "category",
            data: rows.map((r) => `${r.geo_zh}\n(1–${r.n_months}月)`),
            axisLine: { lineStyle: { color: "#cbd5e1" } },
            axisLabel: { color: "#334155", fontSize: 10, lineHeight: 13, interval: 0 },
          },
          yAxis: [
            { type: "value", name: "kt", nameGap: 14, nameTextStyle: { color: "#64748b", fontSize: 10.5 }, splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" } } },
            { type: "value", name: "同比%", nameGap: 14, nameTextStyle: { color: "#dc2626", fontSize: 10.5 }, axisLabel: { formatter: "{value}%" }, splitLine: { show: false } },
          ],
          series: [
            { name: "2025 同期 (kt)", type: "bar", barMaxWidth: 20, itemStyle: { color: "#94a3b8", borderRadius: [3, 3, 0, 0] }, data: rows.map((r) => r.ytd_2025_kt) },
            { name: "2026 累计 (kt)", type: "bar", barMaxWidth: 20, itemStyle: { color: "#1d4ed8", borderRadius: [3, 3, 0, 0] }, data: rows.map((r) => r.ytd_2026_kt) },
            {
              name: "累计同比 (%)",
              type: "line",
              yAxisIndex: 1,
              symbolSize: 7,
              lineStyle: { color: "#dc2626", width: 2.3 },
              itemStyle: { color: "#dc2626" },
              data: rows.map((r) => r.ytd_yoy_pct),
              label: {
                show: true,
                position: "top",
                distance: 6,
                fontSize: 9.5,
                fontWeight: 700,
                color: "#b91c1c",
                backgroundColor: "rgba(255,255,255,0.92)",
                borderColor: "#fecaca",
                borderWidth: 1,
                borderRadius: 3,
                padding: [1, 4],
                formatter: (p) => `${p.value >= 0 ? "+" : ""}${fmt(p.value, 1)}%`,
              },
            },
          ],
        }, true);
        if (strip) {
          const eu27 = euOilm.countries && euOilm.countries.eu27;
          strip.innerHTML = [
            eu27 ? `<span class="ustf-feed-chip" style="background:#f0fdf4;border-color:#bbf7d0;">EU27 整体 1–${eu27.n_months_2026}月 <b>${fmt(eu27.ytd_2026_kt, 0)} kt（+${fmt(eu27.ytd_yoy_pct, 1)}%）</b> · 德/荷/瑞/波四强领涨</span>` : "",
            `<span class="ustf-feed-chip">核心分化：德(+17.1%)、荷(+31.3%)、瑞(+30.7%)、波(+16.8%) 强放量；西(-29.5%) 因纯 HVO 剥离未计入 R5220B</span>`,
          ].join("");
        }
        return;
      }
    }

    if (mode === "de_bafa") {
      const euCore = sdState.data && sdState.data.global_monthly_additions && sdState.data.global_monthly_additions.eu_core_domestic;
      const obj = euCore && euCore.germany_bafa;
      if (obj && obj.benchmarks && obj.benchmarks.length) {
        const rows = obj.benchmarks;
        $("#euMonthlyDemTitle").textContent = obj.title;
        $("#euMonthlyDemSub").textContent = `${obj.source} · 补充 Eurostat 之外的德国 HVO100 爆发拆分 (kt)`;
        chart.clear();
        chart.setOption({
          animation: false,
          legend: { type: "plain", top: 0, left: "center", textStyle: { fontSize: 11 } },
          grid: { left: 54, right: 48, top: 52, bottom: 32 },
          tooltip: {
            trigger: "axis",
            confine: true,
            backgroundColor: "rgba(15,23,42,0.95)",
            textStyle: { color: "#f8fafc", fontSize: 12 },
            formatter: (ps) => {
              const r = rows[ps[0].dataIndex];
              if (!r) return "";
              return `<div style="max-width:320px;white-space:normal;"><b>${r.label}</b><br/>2025同期：<b>${fmt(r.y2025_kt, 1)} kt</b><br/>2026实绩：<b style="color:#fca5a5;">${fmt(r.y2026_kt, 1)} kt</b>（同比 <b>${r.yoy_pct >= 0 ? "+" : ""}${fmt(r.yoy_pct, 1)}%</b>）<br/><span style="color:#93c5fd;font-size:11px;">${r.note}</span></div>`;
            },
          },
          xAxis: { type: "category", data: rows.map((r) => r.label), axisLabel: { color: "#334155", fontSize: 10.5 } },
          yAxis: [
            { type: "value", name: "千吨", nameGap: 14, splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" } } },
            { type: "value", name: "同比%", nameGap: 14, axisLabel: { formatter: "{value}%" }, splitLine: { show: false } },
          ],
          series: [
            { name: "2025 同期", type: "bar", barMaxWidth: 24, itemStyle: { color: "#94a3b8", borderRadius: [3, 3, 0, 0] }, data: rows.map((r) => r.y2025_kt) },
            { name: "2026 实绩", type: "bar", barMaxWidth: 24, itemStyle: { color: "#0d9488", borderRadius: [3, 3, 0, 0] }, data: rows.map((r) => r.y2026_kt), label: { show: true, position: "top", fontSize: 9.8, fontWeight: 700, color: "#0f2942", formatter: (p) => fmt(p.value, 0) } },
            { name: "同比增幅 (%)", type: "line", yAxisIndex: 1, symbolSize: 7, lineStyle: { color: "#dc2626", width: 2.3 }, itemStyle: { color: "#dc2626" }, data: rows.map((r) => r.yoy_pct), label: { show: true, position: "top", fontSize: 9.5, fontWeight: 700, color: "#b91c1c", formatter: (p) => `${p.value >= 0 ? "+" : ""}${fmt(p.value, 0)}%` } },
          ],
        }, true);
        if (strip) {
          strip.innerHTML = [
            `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">${obj.policy_note}</span>`,
            `<span class="ustf-feed-chip">UFOP 预测 2026 德国全年：FAME <b>2.05 Mt</b> + HVO <b>0.65 Mt</b>（较 2025 HVO100 0.13Mt 爆发式扩容）</span>`,
          ].join("");
        }
        return;
      }
    }

    const rows = (sdState.data.monthly_demand_country || []).filter((r) => r.country_key === "es_cores");
    if (!rows.length) return;
    $("#euMonthlyDemTitle").textContent = "🇪🇸 西班牙 Cores 官方月度国内生柴+纯HVO 消费 (2026)";
    $("#euMonthlyDemSub").textContent = "Argus Biofuels / Cores 逐月追踪 · 含纯 HVO/B100 实物掺混（补全 Eurostat R5220B 口径）";
    chart.clear();
    chart.setOption(
      {
        animation: false,
        grid: { left: 50, right: 20, top: 48, bottom: 32 },
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (ps) => {
            const r = rows[ps[0].dataIndex];
            if (!r) return "";
            return `<div style="max-width:300px;white-space:normal;"><b>🇪🇸 西班牙 Cores · ${r.ym}</b><br/>国内生柴+HVO 消费：<b>${fmt(r.val_primary, 0)} kt</b><br/><span style="color:#93c5fd;font-size:11px;">${r.note}</span><br/><span style="color:#94a3b8;font-size:10.5px;">来源：${r.source}</span></div>`;
          },
        },
        xAxis: { type: "category", data: rows.map((r) => r.ym), axisLabel: { color: "#334155", fontSize: 11 } },
        yAxis: { type: "value", name: "千吨 (kt)", nameGap: 14, nameTextStyle: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" } } },
        series: [
          {
            name: "西班牙国内生柴+HVO 月度消费 (kt)",
            type: "bar",
            barMaxWidth: 36,
            data: rows.map((r) => r.val_primary),
            itemStyle: { color: "#1d4ed8", borderRadius: [4, 4, 0, 0] },
            label: { show: true, position: "top", fontSize: 10.5, fontWeight: 700, color: "#1e3a8a" },
          },
        ],
      },
      true
    );
    if (strip) {
      strip.innerHTML = [
        `<span class="ustf-feed-chip">Argus Analytics：2026 欧盟 HVO 总需求 <b>7.0Mt (+32%)</b> · 德国 HVO <b>2.1Mt (+163%)</b></span>`,
        `<span class="ustf-feed-chip">西班牙 Cores 1–9月国内消费累计 <b>1,170 kt</b>（含纯 HVO/B100，高于 Eurostat 混合口径 874 kt）</span>`,
      ].join("");
    }
  }

  function computeNiceBounds(rawMin, rawMax, opts = {}) {
    if (!isFinite(rawMin) || !isFinite(rawMax)) return { min: undefined, max: undefined, interval: undefined };
    const forceZero = opts.scale === false;
    let lo = forceZero ? 0 : rawMin;
    let hi = rawMax;
    if (lo === hi) {
      const d = Math.abs(hi) * 0.1 || 1;
      lo = forceZero ? 0 : lo - d;
      hi = hi + d;
    }
    const span = hi - lo;
    const padBot = forceZero ? 0 : span * (opts.padBottom != null ? opts.padBottom : 0.14);
    const padTop = span * (opts.padTop != null ? opts.padTop : 0.22);
    let pLo = lo - padBot;
    let pHi = hi + padTop;
    if (!opts.allowNeg && rawMin >= 0 && pLo < 0) pLo = 0;

    const targetTicks = opts.targetTicks || 5;
    const rough = (pHi - pLo) / targetTicks;
    const mag = Math.pow(10, Math.floor(Math.log10(rough || 1)));
    const norm = rough / mag;
    let niceStep;
    if (norm <= 1) niceStep = 1 * mag;
    else if (norm <= 2) niceStep = 2 * mag;
    else if (norm <= 2.5) niceStep = 2.5 * mag;
    else if (norm <= 5) niceStep = 5 * mag;
    else niceStep = 10 * mag;

    let min = Math.floor(pLo / niceStep) * niceStep;
    let max = Math.ceil(pHi / niceStep) * niceStep;
    if (!opts.allowNeg && rawMin >= 0 && min < 0) min = 0;
    if (forceZero) min = 0;
    const fixFp = (v) => Math.round(v * 1e6) / 1e6;
    return { min: fixFp(min), max: fixFp(max), interval: fixFp(niceStep) };
  }

  function buildSeasonalChartOption(sea, opts = {}) {
    const isCalday = sea.axis_type === "calday";
    const band = sea.band || [];
    const years = sea.years || {};
    const dec = opts.dec != null ? opts.dec : 1;
    const unit = opts.unit || sea.unit || "";
    const showZero = Boolean(opts.showZero);
    const compact = Boolean(opts.compact);
    const bandByX = {};
    band.forEach((b) => { bandByX[b[0]] = b; });

    const xLabels = sea.x_labels && sea.x_labels.length ? sea.x_labels : CALDAY_MONTH_LABELS;
    const curLbl = sea.current_label || "2026";
    const availYrs = Object.keys(years).filter((y) => y !== curLbl).sort();
    const compYrs = opts.compYears || availYrs.slice(-2);
    const cur = years[curLbl] || years["2026"] || [];

    // Compute exact real min/max across band + comparison years + current year (fixes data:[0] zero-baseline bug!)
    let rawMin = Infinity;
    let rawMax = -Infinity;
    const pushVal = (v) => {
      if (v === null || v === undefined || isNaN(v)) return;
      if (v < rawMin) rawMin = v;
      if (v > rawMax) rawMax = v;
    };
    band.forEach((b) => { pushVal(b[1]); pushVal(b[2]); pushVal(b[3]); });
    compYrs.forEach((yr) => { (years[yr] || []).forEach((p) => pushVal(p[1])); });
    cur.forEach((p) => pushVal(p[1]));
    if (showZero) { pushVal(0); }

    const bounds = computeNiceBounds(rawMin, rawMax, {
      scale: opts.scale,
      allowNeg: showZero || rawMin < 0,
      targetTicks: compact ? 4 : 5,
    });
    const safeMidY = isFinite(bounds.min) && isFinite(bounds.max) ? (bounds.min + bounds.max) / 2 : 0;

    const series = [];
    if (band.length) {
      series.push({
        name: sea.band_label || "近5年区间 (2021–2025)",
        type: "custom",
        silent: true,
        z: 1,
        itemStyle: { color: "rgba(148,163,184,0.20)" },
        renderItem: function (params, api) {
          if (params.dataIndex !== 0) return null;
          const up = [];
          const dn = [];
          for (let i = 0; i < band.length; i++) {
            const b = band[i];
            up.push(api.coord([isCalday ? b[0] : b[0] - 1, b[2]]));
            dn.push(api.coord([isCalday ? b[0] : b[0] - 1, b[1]]));
          }
          dn.reverse();
          return {
            type: "polygon",
            shape: { points: up.concat(dn) },
            style: { fill: "rgba(148,163,184,0.18)", stroke: "rgba(148,163,184,0.34)", lineWidth: 0.8 },
          };
        },
        data: [[isCalday ? band[0][0] : 0, safeMidY]],
      });
      series.push({
        name: "近5年均值",
        type: "line",
        z: 2,
        symbol: "none",
        lineStyle: { color: "#d97706", width: 1.5, type: "dashed" },
        itemStyle: { color: "#d97706" },
        data: isCalday ? band.map((b) => [b[0], b[3]]) : Array.from({ length: xLabels.length }, (_, i) => (bandByX[i + 1] ? bandByX[i + 1][3] : null)),
      });
    }

    const yrPalette = ["#94a3b8", "#0f766e", "#64748b"];
    const compValAtX = {};
    compYrs.forEach((yr, idx) => {
      const pts = years[yr];
      if (!pts || !pts.length) return;
      const col = yrPalette[(yrPalette.length - compYrs.length + idx + yrPalette.length) % yrPalette.length];
      const mapX = {};
      pts.forEach((p) => {
        mapX[p[0]] = p[1];
        if (!compValAtX[p[0]]) compValAtX[p[0]] = [];
        compValAtX[p[0]].push(p[1]);
      });
      series.push({
        name: yr.includes("/") ? yr : `${yr}年`,
        type: "line",
        z: 3,
        symbol: isCalday ? "none" : "circle",
        symbolSize: 3.5,
        lineStyle: { color: col, width: 1.55 },
        itemStyle: { color: col },
        data: isCalday ? pts : Array.from({ length: xLabels.length }, (_, i) => (mapX[i + 1] !== undefined ? mapX[i + 1] : null)),
      });
    });

    const fFrom = sea.forecast_from_x;
    const curMap = {};
    cur.forEach((p) => { curMap[p[0]] = p[1]; });
    const lastP = cur.length ? cur[cur.length - 1] : null;
    const markPts = [];
    if (lastP) {
      // Smart non-overlapping placement: place above if near/above comparison lines, below if clearly below
      const peers = (compValAtX[lastP[0]] || []).slice();
      if (bandByX[lastP[0]]) peers.push(bandByX[lastP[0]][3]);
      const avgPeer = peers.length ? peers.reduce((a, b) => a + b, 0) / peers.length : lastP[1];
      const nearTopEdge = isFinite(bounds.max) && (bounds.max - lastP[1]) < (bounds.max - bounds.min) * 0.16;
      const labelPos = nearTopEdge || lastP[1] < avgPeer ? "bottom" : "top";
      markPts.push({
        coord: [isCalday ? lastP[0] : lastP[0] - 1, lastP[1]],
        value: fmt(lastP[1], dec),
        symbol: "circle",
        symbolSize: 7.5,
        itemStyle: { color: "#dc2626", borderColor: "#fff", borderWidth: 2 },
        label: {
          show: true,
          position: labelPos,
          distance: 9,
          formatter: () => `${fmt(lastP[1], dec)}${opts.suffix || ""}`,
          backgroundColor: "rgba(220,38,38,0.92)",
          borderColor: "#ffffff",
          borderWidth: 1,
          borderRadius: 4,
          padding: [2, 6],
          color: "#fff",
          fontSize: 10,
          fontWeight: 700,
        },
      });
    }

    const actualPts = fFrom && !isCalday ? cur.filter((p) => p[0] < fFrom) : cur;
    const actualMap = {};
    actualPts.forEach((p) => { actualMap[p[0]] = p[1]; });
    series.push({
      name: `${curLbl} (当年)`,
      type: "line",
      z: 6,
      symbol: isCalday ? "none" : "circle",
      symbolSize: 5.5,
      lineStyle: { color: "#dc2626", width: 2.6 },
      itemStyle: { color: "#dc2626", borderColor: "#fff", borderWidth: 1.2 },
      data: isCalday ? cur : Array.from({ length: xLabels.length }, (_, i) => (actualMap[i + 1] !== undefined ? actualMap[i + 1] : null)),
      markPoint: !fFrom || isCalday ? { data: markPts } : undefined,
      markLine: showZero
        ? { symbol: "none", silent: true, data: [{ yAxis: 0, lineStyle: { color: "#64748b", width: 1.2, type: "dashed" }, label: { show: false } }] }
        : undefined,
    });

    if (fFrom && !isCalday && cur.some((p) => p[0] >= fFrom)) {
      const fcArr = Array.from({ length: xLabels.length }, (_, i) => {
        const m = i + 1;
        return m >= fFrom - 1 && curMap[m] !== undefined ? curMap[m] : null;
      });
      series.push({
        name: `${curLbl} (预测)`,
        type: "line",
        z: 6,
        symbol: "circle",
        symbolSize: 5,
        lineStyle: { color: "#dc2626", width: 2.3, type: "dashed" },
        itemStyle: { color: "#dc2626", borderColor: "#fff", borderWidth: 1 },
        data: fcArr,
        markPoint: { data: markPts },
      });
    }

    return {
      animation: false,
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: "rgba(15,23,42,0.95)",
        textStyle: { color: "#f8fafc", fontSize: 12 },
        formatter: (ps) => {
          if (!ps || !ps.length) return "";
          const xRaw = isCalday ? Math.round(ps[0].axisValue) : ps[0].dataIndex + 1;
          const head = isCalday ? `📅 ${caldayToMd(xRaw)}` : `📅 ${xLabels[ps[0].dataIndex] || (xRaw + "月")}`;
          const lines = [`<b>${head} · ${opts.title || sea.title || ""}</b>`];
          const seen = new Set();
          ps.forEach((p) => {
            if (p.seriesType === "custom" || seen.has(p.seriesName)) return;
            const v = Array.isArray(p.value) ? p.value[1] : p.value;
            if (v === null || v === undefined || isNaN(v)) return;
            seen.add(p.seriesName);
            lines.push(`${p.marker}${p.seriesName}：<b>${fmt(v, dec)} ${unit}</b>`);
          });
          const b = bandByX[xRaw];
          if (b) lines.push(`<span style="color:#94a3b8;font-size:11px;">近5年区间：${fmt(b[1], dec)} ~ ${fmt(b[2], dec)} ${unit}</span>`);
          return lines.join("<br/>");
        },
      },
      legend: {
        type: "plain",
        top: 0,
        left: "center",
        itemWidth: 14,
        itemHeight: 8,
        itemGap: compact ? 8 : 12,
        textStyle: { fontSize: compact ? 10 : 11, color: "#334155" },
      },
      grid: { left: compact ? 48 : 58, right: 20, top: compact ? 66 : 56, bottom: 28 },
      xAxis: isCalday
        ? {
            type: "value",
            min: 0,
            max: 364,
            interval: 30,
            splitLine: { show: false },
            axisLine: { lineStyle: { color: "#cbd5e1" } },
            axisLabel: {
              color: "#475569",
              fontSize: 10.5,
              formatter: (val) => {
                const idx = CALDAY_MONTH_STARTS.findIndex((m) => Math.abs(m - val) <= 10);
                return idx >= 0 ? CALDAY_MONTH_LABELS[idx] : "";
              },
            },
          }
        : {
            type: "category",
            data: xLabels,
            axisLine: { lineStyle: { color: "#cbd5e1" } },
            axisTick: { alignWithLabel: true, lineStyle: { color: "#cbd5e1" } },
            axisLabel: { color: "#334155", fontSize: compact ? 9.5 : 10.5, interval: 0 },
          },
      yAxis: {
        type: "value",
        name: unit,
        min: bounds.min,
        max: bounds.max,
        interval: bounds.interval,
        nameGap: 14,
        nameTextStyle: { color: "#64748b", fontSize: 10.5, align: "left", padding: [0, 0, 2, -24] },
        splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" } },
        axisLabel: {
          color: "#475569",
          fontSize: 10.5,
          formatter: (v) => (unit === "%" ? `${v}%` : Number(v).toLocaleString("en-US")),
        },
      },
      series,
    };
  }

  function renderIndoMonthlyDemandChart() {
    const chartDom = $("#chartIndoMonthlyDemand");
    const tblWrap = $("#indoHipTableWrap");
    const tblBody = $("#indoHipTableBody");
    const strip = $("#indoMonthlyStrip");
    const bi = sdState.data && sdState.data.br_id_monthly;
    const ind = bi && bi.indonesia;

    if (sdState.idLeftMode === "hip_tbl") {
      if (chartDom) chartDom.style.display = "none";
      if (tblWrap) tblWrap.style.display = "block";
      const hipRows = (ind && ind.hip_table_2026) || [];
      $("#idLeftTitle").textContent = "🇮🇩 印尼 2026 生柴 HIP / 柴油 HIP / 补贴月度定价表 (ESDM)";
      $("#idLeftSub").textContent = `数据更新：${(ind && ind.as_of) || "2026-12-08"} · 负补贴表示柴油 HIP 超过生柴 HIP（无需动用 BPDPKS 基金补贴）`;
      if (tblBody) {
        tblBody.innerHTML = hipRows
          .map((r) => {
            const subCls = r.subsidy != null ? (r.subsidy >= 0 ? "neg" : "pos") : "";
            return `<tr>
              <td class="c"><b>${r.month}${r.forecast ? ' <span class="badge badge-cn" style="font-size:10px;">预测</span>' : ""}</b></td>
              <td class="r num">${fmt(r.bio_hip, 0)}</td>
              <td class="r num">${fmt(r.diesel_hip, 2)}</td>
              <td class="r num ${subCls}"><b>${r.subsidy != null ? (r.subsidy >= 0 ? "+" : "") + fmt(r.subsidy, 2) : "--"}</b></td>
            </tr>`;
          })
          .join("");
      }
      if (strip && hipRows.length) {
        const lastR = hipRows[hipRows.length - 1];
        strip.innerHTML = [
          `<span class="ustf-feed-chip" style="background:#f0fdf4;border-color:#bbf7d0;">12月(预测) 生柴 HIP <b>${fmt(lastR.bio_hip, 0)} Rp/kg</b> vs 柴油 HIP <b>${fmt(lastR.diesel_hip, 1)} Rp/L</b></span>`,
          `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">4月起柴油飙升令生柴补贴连续转负（11月 <b>-3,984 Rp/L</b> · 12月 <b>-3,288 Rp/L</b>），BPDPKS 基金零失血</span>`,
        ].join("");
      }
      return;
    }

    if (chartDom) chartDom.style.display = "block";
    if (tblWrap) tblWrap.style.display = "none";

    const rows = (sdState.data.monthly_demand_country || []).filter((r) => r.country_key === "id_gapki");
    const chart = getSdChart("chartIndoMonthlyDemand");
    if (!chart || !rows.length) return;
    const sum26Init = rows.reduce((s, r) => s + r.val_primary, 0);
    $("#idLeftTitle").textContent = "🇮🇩 印尼国内生柴棕榈油消费量 (GAPKI, 2026-01~09)";
    $("#idLeftSub").textContent = `万吨 · ESDM B50 7月启动阶跃 + 翡翠AI/GAPKI 官方月度实测（1–9月累计 ${fmt(sum26Init, 1)} 万吨）`;

    const id25List = (sdState.data.global_monthly_additions && sdState.data.global_monthly_additions.indonesia_gapki_2025 && sdState.data.global_monthly_additions.indonesia_gapki_2025.months) || [];
    const id25ByM = {};
    id25List.forEach((x) => { id25ByM[x.m] = x.val_wt; });
    const quota = (sdState.data.global_monthly_additions && sdState.data.global_monthly_additions.indonesia_gapki_2025 && sdState.data.global_monthly_additions.indonesia_gapki_2025.esdm_quota_2026) || { actual_mn_kl: 13.8, target_mn_kl: 16.7, pct: 82.6, as_of: "2026-11-10" };
    const v25Arr = rows.map((r) => { const m = Number(String(r.ym).slice(5, 7)); return id25ByM[m] !== undefined ? id25ByM[m] : null; });

    chart.clear();
    chart.setOption(
      {
        animation: false,
        legend: { type: "plain", top: 0, left: "center", itemGap: 14, textStyle: { fontSize: 11, color: "#334155" } },
        grid: { left: 54, right: 24, top: 56, bottom: 32 },
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (ps) => {
            const idx = ps[0].dataIndex;
            const r = rows[idx];
            if (!r) return "";
            const v25 = v25Arr[idx];
            const yoyTxt = v25 ? `（2025同期 ${fmt(v25, 1)} 万吨，同比 <b style="color:#fcd34d;">${r.val_primary >= v25 ? "+" : ""}${(((r.val_primary - v25) / v25) * 100).toFixed(1)}%</b>）` : "";
            const totNote = r.val_secondary ? `<br/>国内棕榈油总消费：${fmt(r.val_secondary, 1)} 万吨（生柴占 ${(r.val_primary / r.val_secondary * 100).toFixed(1)}%）` : "";
            return `<div style="max-width:330px;white-space:normal;"><b>🇮🇩 印尼 ${r.ym}（${r.unit_secondary}）</b><br/>2026 生柴国内棕榈油消费：<b style="color:#86efac;">${fmt(r.val_primary, 1)} 万吨</b>${yoyTxt}${totNote}<br/><span style="color:#93c5fd;font-size:11px;">${r.note}</span><br/><span style="color:#94a3b8;font-size:10.5px;">来源：${r.source}</span></div>`;
          },
        },
        xAxis: { type: "category", data: rows.map((r) => r.ym), axisLine: { lineStyle: { color: "#cbd5e1" } }, axisLabel: { color: "#334155", fontSize: 10.5 } },
        yAxis: { type: "value", name: "万吨/月", min: 80, max: 160, interval: 20, nameGap: 14, nameTextStyle: { color: "#64748b", fontSize: 10.5, align: "left", padding: [0, 0, 2, -24] }, splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" } } },
        series: [
          {
            name: "2026 生柴国内消费 (万吨)",
            type: "bar",
            barMaxWidth: 32,
            data: rows.map((r) => ({
              value: r.val_primary,
              itemStyle: { color: r.ym >= "2026-07" ? "#0d9488" : "#64748b", borderRadius: [4, 4, 0, 0] },
            })),
            label: { show: true, position: "insideBottom", distance: 6, fontSize: 10, fontWeight: 700, color: "#ffffff", formatter: (p) => fmt(p.value, 1) },
            markLine: {
              symbol: "none",
              silent: true,
              data: [
                {
                  xAxis: "2026-07",
                  lineStyle: { color: "#dc2626", type: "dashed", width: 1.6 },
                  label: {
                    formatter: "7月 B50 启动",
                    position: "end",
                    distance: 4,
                    color: "#b91c1c",
                    fontSize: 10,
                    fontWeight: 700,
                    backgroundColor: "#fef2f2",
                    borderColor: "#fecaca",
                    borderWidth: 1,
                    borderRadius: 3,
                    padding: [2, 6],
                  },
                },
              ],
            },
          },
          {
            name: "2025 同期实绩 (GAPKI)",
            type: "line",
            z: 8,
            symbol: "circle",
            symbolSize: 6,
            lineStyle: { color: "#d97706", width: 2.3, type: "dashed" },
            itemStyle: { color: "#d97706", borderColor: "#fff", borderWidth: 1.2 },
            data: v25Arr,
          },
        ],
      },
      true
    );

    if (strip) {
      const sum26 = rows.reduce((s, r) => s + r.val_primary, 0);
      const sum25 = v25Arr.reduce((s, v) => s + (v || 0), 0);
      const q3_26 = rows.slice(6).reduce((s, r) => s + r.val_primary, 0);
      const q3_25 = v25Arr.slice(6).reduce((s, v) => s + (v || 0), 0);
      strip.innerHTML = [
        `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">1–9月累计 <b>${fmt(sum26, 1)} 万吨</b> vs 2025 <b>${fmt(sum25, 1)} 万吨</b>（同比 <b>+${(((sum26 - sum25) / sum25) * 100).toFixed(1)}%</b> · Q3 B50 同比 <b>+${(((q3_26 - q3_25) / q3_25) * 100).toFixed(1)}%</b>）</span>`,
        `<span class="ustf-feed-chip" style="background:#f0fdf4;border-color:#bbf7d0;">ESDM 2026 配额进度（截至 ${quota.as_of}）：<b>${quota.actual_mn_kl} / ${quota.target_mn_kl} mn kl (${quota.pct}%)</b></span>`,
      ].join("");
    }
  }

  function renderIndoHipSeasonalChart() {
    const ind = sdState.data && sdState.data.br_id_monthly && sdState.data.br_id_monthly.indonesia;
    const chart = getSdChart("chartIndoHipSeasonal");
    const strip = $("#indoHipStrip");
    if (!chart || !ind || !ind.seasonal) return;

    const metaMap = {
      subsidy: { title: "印尼生柴补贴 · 5年季节性", unit: "印尼盾/升", dec: 0, showZero: true, note: "补贴 = 生柴HIP − 柴油HIP，负值代表柴油高价下无需政府补贴" },
      bio_hip: { title: "印尼生柴 HIP · 5年季节性", unit: "印尼盾/千克", dec: 0, showZero: false, note: "ESDM 每月 1 日按 CPO 招标均价核定生柴参考价 (HIP BBN)" },
      diesel_hip: { title: "印尼柴油 HIP · 5年季节性", unit: "印尼盾/升", dec: 0, showZero: false, note: "2026 年 4 月起国际柴油裂解飙升驱动印尼柴油 HIP 跳升至 17,000–19,000 Rp/L" },
      pogo: { title: "印尼 POGO (棕榈油−柴油) · 5年季节性", unit: "美元/吨", dec: 1, showZero: true, note: "POGO 转负/低位大幅减轻印尼生柴掺混补贴压力，最新 12-16 回升至 +$107.3/t" },
    };
    const key = sdState.idHipMetric || "subsidy";
    const meta = metaMap[key] || metaMap.subsidy;
    const sea = ind.seasonal[key];
    if (!sea) return;

    $("#idHipTitle").textContent = `🇮🇩 ${meta.title}`;
    $("#idHipSub").textContent = `${meta.unit} · 数据更新 ${sea.as_of || ind.as_of} · 2026 红线 (虚线为预测) vs 2024/2025 & 近5年区间`;

    chart.clear();
    chart.setOption(buildSeasonalChartOption(sea, { title: meta.title, unit: meta.unit, dec: meta.dec, showZero: meta.showZero }), true);

    if (strip) {
      const cur = (sea.years && sea.years["2026"]) || [];
      const lastP = cur.length ? cur[cur.length - 1] : null;
      strip.innerHTML = [
        lastP ? `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">2026 最新：<b>${fmt(lastP[1], meta.dec)} ${meta.unit}</b></span>` : "",
        `<span class="ustf-feed-chip">${meta.note}</span>`,
      ].join("");
    }
  }

  function renderIndoFundBalanceChart() {
    const ind = sdState.data && sdState.data.br_id_monthly && sdState.data.br_id_monthly.indonesia;
    const rows = (ind && ind.fund_balance) || [];
    const chart = getSdChart("chartIndoFundBalance");
    const strip = $("#indoFundStrip");
    if (!chart || !rows.length) return;

    $("#idFundSub").textContent = `更新 ${ind.fund_as_of || "2026-12-09"} · 左轴：生柴基金余额 (亿美元) · 右轴：生柴补贴 & POGO ($/t)`;
    chart.clear();
    chart.setOption(
      {
        animation: false,
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (ps) => {
            const r = rows[ps[0].dataIndex];
            if (!r) return "";
            return `<b>🇮🇩 BPDPKS · ${r.ym}</b><br/>生柴基金余额：<b style="color:#93c5fd;">$${fmt(r.fund_bnusd, 2)} 亿</b>（${fmt(r.fund_wusd, 0)} 万美元）<br/>生柴补贴：<b style="color:#5eead4;">${r.subsidy_usdt != null ? (r.subsidy_usdt >= 0 ? "+" : "") + "$" + fmt(r.subsidy_usdt, 1) + "/t" : "--"}</b><br/>POGO：<b style="color:#fcd34d;">${r.pogo_usdt != null ? (r.pogo_usdt >= 0 ? "+" : "") + "$" + fmt(r.pogo_usdt, 1) + "/t" : "--"}</b>`;
          },
        },
        legend: { top: 0, textStyle: { fontSize: 11 } },
        grid: { left: 52, right: 54, top: 40, bottom: 48 },
        dataZoom: [
          { type: "inside", start: 0, end: 100 },
          { type: "slider", height: 16, bottom: 4, borderColor: "#e2e8f0", fillerColor: "rgba(37,99,235,0.12)" },
        ],
        xAxis: { type: "category", data: rows.map((r) => r.ym), axisLabel: { color: "#475569", fontSize: 10 } },
        yAxis: [
          { type: "value", name: "亿美元", min: 25, max: 56, nameTextStyle: { color: "#2563eb", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          { type: "value", name: "$/t", min: -400, max: 250, nameTextStyle: { color: "#0d9488", fontSize: 11 }, splitLine: { show: false } },
        ],
        series: [
          {
            name: "生柴基金余额 (亿美元)",
            type: "line",
            yAxisIndex: 0,
            smooth: 0.25,
            symbolSize: 5,
            lineStyle: { color: "#2563eb", width: 2.5 },
            itemStyle: { color: "#2563eb" },
            areaStyle: { color: new window.echarts.graphic.LinearGradient(0, 0, 0, 1, [{ offset: 0, color: "rgba(37,99,235,0.20)" }, { offset: 1, color: "rgba(37,99,235,0.02)" }]) },
            data: rows.map((r) => r.fund_bnusd),
          },
          {
            name: "生柴补贴 ($/t)",
            type: "line",
            yAxisIndex: 1,
            smooth: 0.25,
            symbolSize: 5,
            lineStyle: { color: "#0d9488", width: 2.1 },
            itemStyle: { color: "#0d9488" },
            data: rows.map((r) => (r.subsidy_usdt !== undefined ? r.subsidy_usdt : null)),
          },
          {
            name: "POGO ($/t)",
            type: "line",
            yAxisIndex: 1,
            smooth: 0.25,
            symbolSize: 4,
            lineStyle: { color: "#d97706", width: 1.9, type: "dashed" },
            itemStyle: { color: "#d97706" },
            data: rows.map((r) => (r.pogo_usdt !== undefined ? r.pogo_usdt : null)),
            markLine: { symbol: "none", silent: true, data: [{ yAxis: 0, lineStyle: { color: "#94a3b8", width: 1 }, label: { show: false } }] },
          },
        ],
      },
      true
    );

    if (strip) {
      const dec26 = rows.find((r) => r.ym === "2026-12") || rows[rows.length - 1];
      const end27 = rows[rows.length - 1];
      strip.innerHTML = [
        `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">2026-12 基金余额 <b>$${fmt(dec26.fund_bnusd, 2)} 亿</b> → 2027-10E 预计增至 <b>$${fmt(end27.fund_bnusd, 2)} 亿</b></span>`,
        `<span class="ustf-feed-chip">核心逻辑：柴油强势令补贴深度转负，出口专项税持续净回流 BPDPKS，彻底消除 B40/B50 资金瓶颈</span>`,
      ].join("");
    }
  }

  function renderIndoPogoCurveChart() {
    const ind = sdState.data && sdState.data.br_id_monthly && sdState.data.br_id_monthly.indonesia;
    const cv = ind && ind.pogo_curve;
    const chart = getSdChart("chartIndoPogoCurve");
    const strip = $("#indoPogoStrip");
    if (!chart || !cv || !cv.series || !cv.series.length) return;

    const tenors = cv.series[0].points.map((p) => p[0]);
    $("#idPogoCurveSub").textContent = `美元/吨 · 曲线日期 ${cv.as_of || ind.pogo_as_of} · 棕榈油-柴油 (POGO) vs 豆油-柴油 (BOGO) 远期结构`;

    chart.clear();
    chart.setOption(
      {
        animation: false,
        tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { top: 0, textStyle: { fontSize: 11 } },
        grid: { left: 50, right: 20, top: 40, bottom: 28 },
        xAxis: { type: "category", data: tenors, axisLabel: { color: "#334155", fontSize: 10.5 } },
        yAxis: { type: "value", name: "$/t", nameTextStyle: { color: "#475569", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: cv.series.map((s, idx) => ({
          name: s.name,
          type: "line",
          smooth: 0.2,
          symbolSize: 6,
          lineStyle: { width: 2.5, color: idx === 0 ? "#2563eb" : "#0d9488" },
          itemStyle: { color: idx === 0 ? "#2563eb" : "#0d9488" },
          data: s.points.map((p) => p[1]),
          label: { show: true, position: idx === 0 ? "bottom" : "top", fontSize: 9.5, formatter: (p) => fmt(p.value, 0) },
        })),
      },
      true
    );

    if (strip) {
      const m3 = ind.pogo_m3_2026 || [];
      const hi = m3.length ? m3.reduce((a, b) => (b.pogo_c3 > a.pogo_c3 ? b : a), m3[0]) : null;
      const lo = m3.length ? m3.reduce((a, b) => (b.pogo_c3 < a.pogo_c3 ? b : a), m3[0]) : null;
      const lastM = m3.length ? m3[m3.length - 1] : null;
      strip.innerHTML = [
        `<span class="ustf-feed-chip">POGO 远期 Contango：连01 <b>+$${fmt(cv.series[0].points[0][1], 0)}/t</b> → 连12 <b>+$${fmt(cv.series[0].points[cv.series[0].points.length - 1][1], 0)}/t</b></span>`,
        hi && lo && lastM ? `<span class="ustf-feed-chip">2026 POGO 连3月均：高 ${hi.month} <b>+$${fmt(hi.pogo_c3, 0)}</b> → 低 ${lo.month} <b>$${fmt(lo.pogo_c3, 0)}</b> → ${lastM.month}(预) <b>${lastM.pogo_c3 >= 0 ? "+" : ""}$${fmt(lastM.pogo_c3, 1)}/t</b></span>` : "",
      ].join("");
    }
  }

  function renderIndoBpdpksStress() {
    const mode = sdState.idStressMode || "base";
    const chart = getSdChart("chartIndoStress");
    const chartEl = $("#chartIndoStress");
    const tblWrap = $("#idStressTableWrap");
    const tbody = $("#idStressTableBody");
    const strip = $("#idStressStrip");
    if (!chartEl) return;

    const HIST = [
      { yr: "2021", pol: "B30", rev: 72.5, exp: 52.0, sur: 19.0, bal: 25.7, gap: 4500, levy: "高位阶梯" },
      { yr: "2022", pol: "B30", rev: 35.7, exp: 34.7, sur: -0.6, bal: 25.1, gap: 4800, levy: "阶段免征" },
      { yr: "2023", pol: "B35", rev: 34.6, exp: 18.3, sur: 13.7, bal: 37.6, gap: 3600, levy: "常态化" },
      { yr: "2024", pol: "B35", rev: 28.4, exp: 29.4, sur: -3.3, bal: 35.4, gap: 4900, levy: "7.5%" },
      { yr: "2025F", pol: "B40", rev: 33.2, exp: 47.4, sur: -16.5, bal: 18.9, gap: 6000, levy: "8.2%" },
      { yr: "2026F", pol: "2H B50", rev: 45.4, exp: 45.5, sur: -2.4, bal: 16.5, gap: 5000, levy: "10.7%" },
      { yr: "2027F", pol: "全年 B50", rev: 67.0, exp: 61.8, sur: 2.9, bal: 19.4, gap: 6000, levy: "15.7%" },
    ];

    if (mode === "table") {
      chartEl.style.display = "none";
      if (tblWrap) tblWrap.style.display = "";
      if (tbody) {
        tbody.innerHTML = HIST.map((r) => `<tr>
          <td class="c"><b>${r.yr} (${r.pol})</b></td>
          <td class="r num">${fmt(r.rev, 1)}</td>
          <td class="r num">-${fmt(r.exp, 1)}</td>
          <td class="r num ${r.sur >= 0 ? "pos" : "neg"}">${r.sur >= 0 ? "+" : ""}${fmt(r.sur, 1)}</td>
          <td class="r num"><b>${fmt(r.bal, 1)}</b></td>
          <td class="r num">${fmt(r.gap, 0)}</td>
          <td class="r num">${r.levy}</td>
        </tr>`).join("");
      }
    } else {
      chartEl.style.display = "";
      if (tblWrap) tblWrap.style.display = "none";
      if (chart) {
        chart.clear();
        if (mode === "spot") {
          chart.setOption({
            animation: false,
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true },
            legend: { top: 0, textStyle: { fontSize: 10.5 } },
            grid: { left: 56, right: 20, top: 38, bottom: 28 },
            xAxis: { type: "category", data: ["2024–25 常规补贴期", "2026 年中现货倒挂", "2026F 压测假设", "2027F 压测假设"], axisLabel: { fontSize: 10.5, color: "#334155" } },
            yAxis: { type: "value", name: "IDR / Liter", nameTextStyle: { fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
            series: [
              { name: "印尼生柴 HIP FAME", type: "bar", barMaxWidth: 26, itemStyle: { color: "#0d9488", borderRadius: [3, 3, 0, 0] }, data: [13500, 14262, 14500, 15200] },
              { name: "印尼柴油 Solar CN48", type: "bar", barMaxWidth: 26, itemStyle: { color: "#0f2942", borderRadius: [3, 3, 0, 0] }, data: [8500, 17565, 9500, 9200] },
              {
                name: "需补贴价差 (FAME−柴油)",
                type: "line",
                symbolSize: 7,
                lineStyle: { color: "#dc2626", width: 2.3 },
                itemStyle: { color: "#dc2626" },
                data: [5000, -3303, 5000, 6000],
                markLine: { symbol: "none", silent: true, data: [{ yAxis: 0, lineStyle: { color: "#64748b", type: "dashed", width: 1.2 }, label: { formatter: "零补贴线", position: "insideEndTop", fontSize: 10 } }] },
              },
            ],
          }, true);
        } else {
          chart.setOption({
            animation: false,
            tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true },
            legend: { top: 0, textStyle: { fontSize: 10.5 } },
            grid: { left: 48, right: 44, top: 38, bottom: 26 },
            xAxis: { type: "category", data: HIST.map((r) => r.yr), axisLabel: { fontSize: 10.5, color: "#334155" } },
            yAxis: [
              { type: "value", name: "收支 (Rp tn)", nameTextStyle: { fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
              { type: "value", name: "期末余额 (Rp tn)", min: 0, max: 45, nameTextStyle: { fontSize: 10.5, color: "#2563eb" }, splitLine: { show: false } },
            ],
            series: [
              { name: "出口Levy收入 (Rp tn)", type: "bar", barMaxWidth: 18, itemStyle: { color: "#0d9488", borderRadius: [3, 3, 0, 0] }, data: HIST.map((r) => r.rev) },
              { name: "生柴补贴支出 (Rp tn)", type: "bar", barMaxWidth: 18, itemStyle: { color: "#f59e0b", borderRadius: [3, 3, 0, 0] }, data: HIST.map((r) => r.exp) },
              {
                name: "期末基金余额 (右轴)",
                type: "line",
                yAxisIndex: 1,
                smooth: 0.2,
                symbolSize: 6,
                lineStyle: { color: "#2563eb", width: 2.5 },
                itemStyle: { color: "#2563eb" },
                label: { show: true, position: "top", fontSize: 9.5, fontWeight: 700, color: "#1d4ed8", formatter: (p) => p.value },
                data: HIST.map((r) => r.bal),
              },
            ],
          }, true);
        }
      }
    }

    if (strip) {
      strip.innerHTML = [
        mode === "spot"
          ? `<span class="ustf-feed-chip" style="background:#f0fdf4;border-color:#bbf7d0;">2026 年中倒挂奇观：柴油 Solar CN48 <b>Rp 17,565/L</b> &gt; 生柴 FAME <b>Rp 14,262/L</b>（-3,303 Rp/L → 零补贴）</span>`
          : `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">野村压测结论：即使油价回落至 <b>Rp 5,000–6,000/L</b> 高补贴价差，平均 Levy 升至 <b>10.7%→15.7%</b> 即可使 2027F 转盈余 <b>+Rp 2.9tn</b></span>`,
        `<span class="ustf-feed-chip">历史回测：CPO 涨价幅度始终先于且大于出口 Levy 与化肥涨幅；B50 政策目标明确，治理端关注 DSI 监管定位</span>`,
      ].join("");
    }
  }

  function renderBrazilMonthlyDemandChart() {
    const br = sdState.data && sdState.data.br_id_monthly && sdState.data.br_id_monthly.brazil;
    const chart = getSdChart("chartBrazilMonthlyDemand");
    const strip = $("#brMonthlyStrip");
    if (!chart || !br || !br.metrics) return;

    const mKey = sdState.brMetric || "consumption";
    const agg = sdState.brAgg || "monthly";
    const mObj = br.metrics[mKey] || br.metrics.consumption;
    const sea = mObj[agg] || mObj.monthly;
    if (!sea) return;

    const isYtd = agg === "ytd";
    const cleanBrLbl = String(mObj.label || "").replace(/^生柴/, "");
    $("#brMainTitle").textContent = `🇧🇷 巴西生柴${cleanBrLbl}${isYtd ? "（年初至今累计 YTD）" : "（月度季节性）"} · ANP 2017–2026`;
    $("#brMainSub").textContent = `${mObj.unit} · 数据更新 ${br.as_of}（至 2026-10）· 2026 当年红线 vs 2024/2025 与近5年区间带`;

    chart.clear();
    chart.setOption(
      buildSeasonalChartOption(sea, {
        title: `巴西生柴${cleanBrLbl}${isYtd ? "累计" : ""}`,
        unit: mObj.unit,
        dec: 1,
        scale: !isYtd,
      }),
      true
    );

    if (strip) {
      const cur = (sea.years && sea.years["2026"]) || [];
      const y25 = (sea.years && sea.years["2025"]) || [];
      const lastP = cur.length ? cur[cur.length - 1] : null;
      const p25 = lastP ? y25.find((p) => p[0] === lastP[0]) : null;
      const yoy = lastP && p25 && p25[1] ? (((lastP[1] - p25[1]) / p25[1]) * 100).toFixed(1) : null;
      const ytdCur = ((mObj.ytd && mObj.ytd.years && mObj.ytd.years["2026"]) || []).slice(-1)[0];
      const ytd25 = ytdCur ? ((mObj.ytd.years["2025"] || []).find((p) => p[0] === ytdCur[0])) : null;
      const ytdYoy = ytdCur && ytd25 && ytd25[1] ? (((ytdCur[1] - ytd25[1]) / ytd25[1]) * 100).toFixed(1) : null;
      strip.innerHTML = [
        lastP ? `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">2026-${String(lastP[0]).padStart(2, "0")} ${isYtd ? "累计" : "当月"}：<b>${fmt(lastP[1], 1)} 千m³</b>${yoy !== null ? `（同比 ${Number(yoy) >= 0 ? "+" : ""}${yoy}%）` : ""}</span>` : "",
        ytdCur ? `<span class="ustf-feed-chip" style="background:#f0fdf4;border-color:#bbf7d0;">1–10月累计：<b>${fmt(ytdCur[1] / 1000, 2)} 百万m³</b>${ytdYoy !== null ? `（同比 <b>${Number(ytdYoy) >= 0 ? "+" : ""}${ytdYoy}%</b>）` : ""}</span>` : "",
        `<span class="ustf-feed-chip">官方数据源：巴西 ANP 月报（每月下旬定期更新）</span>`,
      ].join("");
    }
  }

  function renderBrazilFeedShareChart() {
    const br = sdState.data && sdState.data.br_id_monthly && sdState.data.br_id_monthly.brazil;
    const chart = getSdChart("chartBrazilFeedShare");
    const strip = $("#brShareStrip");
    if (!chart || !br) return;

    const mode = sdState.brShareMode || "history";
    if (mode === "history") {
      const hist = br.share_history || [];
      if (!hist.length) return;
      $("#brShareTitle").textContent = "🇧🇷 巴西生柴原料用量占比：豆油 vs 牛油 (2017–2026 全景)";
      $("#brShareSub").textContent = `ANP 官方月报 · ${hist[0].ym} ~ ${hist[hist.length - 1].ym}（共 ${hist.length} 个月连续实测）`;
      chart.clear();
      chart.setOption(
        {
          animation: false,
          tooltip: {
            trigger: "axis",
            confine: true,
            backgroundColor: "rgba(15,23,42,0.95)",
            textStyle: { color: "#f8fafc", fontSize: 12 },
            formatter: (ps) => {
              const r = hist[ps[0].dataIndex];
              if (!r) return "";
              const oth = r.sbo_pct != null && r.tallow_pct != null ? Math.max(0, 100 - r.sbo_pct - r.tallow_pct) : null;
              return `<b>🇧🇷 巴西 ANP · ${r.ym} 原料结构</b><br/>豆油占比：<b style="color:#93c5fd;">${fmt(r.sbo_pct, 2)}%</b><br/>牛油占比：<b style="color:#5eead4;">${fmt(r.tallow_pct, 2)}%</b>${oth != null ? `<br/>其他油脂（棕榈/废油/棉籽等）：<b style="color:#cbd5e1;">${fmt(oth, 2)}%</b>` : ""}`;
            },
          },
          legend: { type: "plain", top: 0, left: "center", textStyle: { fontSize: 11, color: "#334155" } },
          grid: { left: 50, right: 20, top: 54, bottom: 52 },
          dataZoom: [
            { type: "inside", start: 0, end: 100 },
            { type: "slider", height: 18, bottom: 6, borderColor: "#e2e8f0", fillerColor: "rgba(37,99,235,0.12)" },
          ],
          xAxis: { type: "category", data: hist.map((r) => r.ym), axisLine: { lineStyle: { color: "#cbd5e1" } }, axisLabel: { color: "#475569", fontSize: 10, interval: 11 } },
          yAxis: { type: "value", name: "占比 (%)", min: 0, max: 90, interval: 15, nameGap: 14, nameTextStyle: { color: "#64748b", fontSize: 10.5, align: "left", padding: [0, 0, 2, -24] }, axisLabel: { formatter: "{value}%", color: "#475569" }, splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" } } },
          series: [
            { name: "豆油占比 (%)", type: "line", smooth: 0.2, symbol: "none", lineStyle: { color: "#2563eb", width: 2.3 }, itemStyle: { color: "#2563eb" }, data: hist.map((r) => r.sbo_pct) },
            { name: "牛油占比 (%)", type: "line", smooth: 0.2, symbol: "none", lineStyle: { color: "#0d9488", width: 2.1 }, itemStyle: { color: "#0d9488" }, data: hist.map((r) => r.tallow_pct) },
          ],
        },
        true
      );
    } else {
      const isSbo = mode === "sbo_sea";
      const sea = isSbo ? br.sbo_share_seasonal : br.tallow_share_seasonal;
      if (!sea) return;
      $("#brShareTitle").textContent = isSbo ? "🇧🇷 巴西生柴豆油占比 · 季节性 (2023–2026)" : "🇧🇷 巴西生柴牛油占比 · 季节性 (2023–2026)";
      $("#brShareSub").textContent = `ANP 官方月报 · 数据更新 ${br.as_of}（至 2026-10）· 2026 当年红线 vs 2023–2025`;
      chart.clear();
      chart.setOption(
        buildSeasonalChartOption(sea, {
          title: isSbo ? "巴西生柴豆油占比" : "巴西生柴牛油占比",
          unit: "%",
          dec: 2,
          suffix: "%",
          compYears: ["2023", "2024", "2025"],
        }),
        true
      );
    }

    if (strip) {
      const last = (br.share_history || []).slice(-1)[0];
      const oth = last && last.sbo_pct != null && last.tallow_pct != null ? (100 - last.sbo_pct - last.tallow_pct) : null;
      strip.innerHTML = [
        last ? `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">2026-10 豆油占比 <b>${fmt(last.sbo_pct, 2)}%</b> · 牛油 <b>${fmt(last.tallow_pct, 2)}%</b>${oth != null ? ` · 其他油脂 <b>${fmt(oth, 2)}%</b>` : ""}</span>` : "",
        `<span class="ustf-feed-chip">2026 1–10月累计：豆油 <b>646.3 万m³ (73.15%)</b> · 牛油 <b>56.3 万m³ (6.37%)</b> / 总油 883.6 万m³</span>`,
      ].join("");
    }
  }

  function renderOtherMonthlyDemandChart() {
    const chart = getSdChart("chartOtherMonthlyDemand");
    const strip = $("#otherMonthlyStrip");
    if (!chart) return;

    const mode = sdState.otherMonthly;
    if (mode === "sg_mpa") {
      const rows = (sdState.data.monthly_demand_country || []).filter((r) => r.country_key === "sg_mpa");
      $("#otherMonthlyTitle").textContent = "🇸🇬 新加坡 MPA 月度船用生物燃料销量 (2026-01~11)";
      $("#otherMonthlySub").textContent = "Argus 追踪新加坡港 B24/B30/B100 船燃月度销量 (kt) · 亚洲 UCOME 边际需求第一风向标";
      chart.clear();
      chart.setOption(
        {
          animation: false,
          grid: { left: 50, right: 20, top: 42, bottom: 32 },
          tooltip: {
            trigger: "axis",
            confine: true,
            backgroundColor: "rgba(15,23,42,0.95)",
            textStyle: { color: "#f8fafc", fontSize: 12 },
            formatter: (ps) => {
              const r = rows[ps[0].dataIndex];
              if (!r) return "";
              return `<div style="max-width:310px;white-space:normal;"><b>🇸🇬 新加坡 MPA · ${r.ym}</b><br/>船用生物燃料销量：<b style="color:#93c5fd;">${fmt(r.val_primary, 1)} kt</b><br/><span style="color:#cbd5e1;font-size:11px;">${r.note}</span><br/><span style="color:#94a3b8;font-size:10.5px;">来源：${r.source}</span></div>`;
            },
          },
          xAxis: { type: "category", data: rows.map((r) => (r.val_primary == null ? `${r.ym}\n(仅出口)` : r.ym)), axisLabel: { color: "#334155", fontSize: 10, lineHeight: 13 } },
          yAxis: { type: "value", name: "千吨 (kt)", nameTextStyle: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          series: [
            {
              name: "新加坡船用生物燃料销量 (kt)",
              type: "bar",
              barMaxWidth: 28,
              data: rows.map((r) => ({
                value: r.val_primary,
                itemStyle: { color: r.ym === "2026-11" ? "#dc2626" : "#0284c7", borderRadius: [4, 4, 0, 0] },
              })),
              label: { show: true, position: "top", fontSize: 10, fontWeight: 700, color: "#0f2942", formatter: (p) => fmt(p.value, 1) },
            },
          ],
        },
        true
      );
      if (strip) {
        const tot = rows.reduce((s, r) => s + r.val_primary, 0);
        strip.innerHTML = [
          `<span class="ustf-feed-chip">2026 1–11月累计 <b>${fmt(tot, 1)} kt</b>（H1 424.3kt，11月飙至 <b>85.6kt</b> 创8个月新高）</span>`,
          `<span class="ustf-feed-chip">驱动：FuelEU Maritime 年末履约驱动欧洲船东集中补库</span>`,
        ].join("");
      }
    } else if (mode === "th_bio") {
      const thObj = sdState.data && sdState.data.global_monthly_additions && sdState.data.global_monthly_additions.thailand_b100;
      const thRows = (thObj && thObj.rows) || [];
      $("#otherMonthlyTitle").textContent = (thObj && thObj.title) || "🇹🇭 泰国生柴 (B100) 产消实证与 B5→B7 政策阶跃";
      $("#otherMonthlySub").textContent = `${(thObj && thObj.source) || "泰国 EPPO / DOEB + USDA GAIN"} · 单位：百万升 (mn L) 与工业耗棕 (千吨)`;
      if (!thRows.length) return;
      chart.clear();
      chart.setOption({
        animation: false,
        legend: { top: 0, textStyle: { fontSize: 11 } },
        grid: { left: 54, right: 50, top: 44, bottom: 34 },
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (ps) => {
            const r = thRows[ps[0].dataIndex];
            if (!r) return "";
            return `<div style="max-width:330px;white-space:normal;"><b>🇹🇭 泰国 · ${r.year}（${r.mandate}）</b><br/>B100 产量：<b>${fmt(r.prod_mnl, 0)} mn L</b><br/>B100 国内消费：<b style="color:#86efac;">${fmt(r.cons_mnl, 0)} mn L</b>（约 ${fmt(r.cons_mnl * 0.088, 1)} 万吨）<br/>${r.cpo_ind_kt != null ? `USDA PSD 工业棕榈油消费：<b style="color:#fcd34d;">${fmt(r.cpo_ind_kt, 0)} kt</b><br/>` : ""}<span style="color:#cbd5e1;font-size:11px;">${r.note}</span></div>`;
          },
        },
        xAxis: { type: "category", data: thRows.map((r) => `${r.year}\n(${r.mandate})`), axisLabel: { color: "#334155", fontSize: 10, lineHeight: 13 } },
        yAxis: [
          { type: "value", name: "百万升 (mn L)", min: 1000, max: 2100, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          { type: "value", name: "工业耗棕 kt", min: 900, max: 1600, splitLine: { show: false } },
        ],
        series: [
          { name: "B100 产量 (mn L)", type: "bar", barMaxWidth: 22, itemStyle: { color: "#93c5fd", borderRadius: [3, 3, 0, 0] }, data: thRows.map((r) => r.prod_mnl) },
          { name: "B100 国内消费 (mn L)", type: "bar", barMaxWidth: 22, itemStyle: { color: "#0d9488", borderRadius: [3, 3, 0, 0] }, data: thRows.map((r) => ({ value: r.cons_mnl, itemStyle: { color: r.year === "2026f" ? "#dc2626" : "#0d9488" } })), label: { show: true, position: "top", fontSize: 9.8, fontWeight: 700, color: "#0f2942", formatter: (p) => fmt(p.value, 0) } },
          { name: "工业耗棕 (kt·右轴)", type: "line", yAxisIndex: 1, symbolSize: 7, lineStyle: { color: "#d97706", width: 2.4 }, itemStyle: { color: "#d97706" }, data: thRows.map((r) => r.cpo_ind_kt) },
        ],
      }, true);
      if (strip) {
        strip.innerHTML = [
          `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">EPPO/DOEB 实测跃升：2025 B5 日均 <b>3.33–3.49 mn L/d</b> → 2026 3月14日 B7 后 1–8月日均产量跳至 <b>4.83 mn L/d (+22%)</b></span>`,
          `<span class="ustf-feed-chip">4月起收紧 CPO 出口管制保供生柴 · 兼 2026 年 5–10 月对欧出口 SAF <b>92 kt</b>（欧盟第3大外部来源）</span>`,
        ].join("");
      }
    } else if (mode === "sea_trio") {
      const seaObj = sdState.data && sdState.data.global_monthly_additions && sdState.data.global_monthly_additions.sea_palm_trio;
      const seaRows = (seaObj && seaObj.rows) || [];
      $("#otherMonthlyTitle").textContent = (seaObj && seaObj.title) || "🌴 东南亚棕榈油生柴三强联动：印尼 B50 × 泰国 B7 × 马来 B10";
      $("#otherMonthlySub").textContent = `${(seaObj && seaObj.source) || "翡翠AI MCP (USDA PSD)"} · 三国工业耗棕堆叠 (万吨) vs 三国总出口余量 (右轴)`;
      if (!seaRows.length) return;
      chart.clear();
      chart.setOption({
        animation: false,
        legend: { top: 0, textStyle: { fontSize: 10.5 } },
        grid: { left: 54, right: 54, top: 44, bottom: 34 },
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (ps) => {
            const r = seaRows[ps[0].dataIndex];
            if (!r) return "";
            return `<div style="max-width:340px;white-space:normal;"><b>🌴 东南亚三强 · MY ${r.my}</b><br/>🇮🇩 印尼工业/生柴耗棕：<b>${fmt(r.id_ind_wt, 0)} 万吨</b><br/>🇲🇾 马来工业/生柴耗棕：<b>${fmt(r.my_ind_wt, 1)} 万吨</b><br/>🇹🇭 泰国工业/生柴耗棕：<b>${fmt(r.th_ind_wt, 1)} 万吨</b><br/>三强合计工业耗棕：<b style="color:#86efac;">${fmt(r.trio_ind_wt, 1)} 万吨</b>（占总产 <b>${fmt(r.ind_share_pct, 1)}%</b>）<br/>三强合计棕榈油出口：<b style="color:#fca5a5;">${fmt(r.trio_exp_wt, 1)} 万吨</b></div>`;
          },
        },
        xAxis: { type: "category", data: seaRows.map((r) => `${r.my}\n(耗棕占产${fmt(r.ind_share_pct, 1)}%)`), axisLabel: { color: "#334155", fontSize: 10.2, lineHeight: 13 } },
        yAxis: [
          { type: "value", name: "工业耗棕 (万吨)", max: 2400, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          { type: "value", name: "三强总出口 (万吨)", min: 3400, max: 4400, splitLine: { show: false } },
        ],
        series: [
          { name: "🇮🇩 印尼 (B40→B50)", type: "bar", stack: "sea", barMaxWidth: 40, itemStyle: { color: "#0d9488" }, data: seaRows.map((r) => r.id_ind_wt) },
          { name: "🇲🇾 马来 (B10+油脂化工)", type: "bar", stack: "sea", barMaxWidth: 40, itemStyle: { color: "#2563eb" }, data: seaRows.map((r) => r.my_ind_wt) },
          { name: "🇹🇭 泰国 (B5→B7)", type: "bar", stack: "sea", barMaxWidth: 40, itemStyle: { color: "#d97706", borderRadius: [3, 3, 0, 0] }, data: seaRows.map((r) => r.th_ind_wt), label: { show: true, position: "top", fontSize: 10, fontWeight: 700, color: "#0f2942", formatter: (p) => `${fmt(seaRows[p.dataIndex].trio_ind_wt, 0)}` } },
          { name: "三强总出口余量 (右轴)", type: "line", yAxisIndex: 1, symbolSize: 8, lineStyle: { color: "#dc2626", width: 2.6 }, itemStyle: { color: "#dc2626" }, data: seaRows.map((r) => r.trio_exp_wt), label: { show: true, position: "top", fontSize: 10, fontWeight: 700, color: "#b91c1c", formatter: (p) => fmt(p.value, 0) } },
        ],
      }, true);
      if (strip) {
        strip.innerHTML = [
          `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">2026/27 核心剪刀差：三强工业耗棕首破 <b>2,050 万吨（占总产 30.0%）</b>，直接把三强总出口由 4,172 万吨压至 <b>3,880 万吨（-292 万吨）</b></span>`,
          `<span class="ustf-feed-chip">数据直采翡翠AI MCP (usda_psd_balance)：印 1,560 + 马 350 + 泰 140 万吨</span>`,
        ].join("");
      }
    } else if (mode === "kr_rfs") {
      const krObj = sdState.data && sdState.data.global_monthly_additions && sdState.data.global_monthly_additions.south_korea_rfs;
      const krRows = (krObj && krObj.rows) || [];
      $("#otherMonthlyTitle").textContent = (krObj && krObj.title) || "🇰🇷 韩国 RFS 生柴需求演变与掺混阶梯";
      $("#otherMonthlySub").textContent = `${(krObj && krObj.source) || "MOTIE / KBA / IEA-AMF"} · 年供应量 (千kl) 与法定 RFS 掺混率 (%)`;
      if (!krRows.length) return;
      chart.clear();
      chart.setOption({
        animation: false,
        legend: { top: 0, textStyle: { fontSize: 11 } },
        grid: { left: 54, right: 46, top: 44, bottom: 34 },
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (ps) => {
            const r = krRows[ps[0].dataIndex];
            if (!r) return "";
            return `<div style="max-width:320px;white-space:normal;"><b>🇰🇷 韩国 · ${r.year}</b><br/>生柴供应/产销：<b>${fmt(r.vol_kkl, 0)} 千kl</b>（约 ${fmt(r.vol_kkl * 0.088, 1)} 万吨）<br/>RFS 法定掺混率：<b style="color:#fca5a5;">${fmt(r.rfs_pct, 2)}%</b><br/><span style="color:#cbd5e1;font-size:11px;">${r.note}</span></div>`;
          },
        },
        xAxis: { type: "category", data: krRows.map((r) => r.year), axisLabel: { color: "#334155", fontSize: 10.5 } },
        yAxis: [
          { type: "value", name: "千kl (kL)", min: 500, max: 1500, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          { type: "value", name: "RFS %", min: 2.5, max: 5.5, axisLabel: { formatter: "{value}%" }, splitLine: { show: false } },
        ],
        series: [
          { name: "生柴产销量 (千kl)", type: "bar", barMaxWidth: 30, itemStyle: { color: "#4f46e5", borderRadius: [4, 4, 0, 0] }, data: krRows.map((r) => ({ value: r.vol_kkl, itemStyle: { color: r.year === "2027E" ? "#dc2626" : "#4f46e5" } })), label: { show: true, position: "top", fontSize: 9.8, fontWeight: 700, color: "#1e1b4b", formatter: (p) => fmt(p.value, 0) } },
          { name: "RFS 强制掺混率 (%)", type: "line", yAxisIndex: 1, step: "middle", symbolSize: 7, lineStyle: { color: "#d97706", width: 2.4 }, itemStyle: { color: "#d97706" }, data: krRows.map((r) => r.rfs_pct), label: { show: true, position: "top", fontSize: 9.5, color: "#b45309", formatter: (p) => `${fmt(p.value, 1)}%` } },
        ],
      }, true);
      if (strip) {
        strip.innerHTML = [
          `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">${krObj.policy_note}</span>`,
          `<span class="ustf-feed-chip">原料结构 (KBA/USDA)：棕榈油及 PFAD <b>~68%</b> · 废油 UCO/动物油 <b>~27%</b>（2027 升至 4.5% 新增需求 ~14万kl）</span>`,
        ].join("");
      }
    } else if (mode === "ar_bio") {
      const arObj = sdState.data && sdState.data.global_monthly_additions && sdState.data.global_monthly_additions.argentina_monthly_2026;
      const arRows = (arObj && arObj.rows) || [];
      $("#otherMonthlyTitle").textContent = "🇦🇷 阿根廷月度生柴国内消费 (B7.5→B10)、产量与出口 (2026-01~10)";
      $("#otherMonthlySub").textContent = `${(arObj && arObj.source) || "阿根廷能源部 + INDEC"} · 单位：千吨 (kt) · 91%–98.4% 内销流向炼厂强制掺混`;
      if (!arRows.length) return;
      chart.clear();
      chart.setOption({
        animation: false,
        legend: { top: 0, textStyle: { fontSize: 11 } },
        grid: { left: 50, right: 20, top: 44, bottom: 34 },
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (ps) => {
            const r = arRows[ps[0].dataIndex];
            if (!r) return "";
            return `<div style="max-width:320px;white-space:normal;"><b>🇦🇷 阿根廷 · ${r.ym}</b><br/>国内销售 (B7.5 掺混为主)：<b style="color:#86efac;">${r.dom_kt != null ? fmt(r.dom_kt, 1) + " kt" : "待补录"}</b>${r.corte_pct != null ? `（炼厂占比 ${fmt(r.corte_pct, 1)}%）` : ""}<br/>月度出口 (INDEC)：<b style="color:#fcd34d;">${fmt(r.exp_kt, 1)} kt</b><br/>月度总产量：<b style="color:#93c5fd;">${r.prod_kt != null ? fmt(r.prod_kt, 1) + " kt" : "待补录"}</b><br/><span style="color:#cbd5e1;font-size:11px;">${r.note}</span></div>`;
          },
        },
        xAxis: { type: "category", data: arRows.map((r) => (r.dom_kt == null ? `${r.ym}\n(仅出口)` : r.ym)), axisLabel: { color: "#334155", fontSize: 10, lineHeight: 13 } },
        yAxis: { type: "value", name: "千吨 (kt)", splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [
          { name: "国内销售 (kt)", type: "bar", stack: "ar", barMaxWidth: 26, itemStyle: { color: "#0d9488" }, data: arRows.map((r) => r.dom_kt) },
          { name: "生柴出口 (kt)", type: "bar", stack: "ar", barMaxWidth: 26, itemStyle: { color: "#d97706", borderRadius: [3, 3, 0, 0] }, data: arRows.map((r) => r.exp_kt) },
          { name: "月度总产量 (kt)", type: "line", symbolSize: 6, lineStyle: { color: "#2563eb", width: 2.5 }, itemStyle: { color: "#2563eb" }, data: arRows.map((r) => r.prod_kt), label: { show: true, position: "top", fontSize: 9.5, color: "#1d4ed8", formatter: (p) => (p.value != null ? fmt(p.value, 0) : "") } },
        ],
      }, true);
      if (strip) {
        const sumP = arRows.reduce((s, r) => s + (r.prod_kt || 0), 0);
        const sumD = arRows.reduce((s, r) => s + (r.dom_kt || 0), 0);
        const sumE = arRows.reduce((s, r) => s + (r.exp_kt || 0), 0);
        strip.innerHTML = [
          `<span class="ustf-feed-chip" style="background:#f0fdf4;border-color:#bbf7d0;">1–9月累计产量 <b>${fmt(sumP, 1)} kt</b> · 国内消费 <b>${fmt(sumD, 1)} kt</b>（2025全年 833kt）· 1–10月出口 <b>${fmt(sumE, 1)} kt</b></span>`,
          `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">政策突破：2026年12月底立法将强制掺混率由 <b>B7.5 → B10</b>，2027 国内豆油生柴消费预计再增 25–30 万吨</span>`,
        ].join("");
      }
    } else if (mode === "ca_imp") {
      const rows = (sdState.data.monthly_demand_country || []).filter((r) => r.country_key === "ca_imp");
      $("#otherMonthlyTitle").textContent = "🇨🇦 加拿大 StatCan 月度生柴进口需求 (2025-01~2026-09)";
      $("#otherMonthlySub").textContent = "翡翠AI海关实测 (HS 3826，kt) · 联邦 CFR + BC 省低碳法规驱动夏秋刚需峰值";
      chart.clear();
      chart.setOption(
        {
          animation: false,
          grid: { left: 48, right: 50, top: 44, bottom: 32 },
          tooltip: {
            trigger: "axis",
            confine: true,
            backgroundColor: "rgba(15,23,42,0.95)",
            textStyle: { color: "#f8fafc", fontSize: 12 },
            formatter: (ps) => {
              const r = rows[ps[0].dataIndex];
              if (!r) return "";
              return `<b>🇨🇦 加拿大 · ${r.ym}</b><br/>生柴进口：<b>${fmt(r.val_primary, 1)} kt</b>（$${fmt(r.val_secondary, 1)}M）<br/><span style="color:#93c5fd;font-size:11px;">${r.note}</span>`;
            },
          },
          xAxis: { type: "category", data: rows.map((r) => r.ym), axisLabel: { color: "#334155", fontSize: 10, interval: 2 } },
          yAxis: [
            { type: "value", name: "千吨 (kt)", nameTextStyle: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
            { type: "value", name: "百万美元", nameTextStyle: { color: "#d97706", fontSize: 11 }, splitLine: { show: false } },
          ],
          series: [
            { name: "月度进口量 (kt)", type: "bar", data: rows.map((r) => r.val_primary), itemStyle: { color: "#7c3aed", borderRadius: [3, 3, 0, 0] } },
            { name: "进口额 MUSD (右轴)", type: "line", yAxisIndex: 1, symbolSize: 5, data: rows.map((r) => r.val_secondary), itemStyle: { color: "#d97706" }, lineStyle: { width: 2 } },
          ],
        },
        true
      );
      if (strip) {
        const y26 = rows.filter((r) => r.ym.startsWith("2026-")).reduce((s, r) => s + r.val_primary, 0);
        strip.innerHTML = [
          `<span class="ustf-feed-chip">2026 前9月累计进口 <b>${fmt(y26, 1)} kt</b>（7月 <b>34.4kt</b> 创2年新高）</span>`,
          `<span class="ustf-feed-chip">季节性极强：冬季低温转用 RD/HVO，5–9月 FAME 集中放量</span>`,
        ].join("");
      }
    } else {
      const mpob = (sdState.data.mpob_monthly || []).filter((r) => !r.is_forecast && r.ym >= "2025-01");
      $("#otherMonthlyTitle").textContent = "🇲🇾 马来西亚 MPOB 月度国内棕榈油消费与库存 (2025–2026-11)";
      $("#otherMonthlySub").textContent = "翡翠AI MPOB 官方实绩 (万吨) · B15 推进支撑国内消费稳步走高，11月生柴出口环比激增 +233%";
      chart.clear();
      chart.setOption(
        {
          animation: false,
          legend: { top: 0, textStyle: { fontSize: 11 } },
          grid: { left: 50, right: 50, top: 44, bottom: 32 },
          tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
          xAxis: { type: "category", data: mpob.map((r) => r.ym), axisLabel: { color: "#334155", fontSize: 10, interval: 2 } },
          yAxis: [
            { type: "value", name: "国内消费 (万吨)", nameTextStyle: { color: "#0d9488", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
            { type: "value", name: "期末库存 (万吨)", nameTextStyle: { color: "#163a5f", fontSize: 11 }, splitLine: { show: false } },
          ],
          series: [
            { name: "国内消费含生柴 (万吨)", type: "bar", data: mpob.map((r) => r.domestic_consumption), itemStyle: { color: "#0d9488", borderRadius: [3, 3, 0, 0] } },
            { name: "期末库存 (万吨，右轴)", type: "line", yAxisIndex: 1, symbolSize: 5, data: mpob.map((r) => r.ending_stocks), itemStyle: { color: "#163a5f" }, lineStyle: { width: 2.2 } },
          ],
        },
        true
      );
      if (strip) {
        const last = mpob[mpob.length - 1];
        strip.innerHTML = [
          last ? `<span class="ustf-feed-chip">${last.ym} 国内消费 <b>${fmt(last.domestic_consumption, 1)} 万吨</b> · 期末库存 <b>${fmt(last.ending_stocks, 1)} 万吨</b></span>` : "",
          `<span class="ustf-feed-chip">MPOB 官方生柴出口：2026-09 2.9kt → 10月 5.4kt → 11月跃升至 <b>18.0kt (+233% MoM)</b></span>`,
        ].join("");
      }
    }
  }

  function renderSc27ScenarioMatrix() {
    const mode = sdState.sc27Mode || "base";
    const chart = getSdChart("chartSc27Feedstock");
    const tb = $("#sc27TableBody");
    const strip = $("#sc27Strip");
    if (!tb || !chart) return;

    const SCENARIOS = {
      bear: {
        label: "保守情景（政策打折 / SRE 放大）",
        rows: [
          { reg: "🇮🇩 印尼", driver: "B50 执行率 ~70%（资金/物流约束）", palm: 55, sbo: 0, rso: 0, waste: 0 },
          { reg: "🇺🇸 美国", driver: "RVO 92亿但 SRE 豁免放大，45Z 缓增", palm: 0, sbo: 45, rso: 10, waste: -15 },
          { reg: "🇧🇷 巴西", driver: "维持 B15 缓推 B16，仅柴油自然增速", palm: 0, sbo: 25, rso: 0, waste: 5 },
          { reg: "🇦🇷 阿根廷", driver: "B10 阶梯分期落地，内需温和增长", palm: 0, sbo: 18, rso: 0, waste: 0 },
          { reg: "🇹🇭 泰国", driver: "B7 全年稳态运行（防通胀微调）", palm: 10, sbo: 0, rso: 0, waste: 0 },
          { reg: "🇪🇺🇬🇧 欧英", driver: "RED III + UK SAF 5.485% 刚性托底", palm: 0, sbo: 0, rso: 4, waste: 28 },
          { reg: "🇰🇷 韩国", driver: "RFS 4.0%→4.5% 法定阶跃", palm: 8, sbo: 0, rso: 0, waste: 3 },
        ],
      },
      base: {
        label: "基准情景（法定政策按期推进）",
        rows: [
          { reg: "🇮🇩 印尼", driver: "B50 全年化（按 85% 达标率测算）", palm: 140, sbo: 0, rso: 0, waste: 0 },
          { reg: "🇺🇸 美国", driver: "2027 RVO 92.0 亿 + 45Z 排除海外废油", palm: 0, sbo: 95, rso: 25, waste: -20 },
          { reg: "🇧🇷 巴西", driver: "B15→B16 落地（豆油占比 ~73%）", palm: 0, sbo: 55, rso: 0, waste: 15 },
          { reg: "🇦🇷 阿根廷", driver: "2026-12 立法 B7.5→B10 全年兑现", palm: 0, sbo: 28, rso: 0, waste: 0 },
          { reg: "🇹🇭 泰国", driver: "B7 全年化（2026-03 启动 → 2027 全年）", palm: 20, sbo: 0, rso: 0, waste: 0 },
          { reg: "🇪🇺🇬🇧 欧英", driver: "德/荷取消双倍计数 + 英 SAF 提标", palm: 0, sbo: 0, rso: 10, waste: 35 },
          { reg: "🇰🇷 韩国", driver: "RFS 4.0%→4.5%（棕榈/PFAD ~68%）", palm: 10, sbo: 0, rso: 0, waste: 4 },
        ],
      },
      bull: {
        label: "强政策情景（各国满额强执行）",
        rows: [
          { reg: "🇮🇩 印尼", driver: "B50 近 100% 满额执行（配额全兑现）", palm: 215, sbo: 0, rso: 0, waste: 0 },
          { reg: "🇺🇸 美国", driver: "92 亿硬补老币见底缺口，压榨冲顶", palm: 0, sbo: 135, rso: 40, waste: -15 },
          { reg: "🇧🇷 巴西", driver: "B16 全面提前落地 + 柴油稳增", palm: 0, sbo: 70, rso: 0, waste: 20 },
          { reg: "🇦🇷 阿根廷", driver: "B10 满产运行 + 出口配额全用", palm: 0, sbo: 35, rso: 0, waste: 0 },
          { reg: "🇹🇭 泰国", driver: "B7 满额 + Bangchak SAF 复产扩量", palm: 25, sbo: 0, rso: 0, waste: 10 },
          { reg: "🇪🇺🇬🇧 欧英", driver: "RED III 强履约 + HVO/SAF 双爆发", palm: 0, sbo: 0, rso: 15, waste: 45 },
          { reg: "🇰🇷 韩国", driver: "RFS 4.5% + 船燃/SAF 提前放量", palm: 15, sbo: 0, rso: 0, waste: 6 },
        ],
      },
    };

    const sc = SCENARIOS[mode] || SCENARIOS.base;
    const tot = { palm: 0, sbo: 0, rso: 0, waste: 0 };
    sc.rows.forEach((r) => {
      tot.palm += r.palm; tot.sbo += r.sbo; tot.rso += r.rso; tot.waste += r.waste;
    });
    const grand = tot.palm + tot.sbo + tot.rso + tot.waste;

    const calcTotals = (k) => {
      const rs = SCENARIOS[k].rows;
      return {
        palm: rs.reduce((s, r) => s + r.palm, 0),
        sbo: rs.reduce((s, r) => s + r.sbo, 0),
        rso: rs.reduce((s, r) => s + r.rso, 0),
        waste: rs.reduce((s, r) => s + r.waste, 0),
      };
    };
    const cBear = calcTotals("bear"), cBase = calcTotals("base"), cBull = calcTotals("bull");
    const keys = [cBear, cBase, cBull];

    chart.clear();
    chart.setOption({
      animation: false,
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
      legend: { type: "plain", top: 0, left: "center", itemGap: 10, textStyle: { fontSize: 10.5, color: "#334155" } },
      grid: { left: 50, right: 20, top: 52, bottom: 32 },
      xAxis: { type: "category", data: ["保守情景", "基准情景", "强政策情景"], axisLine: { lineStyle: { color: "#cbd5e1" } }, axisLabel: { color: "#1e293b", fontSize: 11, fontWeight: 700 } },
      yAxis: { type: "value", name: "净增万吨", nameGap: 14, nameTextStyle: { color: "#64748b", fontSize: 10.5, align: "left", padding: [0, 0, 2, -24] }, splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" } } },
      series: [
        { name: "🌴 棕榈油 (CPO)", type: "bar", stack: "sc", barMaxWidth: 46, itemStyle: { color: "#0d9488" }, data: keys.map((k) => k.palm) },
        { name: "🫘 豆油 (SBO)", type: "bar", stack: "sc", barMaxWidth: 46, itemStyle: { color: "#2563eb" }, data: keys.map((k) => k.sbo) },
        { name: "🌼 菜籽油 (RSO)", type: "bar", stack: "sc", barMaxWidth: 46, itemStyle: { color: "#d97706" }, data: keys.map((k) => k.rso) },
        {
          name: "♻️ 废油/动物油",
          type: "bar",
          stack: "sc",
          barMaxWidth: 46,
          itemStyle: { color: "#7c3aed", borderRadius: [4, 4, 0, 0] },
          data: keys.map((k) => k.waste),
          label: {
            show: true,
            position: "top",
            fontSize: 11,
            fontWeight: 700,
            color: "#0f2942",
            formatter: (p) => {
              const k = keys[p.dataIndex];
              return `+${k.palm + k.sbo + k.rso + k.waste} 万吨`;
            },
          },
        },
      ],
    }, true);

    const fmtDelta = (v) => (v === 0 ? "—" : (v > 0 ? `+${v}` : `${v}`));
    tb.innerHTML = sc.rows.map((r) => {
      const sum = r.palm + r.sbo + r.rso + r.waste;
      return `<tr>
        <td><b>${r.reg}</b></td>
        <td style="font-size:11px;color:#475569;">${r.driver}</td>
        <td class="r num ${r.palm > 0 ? "pos" : ""}">${fmtDelta(r.palm)}</td>
        <td class="r num ${r.sbo > 0 ? "pos" : ""}">${fmtDelta(r.sbo)}</td>
        <td class="r num ${r.rso > 0 ? "pos" : ""}">${fmtDelta(r.rso)}</td>
        <td class="r num ${r.waste > 0 ? "pos" : (r.waste < 0 ? "neg" : "")}">${fmtDelta(r.waste)}</td>
        <td class="r num pos"><b>+${sum}</b></td>
      </tr>`;
    }).join("") + `<tr style="background:#f1f5f9;border-top:2px solid #94a3b8;">
      <td colspan="2"><b>${sc.label} · 全球净增合计 (万吨)</b></td>
      <td class="r num pos"><b>+${tot.palm}</b></td>
      <td class="r num pos"><b>+${tot.sbo}</b></td>
      <td class="r num pos"><b>+${tot.rso}</b></td>
      <td class="r num"><b>${fmtDelta(tot.waste)}</b></td>
      <td class="r num" style="color:#b91c1c;"><b>+${grand} 万吨</b></td>
    </tr>`;

    if (strip) {
      strip.innerHTML = [
        `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">当前「${sc.label}」2027 净增原料 <b>+${grand} 万吨</b>：豆油 <b>+${tot.sbo}</b> · 棕榈油 <b>+${tot.palm}</b> · 菜油 <b>+${tot.rso}</b></span>`,
        `<span class="ustf-feed-chip">核心弹性：印尼 B50 执行率（+55~+215 万吨）与美国 45Z 豆油替代（+45~+135 万吨）主导 80%+ 边际波动</span>`,
        `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">外资投行基准对照：野村 2027F 印尼生柴净增 <b>+201 万吨</b>（印马库存跌至 3.23 Mt）· 摩根大通美国 2026 SRE 基准 <b>1.4B / LTM 缺口 1.2B RINs</b></span>`,
      ].join("");
    }
  }

  function renderBrazilAnnualChart() {
    const brRows = sdState.data.brazil_annual || [];
    const brChart = getSdChart("chartBrazilAnnual");
    if (!brChart || !brRows.length) return;
    brChart.setOption(
      {
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.94)",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (ps) => {
            const r = brRows[ps[0].dataIndex];
            return `<div style="max-width:340px;white-space:normal;">
              <b>🇧🇷 巴西 ${r.year_label}（强制掺混：${r.mandate}）</b><br/>
              生柴年度需求：<b>${fmt(r.demand_bnl, 2)} 十亿升</b>（约 ${fmt(r.demand_mt, 2)} 百万吨）<br/>
              豆油原料投料：<b>${fmt(r.sbo_bnl, 2)} 十亿升</b><br/>
              豆油占生柴原料比例：<b style="color:#fca5a5;">${fmt(r.sbo_share_pct, 1)}%</b><br/>
              <div style="margin-top:4px;color:#93c5fd;font-size:11px;">${r.note}</div>
              <div style="margin-top:3px;color:#94a3b8;font-size:10.5px;">来源：${r.source}</div>
            </div>`;
          },
        },
        legend: { type: "plain", top: 2, textStyle: { fontSize: 11.5 } },
        grid: { left: 52, right: 54, top: 56, bottom: 44 },
        xAxis: {
          type: "category",
          data: brRows.map((r) => `${r.year_label}\n${r.mandate}`),
          axisLabel: { interval: 0, color: "#334155", fontSize: 9.5, lineHeight: 13 },
        },
        yAxis: [
          { type: "value", name: "十亿升 (bn L)", max: 15, nameTextStyle: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          { type: "value", name: "豆油占比 (%)", min: 40, max: 82, nameTextStyle: { color: "#b91c1c", fontSize: 11 }, axisLabel: { formatter: "{value}%" }, splitLine: { show: false } },
        ],
        series: [
          {
            name: "生柴年度总需求 (bn L)",
            type: "bar",
            barMaxWidth: 22,
            data: brRows.map((r) => r.demand_bnl),
            itemStyle: { color: "#15803d", borderRadius: [3, 3, 0, 0] },
            label: { show: true, position: "insideTop", distance: 4, fontSize: 9.5, fontWeight: 700, color: "#ffffff", formatter: (p) => fmt(p.value, 1) },
          },
          {
            name: "豆油原料耗量 (bn L)",
            type: "bar",
            barMaxWidth: 22,
            data: brRows.map((r) => r.sbo_bnl),
            itemStyle: { color: "#d97706", borderRadius: [3, 3, 0, 0] },
          },
          {
            name: "豆油占生柴原料比例 % (右轴)",
            type: "line",
            yAxisIndex: 1,
            symbolSize: 8,
            z: 10,
            data: brRows.map((r) => r.sbo_share_pct),
            itemStyle: { color: "#dc2626" },
            lineStyle: { width: 2.8 },
            label: {
              show: true,
              position: "top",
              distance: 6,
              fontSize: 10,
              fontWeight: 700,
              color: "#b91c1c",
              backgroundColor: "rgba(255,255,255,0.88)",
              padding: [1, 3],
              borderRadius: 3,
              formatter: (p) => `${fmt(p.value, 1)}%`,
            },
          },
        ],
      },
      true
    );
  }

  function applyMonthlyCountryFilter() {
    const sel = sdState.monthlyCountry;
    $$("#sdtab-monthly .mc-section").forEach((el) => {
      const tag = el.dataset.mcSec;
      el.style.display = sel === "ALL" || sel === tag ? "" : "none";
    });
    setTimeout(resizeSdCharts, 50);
  }

  function renderDiesel2026Chart() {
    const allRows = sdState.data.diesel_demand_2026 || [];
    const rows = sdState.diesel2026Mode === "top5" ? allRows.filter((r) => r.is_top5 === 1) : allRows;
    const chart = getSdChart("chartDiesel2026Yoy");
    if (!chart || !rows.length) return;
    chart.clear();
    chart.setOption(
      {
        animation: false,
        tooltip: {
          trigger: "axis",
          confine: true,
          axisPointer: { type: "shadow" },
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (ps) => {
            const r = rows[ps[0].dataIndex];
            if (!r) return "";
            const ytdStr = r.ytd_yoy_pct >= 0 ? `+${fmt(r.ytd_yoy_pct, 1)}%` : `${fmt(r.ytd_yoy_pct, 1)}%`;
            const mStr = r.monthly_yoy_pct === null || r.monthly_yoy_pct === undefined ? "--" : (r.monthly_yoy_pct >= 0 ? `+${fmt(r.monthly_yoy_pct, 1)}%` : `${fmt(r.monthly_yoy_pct, 1)}%`);
            return `<div style="max-width:360px;white-space:normal;">
              <b>${r.region_zh}</b>（${r.period_label}）<br/>
              2026 累计同比：<b style="color:${r.ytd_yoy_pct >= 0 ? "#86efac" : "#fca5a5"};">${ytdStr}</b> · 最新当月同比：<b>${mStr}</b><br/>
              <div style="margin-top:4px;color:#cbd5e1;font-size:11px;">运行特征：${r.level_note}</div>
              <div style="margin-top:4px;color:#93c5fd;font-size:11px;">生柴传导：${r.biodiesel_implication}</div>
            </div>`;
          },
        },
        legend: { type: "plain", top: 2, textStyle: { fontSize: 11.5 } },
        grid: { left: 54, right: 26, top: 48, bottom: 42 },
        xAxis: {
          type: "category",
          data: rows.map((r) => `${r.region_zh}\n(${r.period_label.replace("2026年", "")})`),
          axisLabel: { interval: 0, color: "#1e293b", fontSize: 11, fontWeight: 600, lineHeight: 15 },
        },
        yAxis: {
          type: "value",
          name: "同比 (%)",
          min: -16,
          max: 14,
          nameTextStyle: { color: "#64748b", fontSize: 11 },
          axisLabel: { formatter: "{value}%", color: "#475569" },
          splitLine: { lineStyle: { color: "#f1f5f9" } },
        },
        series: [
          {
            name: "2026 累计同比 (%)",
            type: "bar",
            barMaxWidth: 36,
            data: rows.map((r) => ({
              value: r.ytd_yoy_pct,
              itemStyle: {
                color: r.ytd_yoy_pct >= 0 ? "#15803d" : "#dc2626",
                borderRadius: r.ytd_yoy_pct >= 0 ? [4, 4, 0, 0] : [0, 0, 4, 4],
              },
              label: {
                show: true,
                position: r.ytd_yoy_pct >= 0 ? "top" : "bottom",
                distance: 4,
                fontSize: 11,
                fontWeight: 700,
                color: r.ytd_yoy_pct >= 0 ? "#166534" : "#991b1b",
                formatter: r.ytd_yoy_pct >= 0 ? `+${fmt(r.ytd_yoy_pct, 1)}%` : `${fmt(r.ytd_yoy_pct, 1)}%`,
              },
            })),
            markLine: {
              symbol: "none",
              data: [
                { yAxis: 0, lineStyle: { color: "#334155", width: 1.2 }, label: { show: false } },
                { yAxis: -1.6, lineStyle: { color: "#2563eb", type: "dashed", width: 1.6 }, label: { formatter: "OECD 整体累计 -1.6%", position: "insideStartBottom", color: "#1d4ed8", fontSize: 10.5, fontWeight: 600, backgroundColor: "rgba(255,255,255,0.88)", padding: [1, 4], borderRadius: 3 } },
              ],
            },
          },
          {
            name: "最新当月同比 (%)",
            type: "bar",
            barMaxWidth: 22,
            data: rows.map((r) => ({
              value: r.monthly_yoy_pct,
              itemStyle: {
                color: r.monthly_yoy_pct === null ? "transparent" : r.monthly_yoy_pct >= 0 ? "#86efac" : "#fca5a5",
                borderColor: r.monthly_yoy_pct === null ? "transparent" : r.monthly_yoy_pct >= 0 ? "#16a34a" : "#ef4444",
                borderWidth: 1,
                borderRadius: (r.monthly_yoy_pct || 0) >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3],
              },
              label: {
                show: r.monthly_yoy_pct !== null && r.monthly_yoy_pct !== undefined,
                position: (r.monthly_yoy_pct || 0) >= 0 ? "top" : "bottom",
                distance: 4,
                fontSize: 10,
                color: "#475569",
                formatter: r.monthly_yoy_pct === null || r.monthly_yoy_pct === undefined ? "" : (r.monthly_yoy_pct >= 0 ? `+${fmt(r.monthly_yoy_pct, 1)}%` : `${fmt(r.monthly_yoy_pct, 1)}%`),
              },
            })),
          },
        ],
      },
      true
    );
  }

  // ==================== US MONTHLY 4-SUBTAB SUITE ====================
  function renderUsConsSuite() {
    const um = sdState.data && sdState.data.us_monthly;
    const cons = um && um.consumption;
    if (!cons) return;
    const fKey = sdState.usConsFuel || "bdrd";
    const uKey = sdState.usConsUnit || "wt";
    const uLbl = uKey === "wt" ? "万吨" : "千桶";
    const dec = uKey === "wt" ? 1 : 0;
    const fObj = cons[fKey] || cons.bdrd;
    const seaVol = fObj[uKey] || fObj.wt;

    // Auto-linked blend ratio (diesel -> bdrd blend, gasoline -> ethanol blend)
    const blendKey = fObj.blend ? fKey : (fKey === "gasoline" ? "ethanol" : "bdrd");
    const blendObj = cons[blendKey] || cons.bdrd;
    const seaBlend = blendObj.blend;

    const FUEL_TITLES = { bdrd: "BD+RD 合计", bd: "传统生柴 (BD)", rd: "可再生柴油 (RD)", diesel: "成品柴油", ethanol: "燃料乙醇", gasoline: "成品汽油" };
    const BLEND_TITLES = { bdrd: "BD+RD 添加比例", bd: "BD 添加比例", rd: "RD 添加比例", ethanol: "乙醇添加比例" };
    const fTitle = FUEL_TITLES[fKey] || fObj.label;
    const bTitle = BLEND_TITLES[blendKey] || `${blendObj.label}添加比例`;

    $("#usConsVolTitle").textContent = `🇺🇸 美国 ${fTitle} 月度消费 · 5年季节性 (${uLbl})`;
    $("#usConsVolSub").textContent = `EIA PSM 官方月报 · 更新 ${fObj.as_of || ""} · 2026红线 vs 2024/2025 & 近5年区间`;
    const cVol = getSdChart("chartUsConsVol");
    if (cVol && seaVol) {
      cVol.clear();
      cVol.setOption(buildSeasonalChartOption(seaVol, { title: `美国${fTitle}月度消费`, unit: uLbl, dec }), true);
    }

    const cBl = getSdChart("chartUsConsBlend");
    if (cBl && seaBlend) {
      $("#usConsBlendTitle").textContent = `🇺🇸 美国 ${bTitle} · 5年季节性 (%)`;
      $("#usConsBlendSub").textContent = `与左侧自动联动 · 生物燃料占对应成品油总消费比例 (%)`;
      cBl.clear();
      cBl.setOption(buildSeasonalChartOption(seaBlend, { title: `美国${bTitle}`, unit: "%", dec: 2, suffix: "%" }), true);
    }

    // Parallel 12-month data table (2025 vs 2026) + YTD summary row
    $("#usConsTblTitle").textContent = `📊 美国 ${fTitle} · 2025 vs 2026 月度消费 (${uLbl}) 与 ${bTitle} 明细表`;
    $("#usConsTh26").textContent = `2026消费 (${uLbl})`;
    $("#usConsTh25").textContent = `2025同期 (${uLbl})`;
    $("#usConsThAvg").textContent = `近5年均值 (${uLbl})`;

    const toMap = (pts) => { const m = {}; (pts || []).forEach((p) => { m[p[0]] = p[1]; }); return m; };
    const m26 = toMap(seaVol && seaVol.years && seaVol.years["2026"]);
    const m25 = toMap(seaVol && seaVol.years && seaVol.years["2025"]);
    const bAvg = {};
    ((seaVol && seaVol.band) || []).forEach((b) => { bAvg[b[0]] = b[3]; });
    const bl26 = toMap(seaBlend && seaBlend.years && seaBlend.years["2026"]);
    const bl25 = toMap(seaBlend && seaBlend.years && seaBlend.years["2025"]);

    const curArr = (seaVol && seaVol.years && seaVol.years["2026"]) || [];
    const lastV = curArr.slice(-1)[0];
    const lastMonth = lastV ? lastV[0] : 0;
    const ytd26 = curArr.reduce((s, p) => s + p[1], 0);
    const ytd25 = curArr.reduce((s, p) => s + (m25[p[0]] || 0), 0);
    const ytdAvg = curArr.reduce((s, p) => s + (bAvg[p[0]] || 0), 0);
    const ytdYoyNum = ytd25 ? (((ytd26 - ytd25) / ytd25) * 100) : null;
    const ytdYoy = ytdYoyNum !== null ? ytdYoyNum.toFixed(1) : null;
    const bl26Vals = curArr.map((p) => bl26[p[0]]).filter((v) => v != null);
    const bl25Vals = curArr.map((p) => bl25[p[0]]).filter((v) => v != null);
    const bl26Avg = bl26Vals.length ? bl26Vals.reduce((a, b) => a + b, 0) / bl26Vals.length : null;
    const bl25Avg = bl25Vals.length ? bl25Vals.reduce((a, b) => a + b, 0) / bl25Vals.length : null;

    const tbody = $("#usConsTableBody");
    if (tbody) {
      const monthRows = Array.from({ length: 12 }, (_, i) => {
        const m = i + 1;
        const v26 = m26[m], v25 = m25[m];
        const yoy = v26 != null && v25 ? (((v26 - v25) / v25) * 100) : null;
        const yoyCls = yoy != null ? (yoy >= 0 ? "pos" : "neg") : "";
        const hi = m === lastMonth ? ' style="background:#fef2f2;"' : "";
        return `<tr${hi}>
          <td class="c"><b>${m}月</b>${m === lastMonth ? ' <span class="badge badge-us" style="font-size:9.5px;padding:1px 4px;">最新</span>' : ""}</td>
          <td class="r num"><b>${v26 != null ? fmt(v26, dec) : "--"}</b></td>
          <td class="r num">${v25 != null ? fmt(v25, dec) : "--"}</td>
          <td class="r num ${yoyCls}"><b>${yoy != null ? (yoy >= 0 ? "+" : "") + fmt(yoy, 1) + "%" : "--"}</b></td>
          <td class="r num">${bAvg[m] != null ? fmt(bAvg[m], dec) : "--"}</td>
          <td class="r num"><b>${bl26[m] != null ? fmt(bl26[m], 2) + "%" : "--"}</b></td>
          <td class="r num">${bl25[m] != null ? fmt(bl25[m], 2) + "%" : "--"}</td>
        </tr>`;
      });
      if (lastMonth > 0) {
        const ytdCls = ytdYoyNum !== null ? (ytdYoyNum >= 0 ? "pos" : "neg") : "";
        monthRows.push(`<tr style="background:#f1f5f9;border-top:2px solid #94a3b8;">
          <td class="c"><b>1–${lastMonth}月 YTD</b></td>
          <td class="r num"><b>${fmt(ytd26, dec)}</b></td>
          <td class="r num"><b>${fmt(ytd25, dec)}</b></td>
          <td class="r num ${ytdCls}"><b>${ytdYoy !== null ? (Number(ytdYoy) >= 0 ? "+" : "") + ytdYoy + "%" : "--"}</b></td>
          <td class="r num"><b>${fmt(ytdAvg, dec)}</b></td>
          <td class="r num"><b>${bl26Avg != null ? fmt(bl26Avg, 2) + "% 均" : "--"}</b></td>
          <td class="r num"><b>${bl25Avg != null ? fmt(bl25Avg, 2) + "% 均" : "--"}</b></td>
        </tr>`);
      }
      tbody.innerHTML = monthRows.join("");
    }

    const volStrip = $("#usConsVolStrip");
    if (volStrip && lastV) {
      volStrip.innerHTML = [
        `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">2026-${String(lastV[0]).padStart(2, "0")}：<b>${fmt(lastV[1], dec)} ${uLbl}</b></span>`,
        `<span class="ustf-feed-chip" style="background:#f0fdf4;border-color:#bbf7d0;">1–${lastV[0]}月累计：<b>${fmt(ytd26, dec)} ${uLbl}</b>${ytdYoy !== null ? `（同比 <b>${Number(ytdYoy) >= 0 ? "+" : ""}${ytdYoy}%</b>）` : ""}</span>`,
      ].join("");
    }
    const blStrip = $("#usConsBlendStrip");
    const blArr = (seaBlend && seaBlend.years && seaBlend.years["2026"]) || [];
    const lastB = blArr.slice(-1)[0];
    if (blStrip && lastB) {
      const b25v = bl25[lastB[0]];
      blStrip.innerHTML = [
        `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">最新添加比例 (${lastB[0]}月)：<b>${fmt(lastB[1], 2)}%</b>${b25v != null ? `（2025同期 ${fmt(b25v, 2)}%，${lastB[1] >= b25v ? "+" : ""}${fmt(lastB[1] - b25v, 2)}pct）` : ""}</span>`,
      ].join("");
    }
  }

  function renderUsRvoTables() {
    const rvo = sdState.data && sdState.data.us_monthly && sdState.data.us_monthly.rvo_d4;
    if (!rvo) return;
    const tb = $("#usRvoTableBody");
    if (tb) {
      tb.innerHTML = (rvo.rvo_2026_2027 || []).map((r) => `<tr${r.highlight ? ' style="background:#eff6ff;"' : ""}>
        <td><b>${r.category}</b></td>
        <td class="r num">${fmt(r.vol_2026, 2)}</td>
        <td class="r num">${fmt(r.vol_2027, 2)}</td>
        <td class="r num">${fmt(r.sre_2026, 2)}</td>
        <td class="r num">${fmt(r.sre_2027, 2)}</td>
        <td class="r num"><b>${fmt(r.total_2026, 2)}</b></td>
        <td class="r num"><b style="color:#b91c1c;">${fmt(r.total_2027, 2)}</b></td>
      </tr>`).join("");
    }
    const rStrip = $("#usRvoStrip");
    if (rStrip) {
      const p = rvo.d4_pacing;
      const chips = [
        `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">BBD (D4) 最终义务：2026 <b>9.07 bn</b> → 2027 <b>9.20 bn</b>（含 SRE 重分配 0.21 / 0.25 bn）</span>`,
        `<span class="ustf-feed-chip">总 RVO 义务从 2025 <b>22.33 bn</b> 跃升至 2026 <b>26.81 bn</b> / 2027 <b>27.02 bn</b></span>`,
      ];
      if (p) {
        const gapTone = p.net_gap_vs_prorata_bn >= 0 ? "background:#ecfdf5;border-color:#a7f3d0;" : "background:#fffbeb;border-color:#fde68a;";
        const gapSign = p.net_gap_vs_prorata_bn >= 0 ? "+" : "";
        chips.push(
          `<span class="ustf-feed-chip" style="${gapTone}">${p.as_of} D4序时进度：净可用 <b>${fmt(p.ytd_net_bn, 2)}</b> / 序时 <b>${fmt(p.ytd_rvo_prorata_bn, 2)} bn</b>（<b>${gapSign}${fmt(p.net_gap_vs_prorata_bn, 2)} bn</b> · 国产 <b>${fmt(p.domestic_share_pct, 1)}%</b> / 进口 <b>${fmt(p.import_share_pct, 1)}%</b>）</span>`
        );
      }
      rStrip.innerHTML = chips.join("");
    }
    renderUsD4BalTable();
    if (window.ZpApp && typeof window.ZpApp.renderUsRinBalance === "function") {
      setTimeout(() => {
        window.ZpApp.renderUsRinBalance();
        const ch = window.echarts && window.echarts.getInstanceByDom(document.getElementById("chartUsRinBank"));
        if (ch) ch.resize();
      }, 40);
    }
  }

  function renderUsD4BalTable() {
    const rvo = sdState.data && sdState.data.us_monthly && sdState.data.us_monthly.rvo_d4;
    const tb = $("#usD4BalTableBody");
    if (!tb || !rvo) return;
    const yr = sdState.usD4BalYear || "2026";
    const rows = (rvo.d4_balance_table || []).filter((r) => yr === "all" || r.ym.startsWith(yr));
    tb.innerHTML = rows.map((r) => `<tr>
      <td class="c"><b>${r.ym}</b></td>
      <td class="r num">${fmt(r.y25_gen, 2)}</td>
      <td class="r num">${fmt(r.y25_ret, 2)}</td>
      <td class="r num"><b>${fmt(r.y25_avail, 2)}</b></td>
      <td class="r num ${r.y25_stock < 0 ? "neg" : ""}">${fmt(r.y25_stock, 2)}</td>
      <td class="r num"><b>${fmt(r.y26_gen, 2)}</b></td>
      <td class="r num">${fmt(r.y26_ret, 2)}</td>
      <td class="r num">${fmt(r.y26_demo, 2)}</td>
      <td class="r num"><b style="color:#1d4ed8;">${fmt(r.y26_avail, 2)}</b></td>
      <td class="r num"><b style="color:#047857;">${fmt(r.y26_stock, 2)}</b></td>
    </tr>`).join("");
  }

  function renderUsFeedRightChart() {
    const fs = sdState.data && sdState.data.us_monthly && sdState.data.us_monthly.feedstocks;
    const chart = getSdChart("chartUsFeedShares");
    const strip = $("#usFeedTRStrip");
    if (!chart || !fs) return;

    if (sdState.usFeedTR === "cats") {
      const rows = fs.cat_summary || [];
      $("#usFeedTRTitle").textContent = "🇺🇸 美国生柴原料分类汇总：BD+RD产量 vs 植物油 / 动物油&UCO (2021–2026-09)";
      $("#usFeedTRSub").textContent = "万吨 · 直观对比植物油与动物油/UCO两大原料池的此消彼长";
      chart.clear();
      chart.setOption({
        animation: false,
        tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { top: 0, textStyle: { fontSize: 11 } },
        grid: { left: 48, right: 20, top: 40, bottom: 48 },
        dataZoom: [{ type: "inside", start: 40, end: 100 }, { type: "slider", height: 16, bottom: 4 }],
        xAxis: { type: "category", data: rows.map((r) => r.ym), axisLabel: { color: "#475569", fontSize: 10 } },
        yAxis: { type: "value", name: "万吨", splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [
          { name: "BD+RD总投料", type: "bar", barMaxWidth: 14, itemStyle: { color: "rgba(37,99,235,0.28)", borderRadius: [2, 2, 0, 0] }, data: rows.map((r) => r.bdrd) },
          { name: "植物油", type: "line", smooth: 0.2, symbol: "none", lineStyle: { width: 2.3, color: "#d97706" }, itemStyle: { color: "#d97706" }, data: rows.map((r) => r.vegoil) },
          { name: "动物油&UCO", type: "line", smooth: 0.2, symbol: "none", lineStyle: { width: 2.3, color: "#0d9488" }, itemStyle: { color: "#0d9488" }, data: rows.map((r) => r.anim_uco) },
          { name: "回收油", type: "line", smooth: 0.2, symbol: "none", lineStyle: { width: 1.8, color: "#7c3aed" }, itemStyle: { color: "#7c3aed" }, data: rows.map((r) => r.recycled) },
        ],
      }, true);
      const last = rows[rows.length - 1];
      if (strip && last) {
        strip.innerHTML = `<span class="ustf-feed-chip">${last.ym}：总投料 <b>${fmt(last.bdrd, 1)} 万吨</b>（植物油 <b>${fmt(last.vegoil, 1)}</b> · 动物油&amp;UCO <b>${fmt(last.anim_uco, 1)}</b> · 回收油 <b>${fmt(last.recycled, 1)}</b>）</span>`;
      }
      return;
    }

    const rows = fs.shares || [];
    $("#usFeedTRTitle").textContent = "🇺🇸 美国生柴各原料月度占比连续走势 (2021–2026-09)";
    $("#usFeedTRSub").textContent = "豆油 / 牛羊油 / UCO / 玉米油 / 菜油 / 鸡鸭油占比 (%) · 底部滑块可自由缩放时段";
    const defs = [
      { k: "sbo", n: "豆油占比", c: "#d97706" },
      { k: "tallow", n: "牛羊油占比", c: "#059669" },
      { k: "uco", n: "UCO占比", c: "#dc2626" },
      { k: "dco", n: "玉米油占比", c: "#0284c7" },
      { k: "canola", n: "菜油占比", c: "#2563eb" },
      { k: "poultry", n: "鸡鸭油占比", c: "#7c3aed" },
    ];
    chart.clear();
    chart.setOption({
      animation: false,
      tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
      legend: { type: "plain", top: 0, left: "center", itemGap: 10, textStyle: { fontSize: 10.5, color: "#334155" } },
      grid: { left: 48, right: 18, top: 54, bottom: 48 },
      dataZoom: [{ type: "inside", start: 40, end: 100 }, { type: "slider", height: 16, bottom: 4 }],
      xAxis: { type: "category", data: rows.map((r) => r.ym), axisLine: { lineStyle: { color: "#cbd5e1" } }, axisLabel: { color: "#475569", fontSize: 10 } },
      yAxis: { type: "value", name: "%", min: 0, max: 50, interval: 10, nameGap: 14, nameTextStyle: { color: "#64748b", fontSize: 10.5, align: "left", padding: [0, 0, 2, -20] }, axisLabel: { formatter: "{value}%" }, splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" } } },
      series: defs.map((d) => ({
        name: d.n, type: "line", smooth: 0.2, symbol: "none", lineStyle: { width: 2.1, color: d.c }, itemStyle: { color: d.c }, data: rows.map((r) => (r[d.k] !== undefined ? r[d.k] : null)),
      })),
    }, true);
    const last = rows[rows.length - 1];
    if (strip && last) {
      strip.innerHTML = `<span class="ustf-feed-chip">${last.ym} 占比：豆油 <b>${fmt(last.sbo, 1)}%</b> · 牛羊油 <b>${fmt(last.tallow, 1)}%</b> · UCO <b>${fmt(last.uco, 1)}%</b> · 玉米油 <b>${fmt(last.dco, 1)}%</b> · 菜油 <b>${fmt(last.canola, 1)}%</b></span>`;
    }
  }

  function renderUsFeedDrilldown() {
    const fs = sdState.data && sdState.data.us_monthly && sdState.data.us_monthly.feedstocks;
    if (!fs || !fs.drilldown) return;
    const key = sdState.usFeedDrill || "sbo";
    const obj = fs.drilldown[key] || fs.drilldown.sbo;
    $("#usFeedDrillTitle").textContent = `🇺🇸 核心原料作物年度三联透视：${obj.label} — 当月 × 累计 × 15年同比增幅`;
    $("#usFeedDrillH1").textContent = `${obj.label} · 当月用量 (10月–9月季节性，万吨)`;
    $("#usFeedDrillH2").textContent = `${obj.label} · 累计用量 (10月–9月 YTD，万吨)`;
    $("#usFeedDrillH3").textContent = `${obj.label} · 11/12–25/26 作物年度累计与同比`;

    const cMon = getSdChart("chartUsFeedDrillMon");
    if (cMon && obj.monthly) {
      cMon.clear();
      cMon.setOption(buildSeasonalChartOption(obj.monthly, { title: `${obj.label}当月用量`, unit: "万吨", dec: 1, compact: true }), true);
    }
    const cYtd = getSdChart("chartUsFeedDrillYtd");
    if (cYtd && obj.ytd) {
      cYtd.clear();
      cYtd.setOption(buildSeasonalChartOption(obj.ytd, { title: `${obj.label}累计用量`, unit: "万吨", dec: 1, scale: false, compact: true }), true);
    }
    const cYoy = getSdChart("chartUsFeedDrillYoy");
    const cyRows = (obj.crop_yoy && obj.crop_yoy.rows) || [];
    if (cYoy && cyRows.length) {
      cYoy.clear();
      cYoy.setOption({
        animation: false,
        tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { type: "plain", top: 0, left: "center", itemGap: 10, textStyle: { fontSize: 10.5, color: "#334155" } },
        grid: { left: 48, right: 46, top: 54, bottom: 26 },
        xAxis: { type: "category", data: cyRows.map((r) => r.cy), axisLine: { lineStyle: { color: "#cbd5e1" } }, axisLabel: { color: "#475569", fontSize: 9.5, interval: 1 } },
        yAxis: [
          { type: "value", name: "万吨", nameGap: 14, nameTextStyle: { color: "#64748b", fontSize: 10, align: "left", padding: [0, 0, 2, -20] }, splitLine: { lineStyle: { color: "#e2e8f0", type: "dashed" } }, axisLabel: { fontSize: 10 } },
          { type: "value", name: "同比%", nameGap: 14, nameTextStyle: { color: "#0f766e", fontSize: 10, align: "right", padding: [0, -18, 2, 0] }, axisLabel: { formatter: "{value}%", fontSize: 10 }, splitLine: { show: false } },
        ],
        series: [
          { name: "10–9月累计(万吨)", type: "bar", barMaxWidth: 18, itemStyle: { color: "#2563eb", borderRadius: [3, 3, 0, 0] }, data: cyRows.map((r) => r.val) },
          { name: "同比增幅(%)", type: "line", yAxisIndex: 1, smooth: 0.25, symbolSize: 5, lineStyle: { color: "#0f766e", width: 2 }, itemStyle: { color: "#0f766e" }, data: cyRows.map((r) => r.yoy_pct) },
        ],
      }, true);
    }
    const strip = $("#usFeedDrillStrip");
    const lastCy = cyRows.slice(-1)[0];
    const lastMon = ((obj.monthly && obj.monthly.years && obj.monthly.years[obj.monthly.current_label]) || []).slice(-1)[0];
    if (strip && lastCy) {
      strip.innerHTML = [
        lastMon ? `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">25/26 9月当月：<b>${fmt(lastMon[1], 1)} 万吨</b></span>` : "",
        `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">25/26 全作物年度 (10–9月) 累计：<b>${fmt(lastCy.val, 1)} 万吨</b>（同比 <b>${lastCy.yoy_pct != null ? (lastCy.yoy_pct >= 0 ? "+" : "") + fmt(lastCy.yoy_pct, 1) + "%" : "--"}</b>）</span>`,
      ].join("");
    }
  }

  function renderUsOpsSuite() {
    const ops = sdState.data && sdState.data.us_monthly && sdState.data.us_monthly.epa_ops;
    if (!ops) return;
    const sKey = sdState.usEpaSea || "d4_gen";
    const uKey = sdState.usEpaUnit || "wt";
    const isRin = sKey === "d4_gen" || sKey === "d6_gen";
    const sea = isRin ? ops.seasonal[sKey] : (ops.seasonal[sKey] && ops.seasonal[sKey][uKey]);
    const uLbl = isRin ? "百万RINs" : (uKey === "wt" ? "万吨" : "百万加仑");

    const titleMap = { d4_gen: "EPA D4 当月生成量", d6_gen: "EPA D6 当月生成量", bd_prod: "美国 BD 国内当月产量", rd_prod: "美国 RD 国内当月产量", saf_prod: "美国 SAF 国内当月产量" };
    const epaLastYm = ((ops.ops_table_wt && ops.ops_table_wt[0] && ops.ops_table_wt[0].ym) || "2026-11");
    $("#usEpaSeaTitle").textContent = `🇺🇸 ${titleMap[sKey] || sKey} · 5年季节性 (${uLbl})`;
    $("#usEpaSeaSub").textContent = `EPA EMTS 官方月报（至 ${epaLastYm}）· 仅展示本土产量与生成量（进出口归口「美国贸易流」）`;
    const cSea = getSdChart("chartUsEpaSeason");
    if (cSea && sea) {
      cSea.clear();
      cSea.setOption(buildSeasonalChartOption(sea, { title: titleMap[sKey], unit: uLbl, dec: 1 }), true);
      const curArr = (sea.years && sea.years[sea.current_label]) || [];
      const lastP = curArr.slice(-1)[0];
      const strip = $("#usEpaSeaStrip");
      if (strip && lastP) {
        strip.innerHTML = `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">最新 (${sea.current_label} · ${sea.x_labels[lastP[0] - 1] || lastP[0] + "月"})：<b>${fmt(lastP[1], 1)} ${uLbl}</b></span>`;
      }
    }

    // Parallel monthly ops table
    const tblRows = (uKey === "wt" ? ops.ops_table_wt : ops.ops_table_mgal) || [];
    const yr = sdState.usOpsYear || "2026";
    const filt = tblRows.filter((r) => yr === "all" || r.ym.startsWith(yr));
    const uTxt = uKey === "wt" ? "万吨" : "百万加仑";
    $("#usOpsTblTitle").textContent = `📋 美国生柴月度产量、产能与开机率并行明细表 (2025-01 ~ ${epaLastYm} · ${uTxt})`;
    $("#usOpsThBd").textContent = `BD (${uTxt})`;
    $("#usOpsThRd").textContent = `RD (${uTxt})`;
    $("#usOpsThBdrd").textContent = `BD+RD (${uTxt})`;
    $("#usOpsThSaf").textContent = `SAF (${uTxt})`;
    $("#usOpsThTot").textContent = `BD+RD+SAF`;
    $("#usOpsThCapBd").textContent = `BD月产能`;
    $("#usOpsThCapRd").textContent = `RD月产能`;

    const tb = $("#usOpsTableBody");
    if (tb) {
      tb.innerHTML = filt.map((r) => `<tr>
        <td class="c"><b>${r.ym}</b></td>
        <td class="r num">${fmt(r.bd, 1)}</td>
        <td class="r num">${fmt(r.rd, 1)}</td>
        <td class="r num"><b>${fmt(r.bdrd, 1)}</b></td>
        <td class="r num">${fmt(r.saf, 2)}</td>
        <td class="r num"><b style="color:#1d4ed8;">${fmt(r.total, 1)}</b></td>
        <td class="r num">${fmt(r.cap_bd, 1)}</td>
        <td class="r num"><b style="color:${r.util_bd >= 85 ? "#15803d" : "#334155"};">${r.util_bd != null ? fmt(r.util_bd, 1) + "%" : "--"}</b></td>
        <td class="r num">${fmt(r.cap_rd, 1)}</td>
        <td class="r num"><b style="color:${r.util_rd >= 75 ? "#15803d" : "#334155"};">${r.util_rd != null ? fmt(r.util_rd, 1) + "%" : "--"}</b></td>
      </tr>`).join("");
    }
  }

  function switchUsMonthlySub(sub) {
    sdState.usMonthlySub = sub;
    $$("#usMonthlySubSwitch .seg-btn").forEach((b) => b.classList.toggle("active", b.dataset.usm === sub));
    ["cons", "rvo", "feed", "ops"].forEach((k) => {
      const el = $(`#usm-${k}`);
      if (el) el.style.display = k === sub ? "" : "none";
    });
    if (sub === "cons") renderUsConsSuite();
    else if (sub === "rvo") { renderUsD4MonthlyChart(); renderUsRvoTables(); renderUsSreSensitivity(); }
    else if (sub === "feed") { renderUsTfEiaFeedChart(); renderUsFeedRightChart(); renderUsFeedDrilldown(); renderUsFeedSiphoning(); }
    else if (sub === "ops") { renderUsOpsSuite(); renderUsTfHeatmapOrUtil(); renderUsCapLedger(); }
    setTimeout(resizeSdCharts, 50);
  }

  function renderUsSreSensitivity() {
    const mode = sdState.usSreMode || "base";
    const chart = getSdChart("chartUsSreSens");
    const tbody = $("#usSreSensBody");
    const strip = $("#usSreSensStrip");
    if (!chart) return;

    const sreMap = { low: 0.8, base: 1.4, high: 2.0 };
    const sreVal = sreMap[mode] != null ? sreMap[mode] : 1.4;
    const rvoGross = 25.95; // GS 2026 expected gross RVO baseline (~25.9-26.0B RINs)
    const ltmGen = 23.35; // JPM SRE-adjusted baseline LTM net generation implied (25.95 - 1.4 - 1.2 = 23.35)
    const effRvoNoRealloc = Number((rvoGross - sreVal).toFixed(2));
    const reallocAdd = Number((sreVal * 0.7).toFixed(2)); // GS RFS Set 2: 70% partial reallocation
    const effRvoSet2 = Number((rvoGross - sreVal + reallocAdd).toFixed(2));
    const gapNoRealloc = Number((ltmGen - effRvoNoRealloc).toFixed(2));
    const gapSet2 = Number((ltmGen - effRvoSet2).toFixed(2));
    const ytdGap = Number((-1.7 + (sreVal - 1.4) * 0.3).toFixed(2)); // Fixed 30% net SRE sensitivity under 70% reallocation

    chart.clear();
    chart.setOption({
      animation: false,
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true },
      legend: { top: 0, textStyle: { fontSize: 10.5 } },
      grid: { left: 48, right: 16, top: 36, bottom: 28 },
      xAxis: { type: "category", data: ["LTM 净RIN生成", "有效RVO (无重分配)", "有效RVO (Set 2 70%重分配)", "Set 2 下净缺口"], axisLabel: { fontSize: 10, color: "#334155" } },
      yAxis: { type: "value", name: "十亿 RINs", nameTextStyle: { fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
      series: [{
        name: "十亿 RINs",
        type: "bar",
        barMaxWidth: 36,
        data: [
          { value: ltmGen, itemStyle: { color: "#163a5f", borderRadius: [3, 3, 0, 0] } },
          { value: effRvoNoRealloc, itemStyle: { color: "#64748b", borderRadius: [3, 3, 0, 0] } },
          { value: effRvoSet2, itemStyle: { color: "#d97706", borderRadius: [3, 3, 0, 0] } },
          { value: gapSet2, itemStyle: { color: gapSet2 < 0 ? "#dc2626" : "#0d9488", borderRadius: gapSet2 < 0 ? [0, 0, 3, 3] : [3, 3, 0, 0] } },
        ],
        label: { show: true, position: "top", fontSize: 10, fontWeight: 700, formatter: (p) => `${p.value > 0 && p.dataIndex === 3 ? "+" : ""}${fmt(p.value, 2)}B` },
      }],
    }, true);

    if (tbody) {
      const rows = [
        { k: "2026 EPA 预期总 RVO (高盛)", a: `${fmt(rvoGross, 2)}B`, b: `${fmt(rvoGross, 2)}B`, n: "较 2025 ~22.15B 大幅跃升 (+17%)" },
        { k: "小炼厂豁免 (SRE) 情景假设", a: `-${fmt(sreVal, 2)}B`, b: `-${fmt(sreVal * 0.3, 2)}B (重分配 +${fmt(reallocAdd, 2)}B)`, n: "RFS Set 2 对 2023–25 豁免实施 70% 部分重分配" },
        { k: "实际有效合规 RVO 底线", a: `${fmt(effRvoNoRealloc, 2)}B`, b: `${fmt(effRvoSet2, 2)}B`, n: "转移至大型非豁免炼厂履约，托底 RIN 与豆油" },
        { k: "LTM 净 RIN 供需差 (生成 23.35B)", a: `${gapNoRealloc >= 0 ? "+" : ""}${fmt(gapNoRealloc, 2)}B`, b: `${gapSet2 >= 0 ? "+" : ""}${fmt(gapSet2, 2)}B`, n: "2016 年来首次持续低于 RVO（JPM 基准 LTM -1.2B / YTD -1.7B）" },
      ];
      tbody.innerHTML = rows.map((r, idx) => `<tr>
        <td><b>${r.k}</b></td>
        <td class="r num">${r.a}</td>
        <td class="r num ${idx === 3 ? "neg" : ""}">${r.b}</td>
        <td style="font-size:11.5px;color:#475569;">${r.n}</td>
      </tr>`).join("");
    }
    if (strip) {
      strip.innerHTML = [
        `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">当前情景 SRE <b>${fmt(sreVal, 1)}B</b> → Set 2 70%重分配后 LTM 缺口 <b>${fmt(gapSet2, 2)}B RINs</b>（YTD 估算 ${fmt(ytdGap, 2)}B）</span>`,
        `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">供给端硬助攻：美国 BBD 进口从 2024 <b>911 MMg</b> → 2025 186 MMg → 2026 YTD 仅 <b>59 MMg</b>（近乎归零）</span>`,
        `<span class="ustf-feed-chip">核心重估催化：<b>2028 年 RVO 明朗化</b>（决定 2027 后高利润能否持续；落地时间表尚待 EPA 明确）</span>`,
      ].join("");
    }
  }

  function renderUsFeedSiphoning() {
    const chart = getSdChart("chartUsSiphoning");
    const tbody = $("#usSiphonTableBody");
    const strip = $("#usSiphonStrip");
    if (!chart) return;

    const ITEMS = [
      { name: "豆油 (SBO)", cur: 61, low: 26, peak: 61, note: "2026-06 追平 2024-08 历史峰值 61%（高盛全年口径 40%→~55%）" },
      { name: "玉米油 (DCO)", cur: 78, low: 52, peak: 114, note: "45Z 享最高税抵 ($0.74–0.85/USG)，4 月峰值一度达 114%" },
      { name: "动物油脂 (Tallow)", cur: 106, low: 76, peak: 106, note: "4–6 月连续 96%/94%/106%，超 100% 依赖澳/巴进口补缺" },
      { name: "菜籽油 (Canola)", cur: 196, low: 120, peak: 196, note: "几乎 2 倍于美国本土产量，高度绑定加拿大 USMCA 进口" },
    ];

    chart.clear();
    chart.setOption({
      animation: false,
      tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true },
      grid: { left: 96, right: 34, top: 26, bottom: 26 },
      xAxis: { type: "value", name: "%", max: 220, axisLabel: { formatter: "{value}%" }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
      yAxis: { type: "category", data: ITEMS.map((r) => r.name), axisLabel: { fontSize: 11, fontWeight: 700, color: "#1e293b" } },
      series: [{
        name: "生柴耗量 ÷ 本土产量 (%)",
        type: "bar",
        barMaxWidth: 24,
        data: ITEMS.map((r) => ({ value: r.cur, itemStyle: { color: r.cur >= 100 ? "#dc2626" : (r.cur >= 70 ? "#d97706" : "#2563eb"), borderRadius: [0, 4, 4, 0] } })),
        label: { show: true, position: "right", fontSize: 11, fontWeight: 700, formatter: "{c}%" },
        markLine: { symbol: "none", silent: true, data: [{ xAxis: 100, lineStyle: { color: "#dc2626", type: "dashed", width: 1.5 }, label: { formatter: "100% 净进口线", position: "insideEndTop", fontSize: 10, color: "#b91c1c" } }] },
      }],
    }, true);

    if (tbody) {
      tbody.innerHTML = ITEMS.map((r) => `<tr>
        <td><b>${r.name}</b></td>
        <td class="r num ${r.cur >= 100 ? "neg" : "pos"}"><b>${r.cur}%</b></td>
        <td class="r num">${r.low}% / ${r.peak}%</td>
        <td style="font-size:11.5px;color:#475569;">${r.note}</td>
      </tr>`).join("");
    }
    if (strip) {
      strip.innerHTML = [
        `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">豆油本土虹吸率从 2025 初 <b>26%</b> → 2026-01 37% → 2026-06 <b>61% (追平历史峰值 · 摩根大通/高盛口径)</b></span>`,
        `<span class="ustf-feed-chip">废油脂与菜油均突破 100% 净进口红线，45Z 限制外源后边际增量回流北美豆油与压榨</span>`,
      ].join("");
    }
  }

  function renderUsCapLedger() {
    const mode = sdState.usCapLedgerMode || "rd";
    const chart = getSdChart("chartUsCapLedger");
    const thead = $("#usCapLedgerHead");
    const tbody = $("#usCapLedgerBody");
    const strip = $("#usCapLedgerStrip");
    if (!chart) return;

    if (mode === "rd") {
      if ($("#usCapLedgerTitle")) $("#usCapLedgerTitle").textContent = "🏭 全美可再生柴油 (RD) 装置级产能梯队与 2026 扩产台账 (5,047 MMg/yr, +10.1%)";
      if ($("#usCapLedgerSub")) $("#usCapLedgerSub").textContent = "来源：EIA / 摩根大通研究追踪（截至 2026-12 实证核实）· CVX Geismar(25Q2已投) / PARR HI(26-04已投) / CLMT MaxSAF(26末>80→27春>120 MMg)";
      const RD_PLANTS = [
        { co: "Valero / Darling (DGD)", loc: "Norco LA + Port Arthur TX", y25: 1519, add26: 0, y26: 1519, share: "30.1%" },
        { co: "Marathon / Neste (MPC)", loc: "Martinez CA + Dickinson ND", y25: 923, add26: 0, y26: 923, share: "18.3%" },
        { co: "Phillips 66 (PSX)", loc: "Rodeo CA 炼厂改造", y25: 767, add26: 0, y26: 767, share: "15.2%" },
        { co: "HF Sinclair (DINO)", loc: "NM + WY 三厂合计", y25: 350, add26: 0, y26: 350, share: "6.9%" },
        { co: "Chevron (CVX REG)", loc: "Geismar LA 扩建 (+232, 25Q2已投)", y25: 108, add26: 232, y26: 340, share: "6.7%" },
        { co: "PBF / Eni (SBR)", loc: "Chalmette LA 改造", y25: 307, add26: 0, y26: 307, share: "6.1%" },
        { co: "Calumet (CLMT MRL)", loc: "Great Falls MT MaxSAF (26末>80→27春>120)", y25: 184, add26: 120, y26: 304, share: "6.0%" },
        { co: "CVR / BP / Par Pacific", loc: "OK + WA + HI Kapolei (+61, 26-04已投)", y25: 232, add26: 60, y26: 292, share: "5.8%" },
        { co: "其余独立及复产装置", loc: "Seaboard/Shell/Jaxon/Monroe等", y25: 192, add26: 53, y26: 245, share: "4.9%" },
      ];
      chart.clear();
      chart.setOption({
        animation: false,
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true },
        legend: { top: 0, textStyle: { fontSize: 10.5 } },
        grid: { left: 138, right: 26, top: 34, bottom: 26 },
        xAxis: { type: "value", name: "MM gal/yr", splitLine: { lineStyle: { color: "#f1f5f9" } } },
        yAxis: { type: "category", inverse: true, data: RD_PLANTS.map((r) => r.co), axisLabel: { fontSize: 10, color: "#1e293b" } },
        series: [
          { name: "2025 存量产能", type: "bar", stack: "rd", barMaxWidth: 18, itemStyle: { color: "#163a5f" }, data: RD_PLANTS.map((r) => r.y25) },
          { name: "2026 新增/扩产", type: "bar", stack: "rd", barMaxWidth: 18, itemStyle: { color: "#dc2626", borderRadius: [0, 3, 3, 0] }, data: RD_PLANTS.map((r) => r.add26) },
        ],
      }, true);
      if (thead) thead.innerHTML = `<tr><th>运营主体</th><th>核心装置</th><th class="r">2025</th><th class="r">2026增量</th><th class="r">2026合计</th><th class="r">全美占比</th></tr>`;
      if (tbody) {
        tbody.innerHTML = RD_PLANTS.map((r) => `<tr>
          <td><b>${r.co}</b></td>
          <td style="font-size:11.5px;color:#475569;">${r.loc}</td>
          <td class="r num">${fmt(r.y25, 0)}</td>
          <td class="r num ${r.add26 > 0 ? "pos" : ""}">${r.add26 > 0 ? "+" + r.add26 : "—"}</td>
          <td class="r num"><b>${fmt(r.y26, 0)}</b></td>
          <td class="r num">${r.share}</td>
        </tr>`).join("");
      }
      if (strip) {
        strip.innerHTML = [
          `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">全美 RD 年末产能演进：2024 4,720 → 2025 4,582 → <b>2026 5,047 MMg (+10.1%)</b> → 远期 5,265 MMg</span>`,
          `<span class="ustf-feed-chip">已落地进度：CVX Geismar <b>25Q2 已投</b> · PARR HI <b>26-04 已投 (+61)</b> · CLMT MaxSAF <b>26末&gt;80 → 27春&gt;120 → 28末~200 MMg</b></span>`,
        ].join("");
      }
    } else {
      if ($("#usCapLedgerTitle")) $("#usCapLedgerTitle").textContent = "🫘 美国油籽压榨扩产台账 (2023–远期累计 +564.0 MM bu/yr, +25.7%)";
      if ($("#usCapLedgerSub")) $("#usCapLedgerSub").textContent = "来源：摩根大通压榨追踪 × 截至 2026-12 实证核实 · 新增毛豆油产能 +6,599 MM lbs/yr（基数 2,195M bu）";
      const CRUSH_YR = [
        { yr: "2023", bu: 108.5, pct: "+4.9%" },
        { yr: "2024", bu: 177.0, pct: "+8.1%" },
        { yr: "2025", bu: 89.5, pct: "+4.1%" },
        { yr: "2026实绩", bu: 147.0, pct: "+6.7%" },
        { yr: "远期(LT)", bu: 42.0, pct: "+1.9%" },
      ];
      const CRUSH_PROJ = [
        { co: "Louis Dreyfus (路易达孚)", loc: "Upper Sandusky, OH", tm: "2026-11 开机爬坡", bu: "+55.0", sbo: "+705*", note: "投资 $500M，11月中开放24h收豆调试；150万t/年压榨+32万t RBD豆油" },
        { co: "Incobrasa Industries", loc: "Gilman, IL 翻倍扩产", tm: "2026-06 已投", bu: "+45.0", sbo: "+527", note: "投资 $250M，6-22剪彩投产；总压榨翻倍至83–98M bu + 生柴150–170 MMg" },
        { co: "Bunge / Chevron (BG/CVX)", loc: "Destrehan, LA 柔性新线", tm: "2026-10 已开机", bu: "+42.5", sbo: "+497", note: "投资 ~$775–800M，Bunge Q3财报确认10月开机；13.5万bu/日大豆+冬菜籽/软籽" },
        { co: "ADM / Marathon (ADM/MPC)", loc: "Spiritwood, ND 合资", tm: "2023-09 已投", bu: "+54.0", sbo: "+632", note: "炼厂-粮商纵向一体化样本" },
        { co: "Phillips 66 (PSX)", loc: "Shell Rock, IA 参股", tm: "2023-01 已投", bu: "+38.5", sbo: "+450", note: "定向供应 Rodeo RD 原料" },
        { co: "Bunge (BG)", loc: "Morristown, IN 蛋白厂", tm: "2026-05 已投", bu: "+4.5", sbo: "+53", note: "投资 $550M，5月开业；美国40年来首座新建浓缩大豆蛋白(SPC)厂" },
        { co: "Epitome Energy", loc: "Grand Forks, ND (迁址)", tm: "延期筹建", bu: "+42.0", sbo: "+491", note: "由MN迁至ND并获环评许可，融资/开工延后，视2028 RVO择机推进" },
      ];
      chart.clear();
      chart.setOption({
        animation: false,
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true },
        grid: { left: 48, right: 20, top: 34, bottom: 28 },
        xAxis: { type: "category", data: CRUSH_YR.map((r) => `${r.yr}\n(${r.pct})`), axisLabel: { fontSize: 10.5, color: "#334155" } },
        yAxis: { type: "value", name: "新增 MM bu/yr", splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [{
          name: "年度新增压榨产能 (MM bu/yr)",
          type: "bar",
          barMaxWidth: 36,
          data: CRUSH_YR.map((r) => ({ value: r.bu, itemStyle: { color: r.yr.indexOf("2026") === 0 ? "#dc2626" : "#2563eb", borderRadius: [4, 4, 0, 0] } })),
          label: { show: true, position: "top", fontSize: 10.5, fontWeight: 700, formatter: "+{c}" },
        }],
      }, true);
      if (thead) thead.innerHTML = `<tr><th>项目主体</th><th>厂址</th><th class="c">投产节点</th><th class="r">新增压榨(M bu)</th><th class="r">新增豆油(M lb)</th><th>说明</th></tr>`;
      if (tbody) {
        tbody.innerHTML = CRUSH_PROJ.map((r) => `<tr>
          <td><b>${r.co}</b></td>
          <td style="font-size:11.5px;color:#475569;">${r.loc}</td>
          <td class="c">${r.tm}</td>
          <td class="r num pos"><b>${r.bu}</b></td>
          <td class="r num">${r.sbo}</td>
          <td style="font-size:11.5px;color:#475569;">${r.note}</td>
        </tr>`).join("");
      }
      if (strip) {
        strip.innerHTML = [
          `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">累计新增压榨 <b>+564.0 MM bu/yr (+25.7%)</b> · 新增毛豆油 <b>+6,599 MM lbs/yr</b>（2026 实绩 +147M bu 集中落地）</span>`,
          `<span class="ustf-feed-chip">摩根大通判断：产能投放与 RD 普遍加装 PTU 共同构成 2026–2027 北美压榨利润的结构性天花板</span>`,
        ].join("");
      }
    }
  }

  function renderUsD4MonthlyChart() {
    const rows = (sdState.data && sdState.data.us_d4_monthly) || [];
    const chart = getSdChart("chartUsD4Gap");
    const strip = $("#usD4Strip");
    if (!chart) return;

    const mode = sdState.usD4Mode || "sd";
    chart.clear();
    if (mode === "pacing") {
      const p = sdState.data && sdState.data.us_monthly && sdState.data.us_monthly.rvo_d4 && sdState.data.us_monthly.rvo_d4.d4_pacing;
      if (!p || !(p.monthly || []).length) return;
      const mRows = p.monthly;
      $("#usD4Title").textContent = `🇺🇸 美国 D4 净生成序时累计进度：国产+进口−注销 vs 义务线 (${p.year}-01~${String(p.latest_month).padStart(2, "0")})`;
      $("#usD4Sub").textContent = `十亿 RINs 累计 · 对比「累计净可用 / 毛生成 (国产+进口)」与 2026 RVO ${fmt(p.rvo_2026_bn, 2)} 亿序时线，检验全年补库与 2027 进口利润边界`;
      chart.setOption({
        animation: false,
        legend: { type: "scroll", top: 2, textStyle: { fontSize: 10.5 } },
        grid: { left: 50, right: 54, top: 46, bottom: 32 },
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 12 },
          formatter: (ps) => {
            const r = mRows[ps[0].dataIndex];
            if (!r) return "";
            const lines = [`<b>🇺🇸 ${p.year}年${r.label} · D4 序时累计进度 (EPA EMTS)</b>`];
            if (r.cum_gross_2026_bn != null) {
              const yoySign = r.yoy_cum_delta_bn >= 0 ? "+" : "";
              const gapSign = r.net_gap_vs_prorata_bn >= 0 ? "+" : "";
              const gapClr = r.net_gap_vs_prorata_bn >= 0 ? "#86efac" : "#fca5a5";
              lines.push(`当月毛生成：<b>${fmt(r.gross_2026_mn, 1)} mn</b>（2025同期 ${fmt(r.gross_2025_mn, 1)} mn）`);
              lines.push(`累计毛生成 (国产+进口)：<b style="color:#93c5fd;">${fmt(r.cum_gross_2026_bn, 2)} bn</b>（进度 ${fmt(r.gross_pct, 1)}% · 同比 ${yoySign}${fmt(r.yoy_cum_delta_bn, 2)} bn / ${yoySign}${fmt(r.yoy_cum_pct, 1)}%）`);
              lines.push(`累计注销：<b>-${fmt(r.cum_ret_2026_bn, 2)} bn</b> → 累计净可用：<b style="color:#fde68a;">${fmt(r.cum_net_2026_bn, 2)} bn</b>（进度 ${fmt(r.net_pct, 1)}%）`);
              lines.push(`${p.year} BBD 序时线：<b>${fmt(r.cum_rvo_2026_bn, 2)} bn</b>（${fmt(r.prorata_pct, 1)}%）→ 序时缺口：<b style="color:${gapClr};">${gapSign}${fmt(r.net_gap_vs_prorata_bn, 2)} bn</b>`);
              lines.push(`<span style="color:#cbd5e1;font-size:11px;">${p.as_of} 来源结构：国产 ${fmt(p.domestic_bn, 2)} bn (${fmt(p.domestic_share_pct, 1)}%) · 进口+海外 ${fmt(p.import_total_bn, 2)} bn (${fmt(p.import_share_pct, 1)}%)</span>`);
            } else {
              lines.push(`${p.year} BBD 全年义务目标：<b>${fmt(r.cum_rvo_2026_bn, 2)} bn</b> · 2027 目标：<b>${fmt(r.cum_rvo_2027_bn, 2)} bn</b>`);
              lines.push(`2025 同期累计毛生成：<b>${fmt(r.cum_gross_2025_bn, 2)} bn</b>`);
            }
            return `<div style="max-width:360px;white-space:normal;line-height:1.55;">${lines.join("<br/>")}</div>`;
          },
        },
        xAxis: { type: "category", data: mRows.map((r) => r.label), axisLabel: { color: "#334155", fontSize: 10.5 } },
        yAxis: [
          { type: "value", name: "累计 (bn RINs)", min: 0, max: 10, nameTextStyle: { color: "#334155", fontSize: 10.5 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          { type: "value", name: "序时缺口 (bn)", min: -2.0, max: 1.0, nameTextStyle: { color: "#b91c1c", fontSize: 10.5 }, splitLine: { show: false } },
        ],
        series: [
          {
            name: "净可用 vs 序时缺口 (右轴)",
            type: "bar",
            yAxisIndex: 1,
            barMaxWidth: 20,
            data: mRows.map((r) => ({
              value: r.net_gap_vs_prorata_bn,
              itemStyle: {
                color: r.net_gap_vs_prorata_bn != null && r.net_gap_vs_prorata_bn >= 0 ? "rgba(21,128,61,0.24)" : "rgba(220,38,38,0.22)",
                borderRadius: r.net_gap_vs_prorata_bn != null && r.net_gap_vs_prorata_bn >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3],
              },
            })),
          },
          {
            name: `${p.year} BBD 义务序时线 (${fmt(p.rvo_2026_bn, 2)}亿)`,
            type: "line",
            symbol: "none",
            data: mRows.map((r) => r.cum_rvo_2026_bn),
            itemStyle: { color: "#dc2626" },
            lineStyle: { width: 2.2, type: "dashed", color: "#dc2626" },
          },
          {
            name: `${p.year} 累计毛生成 (国产+进口)`,
            type: "line",
            symbolSize: 5,
            data: mRows.map((r) => r.cum_gross_2026_bn),
            itemStyle: { color: "#2563eb" },
            lineStyle: { width: 2.2, type: "dashed" },
          },
          {
            name: `${p.year} 累计净可用 (扣注销)`,
            type: "line",
            symbolSize: 7,
            data: mRows.map((r) => r.cum_net_2026_bn),
            itemStyle: { color: "#0f2942" },
            lineStyle: { width: 3 },
            areaStyle: { color: "rgba(15,41,66,0.09)" },
            label: {
              show: true,
              position: "bottom",
              fontSize: 9.5,
              fontWeight: 700,
              color: "#0f2942",
              formatter: (pt) => (pt.dataIndex === p.latest_month - 1 || pt.dataIndex === 2 || pt.dataIndex === 5 ? fmt(pt.value, 2) : ""),
            },
          },
          {
            name: `${p.year - 1} 同期累计毛生成`,
            type: "line",
            symbol: "none",
            data: mRows.map((r) => r.cum_gross_2025_bn),
            itemStyle: { color: "#94a3b8" },
            lineStyle: { width: 1.7, type: "dotted", color: "#94a3b8" },
          },
        ],
      }, true);
      if (strip) {
        const gapSign = p.net_gap_vs_prorata_bn >= 0 ? "+" : "";
        const yoySign = p.yoy_cum_delta_bn >= 0 ? "+" : "";
        const gapBg = p.net_gap_vs_prorata_bn >= 0 ? "background:#ecfdf5;border-color:#a7f3d0;" : "background:#fef2f2;border-color:#fecaca;";
        strip.innerHTML = [
          `<span class="ustf-feed-chip" style="${gapBg}">${p.as_of} 序时进度：净可用 <b>${fmt(p.ytd_net_bn, 2)} bn (${fmt(p.net_pct, 1)}%)</b> vs 序时 <b>${fmt(p.ytd_rvo_prorata_bn, 2)} bn (${fmt(p.prorata_pct, 1)}%)</b> = <b>${gapSign}${fmt(p.net_gap_vs_prorata_bn, 2)} bn</b>（Q1仅 ${fmt(p.q1_gross_bn, 2)} bn，4–${p.latest_month}月均 ${fmt(p.post_rvo_avg_mn, 1)} mn）</span>`,
          `<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">国产+进口拆解：累计毛产 <b>${fmt(p.ytd_gross_bn, 2)} bn (${yoySign}${fmt(p.yoy_cum_delta_bn, 2)} / ${yoySign}${fmt(p.yoy_cum_pct, 1)}% YoY)</b> · 国产 <b>${fmt(p.domestic_bn, 2)} bn (${fmt(p.domestic_share_pct, 1)}%)</b> vs 进口/海外 <b>${fmt(p.import_total_bn, 2)} bn (${fmt(p.import_share_pct, 1)}%，24年${fmt(p.y24_import_share_pct, 1)}%)</b></span>`,
          `<span class="ustf-feed-chip" style="background:#fffbeb;border-color:#fde68a;">收官与2027边界：2026余${p.rem_months}月需净产 <b>${fmt(p.rem_net_needed_bn, 2)} bn</b>（抵25老币 ${fmt(p.bank_prev_bn, 2)} bn 后仍需 <b>${fmt(p.rem_net_after_bank_bn, 2)} bn</b>）· 2027义务 <b>${fmt(p.rvo_2027_bn, 2)} bn</b> (${fmt(p.rvo_2027_monthly_mn, 1)}mn/月) 若国内满开则不给BBD成品进口利润</span>`,
        ].join("");
      }
      return;
    }
    if (mode === "rvo_yr") {
      const rvoAnn = (sdState.data && sdState.data.us_monthly && sdState.data.us_monthly.rvo_d4 && sdState.data.us_monthly.rvo_d4.rvo_annual) || [];
      $("#usD4Title").textContent = "🇺🇸 美国 RFS / RVO 政策历年总目标 (2010–2027, 十亿 RINs)";
      $("#usD4Sub").textContent = "EPA 历年可再生燃料总义务量 · 2026 跃升至 26.81 bn / 2027 达 27.02 bn 历史新高";
      chart.setOption({
        animation: false,
        tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        grid: { left: 50, right: 20, top: 42, bottom: 32 },
        xAxis: { type: "category", data: rvoAnn.map((r) => r.year), axisLabel: { color: "#334155", fontSize: 10.5 } },
        yAxis: { type: "value", name: "十亿 RINs", min: 10, max: 30, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [{
          name: "RVO 合计目标 (bn RINs)",
          type: "bar",
          barMaxWidth: 22,
          data: rvoAnn.map((r) => ({ value: r.target_bn, itemStyle: { color: r.year >= "2026" ? "#dc2626" : "#2563eb", borderRadius: [3, 3, 0, 0] } })),
          label: { show: true, position: "top", fontSize: 9.5, formatter: (p) => (p.name >= "2024" ? fmt(p.value, 2) : "") },
        }],
      }, true);
      if (strip) {
        strip.innerHTML = `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">2026–2027 RVO 政策总目标跃升至 <b>26.81 / 27.02 bn RINs</b>（较 2025 22.33 bn 大增 +20%）</span>`;
      }
      return;
    }
    if (!rows.length) return;
    const lastRow = rows[rows.length - 1];
    const lastYm = lastRow.ym || "2026-11";
    const cumGross = rows.reduce((s, r) => s + (Number(r.gross_mn) || 0), 0);
    const cumRet = rows.reduce((s, r) => s + (Number(r.retired_mn) || 0), 0);
    const cumNet = rows.reduce((s, r) => s + (Number(r.net_avail_mn) || 0), 0);
    const cumRetPct = cumGross > 0 ? (cumRet * 100) / cumGross : 0;
    const lastRetPct = lastRow.gross_mn > 0 ? ((Number(lastRow.retired_mn) || 0) * 100) / Number(lastRow.gross_mn) : 0;

    $("#usD4Title").textContent = `🇺🇸 美国 EPA EMTS 纯 D4 RINs 月度供需与结转余额估算 (${rows[0].ym}~${lastYm.slice(5)})`;
    $("#usD4Sub").textContent = `百万 RIN / 月 · 实际注销（1–${lastYm.slice(5)}累计 ${cumRetPct.toFixed(1)}% / 当月 ${lastRetPct.toFixed(2)}%）· 结转余额为模型推演估算，非 EPA 官方实时库存`;
    if (mode === "sd") {
      chart.setOption(
        {
          animation: false,
          legend: { type: "plain", top: 2, textStyle: { fontSize: 11 } },
          grid: { left: 56, right: 24, top: 52, bottom: 34 },
          tooltip: {
            trigger: "axis",
            confine: true,
            backgroundColor: "rgba(15,23,42,0.95)",
            textStyle: { color: "#f8fafc", fontSize: 12 },
            formatter: (ps) => {
              const r = rows[ps[0].dataIndex];
              if (!r) return "";
              const rPct = r.gross_mn > 0 ? ((Number(r.retired_mn) || 0) * 100) / Number(r.gross_mn) : 0;
              return `<div style="max-width:350px;white-space:normal;">
                <b>🇺🇸 美国 EPA EMTS 纯 D4 RIN · ${r.ym}</b><br/>
                月度毛生成：<b>${fmt(r.gross_mn, 1)} mn</b> · 出口/作废注销：<b>-${fmt(r.retired_mn, 1)} mn (${rPct.toFixed(2)}%)</b><br/>
                月度净可用供给：<b style="color:#86efac;">${fmt(r.net_avail_mn, 1)} mn</b> vs 2026月均义务 <b>${fmt(r.rvo_demand_mn, 1)} mn</b><br/>
                当月净供需差：<b style="color:${r.net_balance_mn >= 0 ? "#86efac" : "#fca5a5"};">${r.net_balance_mn >= 0 ? "+" : ""}${fmt(r.net_balance_mn, 1)} mn</b> · 估算结转余额：<b>${fmt(r.cum_bank_mn, 1)} mn</b><br/>
                <div style="margin-top:4px;color:#93c5fd;font-size:11px;">${r.note}</div>
              </div>`;
            },
          },
          xAxis: { type: "category", data: rows.map((r) => r.ym), axisLabel: { color: "#334155", fontSize: 10.5 } },
          yAxis: { type: "value", name: "百万 RIN / 月", max: 960, nameTextStyle: { color: "#64748b", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          series: [
            { name: "月度毛生成 (EPA EMTS)", type: "bar", barMaxWidth: 24, data: rows.map((r) => r.gross_mn), itemStyle: { color: "#93c5fd", borderRadius: [3, 3, 0, 0] } },
            {
              name: "月度净可用供给 (毛产−实际注销)",
              type: "bar",
              barMaxWidth: 24,
              data: rows.map((r) => r.net_avail_mn),
              itemStyle: { color: "#163a5f", borderRadius: [3, 3, 0, 0] },
              label: { show: true, position: "top", fontSize: 9.8, fontWeight: 700, color: "#0f2942", formatter: (p) => fmt(p.value, 0) },
              markLine: {
                symbol: "none",
                data: [
                  { yAxis: 755.8, lineStyle: { color: "#dc2626", type: "dashed", width: 2 }, label: { formatter: "2026 RVO 月均净义务 755.8mn (90.7亿/年)", position: "insideStartTop", color: "#b91c1c", fontSize: 10.5, fontWeight: 700 } },
                  { yAxis: 878.0, lineStyle: { color: "#d97706", type: "dotted", width: 1.8 }, label: { formatter: "EIA 国内名义产能 878mn/月", position: "insideEndTop", color: "#b45309", fontSize: 10 } },
                ],
              },
            },
          ],
        },
        true
      );
    } else {
      chart.setOption(
        {
          animation: false,
          legend: { type: "plain", top: 2, textStyle: { fontSize: 11 } },
          grid: { left: 56, right: 56, top: 52, bottom: 34 },
          tooltip: {
            trigger: "axis",
            confine: true,
            backgroundColor: "rgba(15,23,42,0.95)",
            textStyle: { color: "#f8fafc", fontSize: 12 },
            formatter: (ps) => {
              const r = rows[ps[0].dataIndex];
              if (!r) return "";
              return `<div style="max-width:340px;white-space:normal;">
                <b>🇺🇸 D4 可用结转余额估算（模型推演） · ${r.ym}</b><br/>
                当月净供需差：<b style="color:${r.net_balance_mn >= 0 ? "#86efac" : "#fca5a5"};">${r.net_balance_mn >= 0 ? "+" : ""}${fmt(r.net_balance_mn, 1)} mn</b><br/>
                期末可用结转估算：<b style="color:#fbbf24;">${fmt(r.cum_bank_mn, 1)} mn</b>（模型期初假设 1,380 mn）<br/>
                <div style="margin-top:4px;color:#93c5fd;font-size:11px;">${r.note}</div>
              </div>`;
            },
          },
          xAxis: { type: "category", data: rows.map((r) => r.ym), axisLabel: { color: "#334155", fontSize: 10.5 } },
          yAxis: [
            { type: "value", name: "单月净供需差 (mn)", nameTextStyle: { color: "#dc2626", fontSize: 11 }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
            { type: "value", name: "可用结转估算 (mn)", min: 0, max: 1500, nameTextStyle: { color: "#0f2942", fontSize: 11 }, splitLine: { show: false } },
          ],
          series: [
            {
              name: "当月净供需差 (净可用−月均义务)",
              type: "bar",
              barMaxWidth: 28,
              data: rows.map((r) => ({
                value: r.net_balance_mn,
                itemStyle: { color: r.net_balance_mn >= 0 ? "#15803d" : "#dc2626", borderRadius: r.net_balance_mn >= 0 ? [3, 3, 0, 0] : [0, 0, 3, 3] },
              })),
              label: { show: true, position: "bottom", fontSize: 9.8, color: "#991b1b", formatter: (p) => fmt(p.value, 0) },
            },
            {
              name: "D4 可用结转余额估算 (右轴，非官方库存)",
              type: "line",
              yAxisIndex: 1,
              symbolSize: 7,
              data: rows.map((r) => r.cum_bank_mn),
              itemStyle: { color: "#0f2942" },
              lineStyle: { width: 2.6 },
              areaStyle: { color: "rgba(15,41,66,0.08)" },
              label: { show: true, position: "top", fontSize: 9.8, fontWeight: 700, color: "#0f2942", formatter: (p) => fmt(p.value, 0) },
            },
          ],
        },
        true
      );
    }

    if (strip) {
      strip.innerHTML = [
        `<span class="ustf-feed-chip">1–${lastYm.slice(5)}累计 (EPA EMTS)：毛产 <b>${(cumGross / 100).toFixed(2)} 亿</b> · 实际注销 <b>${(cumRet / 100).toFixed(2)} 亿 (${cumRetPct.toFixed(1)}%)</b> · 净可用 <b>${(cumNet / 100).toFixed(2)} 亿</b>（${lastYm}单月注销 ${fmt(lastRow.retired_mn, 1)}M / ${lastRetPct.toFixed(2)}%）</span>`,
        `<span class="ustf-feed-chip" style="background:#fffbeb;border-color:#fde68a;">结转余额估算前提：期初 2025 结转 13.8 亿 · 2026 RVO 90.7 亿按 7.56 亿/月线性均摊 · 未含 D5/D6 跨类嵌套与顺延（期末估算 <b>${fmt(lastRow.cum_bank_mn, 1)}M</b>）</span>`,
        `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">2027 终规基准：92.0 亿÷12 = <b>7.67 亿净可用/月</b>（按 8.7% 注销折算需毛产 ~8.39 亿/月；若 EV 下调放大物理需求，开机压力陡升）</span>`,
      ].join("");
    }
  }

  async function loadSdTabMonthly() {
    // Ensure US Tradeflow (for moved EIA feedstock & utilization charts) and EU Tradeflow (for EU extra-EU toggle) are loaded
    if (!sdState.usTfData) {
      const r = await fetch(`/us_tradeflow.json?t=${Date.now()}`);
      sdState.usTfData = await r.json();
      sdState.usTfMap = {};
      (sdState.usTfData.charts || []).forEach((c) => { sdState.usTfMap[c.id] = c; });
    }
    if (!sdState.euTfData) {
      try {
        const r = await fetch(`/eu_tradeflow.json?t=${Date.now()}`);
        sdState.euTfData = await r.json();
      } catch (e) {}
    }

    // 0. Global Major Countries Monthly Demand Pulse Summary
    renderGlobalMonthlyPulse();

    // 1. Europe: Germany BAFA / UK RTFO + Spain Cores Domestic Demand
    renderEuCoreDomesticChart();
    renderEuMonthlyDemandChart();

    // 2. US: 4-Subtab Parallel Chart + Table Suite
    switchUsMonthlySub(sdState.usMonthlySub || "cons");

    // 3. Indonesia (GAPKI + ESDM HIP/Subsidy + BPDPKS Fund + POGO Curve) & 4. Brazil (ANP 2017-2026)
    renderIndoMonthlyDemandChart();
    renderIndoHipSeasonalChart();
    renderIndoFundBalanceChart();
    renderIndoPogoCurveChart();
    renderIndoBpdpksStress();
    renderBrazilMonthlyDemandChart();
    renderBrazilFeedShareChart();

    // 5. Other Key Countries: China 1-10M Complete + Singapore MPA / Canada / Malaysia
    const cnRows = sdState.data.argus_cn_monthly || [];
    const cnChart = getSdChart("chartArgusCnMonthly");
    if (cnChart && cnRows.length) {
      cnChart.setOption(
        {
          tooltip: {
            trigger: "axis",
            confine: true,
            backgroundColor: "rgba(15,23,42,0.94)",
            textStyle: { color: "#f8fafc", fontSize: 12 },
            formatter: (ps) => {
              const r = cnRows[ps[0].dataIndex];
              return `<div style="max-width:340px;white-space:normal;">
                <b>🇨🇳 中国出口 · ${r.ym}</b> (${r.argus_ref})<br/>
                ✈️ SAF 航煤 (HS 27101913)：<b style="color:#c4b5fd;">${fmt(r.saf_kt, 1)} kt</b><br/>
                🔴 HVO 加氢柴油：<b>${r.hvo_kt != null ? fmt(r.hvo_kt, 1) + " kt" : "-- (未单列)"}</b><br/>
                🔵 传统生柴 UCOME：<b>${fmt(r.biodiesel_kt, 1)} kt</b><br/>
                🟠 废油 UCO/FWO (HS 151800)：<b>${fmt(r.uco_fwo_kt, 1)} kt</b><br/>
                <div style="margin-top:4px;color:#93c5fd;font-size:11px;">${r.top_dest_note}</div>
              </div>`;
            },
          },
          legend: { type: "scroll", top: 2, left: 6, right: 6, textStyle: { fontSize: 11 } },
          grid: { left: 54, right: 56, top: 56, bottom: 32 },
          xAxis: { type: "category", data: cnRows.map((r) => r.ym), axisLabel: { color: "#334155", fontSize: 10.5 } },
          yAxis: [
            { type: "value", name: "成品 (kt)", nameGap: 12, nameTextStyle: { color: "#64748b", fontSize: 11, align: "left" }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
            { type: "value", name: "废油UCO (kt)", nameGap: 12, nameTextStyle: { color: "#b45309", fontSize: 11, align: "right" }, splitLine: { show: false } },
          ],
          series: [
            { name: "SAF 航煤 (832.6kt)", type: "bar", data: cnRows.map((r) => r.saf_kt), itemStyle: { color: "#7c3aed", borderRadius: [3, 3, 0, 0] } },
            { name: "HVO 加氢柴油", type: "bar", data: cnRows.map((r) => r.hvo_kt), itemStyle: { color: "#dc2626", borderRadius: [3, 3, 0, 0] } },
            { name: "传统生柴 UCOME", type: "bar", data: cnRows.map((r) => r.biodiesel_kt), itemStyle: { color: "#2563eb", borderRadius: [3, 3, 0, 0] } },
            { name: "废油 UCO/FWO (右轴)", type: "line", yAxisIndex: 1, symbolSize: 6, data: cnRows.map((r) => r.uco_fwo_kt), itemStyle: { color: "#d97706" }, lineStyle: { width: 2.5 } },
          ],
        },
        true
      );
    }

    renderOtherMonthlyDemandChart();
    renderMonthlyReleaseTimeline();
    applyMonthlyCountryFilter();
  }

  function buildMonthlyReleaseSchedule() {
    const now = new Date();
    const yr = now.getFullYear();
    const mo = now.getMonth() + 1;
    const day = now.getDate();

    const um = (sdState.data && sdState.data.us_monthly) || {};
    const bdrdLast = ((um.consumption && um.consumption.bdrd && um.consumption.bdrd.wt && um.consumption.bdrd.wt.years && um.consumption.bdrd.wt.years["2026"]) || []).slice(-1)[0];
    const epaLastYm = (um.rvo_pacing && um.rvo_pacing.latest_ym) || "2026-11";
    const brLast = ((sdState.data && sdState.data.br_id_monthly && sdState.data.br_id_monthly.brazil && sdState.data.br_id_monthly.brazil.metrics && sdState.data.br_id_monthly.brazil.metrics.consumption && sdState.data.br_id_monthly.brazil.metrics.consumption.monthly && sdState.data.br_id_monthly.brazil.metrics.consumption.monthly.years && sdState.data.br_id_monthly.brazil.metrics.consumption.monthly.years["2026"]) || []).slice(-1)[0];
    const idLast = ((sdState.data && sdState.data.monthly_demand_country) || []).filter((r) => r.country_key === "id_gapki").slice(-1)[0];
    const sgLast = ((sdState.data && sdState.data.monthly_demand_country) || []).filter((r) => r.country_key === "sg_mpa").slice(-1)[0];
    const esLast = ((sdState.data && sdState.data.monthly_demand_country) || []).filter((r) => r.country_key === "es_cores").slice(-1)[0];
    const euOilm = (sdState.data && sdState.data.eurostat_oilm) || {};

    const schedule = [
      { bf: "asia", d1: 1, d2: 2, win: "每月 1 日", wave: "w1", country: "🇮🇩 印尼 ESDM", metrics: "生柴 HIP / 柴油 HIP / 政府补贴月度定价", lag: "当月生效", latest: "2026-12 (含预估)", src: "esdm.go.id 官方公告" },
      { bf: "eu", d1: 1, d2: 31, win: "每周二", wave: "w1", country: "🇪🇺 欧盟 Taxud", metrics: "欧盟海关生柴周度/月度进出口分来源国报关", lag: "滞后 ~1 周", latest: "2026-12-03", src: "翡翠AI MCP (customs_eu)", weekly: true },
      { bf: "asia", d1: 10, d2: 11, win: "每月 10 日", wave: "w1", country: "🇲🇾 马来 MPOB", metrics: "棕榈油产量、国内消费、库存与生柴月度出口", lag: "滞后 1 月", latest: "2026-11", src: "翡翠AI MCP (mpob_balance) / mpob.gov.my" },
      { bf: "asia", d1: 12, d2: 15, win: "每月 12–15 日", wave: "w2", country: "🇸🇬 新加坡 MPA", metrics: "新加坡港 B24/B30/B100 船用生物燃料月度销量", lag: "滞后 1 月", latest: sgLast ? sgLast.ym : "2026-11", src: "mpa.gov.sg 官方月报" },
      { bf: "us", d1: 15, d2: 20, win: "每月 15–20 日", wave: "w2", country: "🇺🇸 美国 EPA EMTS", metrics: "D4/D6 RINs 月度生成、注销、库存与 BD/RD/SAF 产量", lag: "滞后 1 月", latest: epaLastYm, src: "epa.gov EMTS 公开库" },
      { bf: "us", d1: 18, d2: 22, win: "每月 18–22 日", wave: "w2", country: "🇺🇸 美国 Census 海关", metrics: "HS 3826 生柴 / UCO / 牛油 / 豆油月度进出口分国别", lag: "滞后 ~2 月", latest: "2026-10", src: "US Census Bureau API" },
      { bf: "asia", d1: 20, d2: 21, win: "每月 20 日", wave: "w2", country: "🇨🇳 中国海关 GACC", metrics: "UCO / FAME / HVO / SAF 分国别月度出口明细", lag: "滞后 1 月", latest: "2026-10", src: "海关总署 / 翡翠AI 数据库" },
      { bf: "eu", d1: 20, d2: 25, win: "每月 20–25 日", wave: "w3", country: "🇪🇺 欧盟统计局 Eurostat", metrics: "nrg_cb_oilm 官方月度石油平衡表（EU27/德/法/意/西/波/荷/瑞/比）", lag: "滞后 2 月", latest: euOilm.eu27_as_of ? `EU27 ${euOilm.eu27_as_of} / 德法意西 ${euOilm.as_of}` : "2026-08/09", src: "ec.europa.eu/eurostat REST API（已自动直连）" },
      { bf: "latam", d1: 22, d2: 26, win: "每月 22–26 日", wave: "w3", country: "🇧🇷 巴西 ANP", metrics: "全国生柴产量、国内消费及豆油/牛油原料投料", lag: "滞后 1 月", latest: brLast ? `2026-${String(brLast[0]).padStart(2, "0")}` : "2026-10", src: "gov.br/anp 官方月报" },
      { bf: "latam", d1: 22, d2: 28, win: "每月 22–28 日", wave: "w3", country: "🇦🇷 阿根廷能源部 / INDEC", metrics: "B7.5/B10 国内炼厂掺混销量、产量与海关出口", lag: "滞后 1–2 月", latest: "2026-09内销 / 10出口", src: "datos.energia.gob.ar / INDEC" },
      { bf: "eu", d1: 25, d2: 30, win: "每月 25–30 日", wave: "w3", country: "🇩🇪 德国 BAFA / 🇪🇸 西班牙 Cores", metrics: "德/西国内实物生柴+纯HVO 月度掺混消费实绩（补全纯HVO拆分）", lag: "滞后 2 月", latest: esLast ? esLast.ym : "2026-09", src: "bafa.de / ufop.de / cores.es" },
      { bf: "asia", d1: 25, d2: 30, win: "每月 25–30 日", wave: "w3", country: "🇮🇩 印尼 GAPKI", metrics: "印尼国内生柴/食用/油脂化工棕榈油月度消费", lag: "滞后 2 月", latest: idLast ? idLast.ym : "2026-09", src: "翡翠AI MCP (palm_supply_demand) / gapki.id" },
      { bf: "asia", d1: 25, d2: 31, win: "每月底 (25–31日)", wave: "w3", country: "🇹🇭 泰国 EPPO / DOEB", metrics: "泰国 B100 生柴日均产消与 B5/B7 掺混月报", lag: "滞后 1–2 月", latest: "2026-08 (EPPO)", src: "eppo.go.th / doeb.go.th" },
      { bf: "us", d1: 28, d2: 31, win: "每月最后工作日", wave: "w3", country: "🇺🇸 美国 EIA (PSM / Form 819)", metrics: "BD/RD/汽柴油消费、添加率、原料投料与月度产能", lag: "滞后 2 月", latest: bdrdLast ? `2026-${String(bdrdLast[0]).padStart(2, "0")}` : "2026-09", src: "eia.gov PSM & Form EIA-819" },
      { bf: "eu", d1: 0, d2: 0, win: "季度 (2/5/8/11月)", wave: "w4", country: "🇬🇧 英国 RTFO / 🇪🇺 欧盟阿根廷 MIP", metrics: "英国 RTFO 季报；欧盟季度重算阿根廷 SME 最低进口限价 MIP", lag: "季度更新", latest: "2026 Q4 实测", src: "gov.uk / EU Official Journal", periodic: true },
      { bf: "asia", d1: 0, d2: 0, win: "半年度 / 年度", wave: "w4", country: "🇰🇷 韩国 MOTIE RFS", metrics: "韩国 RFS 强制掺混 (4.0%→4.5%) 半年度及年度实绩", lag: "半年/年度", latest: "2026 阶段实测", src: "motie.go.kr", periodic: true },
    ];

    const dueNow = [];
    const dueSoon = [];
    const evalStatus = (item) => {
      if (item.weekly) return { cls: "badge-eu", txt: "每周二滚动", level: "weekly" };
      if (item.periodic) return { cls: "badge-neutral", txt: "季度/年度追踪", level: "periodic" };
      if (day >= item.d1 && day <= item.d2) {
        dueNow.push(item);
        return { cls: "badge-us", txt: "🔴 正在发布窗口", level: "now" };
      }
      if (item.d1 > day && item.d1 - day <= 5) {
        const diff = item.d1 - day;
        dueSoon.push({ item, diff });
        return { cls: "badge-latam", txt: `🟠 ${diff}天后到点`, level: "soon" };
      }
      if (item.d1 > day) {
        return { cls: "badge-eu", txt: `本月 ${item.d1} 日待发`, level: "later" };
      }
      const nextMo = mo === 12 ? 1 : mo + 1;
      return { cls: "badge-sea", txt: `✅ 本月已过 · 下期 ${nextMo}/${item.d1}`, level: "done" };
    };

    const rowsMeta = schedule.map((it) => ({ ...it, st: evalStatus(it) }));
    return { yr, mo, day, rowsMeta, dueNow, dueSoon };
  }

  function renderMonthlyReleaseTimeline() {
    const alertStrip = $("#releaseAlertStrip");
    const track = $("#releaseTimelineTrack");
    const tb = $("#releaseScheduleBody");
    const badge = $("#releaseTodayBadge");
    if (!tb || !track) return;

    const { yr, mo, day, rowsMeta, dueNow, dueSoon } = buildMonthlyReleaseSchedule();
    if (badge) badge.textContent = `今日 ${yr}-${String(mo).padStart(2, "0")}-${String(day).padStart(2, "0")}（本月第 ${day} 日）`;

    if (alertStrip) {
      const chips = [];
      if (dueNow.length) {
        chips.push(`<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fca5a5;color:#991b1b;">🔔 <b>今日正值发布窗口</b>：${dueNow.map((x) => `${x.country}（${x.win}）`).join(" · ")}</span>`);
      }
      if (dueSoon.length) {
        chips.push(`<span class="ustf-feed-chip" style="background:#fffbeb;border-color:#fde68a;color:#92400e;">⏰ <b>未来 5 天即将到点</b>：${dueSoon.map((x) => `${x.item.country}（${x.diff}天后·${x.item.d1}日）`).join(" · ")}</span>`);
      }
      if (!chips.length) {
        chips.push(`<span class="ustf-feed-chip" style="background:#f0fdf4;border-color:#bbf7d0;">✅ 未来 5 天无密集月报窗口，下一轮高频更新集中在每月 10 日（MPOB/MPA）与 20 日（EPA/海关）</span>`);
      }
      chips.push(`<span class="ustf-feed-chip">💡 每月 3 大集中更新节点：<b>10日（马/新）</b> → <b>20日（美EPA/中海关）</b> → <b>25–31日（巴/阿/欧/印/泰/美EIA）</b></span>`);
      alertStrip.innerHTML = chips.join("");
    }

    const waves = [
      { id: "w1", range: "上旬 · 1–10 日", active: day >= 1 && day <= 10, items: "🇮🇩 ESDM 定价(1日) · 🇪🇺 Taxud(每周二) · 🇲🇾 MPOB(10日)" },
      { id: "w2", range: "中旬 · 11–20 日", active: day >= 11 && day <= 20, items: "🇸🇬 MPA 船燃(12–15日) · 🇺🇸 EPA EMTS(15–20日) · 🇨🇳 海关(20日)" },
      { id: "w3", range: "下旬 · 21–31 日", active: day >= 21, items: "🇪🇺 Eurostat(API自动) · 🇧🇷 ANP · 🇦🇷 能源部 · 🇩🇪🇪🇸 BAFA/Cores · 🇮🇩 GAPKI · 🇹🇭 EPPO · 🇺🇸 EIA" },
      { id: "w4", range: "季度 / 年度窗口", active: false, items: "🇬🇧 UK RTFO(2/5/8/11月) · 🇰🇷 MOTIE RFS（法/意月度已接入 Eurostat）" },
    ];
    track.innerHTML = waves.map((w) => `
      <div style="border:1px solid ${w.active ? "#dc2626" : "#cbd5e1"};background:${w.active ? "#fef2f2" : "#f8fafc"};border-radius:8px;padding:9px 11px;">
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
          <b style="font-size:12px;color:${w.active ? "#991b1b" : "#0f2942"};">${w.range}</b>
          ${w.active ? '<span class="badge badge-us" style="font-size:9.5px;padding:1px 5px;">当前阶段</span>' : ""}
        </div>
        <div style="font-size:11px;color:#475569;line-height:1.45;">${w.items}</div>
      </div>
    `).join("");

    tb.innerHTML = rowsMeta.map((r) => {
      const rowBg = r.st.level === "now" ? ' style="background:#fef2f2;"' : (r.st.level === "soon" ? ' style="background:#fffbeb;"' : "");
      return `<tr${rowBg}>
        <td class="c"><b>${r.win}</b></td>
        <td><b>${r.country}</b></td>
        <td style="font-size:11.5px;color:#334155;">${r.metrics}</td>
        <td class="c" style="font-size:11.5px;color:#475569;">${r.lag}</td>
        <td class="c num"><b>${r.latest}</b></td>
        <td class="c"><span class="badge ${r.st.cls}">${r.st.txt}</span></td>
        <td style="font-size:11px;color:#64748b;">${r.src}</td>
      </tr>`;
    }).join("");
  }

  // ==================== SD TAB 4: POLICY MATRIX & 30-DAY MARKET NEWS WIRE ====================
  function escHtml(s) {
    return String(s || "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function renderMarketNewsWire() {
    const feedEl = $("#marketNewsWireFeed");
    if (!feedEl) return;
    const all = (sdState.data && sdState.data.market_news) || [];
    const cntArgus = all.filter((x) => x.tier_code === "argus").length;
    const cntFeicui = all.filter((x) => x.tier_code === "feicui").length;
    const cntRumor = all.filter((x) => x.tier_code === "rumor").length;
    if ($("#mnwCntAll")) $("#mnwCntAll").textContent = all.length;
    if ($("#mnwCntArgus")) $("#mnwCntArgus").textContent = cntArgus;
    if ($("#mnwCntFeicui")) $("#mnwCntFeicui").textContent = cntFeicui;
    if ($("#mnwCntRumor")) $("#mnwCntRumor").textContent = cntRumor;

    const filtered = all.filter((x) => {
      if (sdState.mnwTier !== "ALL" && x.tier_code !== sdState.mnwTier) return false;
      if (sdState.mnwRegion !== "ALL" && x.region !== sdState.mnwRegion) return false;
      return true;
    });

    if (!filtered.length) {
      feedEl.innerHTML = '<div class="mnw-empty">当前筛选条件下近 30 天暂无市场消息。</div>';
      return;
    }

    const regBadges = {
      EU: ["badge-eu", "欧洲"],
      US: ["badge-us", "美国"],
      LATAM: ["badge-latam", "南美"],
      CN: ["badge-cn", "中国"],
      SEA: ["badge-sea", "东南亚"],
      GLOBAL: ["badge-neutral", "全球"],
    };
    const tierMeta = {
      argus: ["mnw-tier-argus", "① Argus 权威"],
      feicui: ["mnw-tier-feicui", "② 翡翠AI 快讯"],
      rumor: ["mnw-tier-rumor", "③ 市场传闻"],
    };

    const grouped = [];
    const byDate = {};
    filtered.forEach((item) => {
      const dt = item.news_date || "";
      if (!byDate[dt]) {
        byDate[dt] = [];
        grouped.push({ date: dt, items: byDate[dt] });
      }
      byDate[dt].push(item);
    });

    feedEl.innerHTML = grouped
      .map((g) => {
        const cards = g.items
          .map((item) => {
            const tc = item.tier_code || "rumor";
            const [tCls, tLbl] = tierMeta[tc] || tierMeta.rumor;
            const [rCls, rLbl] = regBadges[item.region] || regBadges.GLOBAL;
            const timePart = (item.published_at || "").length > 10 ? item.published_at.slice(11, 16) : "";
            const quoteHtml = item.original_text
              ? `<div class="mnw-quote">原文：${escHtml(item.original_text)}</div>`
              : "";
            const sumHtml = item.summary ? `<div class="mnw-summary">${escHtml(item.summary)}</div>` : "";
            return `
              <div class="mnw-item tier-${tc}">
                <div class="mnw-meta">
                  <span class="mnw-tier-pill ${tCls}">${tLbl}</span>
                  <span class="badge ${rCls}">${rLbl}</span>
                  <span class="mnw-status-pill">${escHtml(item.status_tag || "")}</span>
                  <span class="mnw-src">${escHtml(item.source_label || "")}</span>
                  <span class="mnw-time">${escHtml(item.news_date)}${timePart ? " " + escHtml(timePart) : ""}</span>
                </div>
                <div class="mnw-title">${escHtml(item.title)}</div>
                ${sumHtml}
                ${quoteHtml}
              </div>`;
          })
          .join("");
        return `
          <div class="mnw-day-group">
            <div class="mnw-day-head">
              <span>📅 ${escHtml(g.date)}</span>
              <span class="mnw-day-count">${g.items.length} 条（按 ① Argus → ② 翡翠AI → ③ 市场传闻 排序）</span>
            </div>
            ${cards}
          </div>`;
      })
      .join("");
  }

  function loadSdTabPolicy() {
    const badges = { EU: "badge-eu", UK: "badge-eu", US: "badge-us", CA: "badge-us", SEA: "badge-sea", ID_MY: "badge-sea", TH_SG: "badge-sea", LATAM: "badge-latam", BR: "badge-latam", AR: "badge-latam", CN: "badge-cn", KR: "badge-cn" };
    const wallFallback = {
      EU: "法规软墙（B7 FAME 达上限，增量转向 HVO/SAF）",
      UK: "法规软墙（RTFO 碳票与 SAF Mandate 扩容驱动）",
      US: "法规软墙（RD 可直替柴油；RVO/E15 由法规决定）",
      CA: "法规软墙（CFR 低碳强度逐年收紧，依赖进口 HVO）",
      SEA: "物理硬墙（印尼 B50 逼近低温胶凝与补贴物流上限）",
      ID_MY: "物理硬墙（B50 逼近发动机与低温胶凝 gelling 上限）",
      TH_SG: "区域分化（泰国 B7 弹性调节 / 新加坡外向型 HEFA）",
      LATAM: "物理硬墙（巴西 E32/B16 逼近车队认证边界）",
      BR: "物理硬墙（巴西 E32 逼近车队认证边界；糖厂 50% 制糖天花板）",
      AR: "政策博弈（B7.5→B10 推进受国内通胀与出口税调节）",
      CN: "政策试点扩张期（港口船燃 B24 与 SAF 配额起步）",
      KR: "法规渐进（RFS 4.0%→4.5% 叠加 SAF 强制令推进）",
    };
    const defaultPolicyFunnel = [
      {
        region: "US", region_zh: "🇺🇸 美国 (RFS + 45Z)",
        target: "2026 BBD 90.7 亿 RIN（88.6 基础 + 2.1 SRE）；2027 92.0 亿 RIN；新农法案放开全年 E15",
        enacted: "已法定生效（EPA Set 2 终规 2026-03-27 生效；45Z 终规 12-21 延至 2027；进口半额惩罚延至 2028）",
        enacted_status: "active",
        fulfillment: "1–11 月净可用 69.83 亿 ÷ 序时义务 83.14 亿 = 84.0%（毛产 76.48 亿，注销 8.7%；靠期初结转补足，年末结转趋紧）",
        output: "2026 EPA 实测：RD ~225 kb/d（11 月 2.56 亿加仑）+ BD ~101 kb/d（11 月 1.20 亿加仑 / 开机率 76%）",
        feedstock: "美豆油 807 万吨（USDA 2026E，占 ~39%）；牛油 + UCO + DCO 合计 ~50%；菜籽油 ~180 万吨",
        marginal_delta: "2027 RVO 净增 +1.3 亿 RIN + 结转耗尽 + RD 系数下调 → 预计边际拉动北美原料 +180~250 万吨（美豆油 +100~135 万吨）",
      },
      {
        region: "EU", region_zh: "🇪🇺 欧盟 (RED III / ReFuelEU)",
        target: "2026 德/荷取消 Annex IX 双倍计数（德 GHG 12%）；航空 2% SAF；12-30 EUDR 生效",
        enacted: "已立法生效（德国 2026-06 立法落地追溯全年；荷兰 2026-01 实施；ReFuelEU 2% 强制执行）",
        enacted_status: "active",
        fulfillment: "物理掺混兑现率 ~92%–96%；但 2025 冻结碳票将于 2027-01-01 解冻，构成短期合规稀释变量",
        output: "欧盟 HVO 总需求 2026E 7.0 Mt（+32% YoY，德 2.1 Mt/+162.5%）；FAME 约 11.5–12.0 Mt（RME 占 45%）",
        feedstock: "菜籽油 735 万吨（USDA 2026E，RME 主原料）；废油脂/UCO 进口 1–10 月 245 万吨（+17% YoY）",
        marginal_delta: "取消双倍计数拉动 2026 HVO/废油刚需 +170 万吨；但 2027 冻结碳票解冻将令菜籽油边际增量收窄至 +10~20 万吨",
      },
      {
        region: "ID_MY", region_zh: "🇮🇩 印尼 (B40 → B50)",
        target: "2026-07 启动 B50（ESDM 配额 1,675 万千升），2027E 全年化落地",
        enacted: "已正式生效（2026-07-09 启动 B50；受 BPDPKS 补贴池与低温胶凝/物流制约呈渐进爬坡）",
        enacted_status: "active",
        fulfillment: "截至 11 月配额完成率 82.6%（1–6 月月均 111 万吨 → 7–10 月跃升至 132–135 万吨/月，1–10 月累计 1,186.9 万吨）",
        output: "2026 全年估算生柴产量 ~1,460 万吨（~1,660 万千升）；10 月生柴棕油耗 134.0 万吨（占国内消费 59.6%）",
        feedstock: "100% 棕榈油（CPO）：USDA 2026E 印尼工业生柴耗棕 1,560 万吨（+50 万吨 YoY；印马合计 1,910 万吨）",
        marginal_delta: "2027 B50 全年化较 2026 上半年 B40 基数预计再增棕榈油刚需 +120~180 万吨（紧盯出口税补贴与 POGO 价差）",
      },
      {
        region: "BR", region_zh: "🇧🇷 巴西 (B15 → B16)",
        target: "2026 执行 B15；未来燃料法规划 2027-10 升至 B16（每年 +1% 至 2030 B20）",
        enacted: "B15 已生效（2025-08 起）；B16 已立法排期（受油价与通胀调节，目标 2027-10 落地）",
        enacted_status: "partial",
        fulfillment: "B15 实际执行率 ~98%–100%（ANP 强制合约采购屡次超额；1–10 月消费 8.58 百万 m³，同比 +5.2%）",
        output: "2026 1–10 月 ANP 实测产量 8.65 百万 m³（7–10 月稳居 91–93 万 m³/月），全年料达 ~10.3 百万 m³（~905 万吨）",
        feedstock: "豆油占 73.5%（~730 万吨/年）；牛油占 ~12%（因美关税出口降 19% 回流本土）；2027 玉米油 TCO 增至 61 万吨",
        marginal_delta: "若 2027-10 如期落地 B16，Q4 新增生柴 ~1.8 亿升、2028 全年化新增 ~75 万吨（对应新增豆油耗量 +55 万吨）",
      },
      {
        region: "CN", region_zh: "🇨🇳 中国 (B24 船燃 + SAF 配额)",
        target: "沿海港口船燃 B24 试点；2026 6 家白名单 SAF 出口配额 170.5 万吨；绿色燃料 CCER 方法学",
        enacted: "试点/白名单配额生效，尚无全国性道路强制令（出口受欧美四重关税及 12-18 欧盟 SAF 登记制约）",
        enacted_status: "partial",
        fulfillment: "SAF 白名单出口 1–10 月实测 832.6 kt（配额完成率 48.8%）；11 月回升后 12-18 登记立案令节奏再度承压",
        output: "外向型 HEFA/UCOME 开工分化：UCOME 对欧受阻转亚太船燃；中国 UCO 对欧 1–9 月出口飙至 849 kt（+32% YoY）",
        feedstock: "100% 废油脂（UCO / 棕榈酸化油）：国内加氢级 UCO 12 月下旬反弹至 ¥7,000/t 抬升成本底",
        marginal_delta: "对三大食用植物油直接耗用近 0；边际通过抽走全球低 CI UCO 原料池，倒逼欧美回补本土豆油与菜籽油",
      },
      {
        region: "AR", region_zh: "🇦🇷 阿根廷 (B7.5 → B10 + MIP)",
        target: "2026 执行 B7.5；议会推进提高国内强制掺混至 B10；对欧保留 120 万吨 MIP 免税配额",
        enacted: "B7.5 现行有效；B10 法案 2026-12-17 获众议院通过，待参议院最终表决生效",
        enacted_status: "pending",
        fulfillment: "国内 B7.5 执行率 ~90%（受能源部定价调节）；对欧 MIP 出口 9–11 月单月达 60–110 kt（窗口开即放量）",
        output: "2026 11 月大豆压榨创 10 年新高；生柴年产量约 160–180 万吨（内销 ~100 万吨 + 对欧出口调节阀）",
        feedstock: "100% 豆油（SBO）：USDA 2026E 工业生柴耗豆油 140 万吨",
        marginal_delta: "若参议院落地 B10，预计 2027 新增阿根廷国内豆油消耗 +25~30 万吨，边际收紧南美豆油出口供应",
      },
    ];
    const funnelRows = (sdState.data && sdState.data.policy_funnel && sdState.data.policy_funnel.length)
      ? sdState.data.policy_funnel
      : defaultPolicyFunnel;
    const funnelBody = $("#policyFunnelBody");
    if (funnelBody) {
      funnelBody.innerHTML = funnelRows
        .map((r) => {
          const stCls = r.enacted_status === "active" ? "badge-open" : (r.enacted_status === "partial" ? "badge-cn" : "badge-neutral");
          const stLbl = r.enacted_status === "active" ? "已生效" : (r.enacted_status === "partial" ? "部分/排期" : "待终审");
          return `
            <tr>
              <td><span class="badge ${badges[r.region] || "badge-neutral"}">${r.region_zh}</span></td>
              <td style="font-size:12px;"><b>${r.target}</b></td>
              <td style="font-size:12px;"><span class="badge ${stCls}" style="margin-bottom:3px;display:inline-block;">${stLbl}</span><br>${r.enacted}</td>
              <td style="font-size:12px;color:#0f172a;font-weight:600;">${r.fulfillment}</td>
              <td style="font-size:12px;color:#334155;">${r.output}</td>
              <td style="font-size:12px;color:#475569;">${r.feedstock}</td>
              <td style="font-size:12px;color:#1e3a5f;font-weight:600;">${r.marginal_delta}</td>
            </tr>`;
        })
        .join("");
    }

    $("#policyMatrixBody").innerHTML = (sdState.data.policy_matrix || [])
      .map(
        (r) => {
          const wallTxt = r.blend_wall || wallFallback[r.region] || "法规调节型";
          const isHard = wallTxt.indexOf("物理硬墙") >= 0;
          return `
        <tr>
          <td><span class="badge ${badges[r.region] || "badge-neutral"}">${r.region_zh}</span></td>
          <td><b>${r.framework}</b></td>
          <td style="font-size:12px;">${r.mandate_2026}</td>
          <td style="font-size:12px;color:${isHard ? "#b91c1c" : "#475569"};font-weight:${isHard ? "600" : "400"};">${wallTxt}</td>
          <td style="font-size:12px;color:#991b1b;">${r.trade_friction}</td>
          <td style="font-size:12px;color:#1e3a5f;">${r.market_impact}</td>
        </tr>`;
        }
      )
      .join("");

    if (!sdState.mnwWired) {
      sdState.mnwWired = true;
      const tSw = $("#mnwTierSwitch");
      if (tSw) {
        tSw.addEventListener("click", (e) => {
          const btn = e.target.closest(".seg-btn");
          if (!btn) return;
          tSw.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          sdState.mnwTier = btn.dataset.tier || "ALL";
          renderMarketNewsWire();
        });
      }
      const rSw = $("#mnwRegionSwitch");
      if (rSw) {
        rSw.addEventListener("click", (e) => {
          const btn = e.target.closest(".seg-btn");
          if (!btn) return;
          rSw.querySelectorAll(".seg-btn").forEach((b) => b.classList.remove("active"));
          btn.classList.add("active");
          sdState.mnwRegion = btn.dataset.reg || "ALL";
          renderMarketNewsWire();
        });
      }
    }
    renderMarketNewsWire();
  }

  // ==================== SD TAB 5: US FEEDSTOCKS & BIO PRODUCTS TRADEFLOW (INSTITUTIONAL DESK) ====================
  const US_TF_MONTHS = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];
  const US_TF_GROUP_META = {
    bio_trade: { label: "RD & BD 贸易", sheet: "1_RD与BD贸易流", badge: "badge-us" },
    uco: { label: "UCO 进口", sheet: "2_UCO分国别进口", badge: "badge-cn" },
    tallow: { label: "牛油进口", sheet: "3_牛油分国别进口", badge: "badge-latam" },
    feedstock: { label: "菜油/EIA投料", sheet: "4_菜油与EIA投料", badge: "badge-sea" },
    utilization: { label: "EIA 开机率", sheet: "5_EIA装置开机率", badge: "badge-eu" },
  };
  const US_TF_LINE_STYLES = {
    "2025": { color: "#b91c1c", width: 2.4, z: 8 },
    "2024": { color: "#1e293b", width: 1.9, z: 7 },
    "2023": { color: "#64748b", width: 1.4, z: 6 },
    "2022": { color: "#3b82f6", width: 1.3, z: 5 },
    "2021": { color: "#84a98c", width: 1.2, z: 4 },
    "2020": { color: "#bfa87e", width: 1.1, z: 3 },
  };

  function getUsTfChartInst(domId) {
    const dom = document.getElementById(domId);
    if (!dom) return null;
    if (!sdState.usTfCharts[domId]) {
      sdState.usTfCharts[domId] = window.echarts.init(dom);
    }
    return sdState.usTfCharts[domId];
  }

  function buildContinuousTimeline(startYear, endYear) {
    const months = [];
    for (let y = startYear; y <= endYear; y++) {
      for (let m = 1; m <= 12; m++) {
        months.push(`${y}-${String(m).padStart(2, "0")}`);
      }
    }
    return months;
  }

  function seriesAtYm(spec, ym, scale = 1) {
    if (!spec || !spec.data) return null;
    const [yr, mm] = ym.split("-");
    const arr = spec.data[yr];
    if (!arr) return null;
    const v = arr[Number(mm) - 1];
    return v === null || v === undefined ? null : Number((Number(v) * scale).toFixed(2));
  }

  function computeSeriesStats(spec) {
    const d = (spec && spec.data) || {};
    const a26 = d["2026"] || [];
    const a25 = d["2025"] || [];
    const isPct = spec.unit === "%";
    let lastIdx = -1;
    for (let i = a26.length - 1; i >= 0; i--) {
      if (a26[i] !== null && a26[i] !== undefined) { lastIdx = i; break; }
    }
    const lastYm = lastIdx >= 0 ? `2026-${String(lastIdx + 1).padStart(2, "0")}` : "--";
    const lastVal = lastIdx >= 0 ? Number(a26[lastIdx]) : null;
    const prevVal = lastIdx >= 0 && a25[lastIdx] !== null && a25[lastIdx] !== undefined ? Number(a25[lastIdx]) : null;

    let yoyVal = null;
    if (lastVal !== null && prevVal !== null) {
      yoyVal = isPct ? lastVal - prevVal : (Math.abs(prevVal) >= 0.5 ? ((lastVal - prevVal) / Math.abs(prevVal)) * 100 : null);
    }

    const v26 = [];
    const v25Same = [];
    for (let i = 0; i < 12; i++) {
      if (a26[i] !== null && a26[i] !== undefined) {
        v26.push(Number(a26[i]));
        if (a25[i] !== null && a25[i] !== undefined) v25Same.push(Number(a25[i]));
      }
    }
    const ytd26 = v26.length ? (isPct ? v26.reduce((s, x) => s + x, 0) / v26.length : v26.reduce((s, x) => s + x, 0)) : null;
    const ytd25 = v25Same.length ? (isPct ? v25Same.reduce((s, x) => s + x, 0) / v25Same.length : v25Same.reduce((s, x) => s + x, 0)) : null;
    let ytdYoy = null;
    if (ytd26 !== null && ytd25 !== null) {
      ytdYoy = isPct ? ytd26 - ytd25 : (Math.abs(ytd25) >= 0.5 ? ((ytd26 - ytd25) / Math.abs(ytd25)) * 100 : null);
    }

    // 2025-01..2026-last continuous values for sparkline
    const spark = [];
    for (let i = 0; i < 12; i++) if (a25[i] !== null && a25[i] !== undefined) spark.push(Number(a25[i]));
    for (let i = 0; i <= lastIdx; i++) if (a26[i] !== null && a26[i] !== undefined) spark.push(Number(a26[i]));

    return { lastIdx, lastYm, lastVal, prevVal, yoyVal, ytd26, ytd25, ytdYoy, spark, isPct };
  }

  function formatDeltaBadge(val, isPct) {
    if (val === null || val === undefined || isNaN(val)) return '<span style="color:#94a3b8;">--</span>';
    const cls = val >= 0 ? "pos" : "neg";
    if (isPct) return `<span class="num ${cls}" style="font-weight:700;">${val >= 0 ? "+" : ""}${val.toFixed(1)}pp</span>`;
    const txt = Math.abs(val) > 999 ? (val > 0 ? ">+999%" : "<-999%") : `${val >= 0 ? "+" : ""}${val.toFixed(1)}%`;
    return `<span class="num ${cls}" style="font-weight:700;">${txt}</span>`;
  }

  function makeSvgSparkline(vals, width = 88, height = 22) {
    if (!vals || vals.length < 2) return '<span style="color:#cbd5e1;">--</span>';
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const span = max - min || 1;
    const pts = vals.map((v, i) => {
      const x = ((i / (vals.length - 1)) * (width - 6) + 3).toFixed(1);
      const y = (height - 3 - ((v - min) / span) * (height - 6)).toFixed(1);
      return `${x},${y}`;
    });
    const last = vals[vals.length - 1];
    const first = vals[0];
    const stroke = last >= first ? "#dc2626" : "#15803d";
    const lastPt = pts[pts.length - 1].split(",");
    return `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" style="vertical-align:middle;overflow:visible;">
      <polyline fill="none" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round" stroke-linecap="round" points="${pts.join(" ")}" />
      <circle cx="${lastPt[0]}" cy="${lastPt[1]}" r="2.3" fill="${stroke}" />
    </svg>`;
  }

  function renderUsTfKpis(d) {
    const k = d.kpis || {};
    const badgesEl = $("#usTfBadges");
    if (badgesEl) {
      badgesEl.innerHTML = `
        <span class="ustf-src-pill">US Census 截至 ${k.census_as_of || "--"}</span>
        <span class="ustf-src-pill">U.S. EIA 截至 ${k.eia_as_of || "--"}</span>
        <span class="ustf-src-pill">重量口径统一：万吨 · ${d.chart_count || 38} 项序列</span>`;
    }
    const strip = $("#usTfKpiStrip");
    if (!strip) return;
    const sboLatest = k.sbo_feed_latest || ["--", 0];
    const bdUtil = k.bd_util_latest || ["--", 0];
    const rdUtil = k.rd_util_latest || ["--", 0];
    const ethUtil = k.eth_util_latest || ["--", 0];
    const rdValLat = k.rd_exp_val_latest || ["2026-10", null];
    const rdValMom = k.rd_exp_val_mom_pct != null ? `${k.rd_exp_val_mom_pct >= 0 ? "+" : ""}${k.rd_exp_val_mom_pct}%` : "--";
    strip.innerHTML = `
      <div class="ustf-kpi-box kpi-clickable" data-ustf-kpi="rd_exp" title="点击查看美国月度 RD 出口走势明细">
        <div class="ustf-kpi-lbl">🇺🇸 2026 YTD RD 出口 (EIA 1–9月) <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">${fmt(k.rd_exp_2026_ytd_kt / 10, 1)}<small>万吨</small></div>
        <div class="ustf-kpi-note">加 ${fmt(k.rd_exp_ca_2026_ytd_kt / 10, 1)} · 欧+英 ${fmt(k.rd_exp_eu_2026_ytd_kt / 10, 1)} · ${rdValLat[0]}海关 $${fmt(rdValLat[1], 1)}M (${rdValMom})</div>
      </div>
      <div class="ustf-kpi-box kpi-clickable" data-ustf-kpi="uco_imp" title="点击查看美国月度 UCO 进口走势明细">
        <div class="ustf-kpi-lbl">♻️ 2026 YTD UCO 进口 (1–10月) <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">${fmt(k.uco_imp_2026_ytd_kt / 10, 1)}<small>万吨</small></div>
        <div class="ustf-kpi-note">US Census 151800 · 7月峰值 33.9 万吨</div>
      </div>
      <div class="ustf-kpi-box kpi-clickable" data-ustf-kpi="tal_imp" title="点击查看美国月度牛油进口走势明细">
        <div class="ustf-kpi-lbl">🥩 2026 YTD 牛油进口 (1–10月) <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">${fmt(k.tal_imp_2026_ytd_kt / 10, 1)}<small>万吨</small></div>
        <div class="ustf-kpi-note">10月 16.3 万吨创年内新高 (巴/澳/加)</div>
      </div>
      <div class="ustf-kpi-box kpi-clickable" data-ustf-kpi="can_imp" title="点击查看美国月度菜籽油进口走势明细">
        <div class="ustf-kpi-lbl">🌼 2026 YTD 菜籽油进口 (1–10月) <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">${fmt(k.can_imp_2026_ytd_kt / 10, 1)}<small>万吨</small></div>
        <div class="ustf-kpi-note">加拿大占 ~99% · 10月 29.6 万吨</div>
      </div>
      <div class="ustf-kpi-box kpi-clickable" data-ustf-kpi="sbo_feed" title="点击查看美国 EIA 豆油月度生柴投料走势明细">
        <div class="ustf-kpi-lbl">🫘 最新 EIA 豆油投料 (${sboLatest[0]}) <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">${fmt(sboLatest[1] / 10, 1)}<small>万吨/月</small></div>
        <div class="ustf-kpi-note">2026前9月同比大增 · RD端拉动显著</div>
      </div>
      <div class="ustf-kpi-box kpi-clickable" data-ustf-kpi="util" title="点击查看美国 BD / RD / 乙醇月度开机率走势明细">
        <div class="ustf-kpi-lbl">🏭 EIA 最新开机率 (${bdUtil[0]}) <span class="kpi-click-hint">📈 走势</span></div>
        <div class="ustf-kpi-val">BD ${fmt(bdUtil[1], 1)}%<small>RD ${fmt(rdUtil[1], 1)}%</small></div>
        <div class="ustf-kpi-note">燃料乙醇开机率 ${fmt(ethUtil[1], 1)}%</div>
      </div>
    `;
    strip.querySelectorAll("[data-ustf-kpi]").forEach((box) => {
      box.addEventListener("click", () => {
        const key = box.dataset.ustfKpi;
        const M = sdState.usTfMap || {};
        const pick = (ids, kw) => {
          for (const id of ids) if (M[id]) return M[id];
          return Object.values(M).find((c) => kw.every((w) => String(c.id || c.title || "").toLowerCase().includes(w))) || null;
        };
        let spec = null;
        if (key === "rd_exp") spec = pick(["rd_exp_total", "rd_exp_world", "rd_exp"], ["rd", "exp"]);
        else if (key === "uco_imp") spec = pick(["uco_imp_world", "uco_imp_total"], ["uco", "imp"]);
        else if (key === "tal_imp") spec = pick(["tal_imp_world", "tal_imp_total"], ["tal", "imp"]);
        else if (key === "can_imp") spec = pick(["can_imp_world", "can_imp_total"], ["can", "imp"]);
        else if (key === "sbo_feed") spec = pick(["sbo_feed_total", "feed_sbo_total", "sbo_feed"], ["sbo", "feed"]);
        else if (key === "util") spec = pick(["rd_util", "bd_util", "util_rd"], ["util"]);
        if (spec) openUsTfModal(spec);
      });
    });
  }

  // --- ROW 1 LEFT: Diverging Net Trade Balance Chart (RD / RD Value Early-Indicator / BD) ---
  function renderUsTfBalanceChart() {
    const chart = getUsTfChartInst("chartUsTfBalance");
    if (!chart) return;
    const M = sdState.usTfMap;
    const mode = sdState.usTfBalanceMode;
    const isVal = mode === "rd_val";
    const timeline = isVal
      ? buildContinuousTimeline(2025, 2026).filter((ym) => ym <= "2026-10")
      : buildContinuousTimeline(2023, 2026).filter((ym) => ym <= (mode === "rd" ? "2026-09" : "2026-10"));
    const unitLbl = isVal ? "MUSD" : "万吨";
    const dec = isVal ? 1 : 2;
    const subEl = $("#usTfBalanceSub");
    if (subEl) {
      subEl.textContent = isVal
        ? "US Census Schedule B 2710194550 月度 RD 出口额先行指标（百万美元，领先 EIA 1 个月至 2026-10；10月环比 +96.5% 且 100% 发往加拿大）"
        : "正轴=进口 · 负轴=出口分流向 · 折线=净进口（单位统一：万吨/月；2026-04~09 美国 RD 连续零进口）";
    }

    let series = [];
    if (isVal) {
      const valCa = timeline.map((ym) => seriesAtYm(M.us_rd_exp_val_ca, ym, 1));
      const valEu = timeline.map((ym) => seriesAtYm(M.us_rd_exp_val_eu, ym, 1));
      const valTot = timeline.map((ym) => seriesAtYm(M.us_rd_exp_val_world, ym, 1));
      series = [
        { name: "出口额→加拿大 (MUSD)", type: "bar", stack: "rv", barMaxWidth: 22, itemStyle: { color: "#1d4ed8", borderRadius: [0, 0, 0, 0] }, data: valCa },
        { name: "出口额→欧洲 (MUSD)", type: "bar", stack: "rv", barMaxWidth: 22, itemStyle: { color: "#f59e0b", borderRadius: [3, 3, 0, 0] }, data: valEu },
        {
          name: "全球 RD 出口总额 (线)",
          type: "line",
          z: 10,
          symbol: "circle",
          symbolSize: 5,
          lineStyle: { color: "#dc2626", width: 2.4 },
          itemStyle: { color: "#dc2626" },
          data: valTot,
        },
      ];
    } else if (mode === "rd") {
      const impData = timeline.map((ym) => seriesAtYm(M.us_rd_imp_world, ym, 1));
      const expCa = timeline.map((ym) => {
        const v = seriesAtYm(M.us_rd_exp_ca, ym, 1);
        return v === null ? null : -v;
      });
      const expEu = timeline.map((ym) => {
        const v = seriesAtYm(M.us_rd_exp_eu, ym, 1);
        return v === null ? null : -v;
      });
      const netLine = timeline.map((ym) => seriesAtYm(M.us_rd_net_imp, ym, 1));
      series = [
        { name: "RD 进口 (+)", type: "bar", stack: "imp", barMaxWidth: 13, itemStyle: { color: "#0d9488", borderRadius: [2, 2, 0, 0] }, data: impData },
        { name: "出口→加拿大 (-)", type: "bar", stack: "exp", barMaxWidth: 13, itemStyle: { color: "#1d4ed8", borderRadius: [0, 0, 2, 2] }, data: expCa },
        { name: "出口→欧+英 (-)", type: "bar", stack: "exp", barMaxWidth: 13, itemStyle: { color: "#f59e0b", borderRadius: [0, 0, 2, 2] }, data: expEu },
        {
          name: "RD 净进口",
          type: "line",
          z: 10,
          symbol: "circle",
          symbolSize: 4,
          lineStyle: { color: "#dc2626", width: 2.5 },
          itemStyle: { color: "#dc2626" },
          data: netLine,
        },
      ];
    } else {
      const impEu = timeline.map((ym) => seriesAtYm(M.us_bd_imp_eu, ym, 1));
      const impCa = timeline.map((ym) => seriesAtYm(M.us_bd_imp_ca, ym, 1));
      const impOth = timeline.map((ym) => {
        const w = seriesAtYm(M.us_bd_imp_world, ym, 1);
        const e = seriesAtYm(M.us_bd_imp_eu, ym, 1) || 0;
        const c = seriesAtYm(M.us_bd_imp_ca, ym, 1) || 0;
        return w === null ? null : Number(Math.max(0, w - e - c).toFixed(2));
      });
      const expCa = timeline.map((ym) => {
        const v = seriesAtYm(M.us_bd_exp_ca, ym, 1);
        return v === null ? null : -v;
      });
      const expPe = timeline.map((ym) => {
        const v = seriesAtYm(M.us_bd_exp_pe, ym, 1);
        return v === null ? null : -v;
      });
      const netLine = timeline.map((ym) => seriesAtYm(M.us_bd_net_imp, ym, 1));
      series = [
        { name: "BD 进口←欧洲 (+)", type: "bar", stack: "imp", barMaxWidth: 14, itemStyle: { color: "#2563eb" }, data: impEu },
        { name: "BD 进口←加拿大 (+)", type: "bar", stack: "imp", barMaxWidth: 14, itemStyle: { color: "#38bdf8" }, data: impCa },
        { name: "BD 进口←其他 (+)", type: "bar", stack: "imp", barMaxWidth: 14, itemStyle: { color: "#94a3b8" }, data: impOth },
        { name: "BD 出口→加拿大 (-)", type: "bar", stack: "exp", barMaxWidth: 14, itemStyle: { color: "#f59e0b" }, data: expCa },
        { name: "BD 出口→秘鲁 (-)", type: "bar", stack: "exp", barMaxWidth: 14, itemStyle: { color: "#a855f7" }, data: expPe },
        {
          name: "BD 净进口",
          type: "line",
          z: 10,
          symbol: "circle",
          symbolSize: 4,
          lineStyle: { color: "#dc2626", width: 2.5 },
          itemStyle: { color: "#dc2626" },
          data: netLine,
        },
      ];
    }

    chart.clear();
    chart.setOption({
      animation: false,
      legend: { top: 0, type: "scroll", itemWidth: 14, itemHeight: 8, textStyle: { fontSize: 11, color: "#334155" } },
      grid: { left: 52, right: 18, top: 52, bottom: 28 },
      tooltip: {
        trigger: "axis",
        confine: true,
        axisPointer: { type: "shadow" },
        backgroundColor: "rgba(15,23,42,0.95)",
        borderColor: "#334155",
        textStyle: { color: "#f8fafc", fontSize: 11.5 },
        formatter: (ps) => {
          if (!ps || !ps.length) return "";
          const rows = ps
            .filter((p) => p.value !== null && p.value !== undefined)
            .map((p) => `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${p.marker}${p.seriesName}</span><b>${fmt(p.value, dec)} ${unitLbl}</b></div>`)
            .join("");
          return `<div style="min-width:190px;"><div style="font-weight:700;color:#fef08a;margin-bottom:4px;">${ps[0].axisValue}</div>${rows}</div>`;
        },
      },
      xAxis: {
        type: "category",
        data: timeline,
        axisLabel: { color: "#475569", fontSize: 10.2, interval: isVal ? 2 : 5 },
        axisLine: { lineStyle: { color: "#cbd5e1" } },
      },
      yAxis: {
        type: "value",
        name: unitLbl,
        nameGap: 10,
        nameTextStyle: { color: "#64748b", fontSize: 10.5 },
        axisLabel: { color: "#64748b", fontSize: 10.5 },
        splitLine: { lineStyle: { color: "#f1f5f9" } },
      },
      series,
    });
  }

  // --- ROW 1 RIGHT: RD & BD Corridor Quantitative Matrix ---
  function renderUsTfTradeMatrix() {
    const tbody = $("#usTfTradeMatrixBody");
    if (!tbody) return;
    const list = (sdState.usTfData.charts || []).filter((c) => c.group === "bio_trade");
    tbody.innerHTML = list
      .map((spec) => {
        const st = computeSeriesStats(spec);
        const dec = spec.unit === "万吨" ? 2 : 1;
        return `
          <tr class="clickable" data-open-cid="${spec.id}" title="点击查看 ${spec.title} 完整多年度月度表">
            <td><b>${spec.title}</b> <span style="color:#94a3b8;font-size:10.5px;">(${spec.unit})</span></td>
            <td class="c num" style="color:#64748b;">${st.lastYm}</td>
            <td class="r num"><b>${st.lastVal === null ? "--" : fmt(st.lastVal, dec)}</b></td>
            <td class="r">${formatDeltaBadge(st.yoyVal, st.isPct)}</td>
            <td class="r num"><b>${st.ytd26 === null ? "--" : fmt(st.ytd26, dec)}</b></td>
            <td class="r">${formatDeltaBadge(st.ytdYoy, st.isPct)}</td>
            <td class="c">${makeSvgSparkline(st.spark, 74, 20)}</td>
          </tr>`;
      })
      .join("");
    tbody.querySelectorAll("[data-open-cid]").forEach((tr) => {
      tr.addEventListener("click", () => {
        const spec = sdState.usTfMap[tr.dataset.openCid];
        if (spec) openUsTfModal(spec);
      });
    });
  }

  // --- ROW 2: Feedstock Import Origin Mix (Stacked Area + Share Table) ---
  function getOriginConfig(comm) {
    const M = sdState.usTfMap;
    if (comm === "uco") {
      return {
        title: "美国废食用油 (UCO) 分国别进口结构演变 (2023–2026 · 月度堆叠柱)",
        tableTitle: "UCO 分国别 2026 YTD 份额与近3月实绩 (HS 151800)",
        totalSpec: M.uco_imp_world,
        parts: [
          { name: "中国 (CN)", spec: M.uco_imp_cn, color: "#dc2626" },
          { name: "欧洲 (EU+UK)", spec: M.uco_imp_eu, color: "#7c3aed" },
          { name: "马来西亚 (MY)", spec: M.uco_imp_my, color: "#2563eb" },
          { name: "韩国 (KR)", spec: M.uco_imp_kr, color: "#ec4899" },
          { name: "加拿大 (CA)", spec: M.uco_imp_ca, color: "#0d9488" },
          { name: "澳大利亚 (AU)", spec: M.uco_imp_au, color: "#d97706" },
          { name: "其他来源", spec: M.uco_imp_others, color: "#94a3b8" },
        ].filter((p) => p.spec || p.derivedOthers),
      };
    }
    if (comm === "tallow") {
      return {
        title: "美国牛油 (Tallow) 分国别进口结构演变 (2023–2026)",
        tableTitle: "牛油分国别 2026 YTD 份额与近3月实绩 (HS 150210)",
        totalSpec: M.tal_imp_world,
        parts: [
          { name: "巴西 (BR)", spec: M.tal_imp_br, color: "#15803d" },
          { name: "澳大利亚 (AU)", spec: M.tal_imp_au, color: "#d97706" },
          { name: "加拿大 (CA)", spec: M.tal_imp_ca, color: "#2563eb" },
          { name: "新西兰 (NZ)", spec: M.tal_imp_nz, color: "#0d9488" },
          { name: "乌拉圭 (UY)", spec: M.tal_imp_uy, color: "#7c3aed" },
          { name: "其他来源国", derivedOthers: true, color: "#94a3b8" },
        ],
      };
    }
    return {
      title: "美国菜籽油 (Canola Oil) 进口结构演变 (2023–2026)",
      tableTitle: "菜籽油分国别 2026 YTD 份额与近3月实绩 (HS 1514)",
      totalSpec: M.canola_imp_world,
      parts: [
        { name: "加拿大 (CA)", spec: M.canola_imp_ca, color: "#163a5f" },
        { name: "非加拿大其他来源", derivedOthers: true, color: "#94a3b8" },
      ],
    };
  }

  function renderUsTfOriginSection() {
    const cfg = getOriginConfig(sdState.usTfOriginComm);
    const unitMode = sdState.usTfOriginUnit;
    $("#usTfOriginChartTitle").textContent = cfg.title;
    $("#usTfOriginTableTitle").textContent = cfg.tableTitle;

    const timeline = buildContinuousTimeline(2023, 2026).filter((ym) => ym <= "2026-10");
    const totals = timeline.map((ym) => seriesAtYm(cfg.totalSpec, ym, 1) || 0);

    // Compute each part's monthly array
    const rawPartVals = cfg.parts.map((p) => {
      if (!p.derivedOthers) {
        return timeline.map((ym) => seriesAtYm(p.spec, ym, 1) || 0);
      }
      return null;
    });
    const knownSums = timeline.map((_, idx) =>
      rawPartVals.reduce((s, arr) => s + (arr ? arr[idx] : 0), 0)
    );
    const partArrays = cfg.parts.map((p, pi) =>
      p.derivedOthers
        ? timeline.map((_, idx) => Number(Math.max(0, totals[idx] - knownSums[idx]).toFixed(1)))
        : rawPartVals[pi]
    );

    const chart = getUsTfChartInst("chartUsTfOriginStack");
    if (chart) {
      const series = cfg.parts.map((p, pi) => ({
        name: p.name,
        type: "bar",
        stack: "origin",
        barMaxWidth: 16,
        itemStyle: { color: p.color },
        data: partArrays[pi].map((v, idx) =>
          unitMode === "pct" ? (totals[idx] > 0 ? Number(((v / totals[idx]) * 100).toFixed(1)) : 0) : v
        ),
      }));
      if (unitMode !== "pct") {
        const ma3 = totals.map((_, i) => {
          const slice = totals.slice(Math.max(0, i - 2), i + 1);
          return Number((slice.reduce((a, b) => a + b, 0) / slice.length).toFixed(2));
        });
        series.push({
          name: "3月滚动均值",
          type: "line",
          smooth: 0.25,
          showSymbol: false,
          lineStyle: { width: 2.2, color: "#0f2942", type: "dashed" },
          itemStyle: { color: "#0f2942" },
          z: 5,
          data: ma3,
        });
      }

      chart.clear();
      chart.setOption({
        animation: false,
        legend: { top: 0, type: "plain", itemWidth: 11, itemHeight: 8, itemGap: 9, textStyle: { fontSize: 10.5, color: "#334155" } },
        grid: { left: 48, right: 16, top: 58, bottom: 28 },
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          borderColor: "#334155",
          textStyle: { color: "#f8fafc", fontSize: 11.5 },
          formatter: (ps) => {
            if (!ps || !ps.length) return "";
            const idx = ps[0].dataIndex;
            const tot = totals[idx];
            const rows = ps
              .map((p) => `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${p.marker}${p.seriesName}</span><b>${fmt(p.value, unitMode === "pct" ? 1 : 2)}${unitMode === "pct" ? "%" : " 万吨"}</b></div>`)
              .join("");
            return `<div style="min-width:185px;"><div style="font-weight:700;color:#fef08a;margin-bottom:4px;">${ps[0].axisValue} · 合计 ${fmt(tot, 2)} 万吨</div>${rows}</div>`;
          },
        },
        xAxis: {
          type: "category",
          data: timeline,
          axisLabel: { color: "#475569", fontSize: 10.2, interval: 5 },
        },
        yAxis: {
          type: "value",
          name: unitMode === "pct" ? "%" : "万吨",
          nameGap: 10,
          max: unitMode === "pct" ? 100 : undefined,
          nameTextStyle: { color: "#64748b", fontSize: 10.5 },
          axisLabel: { color: "#64748b", fontSize: 10.5, formatter: (v) => (unitMode === "pct" ? `${v}%` : `${v}`) },
          splitLine: { lineStyle: { color: "#f1f5f9" } },
        },
        series,
      });
    }

    // Build Full-Width Institutional 13-Column Data-Bar Origin Table
    const thead = $("#usTfOriginTableHead");
    const tbody = $("#usTfOriginTableBody");
    if (!thead || !tbody) return;

    const curYm = timeline[timeline.length - 1] || "2026-10";
    const [cY, cM] = curYm.split("-").map(Number);
    const prevYm = cM > 1 ? `${cY}-${String(cM - 1).padStart(2, "0")}` : `${cY - 1}-12`;
    const lyYm = `${cY - 1}-${String(cM).padStart(2, "0")}`;
    const idxCur = timeline.indexOf(curYm);
    const idxPrev = timeline.indexOf(prevYm);
    const idxLy = timeline.indexOf(lyYm);
    const curYtdIdxs = [];
    const lyYtdIdxs = [];
    timeline.forEach((ym, i) => {
      if (ym >= `${cY}-01` && ym <= curYm) curYtdIdxs.push(i);
      if (ym >= `${cY - 1}-01` && ym <= lyYm) lyYtdIdxs.push(i);
    });

    const commShort = sdState.usTfOriginComm === "uco" ? "UCO (HS 151800)" : (sdState.usTfOriginComm === "tallow" ? "牛油 Tallow (HS 150210)" : "菜籽油 Canola (HS 1514)");
    $("#usTfOriginTableTitle").textContent = `${cY}年${cM}月美国 ${commShort} 月度分国别进口量（单位：万吨）`;
    if ($("#usTfOriginTableSub")) {
      $("#usTfOriginTableSub").textContent = `数据来源：US Census / USDA GATS · 截至 ${curYm} · 含当月/环比/同比与 1–${cM} 月累计数据条（点击行弹出多年月度趋势）`;
    }

    const items = cfg.parts.map((p, pi) => {
      const arr = partArrays[pi];
      return {
        name: p.name,
        color: p.color,
        isOther: Boolean(p.derivedOthers) || p.name.indexOf("其他") >= 0,
        clickId: p.spec ? p.spec.id : null,
        vLy: idxLy >= 0 ? arr[idxLy] : null,
        vPrev: idxPrev >= 0 ? arr[idxPrev] : null,
        vCur: idxCur >= 0 ? arr[idxCur] : 0,
        ytdLy: lyYtdIdxs.reduce((s, i) => s + arr[i], 0),
        ytdCur: curYtdIdxs.reduce((s, i) => s + arr[i], 0),
      };
    });
    const totalOverride = {
      name: "总量",
      isTotal: true,
      clickId: cfg.totalSpec ? cfg.totalSpec.id : null,
      vLy: idxLy >= 0 ? totals[idxLy] : null,
      vPrev: idxPrev >= 0 ? totals[idxPrev] : null,
      vCur: idxCur >= 0 ? totals[idxCur] : 0,
      ytdLy: lyYtdIdxs.reduce((s, i) => s + totals[i], 0),
      ytdCur: curYtdIdxs.reduce((s, i) => s + totals[i], 0),
    };

    renderDataBarTradeMatrix(thead, tbody, {
      curY: cY, curM: cM, lyY: cY - 1, prevYm, lyYm, curYm,
      unit: "万吨", dec: 2, items, totalOverride,
      onRowClick: (cid) => {
        const spec = sdState.usTfMap[cid];
        if (spec) openUsTfModal(spec);
      },
    });
  }

  // --- ROW 3 LEFT: EIA Biofuel 5-Feedstock Pool Stacked Area ---
  function renderUsTfEiaFeedChart() {
    const chart = getUsTfChartInst("chartUsTfEiaFeed");
    if (!chart) return;
    if (sdState.usTfEiaFeedMode === "cy_tot") {
      const sea = sdState.data && sdState.data.us_monthly && sdState.data.us_monthly.feedstocks && sdState.data.us_monthly.feedstocks.total_feed;
      if (!sea) return;
      if ($("#usFeedTLTitle")) $("#usFeedTLTitle").textContent = "🇺🇸 美国 BD+RD 总原料用量对比 (作物年度 10月–9月)";
      if ($("#usFeedTLSub")) $("#usFeedTLSub").textContent = `万吨 · EIA Form 819 更新 ${sea.as_of || ""} · 25/26红线 vs 近3年 & 近5年区间带`;
      chart.clear();
      chart.setOption(buildSeasonalChartOption(sea, { title: "BD+RD 总原料用量", unit: "万吨", dec: 1 }), true);
      const strip = $("#usTfEiaFeedStrip");
      const cur = (sea.years && sea.years[sea.current_label]) || [];
      const lastP = cur.slice(-1)[0];
      if (strip && lastP) {
        strip.innerHTML = `<span class="ustf-feed-chip" style="background:#fef2f2;border-color:#fecaca;">25/26 9月总投料：<b>${fmt(lastP[1], 1)} 万吨</b>（25/26全作物年度创历史新高）</span>`;
      }
      return;
    }
    if ($("#usFeedTLTitle")) $("#usFeedTLTitle").textContent = "🇺🇸 美国 EIA 生物燃料五大原料月度投料结构 (2021–2026)";
    if ($("#usFeedTLSub")) $("#usFeedTLSub").textContent = "EIA Form 819 堆叠总量 (万吨) / 占比结构 (%)";
    const M = sdState.usTfMap;
    const mode = sdState.usTfEiaFeedMode;
    const timeline = buildContinuousTimeline(2021, 2026).filter((ym) => ym <= "2026-09");
    const feeds = [
      { name: "大豆油 (SBO)", spec: M.eia_feed_sbo, color: "#163a5f" },
      { name: "牛油 (Tallow)", spec: M.eia_feed_tallow, color: "#d97706" },
      { name: "废油 (UCO/YG)", spec: M.eia_feed_uco, color: "#0d9488" },
      { name: "玉米油 (DCO)", spec: M.eia_feed_dco, color: "#7c3aed" },
      { name: "菜籽油 (Canola)", spec: M.eia_feed_canola, color: "#2563eb" },
    ];
    const rawArrays = feeds.map((f) => timeline.map((ym) => seriesAtYm(f.spec, ym, 1) || 0));
    const totals = timeline.map((_, idx) => rawArrays.reduce((s, a) => s + a[idx], 0));

    const series = feeds.map((f, fi) => ({
      name: f.name,
      type: "line",
      stack: "feed",
      smooth: 0.15,
      showSymbol: false,
      lineStyle: { width: 1.2, color: f.color },
      areaStyle: { opacity: 0.8, color: f.color },
      itemStyle: { color: f.color },
      data: rawArrays[fi].map((v, idx) =>
        mode === "pct" ? (totals[idx] > 0 ? Number(((v / totals[idx]) * 100).toFixed(1)) : 0) : v
      ),
    }));

    chart.clear();
    chart.setOption({
      animation: false,
      legend: { top: 0, type: "scroll", itemWidth: 14, itemHeight: 8, textStyle: { fontSize: 11, color: "#334155" } },
      grid: { left: 50, right: 16, top: 52, bottom: 28 },
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: "rgba(15,23,42,0.95)",
        borderColor: "#334155",
        textStyle: { color: "#f8fafc", fontSize: 11.5 },
        formatter: (ps) => {
          if (!ps || !ps.length) return "";
          const idx = ps[0].dataIndex;
          const tot = totals[idx];
          const rows = ps
            .map((p) => `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${p.marker}${p.seriesName}</span><b>${fmt(p.value, 1)}${mode === "pct" ? "%" : " 万吨"}</b></div>`)
            .join("");
          return `<div style="min-width:185px;"><div style="font-weight:700;color:#fef08a;margin-bottom:4px;">${ps[0].axisValue} · 五大原料合计 ${fmt(tot, 1)} 万吨</div>${rows}</div>`;
        },
      },
      xAxis: {
        type: "category",
        boundaryGap: false,
        data: timeline,
        axisLabel: { color: "#475569", fontSize: 10.2, interval: 5 },
      },
      yAxis: {
        type: "value",
        name: mode === "pct" ? "%" : "万吨",
        nameGap: 10,
        max: mode === "pct" ? 100 : undefined,
        nameTextStyle: { color: "#64748b", fontSize: 10.5 },
        axisLabel: { color: "#64748b", fontSize: 10.5, formatter: (v) => (mode === "pct" ? `${v}%` : `${v}`) },
        splitLine: { lineStyle: { color: "#f1f5f9" } },
      },
      series,
    });

    // Bottom snapshot strip (latest 2026-09 shares + SBO->RD share)
    const lastIdx = timeline.length - 1;
    const totLast = totals[lastIdx] || 1;
    const sboRd = seriesAtYm(M.eia_feed_sbo_rd, "2026-09", 1) || 0;
    const sboTot = rawArrays[0][lastIdx] || 1;
    const strip = $("#usTfEiaFeedStrip");
    if (strip) {
      const chips = feeds.map((f, fi) => {
        const v = rawArrays[fi][lastIdx];
        const pct = ((v / totLast) * 100).toFixed(1);
        return `<span class="ustf-feed-chip"><i style="display:inline-block;width:7px;height:7px;border-radius:2px;background:${f.color};margin-right:4px;"></i>${f.name.split(" ")[0]} <b>${fmt(v, 1)}万吨</b> (${pct}%)</span>`;
      });
      chips.push(`<span class="ustf-feed-chip" style="background:#eff6ff;border-color:#bfdbfe;">豆油→RD装置 <b>${fmt(sboRd, 1)}万吨</b> (占豆油 ${((sboRd / sboTot) * 100).toFixed(1)}%)</span>`);
      strip.innerHTML = chips.join("");
    }
  }

  // --- ROW 3 RIGHT: Institutional Seasonal Calendar Heatmap OR Continuous 3-Plant Utilization ---
  function renderUsTfHeatmapOrUtil() {
    const chart = getUsTfChartInst("chartUsTfHeatmapOrUtil");
    if (!chart) return;
    const sel = $("#usTfHeatmapMetric");
    if (sel) sel.style.display = sdState.usTfRightMode === "heatmap" ? "" : "none";
    const ops = sdState.data && sdState.data.us_monthly && sdState.data.us_monthly.epa_ops;
    const uKey = sdState.usEpaUnit || "wt";
    const strip = $("#usTfUtilStrip");

    if (sdState.usTfRightMode === "rin_util" && ops && ops.rin_util) {
      const rows = ops.rin_util;
      const lastYmU = (rows.length && rows[rows.length - 1].ym) || "2026-11";
      if ($("#usTfRightCardTitle")) $("#usTfRightCardTitle").textContent = `🇺🇸 美国 BD / RD RIN 开机率趋势 (2022–${lastYmU})`;
      if ($("#usTfRightCardSub")) $("#usTfRightCardSub").textContent = "EPA EMTS 实测产量 / EIA 产能 (%) · 含 BD/RD 阶段均值参考线";
      chart.clear();
      chart.setOption({
        animation: false,
        tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { top: 0, textStyle: { fontSize: 11 } },
        grid: { left: 48, right: 20, top: 40, bottom: 48 },
        dataZoom: [{ type: "inside", start: 40, end: 100 }, { type: "slider", height: 16, bottom: 4 }],
        xAxis: { type: "category", data: rows.map((r) => r.ym), axisLabel: { color: "#475569", fontSize: 10 } },
        yAxis: { type: "value", name: "%", min: 35, max: 110, axisLabel: { formatter: "{value}%" }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [
          { name: "BD开机率", type: "line", smooth: 0.2, symbol: "none", lineStyle: { color: "#2563eb", width: 2.4 }, itemStyle: { color: "#2563eb" }, data: rows.map((r) => r["BD开机率"]) },
          { name: "RD开机率", type: "line", smooth: 0.2, symbol: "none", lineStyle: { color: "#0d9488", width: 2.4 }, itemStyle: { color: "#0d9488" }, data: rows.map((r) => r["RD开机率"]) },
          { name: "BD均值", type: "line", symbol: "none", lineStyle: { color: "#d97706", width: 1.5, type: "dashed" }, itemStyle: { color: "#d97706" }, data: rows.map((r) => r["BD平均开机率"]) },
          { name: "RD均值", type: "line", symbol: "none", lineStyle: { color: "#7c3aed", width: 1.5, type: "dashed" }, itemStyle: { color: "#7c3aed" }, data: rows.map((r) => r["RD平均开机率"]) },
        ],
      }, true);
      const last = rows[rows.length - 1];
      if (strip && last) strip.innerHTML = `<span class="ustf-feed-chip">${last.ym}：BD 开机率 <b>${fmt(last["BD开机率"], 1)}%</b>（均值 ${fmt(last["BD平均开机率"], 1)}%）· RD 开机率 <b>${fmt(last["RD开机率"], 1)}%</b>（均值 ${fmt(last["RD平均开机率"], 1)}%）</span>`;
      return;
    }

    if (sdState.usTfRightMode === "rin_prod" && ops) {
      const rows = (uKey === "wt" ? ops.rin_prod_wt : ops.rin_prod_mgal) || [];
      const lastYmP = (rows.length && rows[rows.length - 1].ym) || "2026-11";
      const uTxt = uKey === "wt" ? "万吨" : "百万加仑";
      if ($("#usTfRightCardTitle")) $("#usTfRightCardTitle").textContent = `🇺🇸 美国 BD / RD / BD+RD 月度产量对比 (${uTxt})`;
      if ($("#usTfRightCardSub")) $("#usTfRightCardSub").textContent = `EPA EMTS 月度实测（2021–${lastYmP}）· 同步顶部单位切换`;
      chart.clear();
      chart.setOption({
        animation: false,
        tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { top: 0, textStyle: { fontSize: 11 } },
        grid: { left: 52, right: 20, top: 40, bottom: 48 },
        dataZoom: [{ type: "inside", start: 45, end: 100 }, { type: "slider", height: 16, bottom: 4 }],
        xAxis: { type: "category", data: rows.map((r) => r.ym), axisLabel: { color: "#475569", fontSize: 10 } },
        yAxis: { type: "value", name: uTxt, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [
          { name: "BD+RD", type: "line", smooth: 0.2, symbol: "none", lineStyle: { color: "#d97706", width: 2.5 }, itemStyle: { color: "#d97706" }, data: rows.map((r) => r["BD+RD"]) },
          { name: "RD", type: "line", smooth: 0.2, symbol: "none", lineStyle: { color: "#0d9488", width: 2.2 }, itemStyle: { color: "#0d9488" }, data: rows.map((r) => r["RD"]) },
          { name: "BD", type: "line", smooth: 0.2, symbol: "none", lineStyle: { color: "#2563eb", width: 2.0 }, itemStyle: { color: "#2563eb" }, data: rows.map((r) => r["BD"]) },
        ],
      }, true);
      const last = rows[rows.length - 1];
      if (strip && last) strip.innerHTML = `<span class="ustf-feed-chip">${last.ym}：BD+RD 合计 <b>${fmt(last["BD+RD"], 1)} ${uTxt}</b>（RD <b>${fmt(last["RD"], 1)}</b> + BD <b>${fmt(last["BD"], 1)}</b>）</span>`;
      return;
    }

    if (sdState.usTfRightMode === "cap" && ops) {
      const rows = (uKey === "wt" ? ops.cap_wt : ops.cap_mgal) || [];
      const uTxt = uKey === "wt" ? "万吨/年" : "百万加仑/年";
      if ($("#usTfRightCardTitle")) $("#usTfRightCardTitle").textContent = `🇺🇸 美国生物柴油与可再生柴油总产能 (${uTxt})`;
      if ($("#usTfRightCardSub")) $("#usTfRightCardSub").textContent = "EIA 月度装置名义年产能（2021–2026-09）";
      chart.clear();
      chart.setOption({
        animation: false,
        tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { top: 0, textStyle: { fontSize: 11 } },
        grid: { left: 56, right: 20, top: 40, bottom: 48 },
        dataZoom: [{ type: "inside", start: 40, end: 100 }, { type: "slider", height: 16, bottom: 4 }],
        xAxis: { type: "category", data: rows.map((r) => r.ym), axisLabel: { color: "#475569", fontSize: 10 } },
        yAxis: { type: "value", name: uTxt, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [
          { name: "BD+RD产能", type: "line", smooth: 0.2, symbol: "none", lineStyle: { color: "#d97706", width: 2.5 }, itemStyle: { color: "#d97706" }, data: rows.map((r) => r["BD+RD产能"]) },
          { name: "RD产能", type: "line", smooth: 0.2, symbol: "none", lineStyle: { color: "#0d9488", width: 2.2 }, itemStyle: { color: "#0d9488" }, data: rows.map((r) => r["RD产能"]) },
          { name: "BD产能", type: "line", smooth: 0.2, symbol: "none", lineStyle: { color: "#2563eb", width: 2.0 }, itemStyle: { color: "#2563eb" }, data: rows.map((r) => r["BD产能"]) },
        ],
      }, true);
      const last = rows[rows.length - 1];
      if (strip && last) strip.innerHTML = `<span class="ustf-feed-chip">${last.ym} 总产能：<b>${fmt(last["BD+RD产能"], 0)} ${uTxt}</b>（RD <b>${fmt(last["RD产能"], 0)}</b> + BD <b>${fmt(last["BD产能"], 0)}</b>）</span>`;
      return;
    }

    const M = sdState.usTfMap;
    const mode = sdState.usTfRightMode;
    const metricSel = $("#usTfHeatmapMetric");

    if (mode === "heatmap") {
      if (metricSel) metricSel.style.display = "inline-block";
      const spec = M[sdState.usTfHeatmapMetric] || M.eia_feed_sbo;
      $("#usTfRightCardTitle").textContent = `5年季节性区间带与 2026 实绩对比 · ${spec.title} (${spec.unit})`;
      $("#usTfRightCardSub").textContent = `浅灰带=2021–2025高低区间 · 蓝线=2025 · 灰虚线=5年均值 · 红柱=2026当期 · 来源：${spec.source}`;

      const histYears = ["2021", "2022", "2023", "2024", "2025"].filter((y) => spec.data && spec.data[y]);
      const dec = spec.unit === "万吨" ? 1 : 0;
      const bandLow = [];
      const bandSpan = [];
      const mean5 = [];
      const y25 = [];
      const y26 = [];
      for (let mi = 0; mi < 12; mi++) {
        const vals = histYears
          .map((y) => (spec.data[y] || [])[mi])
          .filter((v) => v !== null && v !== undefined && !isNaN(Number(v)))
          .map(Number);
        if (vals.length) {
          const lo = Math.min(...vals);
          const hi = Math.max(...vals);
          const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
          bandLow.push(Number(lo.toFixed(2)));
          bandSpan.push(Number((hi - lo).toFixed(2)));
          mean5.push(Number(avg.toFixed(2)));
        } else {
          bandLow.push(null);
          bandSpan.push(null);
          mean5.push(null);
        }
        const v25 = spec.data && spec.data["2025"] ? spec.data["2025"][mi] : null;
        const v26 = spec.data && spec.data["2026"] ? spec.data["2026"][mi] : null;
        y25.push(v25 != null ? Number(v25) : null);
        y26.push(v26 != null ? Number(v26) : null);
      }

      chart.clear();
      chart.setOption({
        animation: false,
        legend: {
          top: 0,
          data: ["2026 实绩", "2025 年", "5年均值 (21–25)", "5年区间带"],
          textStyle: { fontSize: 10.8, color: "#334155" },
        },
        grid: { left: 50, right: 16, top: 38, bottom: 28 },
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 11.5 },
          formatter: (ps) => {
            if (!ps || !ps.length) return "";
            const mi = ps[0].dataIndex;
            const lo = bandLow[mi];
            const hi = lo != null && bandSpan[mi] != null ? lo + bandSpan[mi] : null;
            const d2 = spec.unit === "万吨" ? 2 : 1;
            const lines = [];
            if (y26[mi] != null) lines.push(`<div><span style="color:#f87171;">■</span> 2026 实绩：<b>${fmt(y26[mi], d2)} ${spec.unit}</b></div>`);
            if (y25[mi] != null) lines.push(`<div><span style="color:#60a5fa;">●</span> 2025 年：<b>${fmt(y25[mi], d2)} ${spec.unit}</b></div>`);
            if (mean5[mi] != null) lines.push(`<div><span style="color:#cbd5e1;">┄</span> 5年均值：<b>${fmt(mean5[mi], d2)} ${spec.unit}</b></div>`);
            if (lo != null && hi != null) lines.push(`<div style="color:#94a3b8;">5年区间：${fmt(lo, d2)} ~ ${fmt(hi, d2)} ${spec.unit}</div>`);
            return `<div style="min-width:170px;"><div style="font-weight:700;color:#fef08a;margin-bottom:4px;">${US_TF_MONTHS[mi]} · ${spec.title}</div>${lines.join("")}</div>`;
          },
        },
        xAxis: {
          type: "category",
          data: US_TF_MONTHS,
          axisLabel: { color: "#334155", fontSize: 10.5 },
        },
        yAxis: {
          type: "value",
          name: spec.unit,
          nameTextStyle: { color: "#64748b", fontSize: 10.5 },
          axisLabel: { color: "#64748b", fontSize: 10.5 },
          splitLine: { lineStyle: { color: "#f1f5f9" } },
        },
        series: [
          { name: "_base", type: "line", stack: "sband", symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { opacity: 0 }, silent: true, tooltip: { show: false }, data: bandLow },
          { name: "5年区间带", type: "line", stack: "sband", symbol: "none", lineStyle: { opacity: 0 }, areaStyle: { color: "rgba(148,163,184,0.22)" }, itemStyle: { color: "rgba(148,163,184,0.55)" }, silent: true, data: bandSpan },
          { name: "2026 实绩", type: "bar", barMaxWidth: 22, itemStyle: { color: "#dc2626", borderRadius: [3, 3, 0, 0] }, label: { show: true, position: "top", fontSize: 9.8, color: "#991b1b", formatter: (p) => (p.value != null ? fmt(p.value, dec) : "") }, data: y26 },
          { name: "2025 年", type: "line", smooth: 0.2, symbol: "circle", symbolSize: 5, lineStyle: { color: "#2563eb", width: 2.2 }, itemStyle: { color: "#2563eb" }, data: y25 },
          { name: "5年均值 (21–25)", type: "line", smooth: 0.2, symbol: "none", lineStyle: { color: "#64748b", width: 1.8, type: "dashed" }, itemStyle: { color: "#64748b" }, data: mean5 },
        ],
      });

      if (strip) {
        const st = computeSeriesStats(spec);
        const d2 = spec.unit === "万吨" ? 2 : 1;
        strip.innerHTML = `
          <span class="ustf-feed-chip">最新月 (${st.lastYm})：<b>${st.lastVal === null ? "--" : fmt(st.lastVal, d2)} ${spec.unit}</b></span>
          <span class="ustf-feed-chip">单月同比：${formatDeltaBadge(st.yoyVal, st.isPct)}</span>
          <span class="ustf-feed-chip">2026 YTD：<b>${st.ytd26 === null ? "--" : fmt(st.ytd26, d2)} ${spec.unit}</b></span>
          <span class="ustf-feed-chip">YTD 同比：${formatDeltaBadge(st.ytdYoy, st.isPct)}</span>`;
      }
    } else {
      if (metricSel) metricSel.style.display = "none";
      $("#usTfRightCardTitle").textContent = "美国三大生物燃料装置开机率连续走势 (2021–2026)";
      $("#usTfRightCardSub").textContent = "BD 传统生柴 · RD/SAF 加氢柴油 · 燃料乙醇 连续开机率对比 (EIA Form 819 + MER)";

      const timeline = buildContinuousTimeline(2021, 2026).filter((ym) => ym <= "2026-08");
      const bd = timeline.map((ym) => seriesAtYm(M.us_bd_util, ym, 1));
      const rd = timeline.map((ym) => seriesAtYm(M.us_rd_util, ym, 1));
      const eth = timeline.map((ym) => seriesAtYm(M.us_eth_util, ym, 1));

      chart.clear();
      chart.setOption({
        animation: false,
        legend: { top: 2, textStyle: { fontSize: 11, color: "#334155" } },
        grid: { left: 48, right: 16, top: 38, bottom: 28 },
        tooltip: {
          trigger: "axis",
          confine: true,
          backgroundColor: "rgba(15,23,42,0.95)",
          textStyle: { color: "#f8fafc", fontSize: 11.5 },
          formatter: (ps) => {
            const rows = ps.map((p) => `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${p.marker}${p.seriesName}</span><b>${p.value == null ? "--" : p.value.toFixed(1) + "%"}</b></div>`).join("");
            return `<div style="min-width:165px;"><div style="font-weight:700;color:#fef08a;margin-bottom:4px;">${ps[0].axisValue}</div>${rows}</div>`;
          },
        },
        xAxis: {
          type: "category",
          data: timeline,
          axisLabel: { color: "#475569", fontSize: 10.2, interval: 5 },
        },
        yAxis: {
          type: "value",
          min: 40,
          max: 115,
          axisLabel: { color: "#64748b", fontSize: 10.5, formatter: "{value}%" },
          splitLine: { lineStyle: { color: "#f1f5f9" } },
        },
        series: [
          { name: "燃料乙醇开机率", type: "line", showSymbol: false, smooth: 0.15, lineStyle: { width: 2.2, color: "#163a5f" }, itemStyle: { color: "#163a5f" }, data: eth },
          { name: "BD 生物柴油开机率", type: "line", showSymbol: false, smooth: 0.15, lineStyle: { width: 2.4, color: "#dc2626" }, itemStyle: { color: "#dc2626" }, data: bd },
          { name: "RD & SAF 开机率", type: "line", showSymbol: false, smooth: 0.15, lineStyle: { width: 2.2, color: "#0d9488" }, itemStyle: { color: "#0d9488" }, data: rd },
        ],
      });

      if (strip) {
        const sBd = computeSeriesStats(M.us_bd_util);
        const sRd = computeSeriesStats(M.us_rd_util);
        const sEt = computeSeriesStats(M.us_eth_util);
        strip.innerHTML = `
          <span class="ustf-feed-chip">BD (${sBd.lastYm})：<b>${fmt(sBd.lastVal, 1)}%</b> (${formatDeltaBadge(sBd.yoyVal, true)})</span>
          <span class="ustf-feed-chip">RD/SAF (${sRd.lastYm})：<b>${fmt(sRd.lastVal, 1)}%</b> (${formatDeltaBadge(sRd.yoyVal, true)})</span>
          <span class="ustf-feed-chip">乙醇 (${sEt.lastYm})：<b>${fmt(sEt.lastVal, 1)}%</b> (${formatDeltaBadge(sEt.yoyVal, true)})</span>`;
      }
    }
  }

  // --- ROW 4: Master 35-Series Data Workbench ---
  function renderUsTfMasterTable() {
    const tbody = $("#usTfMasterTableBody");
    if (!tbody || !sdState.usTfData) return;
    const grp = sdState.usTfGroup;
    const kw = (sdState.usTfSearch || "").trim().toLowerCase();
    const list = (sdState.usTfData.charts || []).filter((c) => {
      if (grp !== "all" && c.group !== grp) return false;
      if (kw) {
        const hay = `${c.title} ${c.id} ${c.source} ${(US_TF_GROUP_META[c.group] || {}).label || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });

    tbody.innerHTML = list
      .map((spec) => {
        const gm = US_TF_GROUP_META[spec.group] || { label: spec.group, badge: "badge-neutral" };
        const st = computeSeriesStats(spec);
        const dec = spec.unit === "万吨" ? 2 : 1;
        return `
          <tr>
            <td><span class="badge ${gm.badge}">${gm.label}</span></td>
            <td><b>${spec.title}</b></td>
            <td class="c" style="color:#64748b;">${spec.unit}</td>
            <td class="c num" style="color:#64748b;">${st.lastYm}</td>
            <td class="r num"><b>${st.lastVal === null ? "--" : fmt(st.lastVal, dec)}</b></td>
            <td class="r">${formatDeltaBadge(st.yoyVal, st.isPct)}</td>
            <td class="r num"><b>${st.ytd26 === null ? "--" : fmt(st.ytd26, dec)}</b></td>
            <td class="r num" style="color:#64748b;">${st.ytd25 === null ? "--" : fmt(st.ytd25, dec)}</td>
            <td class="r">${formatDeltaBadge(st.ytdYoy, st.isPct)}</td>
            <td class="c">${makeSvgSparkline(st.spark, 84, 20)}</td>
            <td style="font-size:11px;color:#64748b;">${spec.source}</td>
            <td class="c" style="white-space:nowrap;">
              <button class="ustf-act-btn" data-open-cid="${spec.id}">明细</button>
              <button class="ustf-act-btn" data-exp-one="${spec.id}">导出</button>
            </td>
          </tr>`;
      })
      .join("");

    tbody.querySelectorAll("[data-open-cid]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const spec = sdState.usTfMap[btn.dataset.openCid];
        if (spec) openUsTfModal(spec);
      });
    });
    tbody.querySelectorAll("[data-exp-one]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const spec = sdState.usTfMap[btn.dataset.expOne];
        if (spec) exportSingleSeriesXlsx(spec);
      });
    });
  }

  // --- SINGLE-SERIES DRILLDOWN MODAL ---
  function buildSingleSeriesOption(spec) {
    const data = spec.data || {};
    const unit = spec.unit || "kt";
    const dec = unit === "万吨" ? 2 : 1;
    const series = [];
    if (spec.style === "bar_yoy") {
      series.push({ name: "2025", type: "bar", barMaxWidth: 24, itemStyle: { color: "#b91c1c", borderRadius: [2, 2, 0, 0] }, data: data["2025"] || [] });
      series.push({ name: "2026", type: "bar", barMaxWidth: 24, itemStyle: { color: "#163a5f", borderRadius: [2, 2, 0, 0] }, data: data["2026"] || [] });
    } else {
      series.push({ name: "2026", type: "bar", barMaxWidth: 26, itemStyle: { color: "#93c5fd", borderColor: "#2563eb", borderWidth: 1, borderRadius: [3, 3, 0, 0] }, data: data["2026"] || [] });
      ["2020", "2021", "2022", "2023", "2024", "2025"].filter((y) => data[y]).forEach((yr) => {
        const st = US_TF_LINE_STYLES[yr] || { color: "#94a3b8", width: 1.4, z: 4 };
        series.push({ name: yr, type: "line", z: st.z, symbol: "circle", symbolSize: 5, lineStyle: { color: st.color, width: st.width }, itemStyle: { color: st.color }, data: data[yr] });
      });
    }
    return {
      animation: false,
      legend: { top: 4, textStyle: { fontSize: 11.5 } },
      grid: { left: 54, right: 20, top: 38, bottom: 26 },
      tooltip: {
        trigger: "axis",
        confine: true,
        backgroundColor: "rgba(15,23,42,0.95)",
        textStyle: { color: "#f8fafc", fontSize: 12 },
        formatter: (ps) => {
          const rows = ps.slice().sort((a, b) => Number(b.seriesName) - Number(a.seriesName))
            .filter((p) => p.value != null)
            .map((p) => `<div style="display:flex;justify-content:space-between;gap:14px;"><span>${p.marker}${p.seriesName}年</span><b>${fmt(p.value, dec)} ${unit}</b></div>`).join("");
          return `<div><div style="font-weight:700;color:#fef08a;margin-bottom:4px;">${spec.title} · ${ps[0].axisValue}</div>${rows}</div>`;
        },
      },
      xAxis: { type: "category", data: US_TF_MONTHS, axisLabel: { color: "#475569", fontSize: 11 } },
      yAxis: { type: "value", name: unit, axisLabel: { color: "#64748b", fontSize: 11, formatter: (v) => (unit === "%" ? `${v}%` : `${v}`) }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
      series,
    };
  }

  function openUsTfModal(spec) {
    const modal = $("#usTfModal");
    if (!modal || !spec) return;
    sdState.usTfActiveModalSpec = spec;
    $("#usTfModalTitle").textContent = `${spec.title} (${spec.unit})`;
    $("#usTfModalSub").textContent = `数据来源：${spec.source} · 完整 2020–2026 月度实证数值明细`;
    modal.style.display = "flex";

    if (sdState.usTfModalChart) {
      try { sdState.usTfModalChart.dispose(); } catch (e) {}
      sdState.usTfModalChart = null;
    }
    const dom = document.getElementById("usTfModalChart");
    sdState.usTfModalChart = window.echarts.init(dom);
    sdState.usTfModalChart.setOption(buildSingleSeriesOption(spec), true);

    const years = Object.keys(spec.data || {}).sort((a, b) => Number(b) - Number(a));
    const dec = spec.unit === "万吨" ? 2 : 1;
    const isPct = spec.unit === "%";
    const thead = `<thead><tr><th>年份</th>${US_TF_MONTHS.map((m) => `<th class="r">${m}</th>`).join("")}<th class="r">${isPct ? "均值" : "累计"}</th></tr></thead>`;
    const tbody = years
      .map((yr) => {
        const arr = spec.data[yr] || [];
        const valid = arr.filter((v) => v !== null && v !== undefined);
        const agg = valid.length ? (isPct ? valid.reduce((s, x) => s + x, 0) / valid.length : valid.reduce((s, x) => s + x, 0)) : null;
        const cells = Array.from({ length: 12 }, (_, idx) => `<td class="r num">${arr[idx] == null ? "--" : fmt(arr[idx], dec)}</td>`).join("");
        return `<tr${yr === "2026" ? ' class="selected-row"' : ""}><td><b>${yr}</b></td>${cells}<td class="r num"><b>${agg == null ? "--" : fmt(agg, dec)}${isPct && agg != null ? "%" : ""}</b></td></tr>`;
      })
      .join("");
    $("#usTfModalTable").innerHTML = `${thead}<tbody>${tbody}</tbody>`;
  }

  function closeUsTfModal() {
    const modal = $("#usTfModal");
    if (modal) modal.style.display = "none";
  }

  // --- EXCEL EXPORT CENTER LOGIC ---
  function exportSingleSeriesXlsx(spec) {
    if (!window.XlsxExporter || !spec) return;
    const isPct = spec.unit === "%";
    const years = Object.keys(spec.data || {}).sort((a, b) => Number(b) - Number(a));
    const rows = [
      [`${spec.title} (${spec.unit}) — 来源: ${spec.source}`],
      ["年份", ...US_TF_MONTHS, isPct ? "均值" : "累计"],
    ];
    const hiIdx = [];
    years.forEach((yr) => {
      const arr = spec.data[yr] || [];
      const valid = arr.filter((v) => v !== null && v !== undefined);
      const agg = valid.length ? Number((isPct ? valid.reduce((s, x) => s + x, 0) / valid.length : valid.reduce((s, x) => s + x, 0)).toFixed(2)) : null;
      if (yr === "2026") hiIdx.push(rows.length);
      rows.push([Number(yr), ...Array.from({ length: 12 }, (_, i) => (arr[i] == null ? null : arr[i])), agg]);
    });
    window.XlsxExporter.exportXlsx(
      [{ name: spec.id, rows, sectionRowIndices: [0], headerRowIndices: [1], highlightRowIndices: hiIdx, freezeRow: 2 }],
      `${spec.id}_2020_2026.xlsx`
    );
  }

  function getExportSelection() {
    const groups = $$("#expGroupChecks input:checked").map((el) => el.value);
    const years = $$("#expYearChecks input:checked").map((el) => el.value).sort((a, b) => Number(b) - Number(a));
    const fmtRadio = $("#expFormatRadios input:checked");
    const expFmt = fmtRadio ? fmtRadio.value : "xlsx_multi";
    const charts = (sdState.usTfData ? sdState.usTfData.charts : []).filter((c) => groups.includes(c.group));
    return { groups, years, expFmt, charts };
  }

  function refreshExportPreview() {
    const { groups, years, expFmt, charts } = getExportSelection();
    let totalPts = 0;
    const previewRows = [];
    charts.forEach((c) => {
      const gm = US_TF_GROUP_META[c.group] || { label: c.group };
      years.forEach((yr) => {
        const arr = (c.data || {})[yr];
        if (!arr) return;
        for (let m = 0; m < 12; m++) {
          if (arr[m] !== null && arr[m] !== undefined) {
            totalPts++;
            if (previewRows.length < 8) {
              previewRows.push([gm.label, c.title, c.unit, `${yr}-${String(m + 1).padStart(2, "0")}`, arr[m], c.source]);
            }
          }
        }
      });
    });

    const sheetDesc = expFmt === "xlsx_multi" ? `${groups.length + 1} 个工作表 (.xlsx)` : expFmt === "xlsx_pivot" ? "1 个透视长表 (.xlsx)" : "UTF-8 BOM (.csv)";
    const statsEl = $("#expPreviewStats");
    if (statsEl) {
      statsEl.textContent = `已选 ${charts.length} 项指标 · ${years.length} 个年份 · ${totalPts.toLocaleString()} 条月度实测记录 · 输出：${sheetDesc}`;
    }
    const tbl = $("#expPreviewTable");
    if (tbl) {
      tbl.innerHTML = `<thead><tr><th>板块</th><th>指标名称</th><th class="c">单位</th><th class="c">年月</th><th class="r">数值</th><th>来源</th></tr></thead>
        <tbody>${previewRows.map((r) => `<tr><td>${r[0]}</td><td><b>${r[1]}</b></td><td class="c">${r[2]}</td><td class="c num">${r[3]}</td><td class="r num"><b>${r[4]}</b></td><td style="color:#64748b;">${r[5]}</td></tr>`).join("") || '<tr><td colspan="6" class="c" style="color:#94a3b8;padding:16px;">请至少勾选 1 个板块与 1 个年份</td></tr>'}</tbody>`;
    }
  }

  function runCustomExport() {
    if (!window.XlsxExporter) return;
    const { groups, years, expFmt, charts } = getExportSelection();
    if (!charts.length || !years.length) return;
    const stamp = new Date().toISOString().slice(0, 10);

    if (expFmt === "csv_flat" || expFmt === "xlsx_pivot") {
      const rows = [["板块", "指标代码", "指标名称", "单位", "数据来源", "年份", "月份", "年月", "数值"]];
      charts.forEach((c) => {
        const gm = US_TF_GROUP_META[c.group] || { label: c.group };
        years.slice().sort().forEach((yr) => {
          const arr = (c.data || {})[yr];
          if (!arr) return;
          for (let m = 0; m < 12; m++) {
            if (arr[m] !== null && arr[m] !== undefined) {
              rows.push([gm.label, c.id, c.title, c.unit, c.source, Number(yr), m + 1, `${yr}-${String(m + 1).padStart(2, "0")}`, arr[m]]);
            }
          }
        });
      });
      if (expFmt === "csv_flat") {
        window.XlsxExporter.exportCsv(rows, `US_Biofuels_Tradeflow_Custom_${stamp}.csv`);
      } else {
        window.XlsxExporter.exportXlsx(
          [{ name: "透视长表RawData", rows, headerRowIndices: [0], freezeRow: 1 }],
          `US_Biofuels_Tradeflow_Pivot_${stamp}.xlsx`
        );
      }
      return;
    }

    // Multi-sheet workbook: Summary + one sheet per selected group
    const sheets = [];
    const sumRows = [["板块", "指标代码", "指标名称", "单位", "数据来源", "最新月份", "最新单月", "2026 YTD", "2025同口径YTD"]];
    charts.forEach((c) => {
      const gm = US_TF_GROUP_META[c.group] || { label: c.group };
      const st = computeSeriesStats(c);
      sumRows.push([
        gm.label, c.id, c.title, c.unit, c.source, st.lastYm,
        st.lastVal == null ? null : Number(st.lastVal.toFixed(2)),
        st.ytd26 == null ? null : Number(st.ytd26.toFixed(2)),
        st.ytd25 == null ? null : Number(st.ytd25.toFixed(2)),
      ]);
    });
    sheets.push({ name: "0_指标总览", rows: sumRows, headerRowIndices: [0], freezeRow: 1 });

    groups.forEach((gkey) => {
      const gm = US_TF_GROUP_META[gkey] || { sheet: gkey, label: gkey };
      const gList = charts.filter((c) => c.group === gkey);
      const rows = [];
      const secIdx = [];
      const hdrIdx = [];
      const hiIdx = [];
      gList.forEach((c) => {
        const isPct = c.unit === "%";
        secIdx.push(rows.length);
        rows.push([`${c.title} (${c.unit})  |  来源: ${c.source}`]);
        hdrIdx.push(rows.length);
        rows.push(["年份", ...US_TF_MONTHS, isPct ? "均值" : "累计"]);
        years.forEach((yr) => {
          const arr = (c.data || {})[yr];
          if (!arr) return;
          const valid = arr.filter((v) => v !== null && v !== undefined);
          const agg = valid.length ? Number((isPct ? valid.reduce((s, x) => s + x, 0) / valid.length : valid.reduce((s, x) => s + x, 0)).toFixed(2)) : null;
          if (yr === "2026") hiIdx.push(rows.length);
          rows.push([Number(yr), ...Array.from({ length: 12 }, (_, i) => (arr[i] == null ? null : arr[i])), agg]);
        });
        rows.push([]);
      });
      sheets.push({ name: gm.sheet, rows, sectionRowIndices: secIdx, headerRowIndices: hdrIdx, highlightRowIndices: hiIdx });
    });

    window.XlsxExporter.exportXlsx(sheets, `US_Biofuels_Tradeflow_Custom_${stamp}.xlsx`);
  }

  function openUsTfExportModal() {
    const modal = $("#usTfExportModal");
    if (!modal) return;
    refreshExportPreview();
    modal.style.display = "flex";
  }

  function closeUsTfExportModal() {
    const modal = $("#usTfExportModal");
    if (modal) modal.style.display = "none";
  }

  async function loadSdTabUsTradeflow() {
    if (!sdState.usTfData) {
      const r = await fetch(`/us_tradeflow.json?t=${Date.now()}`);
      sdState.usTfData = await r.json();
      sdState.usTfMap = {};
      (sdState.usTfData.charts || []).forEach((c) => { sdState.usTfMap[c.id] = c; });
    }
    renderUsTfKpis(sdState.usTfData);
    renderUsTfBalanceChart();
    renderUsTfTradeMatrix();
    renderUsTfOriginSection();
    renderUsTfMasterTable();
  }

  // ==================== ROUTER & EVENTS ====================
  async function loadActiveSdTab(force = false) {
    await ensureData();
    const tab = sdState.activeSdTab;
    if (!force && sdState.loadedTabs[tab]) {
      setTimeout(resizeSdCharts, 50);
      return;
    }
    if (tab === "map") await loadSdTabMap();
    else if (tab === "annual") loadSdTabAnnual();
    else if (tab === "monthly") await loadSdTabMonthly();
    else if (tab === "policy") loadSdTabPolicy();
    else if (tab === "us_tradeflow") await loadSdTabUsTradeflow();
    sdState.loadedTabs[tab] = true;
    setTimeout(resizeSdCharts, 60);
  }

  function bindSdEvents() {
    async function activateModule(mod) {
      if (!mod) return;
      sdState.activeModule = mod;
      $$("#moduleSwitcher .module-btn").forEach((b) => b.classList.toggle("active", b.dataset.module === mod));
      $$(".module-section").forEach((s) => s.classList.remove("active"));
      const sec = document.getElementById(`module-${mod}`);
      if (sec) sec.classList.add("active");

      const hint = $("#moduleHintText");
      if (mod === "cockpit") {
        hint.textContent = "当前板块：30秒交易员一眼达驾驶舱 — CBOT豆油 · DCE/BMD棕榈油 · 欧洲柴油/菜油 · 美国RIN/RD利润与最新交易台策略（点击任意指标直接弹窗看走势）";
        if (window.loadCockpitModule) await window.loadCockpitModule();
      } else if (mod === "sd") {
        hint.textContent = "当前板块：全球主要国家供需平衡与海运贸易流（含独立SAF航线 · Argus 2026日报评估优先，内部多源整理多年度历史补齐）";
        await loadActiveSdTab(false);
      } else if (mod === "trading") {
        hint.textContent = "当前板块：交易建构 — 美盘豆油主力 (CBOT SBO)、DCE 棕榈油、欧洲主线与欧美中 10 家生柴上市龙头";
        if (window.loadTradingModule) await window.loadTradingModule();
      } else if (mod === "oilworld") {
        hint.textContent = "当前板块：油世界-生柴 — 源自翡翠AI数据库 OIL WORLD 全球生物柴油 / HVO 供需预测、原料投料与核心评论";
        await loadOilWorldModule();
      } else if (mod === "bioethanol") {
        hint.textContent = "当前板块：全球生物燃油专题 — 从燃料乙醇视角看生物柴油（美国汽油/菜油/D6-D4 RIN · 巴西甘蔗/玉米/TCO · 实证相关性/贸易流/政策/交易建构与科普）";
        await ensureSdDataOnly();
        if (window.loadBiofuelEthanolModule) {
          window.loadBiofuelEthanolModule(sdState.data && sdState.data.biofuel_ethanol ? sdState.data.biofuel_ethanol : null);
        }
      } else {
        hint.textContent = "当前板块：全球五大区域价格、价差、利润与跨区套利实时监测（含 2021–2026 五年公开基准历史）";
        setTimeout(() => window.dispatchEvent(new Event("resize")), 60);
      }
    }

    window.jumpToBoard = async function (mod, subTab) {
      await activateModule(mod);
      if (mod === "price" && subTab) {
        const tb = document.querySelector(`#module-price .tab-btn[data-tab="${subTab}"]`);
        if (tb) tb.click();
      } else if (mod === "trading" && subTab) {
        const tb = document.querySelector(`#trTabs .tab-btn[data-trtab="${subTab}"]`);
        if (tb) tb.click();
      } else if (mod === "sd" && subTab) {
        const tb = document.querySelector(`#sdTabs .tab-btn[data-sdtab="${subTab}"]`);
        if (tb) tb.click();
      } else if (mod === "bioethanol" && subTab) {
        const tb4 = document.querySelector(`#beTabs .tab-btn[data-betab="${subTab}"]`);
        if (tb4) tb4.click();
      }
      window.scrollTo({ top: 0, behavior: "smooth" });
    };

    // Top-level Module Switcher
    $("#moduleSwitcher").addEventListener("click", async (e) => {
      const btn = e.target.closest(".module-btn");
      if (!btn) return;
      const mod = btn.dataset.module;
      if (mod === sdState.activeModule) return;
      await activateModule(mod);
    });

    // S&D Sub-Tabs
    $("#sdTabs").addEventListener("click", (e) => {
      const btn = e.target.closest(".tab-btn");
      if (!btn) return;
      $$("#sdTabs .tab-btn").forEach((b) => b.classList.remove("active"));
      $$(".sd-tab-panel").forEach((p) => p.classList.remove("active"));
      btn.classList.add("active");
      sdState.activeSdTab = btn.dataset.sdtab;
      document.getElementById(`sdtab-${sdState.activeSdTab}`).classList.add("active");
      loadActiveSdTab(false);
    });

    // Map Flow Group Switch
    $("#mapFlowGroupSwitch").addEventListener("click", (e) => {
      const btn = e.target.closest(".seg-btn");
      if (!btn) return;
      $$("#mapFlowGroupSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      sdState.mapFlowGroup = btn.dataset.fg;
      sdState.selectedFlowId = null;
      updateMapFilterUi();
      renderWorldMap();
      renderTradeFlowTable();
    });

    $("#btnResetMapFilter").addEventListener("click", () => {
      sdState.selectedCountry = null;
      sdState.selectedFlowId = null;
      updateMapFilterUi();
      renderWorldMap();
      renderTradeFlowTable();
    });

    // EU Unified Extra-EU Commodity Switcher (drives Crop-Year 3-Col + Continuous Vol/Price Dual-Axis)
    const euCySw = $("#euCyCommSwitch");
    if (euCySw) {
      euCySw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#euCyCommSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.euCyComm = btn.dataset.ec;
        renderEuCropYearCharts();
        renderEuVolPriceChart();
      });
    }

    // EU Origins Switch & Period Switch
    const euOrigSw = $("#euOrigProdSwitch");
    if (euOrigSw) {
      euOrigSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#euOrigProdSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.euOrigProd = btn.dataset.op;
        renderEuOriginsSection();
      });
    }
    const euPerSw = $("#euOrigPeriodSwitch");
    if (euPerSw) {
      euPerSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#euOrigPeriodSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.euOrigPeriod = btn.dataset.eper;
        renderEuOriginsSection();
      });
    }

    // Diesel 2026 Mode Switch (Top 5 vs All 8)
    const dSw = $("#diesel2026ModeSwitch");
    if (dSw) {
      dSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#diesel2026ModeSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.diesel2026Mode = btn.dataset.dm;
        renderDiesel2026Chart();
      });
    }

    // EU SAF View Switch
    const euSafSw = $("#euSafViewSwitch");
    if (euSafSw) {
      euSafSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#euSafViewSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.euSafView = btn.dataset.sv;
        renderEuSafSection();
      });
    }

    // Monthly Demand Country Filter Switch
    const mcSw = $("#monthlyCountrySwitch");
    if (mcSw) {
      mcSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#monthlyCountrySwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.monthlyCountry = btn.dataset.mc;
        applyMonthlyCountryFilter();
      });
    }

    // EU-US Seasonal Year Multi-Toggle & Transatlantic Correlation Switches
    const euUsYrSw = $("#euUsSeasonYearSwitch");
    if (euUsYrSw) {
      euUsYrSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        const yr = btn.dataset.yr;
        if (yr === "band") {
          sdState.euUsSeasonShowBand = !sdState.euUsSeasonShowBand;
          btn.classList.toggle("active", sdState.euUsSeasonShowBand);
        } else {
          const idx = sdState.euUsSeasonYears.indexOf(yr);
          if (idx >= 0) {
            sdState.euUsSeasonYears.splice(idx, 1);
            btn.classList.remove("active");
          } else {
            sdState.euUsSeasonYears.push(yr);
            btn.classList.add("active");
          }
        }
        renderEuUsSpreadSeasonalChart();
      });
    }
    const euUsCvSw = $("#euUsCorrViewSwitch");
    if (euUsCvSw) {
      euUsCvSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#euUsCorrViewSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.euUsCorrView = btn.dataset.cv;
        renderEuUsArbCorrChart();
      });
    }
    const euUsUnitSw = $("#euUsUnitSwitch");
    if (euUsUnitSw) {
      euUsUnitSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#euUsUnitSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.euUsHistUnit = btn.dataset.un;
        renderEuUsArbCorrChart();
      });
    }
    const euUsHistSrcSw = $("#euUsHistSrcSwitch");
    if (euUsHistSrcSw) {
      euUsHistSrcSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#euUsHistSrcSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.euUsHistSrc = btn.dataset.hs;
        renderEuUsArbCorrChart();
      });
    }
    const euUsBenchSw = $("#euUsSpreadBenchSwitch");
    if (euUsBenchSw) {
      euUsBenchSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#euUsSpreadBenchSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.euUsSpreadBench = btn.dataset.sb;
        renderEuUsArbCorrChart();
      });
    }
    const euUsLagSw = $("#euUsLagSwitch");
    if (euUsLagSw) {
      euUsLagSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#euUsLagSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.euUsLag = btn.dataset.lg;
        renderEuUsArbCorrChart();
      });
    }

    // Europe Core Domestic Switch (Eurostat nrg_cb_oilm EU27/DE/FR/IT/ES/PL/NL/SE + UK RTFO)
    const euCoreSw = $("#euCoreSwitch");
    if (euCoreSw) {
      euCoreSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#euCoreSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.euCoreCountry = btn.dataset.ec;
        renderEuCoreDomesticChart();
      });
    }
    const euCoreMetSw = $("#euCoreMetricSwitch");
    if (euCoreMetSw) {
      euCoreMetSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#euCoreMetricSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.euCoreMetric = btn.dataset.em;
        renderEuCoreDomesticChart();
      });
    }
    const euRightSw = $("#euRightModeSwitch");
    if (euRightSw) {
      euRightSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#euRightModeSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.euMonthlyDem = btn.dataset.erm;
        renderEuMonthlyDemandChart();
      });
    }

    // Indonesia & Brazil Monthly Demand Switches
    const idLeftSw = $("#idLeftSwitch");
    if (idLeftSw) {
      idLeftSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#idLeftSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.idLeftMode = btn.dataset.il;
        renderIndoMonthlyDemandChart();
      });
    }
    const idHipSw = $("#idHipSwitch");
    if (idHipSw) {
      idHipSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#idHipSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.idHipMetric = btn.dataset.ih;
        renderIndoHipSeasonalChart();
      });
    }
    const brMetSw = $("#brMetricSwitch");
    if (brMetSw) {
      brMetSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#brMetricSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.brMetric = btn.dataset.bm;
        renderBrazilMonthlyDemandChart();
      });
    }
    const brAggSw = $("#brAggSwitch");
    if (brAggSw) {
      brAggSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#brAggSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.brAgg = btn.dataset.ba;
        renderBrazilMonthlyDemandChart();
      });
    }
    const brShSw = $("#brShareSwitch");
    if (brShSw) {
      brShSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#brShareSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.brShareMode = btn.dataset.bs;
        renderBrazilFeedShareChart();
      });
    }

    // US D4 RINs Monthly S&D Switch
    const usD4Sw = $("#usD4ModeSwitch");
    if (usD4Sw) {
      usD4Sw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usD4ModeSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usD4Mode = btn.dataset.d4m;
        renderUsD4MonthlyChart();
      });
    }

    // Other Key Countries Monthly Demand Switch
    const omSw = $("#otherMonthlySwitch");
    if (omSw) {
      omSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#otherMonthlySwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.otherMonthly = btn.dataset.om;
        renderOtherMonthlyDemandChart();
      });
    }

    const scSw = $("#sc27Switch");
    if (scSw) {
      scSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#sc27Switch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.sc27Mode = btn.dataset.sc;
        renderSc27ScenarioMatrix();
      });
    }

    // US Tradeflow Institutional Desk Event Handlers
    const balSw = $("#usTfBalanceSwitch");
    if (balSw) {
      balSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usTfBalanceSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usTfBalanceMode = btn.dataset.bm;
        renderUsTfBalanceChart();
      });
    }

    const origCommSw = $("#usTfOriginCommSwitch");
    if (origCommSw) {
      origCommSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usTfOriginCommSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usTfOriginComm = btn.dataset.oc;
        renderUsTfOriginSection();
      });
    }

    const origUnitSw = $("#usTfOriginUnitSwitch");
    if (origUnitSw) {
      origUnitSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usTfOriginUnitSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usTfOriginUnit = btn.dataset.ou;
        renderUsTfOriginSection();
      });
    }

    // US Monthly 4-Subtab Suite Switches
    const usmSw = $("#usMonthlySubSwitch");
    if (usmSw) {
      usmSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        switchUsMonthlySub(btn.dataset.usm);
      });
    }
    const usCfSw = $("#usConsFuelSwitch");
    if (usCfSw) {
      usCfSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usConsFuelSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usConsFuel = btn.dataset.cf;
        renderUsConsSuite();
      });
    }
    const usCuSw = $("#usConsUnitSwitch");
    if (usCuSw) {
      usCuSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usConsUnitSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usConsUnit = btn.dataset.cu;
        renderUsConsSuite();
      });
    }
    const usD4YrSw = $("#usD4BalYearSwitch");
    if (usD4YrSw) {
      usD4YrSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usD4BalYearSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usD4BalYear = btn.dataset.dy;
        renderUsD4BalTable();
      });
    }
    const idStressSw = $("#idStressSwitch");
    if (idStressSw) {
      idStressSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#idStressSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.idStressMode = btn.dataset.is || "base";
        renderIndoBpdpksStress();
      });
    }
    const usSreSw = $("#usSreSensSwitch");
    if (usSreSw) {
      usSreSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usSreSensSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usSreMode = btn.dataset.sre || "base";
        renderUsSreSensitivity();
      });
    }
    const usCapSw = $("#usCapLedgerSwitch");
    if (usCapSw) {
      usCapSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usCapLedgerSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usCapLedgerMode = btn.dataset.cl || "rd";
        renderUsCapLedger();
      });
    }
    const usFtrSw = $("#usFeedTRSwitch");
    if (usFtrSw) {
      usFtrSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usFeedTRSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usFeedTR = btn.dataset.ftr;
        renderUsFeedRightChart();
      });
    }
    const usFdSw = $("#usFeedDrillSwitch");
    if (usFdSw) {
      usFdSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usFeedDrillSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usFeedDrill = btn.dataset.fd;
        renderUsFeedDrilldown();
      });
    }
    const usEpaSw = $("#usEpaSeaSwitch");
    if (usEpaSw) {
      usEpaSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usEpaSeaSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usEpaSea = btn.dataset.es;
        renderUsOpsSuite();
      });
    }
    const usEpaUnSw = $("#usEpaUnitSwitch");
    if (usEpaUnSw) {
      usEpaUnSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usEpaUnitSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usEpaUnit = btn.dataset.eu;
        renderUsOpsSuite();
        if (sdState.usTfRightMode === "rin_prod" || sdState.usTfRightMode === "cap") renderUsTfHeatmapOrUtil();
      });
    }
    const usOpsYrSw = $("#usOpsYearSwitch");
    if (usOpsYrSw) {
      usOpsYrSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usOpsYearSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usOpsYear = btn.dataset.oy;
        renderUsOpsSuite();
      });
    }

    const eiaFeedSw = $("#usTfEiaFeedMode");
    if (eiaFeedSw) {
      eiaFeedSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usTfEiaFeedMode .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usTfEiaFeedMode = btn.dataset.fm;
        renderUsTfEiaFeedChart();
      });
    }

    const rightSw = $("#usTfRightModeSwitch");
    if (rightSw) {
      rightSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usTfRightModeSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usTfRightMode = btn.dataset.rm;
        renderUsTfHeatmapOrUtil();
      });
    }

    const hmSel = $("#usTfHeatmapMetric");
    if (hmSel) {
      hmSel.addEventListener("change", () => {
        sdState.usTfHeatmapMetric = hmSel.value;
        renderUsTfHeatmapOrUtil();
      });
    }

    // Master Workbench Search & Group Filter
    const usTfSw = $("#usTfGroupSwitch");
    if (usTfSw) {
      usTfSw.addEventListener("click", (e) => {
        const btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#usTfGroupSwitch .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        sdState.usTfGroup = btn.dataset.ug;
        renderUsTfMasterTable();
      });
    }
    const tblSearch = $("#usTfTableSearch");
    if (tblSearch) {
      tblSearch.addEventListener("input", () => {
        sdState.usTfSearch = tblSearch.value;
        renderUsTfMasterTable();
      });
    }

    // Single-Series Detail Modal handlers
    const modalClose = $("#usTfModalClose");
    const modalBackdrop = $("#usTfModalBackdrop");
    const modalExpOne = $("#usTfModalExportOne");
    if (modalClose) modalClose.addEventListener("click", closeUsTfModal);
    if (modalBackdrop) modalBackdrop.addEventListener("click", closeUsTfModal);
    if (modalExpOne) modalExpOne.addEventListener("click", () => exportSingleSeriesXlsx(sdState.usTfActiveModalSpec));

    // Excel Export Center Modal handlers
    const btnExp1 = $("#btnOpenUsTfExport");
    const btnExp2 = $("#btnOpenUsTfExport2");
    const expClose = $("#usTfExportClose");
    const expBackdrop = $("#usTfExportBackdrop");
    if (btnExp1) btnExp1.addEventListener("click", openUsTfExportModal);
    if (btnExp2) btnExp2.addEventListener("click", openUsTfExportModal);
    if (expClose) expClose.addEventListener("click", closeUsTfExportModal);
    if (expBackdrop) expBackdrop.addEventListener("click", closeUsTfExportModal);

    const expModalEl = $("#usTfExportModal");
    if (expModalEl) {
      expModalEl.addEventListener("change", (e) => {
        if (e.target.matches("input[type='checkbox'], input[type='radio']")) refreshExportPreview();
      });
    }
    const btnAllGrp = $("#btnExpAllGroups");
    if (btnAllGrp) {
      btnAllGrp.addEventListener("click", () => {
        $$("#expGroupChecks input").forEach((el) => { el.checked = true; });
        refreshExportPreview();
      });
    }
    $$("#usTfExportModal [data-yp]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const mode = btn.dataset.yp;
        const allow = mode === "2y" ? ["2026", "2025"] : mode === "4y" ? ["2026", "2025", "2024", "2023"] : ["2026", "2025", "2024", "2023", "2022", "2021", "2020"];
        $$("#expYearChecks input").forEach((el) => { el.checked = allow.includes(el.value); });
        refreshExportPreview();
      });
    });
    const btnRunExp = $("#btnRunCustomExport");
    if (btnRunExp) btnRunExp.addEventListener("click", runCustomExport);

    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closeUsTfModal();
        closeUsTfExportModal();
      }
    });

    window.addEventListener("resize", () => {
      if (sdState.activeModule === "sd") {
        resizeSdCharts();
      } else if (sdState.activeModule === "oilworld") {
        ["chartOwMain", "chartOwTrade"].forEach((id) => {
          if (sdState.charts[id]) {
            try { sdState.charts[id].resize(); } catch (e) {}
          }
        });
      } else if (sdState.activeModule === "bioethanol") {
        if (window.resizeBiofuelEthanolCharts) window.resizeBiofuelEthanolCharts();
      } else {
        ["chartEuUsSpreadSeasonal", "chartEuUsArbCorr"].forEach((id) => {
          if (sdState.charts[id]) {
            try { sdState.charts[id].resize(); } catch (e) {}
          }
        });
      }
    });
  }

  /* ==================== MODULE 4: OIL WORLD - BIODIESEL (油世界-生柴) ==================== */
  var owState = {
    initialized: false,
    chart1Mode: "global",
    chart2Mode: "us_imp",
    regionFilter: "ALL",
    searchText: "",
    reportTypeFilter: "ALL",
  };

  function owEl(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function getOwData() {
    return (sdState.data && sdState.data.oilworld_biodiesel) ? sdState.data.oilworld_biodiesel : null;
  }

  function renderOwHero(ow) {
    var meta = ow.meta || {};
    var badgesEl = $("#owHeroBadges");
    if (badgesEl) {
      badgesEl.textContent = "";
      var badges = [
        "最新期次：" + (meta.latest_issue || "--"),
        "覆盖窗口：" + (meta.date_range || "--"),
        "收录报告：" + (meta.report_count || (ow.reports || []).length) + " 期",
        "数据源：" + (meta.source || "翡翠AI数据库 · OIL WORLD"),
      ];
      badges.forEach(function (txt) {
        badgesEl.appendChild(owEl("span", "ustf-badge", txt));
      });
    }
    var kpiEl = $("#owKpiStrip");
    if (kpiEl) {
      kpiEl.textContent = "";
      (ow.kpis || []).forEach(function (k, idx) {
        var box = owEl("div", "ustf-kpi-box kpi-clickable");
        box.title = "点击查看油世界对应量化拆解图";
        var lblRow = owEl("div", "ustf-kpi-lbl");
        lblRow.appendChild(document.createTextNode((k.label || "") + " "));
        lblRow.appendChild(owEl("span", "kpi-click-hint", "📈 明细"));
        box.appendChild(lblRow);
        var valRow = owEl("div", "ustf-kpi-val");
        valRow.appendChild(document.createTextNode(String(k.value || "--") + " "));
        if (k.unit) valRow.appendChild(owEl("span", "ustf-kpi-unit", k.unit));
        box.appendChild(valRow);
        var sub = owEl("div", "ustf-kpi-sub", (k.delta ? k.delta + " · " : "") + (k.note || ""));
        box.appendChild(sub);
        box.addEventListener("click", function () {
          var ch = ow.charts || {};
          if (typeof window.openCustomKpiModal !== "function") return;
          if (idx === 0 || idx === 1) {
            var g = ch.global_output || {};
            window.openCustomKpiModal({
              title: "📰 油世界：" + (k.label || "全球生柴/HVO 产量与增量"),
              sub: "OIL WORLD 2025–2027E 预测 · " + (k.note || ""),
              stats: [
                { label: k.label || "核心指标", val: String(k.value || "--") + " " + (k.unit || "") },
                { label: "同比/变化", val: k.delta || "--", cls: "pos" },
              ],
              option: {
                tooltip: { trigger: "axis" },
                legend: { top: 4 },
                grid: { left: 52, right: 52, top: 42, bottom: 32 },
                xAxis: { type: "category", data: g.years || [] },
                yAxis: [
                  { type: "value", name: "Mn T", min: 50, max: 78 },
                  { type: "value", name: "同比增量 (Mn T)", splitLine: { show: false } },
                ],
                series: [
                  { name: "全球总产量 (Mn T)", type: "bar", barMaxWidth: 44, itemStyle: { color: "#eab308" }, label: { show: true, position: "top", formatter: "{c}" }, data: g.total_mt || [] },
                  { name: "同比增量 (Mn T)", type: "line", yAxisIndex: 1, symbolSize: 7, lineStyle: { color: "#dc2626", width: 2.4 }, itemStyle: { color: "#dc2626" }, data: g.yoy_mt || g.yoy_delta_mt || [] },
                ],
              },
            });
          } else if (idx === 2 || idx === 3) {
            var gc = ch.global_output || {};
            window.openCustomKpiModal({
              title: "📰 油世界：" + (k.label || "美/巴/加主产国生柴产量对比"),
              sub: "OIL WORLD 主产国产量展望 (Mn T) · " + (k.note || ""),
              stats: [
                { label: k.label || "核心指标", val: String(k.value || "--") + " " + (k.unit || "") },
                { label: "同比/变化", val: k.delta || "--", cls: "pos" },
              ],
              option: {
                tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
                legend: { top: 4 },
                grid: { left: 52, right: 24, top: 42, bottom: 36 },
                xAxis: { type: "category", data: gc.country_labels || [] },
                yAxis: { type: "value", name: "Mn T" },
                series: [
                  { name: "前期 (2026E/2025)", type: "bar", barMaxWidth: 36, itemStyle: { color: "#94a3b8" }, label: { show: true, position: "top", formatter: "{c}" }, data: gc.country_prior_mt || [] },
                  { name: "展望期 (2027E/2026E)", type: "bar", barMaxWidth: 36, itemStyle: { color: "#b89246" }, label: { show: true, position: "top", formatter: "{c}" }, data: gc.country_next_mt || [] },
                ],
              },
            });
          } else if (idx === 4) {
            var fs = (ch.feedstock_structure && ch.feedstock_structure.items) || [];
            window.openCustomKpiModal({
              title: "📰 油世界：" + (k.label || "全球生柴原料结构"),
              sub: "OIL WORLD 2026/27E 核心原料投料规模 (Mn T) · " + (k.note || ""),
              stats: [
                { label: k.label || "核心指标", val: String(k.value || "--") + " " + (k.unit || "") },
                { label: "同比/变化", val: k.delta || "--" },
              ],
              option: {
                tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return v + " Mn T"; } },
                grid: { left: 16, right: 44, top: 24, bottom: 32, containLabel: true },
                xAxis: { type: "value", name: "Mn T" },
                yAxis: { type: "category", inverse: true, data: fs.map(function (x) { return x.name || x.label || ""; }), axisLabel: { fontSize: 11 } },
                series: [{
                  name: "投料规模 (Mn T)",
                  type: "bar",
                  barMaxWidth: 20,
                  itemStyle: { color: "#ca8a04", borderRadius: [0, 4, 4, 0] },
                  label: { show: true, position: "right", formatter: "{c} Mn T", fontSize: 11 },
                  data: fs.map(function (x) { return x.val != null ? x.val : (x.val2027 || x.share_pct || x.value || 0); }),
                }],
              },
            });
          } else {
            var rh = ch.regional_highlights || {};
            window.openCustomKpiModal({
              title: "📰 油世界：" + (k.label || "全球 17 种油脂库存与区域亮点"),
              sub: "OIL WORLD 全球区域高频需求与贸易亮点对比 (kt) · " + (k.note || ""),
              stats: [
                { label: k.label || "核心指标", val: String(k.value || "--") + " " + (k.unit || "") },
                { label: "库销比/变化", val: k.delta || "--", cls: "pos" },
              ],
              option: {
                tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
                legend: { top: 4 },
                grid: { left: 56, right: 24, top: 42, bottom: 48 },
                xAxis: { type: "category", data: rh.categories || [], axisLabel: { interval: 0, fontSize: 10.5 } },
                yAxis: { type: "value", name: "千吨 (kt)" },
                series: [
                  { name: "上年同期 (kt)", type: "bar", barMaxWidth: 28, itemStyle: { color: "#94a3b8" }, data: rh.prior_kt || [] },
                  { name: "本期实绩 (kt)", type: "bar", barMaxWidth: 28, itemStyle: { color: "#dc2626" }, label: { show: true, position: "top", formatter: "{c}" }, data: rh.current_kt || [] },
                ],
              },
            });
          }
        });
        kpiEl.appendChild(box);
      });
    }
  }

  function renderOwChart1(ow) {
    var ch = getSdChart("chartOwMain");
    if (!ch || !ow || !ow.charts) return;
    var mode = owState.chart1Mode;
    var titleEl = $("#owChart1Title");
    var subEl = $("#owChart1Sub");

    if (mode === "global") {
      var g = ow.charts.global_output || {};
      if (titleEl) titleEl.textContent = "油世界：全球生物柴油 / HVO 产量预测（2025–2027E）";
      if (subEl) subEl.textContent = "Mn T · 2027E 达 71.9 Mn T 新高，同比增幅由 6.4 放缓至 2.6 Mn T";
      ch.setOption({
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        legend: { top: 4, textStyle: { fontSize: 11.5 } },
        grid: { left: 52, right: 56, top: 42, bottom: 32 },
        xAxis: { type: "category", data: g.years || [], axisLabel: { fontWeight: 700 } },
        yAxis: [
          { type: "value", name: "总产量 (Mn T)", min: 50, max: 78, splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
          { type: "value", name: "同比增量 (Mn T)", min: 0, max: 10, splitLine: { show: false } },
        ],
        series: [
          {
            name: "全球生柴/HVO 总产量",
            type: "bar",
            barWidth: 42,
            data: g.total_mt || [],
            itemStyle: { color: "#1d4ed8", borderRadius: [6, 6, 0, 0] },
            label: { show: true, position: "top", fontWeight: 700, formatter: "{c} Mn T" },
          },
          {
            name: "年度同比增量",
            type: "line",
            yAxisIndex: 1,
            symbolSize: 9,
            data: g.yoy_mt || [],
            itemStyle: { color: "#dc2626" },
            lineStyle: { width: 3, color: "#dc2626" },
            label: { show: true, position: "top", color: "#dc2626", fontWeight: 700, formatter: "+{c}" },
          },
        ],
      }, true);
    } else if (mode === "countries") {
      var gc = ow.charts.global_output || {};
      if (titleEl) titleEl.textContent = "油世界：重点国家生物柴油 / HVO 产量对比";
      if (subEl) subEl.textContent = "Mn T · 美国与巴西为 2026E→2027E，加拿大为 2025→2026E";
      ch.setOption({
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          formatter: function (params) {
            if (!params || !params.length) return "";
            var idx = params[0].dataIndex;
            var note = (gc.country_notes && gc.country_notes[idx]) || "";
            return params[0].axisValue + "<br/>" + note;
          },
        },
        legend: { top: 4, textStyle: { fontSize: 11.5 } },
        grid: { left: 52, right: 24, top: 42, bottom: 32 },
        xAxis: { type: "category", data: gc.country_labels || [], axisLabel: { fontWeight: 700 } },
        yAxis: { type: "value", name: "Mn T", splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
        series: [
          {
            name: "基期产量",
            type: "bar",
            barMaxWidth: 34,
            data: gc.country_prior_mt || [],
            itemStyle: { color: "#94a3b8", borderRadius: [5, 5, 0, 0] },
            label: { show: true, position: "top", fontSize: 11 },
          },
          {
            name: "目标年预测",
            type: "bar",
            barMaxWidth: 34,
            data: gc.country_next_mt || [],
            itemStyle: { color: "#0f766e", borderRadius: [5, 5, 0, 0] },
            label: { show: true, position: "top", fontWeight: 700, fontSize: 11 },
          },
        ],
      }, true);
    } else {
      var fs = (ow.charts.feedstock_structure && ow.charts.feedstock_structure.items) || [];
      if (titleEl) titleEl.textContent = "油世界：全球与主产区生柴核心原料投料规模";
      if (subEl) subEl.textContent = "Mn T · 2026/27 全球油脂总投料 61.7 Mn T（占比 22%），另需 >9 Mn T UCO";
      var names = fs.map(function (x) { return x.name; }).reverse();
      var vals = fs.map(function (x) { return x.val; }).reverse();
      var rev = fs.slice().reverse();
      ch.setOption({
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          formatter: function (params) {
            if (!params || !params.length) return "";
            var it = rev[params[0].dataIndex];
            return (it ? it.name + ": " + it.val + " Mn T (" + it.chg + ")<br/>" + it.note : "");
          },
        },
        grid: { left: 175, right: 56, top: 18, bottom: 26 },
        xAxis: { type: "value", name: "Mn T", splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
        yAxis: { type: "category", data: names, axisLabel: { fontSize: 11 } },
        series: [
          {
            name: "投料量",
            type: "bar",
            barWidth: 18,
            data: vals,
            itemStyle: { color: "#d97706", borderRadius: [0, 5, 5, 0] },
            label: { show: true, position: "right", fontWeight: 700, formatter: "{c} Mt" },
          },
        ],
      }, true);
    }
  }

  function renderOwChart2(ow) {
    var ch = getSdChart("chartOwTrade");
    if (!ch || !ow || !ow.charts) return;
    var mode = owState.chart2Mode;
    var titleEl = $("#owChart2Title");
    var subEl = $("#owChart2Sub");

    if (mode === "us_imp") {
      var u = ow.charts.us_oct_imports || {};
      if (titleEl) titleEl.textContent = "油世界：美国 2026 年 10 月生柴与原料进口分项（Thd T）";
      if (subEl) subEl.textContent = "10 月油脂及 UCO 净进口同比 +39% 至 0.90 Mn T，1–10 月累计 7.16 Mn T (+21%)";
      ch.setOption({
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          formatter: function (params) {
            if (!params || !params.length) return "";
            var idx = params[0].dataIndex;
            var note = (u.notes && u.notes[idx]) || "";
            return params[0].axisValue + ": " + params[0].value + " Thd T<br/>" + note;
          },
        },
        grid: { left: 52, right: 24, top: 32, bottom: 32 },
        xAxis: { type: "category", data: u.categories || [], axisLabel: { fontWeight: 700 } },
        yAxis: { type: "value", name: "Thd T", splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
        series: [
          {
            name: "10月进口量",
            type: "bar",
            barWidth: 34,
            data: u.values_kt || [],
            itemStyle: { color: "#2563eb", borderRadius: [6, 6, 0, 0] },
            label: { show: true, position: "top", fontWeight: 700, formatter: "{c}" },
          },
        ],
      }, true);
    } else if (mode === "us_uco") {
      var uco = ow.charts.us_uco_origins_oct || {};
      if (titleEl) titleEl.textContent = "油世界：美国 2026 年 10 月 UCO 进口来源国结构（共 174 Thd T）";
      if (subEl) subEl.textContent = "欧盟 63 / 马来 42 / 韩国 31 / 澳大利亚 18 Thd T，自中国进口为 0";
      var cats = uco.categories || [];
      var vals = uco.values_kt || [];
      var colors = ["#1d4ed8", "#0d9488", "#d97706", "#7c3aed", "#dc2626"];
      ch.setOption({
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        grid: { left: 52, right: 24, top: 32, bottom: 32 },
        xAxis: { type: "category", data: cats, axisLabel: { fontWeight: 700 } },
        yAxis: { type: "value", name: "Thd T", splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
        series: [
          {
            name: "10月 UCO 进口",
            type: "bar",
            barWidth: 38,
            data: vals.map(function (v, i) {
              return { value: v, itemStyle: { color: colors[i % colors.length], borderRadius: [6, 6, 0, 0] } };
            }),
            label: { show: true, position: "top", fontWeight: 700, formatter: "{c} kt" },
          },
        ],
      }, true);
    } else {
      var rh = ow.charts.regional_highlights || {};
      if (titleEl) titleEl.textContent = "油世界：德 / 泰 / 南美 / 加 区域亮点实证对比（Thd T）";
      if (subEl) subEl.textContent = "德国 HVO 暴增 5 倍、泰国生柴棕榈油 +31.5%、阿巴对欧翻倍、加自华 UCO 飙升";
      ch.setOption({
        tooltip: {
          trigger: "axis",
          axisPointer: { type: "shadow" },
          formatter: function (params) {
            if (!params || !params.length) return "";
            var idx = params[0].dataIndex;
            var note = (rh.notes && rh.notes[idx]) || "";
            return params[0].axisValue + "<br/>" + note;
          },
        },
        legend: { top: 4, textStyle: { fontSize: 11.5 } },
        grid: { left: 56, right: 24, top: 42, bottom: 48 },
        xAxis: { type: "category", data: rh.categories || [], axisLabel: { fontSize: 11, interval: 0, rotate: 12 } },
        yAxis: { type: "value", name: "Thd T", splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
        series: [
          {
            name: "上年同期",
            type: "bar",
            barMaxWidth: 26,
            data: rh.prior_kt || [],
            itemStyle: { color: "#cbd5e1", borderRadius: [4, 4, 0, 0] },
          },
          {
            name: "本期实绩",
            type: "bar",
            barMaxWidth: 26,
            data: rh.current_kt || [],
            itemStyle: { color: "#dc2626", borderRadius: [4, 4, 0, 0] },
            label: { show: true, position: "top", fontWeight: 700, fontSize: 10.5 },
          },
        ],
      }, true);
    }
  }

  function renderOwRegional(ow) {
    var grid = $("#owRegionalGrid");
    if (!grid) return;
    grid.textContent = "";
    (ow.regional_commentary || []).forEach(function (rc) {
      var card = owEl("div", "ow-reg-card tone-" + (rc.tone || "neutral"));
      var head = owEl("div", "ow-reg-head");
      head.appendChild(owEl("span", "ow-reg-title", rc.region_zh || rc.region || ""));
      if (rc.stat_pill) head.appendChild(owEl("span", "ow-stat-pill", rc.stat_pill));
      card.appendChild(head);
      card.appendChild(owEl("div", "ow-reg-headline", rc.headline || ""));
      var ul = owEl("ul", "ow-reg-points");
      (rc.points || []).forEach(function (pt) {
        ul.appendChild(owEl("li", "", pt));
      });
      card.appendChild(ul);
      if (rc.takeaway) {
        card.appendChild(owEl("div", "ow-reg-takeaway", "【投研启示】" + rc.takeaway));
      }
      grid.appendChild(card);
    });
  }

  function renderOwMetricsTable(ow) {
    var tbody = $("#owMetricsBody");
    var cntEl = $("#owMetricsCount");
    if (!tbody) return;
    tbody.textContent = "";
    var rows = (ow && ow.metrics_table) ? ow.metrics_table : [];
    var reg = owState.regionFilter;
    var kw = (owState.searchText || "").trim().toLowerCase();
    var filtered = rows.filter(function (r) {
      if (reg !== "ALL" && r.region !== reg) return false;
      if (kw) {
        var hay = [r.region_zh, r.category, r.indicator, r.value_str, r.change_str, r.period, r.note].join(" ").toLowerCase();
        if (hay.indexOf(kw) < 0) return false;
      }
      return true;
    });
    if (cntEl) {
      cntEl.textContent = "共 " + filtered.length + " / " + rows.length + " 条核心量化数据（源自翡翠AI数据库 OIL WORLD 核对原文）";
    }
    var regBadgeMap = {
      GLOBAL: "badge-global",
      US: "badge-us",
      EU: "badge-eu",
      LATAM: "badge-latam",
      SEA: "badge-sea",
    };
    filtered.forEach(function (r) {
      var tr = document.createElement("tr");
      var tdReg = document.createElement("td");
      tdReg.appendChild(owEl("span", "badge " + (regBadgeMap[r.region] || "badge-neutral"), r.region_zh || r.region));
      tr.appendChild(tdReg);
      tr.appendChild(owEl("td", "", r.category || ""));
      tr.appendChild(owEl("td", "fw-700", r.indicator || ""));
      tr.appendChild(owEl("td", "r num fw-700", r.value_str || ""));
      tr.appendChild(owEl("td", "", r.change_str || ""));
      tr.appendChild(owEl("td", "muted-cell", r.period || ""));
      tr.appendChild(owEl("td", "c num muted-cell", r.issue_date || ""));
      tr.appendChild(owEl("td", "", r.note || ""));
      tbody.appendChild(tr);
    });
  }

  function renderOwReports(ow) {
    var feed = $("#owReportsFeed");
    if (!feed) return;
    feed.textContent = "";
    var reps = (ow && ow.reports) ? ow.reports : [];
    var tf = owState.reportTypeFilter;
    var filtered = reps.filter(function (r) {
      return tf === "ALL" || r.report_type === tf;
    });
    var typeClassMap = { "周报": "type-weekly", "月报": "type-monthly", "快讯": "type-flash" };
    filtered.forEach(function (rep) {
      var card = owEl("div", "ow-rep-card");
      var meta = owEl("div", "ow-rep-meta");
      meta.appendChild(owEl("span", "ow-rep-date", rep.date || ""));
      meta.appendChild(owEl("span", "ow-rep-type " + (typeClassMap[rep.report_type] || "type-flash"), rep.report_type || "报告"));
      if (rep.issue_label) meta.appendChild(owEl("span", "ow-rep-issue", rep.issue_label + (rep.report_date ? " · 报告期 " + rep.report_date : "")));
      (rep.tags || []).forEach(function (tg) {
        meta.appendChild(owEl("span", "ow-rep-tag", tg));
      });
      card.appendChild(meta);
      card.appendChild(owEl("div", "ow-rep-title", rep.title || ""));
      if (rep.headline) card.appendChild(owEl("div", "ow-rep-headline", rep.headline));
      var ul = owEl("ul", "ow-rep-points");
      (rep.biofuel_points || []).forEach(function (pt) {
        ul.appendChild(owEl("li", "", pt));
      });
      card.appendChild(ul);
      if (rep.commentary) {
        card.appendChild(owEl("div", "ow-rep-comment", "【油世界评论】" + rep.commentary));
      }
      feed.appendChild(card);
    });
  }

  function exportOwToXlsx() {
    var ow = getOwData();
    if (!ow || !window.XlsxExporter) return;
    var s1 = [["区域", "类别", "指标名称", "油世界数据/预测", "变动/对比", "统计周期", "报告日期", "核心注释"]];
    (ow.metrics_table || []).forEach(function (r) {
      s1.push([r.region_zh || "", r.category || "", r.indicator || "", r.value_str || "", r.change_str || "", r.period || "", r.issue_date || "", r.note || ""]);
    });
    var s2 = [["区域", "状态标签", "核心标题", "投研启示", "核心要点"]];
    (ow.regional_commentary || []).forEach(function (rc) {
      s2.push([rc.region_zh || "", rc.stat_pill || "", rc.headline || "", rc.takeaway || "", (rc.points || []).join("；")]);
    });
    var s3 = [["收录日期", "报告期", "刊物类型", "期号", "报告标题", "核心提要", "油世界评论", "生柴要点"]];
    (ow.reports || []).forEach(function (rep) {
      s3.push([rep.date || "", rep.report_date || "", rep.report_type || "", rep.issue_label || "", rep.title || "", rep.headline || "", rep.commentary || "", (rep.biofuel_points || []).join("；")]);
    });
    var dt = (ow.meta && ow.meta.latest_report_date) ? ow.meta.latest_report_date : "latest";
    window.XlsxExporter.exportXlsx(
      [
        { name: "油世界生柴量化台账", rows: s1 },
        { name: "五大区域核心研判", rows: s2 },
        { name: "历期报告归档", rows: s3 },
      ],
      "OilWorld_Biodiesel_" + dt + ".xlsx"
    );
  }

  function bindOwEventsOnce() {
    if (owState.initialized) return;
    owState.initialized = true;
    var c1Sw = $("#owChart1Switch");
    if (c1Sw) {
      c1Sw.addEventListener("click", function (e) {
        var btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#owChart1Switch .seg-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        owState.chart1Mode = btn.dataset.owc1;
        renderOwChart1(getOwData());
      });
    }
    var c2Sw = $("#owChart2Switch");
    if (c2Sw) {
      c2Sw.addEventListener("click", function (e) {
        var btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#owChart2Switch .seg-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        owState.chart2Mode = btn.dataset.owc2;
        renderOwChart2(getOwData());
      });
    }
    var regSw = $("#owRegionFilter");
    if (regSw) {
      regSw.addEventListener("click", function (e) {
        var btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#owRegionFilter .seg-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        owState.regionFilter = btn.dataset.owreg;
        renderOwMetricsTable(getOwData());
      });
    }
    var searchInp = $("#owSearchInput");
    if (searchInp) {
      searchInp.addEventListener("input", function () {
        owState.searchText = searchInp.value || "";
        renderOwMetricsTable(getOwData());
      });
    }
    var rtSw = $("#owReportTypeFilter");
    if (rtSw) {
      rtSw.addEventListener("click", function (e) {
        var btn = e.target.closest(".seg-btn");
        if (!btn) return;
        $$("#owReportTypeFilter .seg-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        owState.reportTypeFilter = btn.dataset.owrt;
        renderOwReports(getOwData());
      });
    }
    var btnExp = $("#btnExportOwXlsx");
    if (btnExp) {
      btnExp.addEventListener("click", exportOwToXlsx);
    }
  }

  async function loadOilWorldModule() {
    bindOwEventsOnce();
    await ensureSdDataOnly();
    var ow = getOwData();
    if (!ow || !ow.meta) return;
    renderOwHero(ow);
    renderOwChart1(ow);
    renderOwChart2(ow);
    renderOwRegional(ow);
    renderOwMetricsTable(ow);
    renderOwReports(ow);
    setTimeout(function () {
      ["chartOwMain", "chartOwTrade"].forEach(function (id) {
        if (sdState.charts[id]) {
          try { sdState.charts[id].resize(); } catch (e) {}
        }
      });
    }, 60);
  }

  // Bind top 5 S&D KPI cards in Module 2
  $$("#module-sd [data-sd-kpi]").forEach((card) => {
    card.addEventListener("click", async () => {
      const k = card.dataset.sdKpi;
      if (k === "eu_hvo" || k === "eu_uco") {
        if (!sdState.euTfData) {
          try {
            const r = await fetch("/eu_tradeflow.json");
            if (r.ok) sdState.euTfData = await r.json();
          } catch (e) {}
        }
        if (sdState.euTfData) {
          openEuTfKpiModal(k === "eu_hvo" ? "hvo" : "uco");
          return;
        }
        if (typeof window.openTrendModal === "function") {
          window.openTrendModal(k === "eu_hvo" ? ["eu_hvo2_fob", "eu_hvo4_fob", "eu_hvo5_fob"] : ["eu_uco_fob_ara", "eu_uco_cif_ara", "cn_uco_fob"]);
        }
      } else if (k === "cn_saf") {
        await ensureSdDataOnly();
        const rows = (sdState.data && sdState.data.argus_cn_monthly) || [];
        if (rows.length && typeof window.openCustomKpiModal === "function") {
          const yms = rows.map((r) => r.ym);
          const saf = rows.map((r) => r.saf_kt);
          const hvo = rows.map((r) => r.hvo_kt);
          const uco = rows.map((r) => r.uco_kt);
          const totSaf = saf.reduce((a, b) => a + (Number(b) || 0), 0);
          window.openCustomKpiModal({
            title: "✈️ 中国月度 SAF / HVO / UCO 出口实测走势 (kt)",
            sub: `中国海关 & Argus GTT · ${yms[0] || "--"} 至 ${yms[yms.length - 1] || "--"}`,
            stats: [
              { label: "累计 SAF 出口", val: `${fmt(totSaf, 1)} kt`, cls: "pos" },
              { label: `最新月 SAF (${yms[yms.length - 1] || "--"})`, val: `${fmt(saf[saf.length - 1], 1)} kt`, cls: "pos" },
              { label: "最新月 HVO", val: `${fmt(hvo[hvo.length - 1], 1)} kt` },
              { label: "最新月 UCO", val: `${fmt(uco[uco.length - 1], 1)} kt` },
            ],
            option: {
              tooltip: { trigger: "axis" },
              legend: { top: 4 },
              grid: { left: 50, right: 24, top: 40, bottom: 32 },
              xAxis: { type: "category", data: yms },
              yAxis: { type: "value", name: "千吨 (kt)", splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
              series: [
                { name: "SAF 出口 (kt)", type: "bar", itemStyle: { color: "#dc2626" }, data: saf },
                { name: "HVO 出口 (kt)", type: "bar", itemStyle: { color: "#eab308" }, data: hvo },
                { name: "UCO 废油脂出口 (kt)", type: "line", lineStyle: { color: "#0d9488", width: 2.2 }, data: uco },
              ],
            },
          });
        } else if (typeof window.openTrendModal === "function") {
          window.openTrendModal(["cn_saf_fob", "cn_hvo2_fob", "cn_uco_hydro_fob"]);
        }
      } else if (k === "us_bio") {
        if (typeof window.openTrendModal === "function") {
          window.openTrendModal(["us_rd_margin_avg", "us_r99_la_hop", "us_rin_d4"]);
        }
      } else if (k === "id_b50") {
        await ensureSdDataOnly();
        const rows = (sdState.data && sdState.data.gapki_monthly) || [];
        if (rows.length && typeof window.openCustomKpiModal === "function") {
          const tail = rows.slice(-24);
          const yms = tail.map((r) => r.ym || r.month);
          const vals = tail.map((r) => r.biodiesel_kt ?? r.biodiesel ?? r.val);
          window.openCustomKpiModal({
            title: "🇮🇩 印尼 GAPKI 月度国内生物柴油消费走势 (万吨)",
            sub: `GAPKI 官方月报 × Argus ESDM B50 执行进度 · 近 24 个月`,
            stats: [
              { label: `最新月 (${yms[yms.length - 1] || "--"})`, val: `${fmt(vals[vals.length - 1], 1)} 万吨`, cls: "pos" },
              { label: "2026 配额 / 已执行", val: "16.7 / 13.8 mn kl (82.6%)" },
            ],
            option: {
              tooltip: { trigger: "axis" },
              grid: { left: 52, right: 24, top: 32, bottom: 32 },
              xAxis: { type: "category", data: yms },
              yAxis: { type: "value", name: "万吨", splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
              series: [{ name: "印尼月度生柴消费", type: "bar", barMaxWidth: 22, itemStyle: { color: "#eab308" }, data: vals }],
            },
          });
        } else if (typeof window.openTrendModal === "function") {
          window.openTrendModal(["sea_bmd_palm_m3", "sea_pogo", "sea_hvo2_fob"]);
        }
      }
    });
  });

  window.ZpSd = {
    loadTab: async (tabName, force = false) => {
      sdState.activeSdTab = tabName;
      await loadActiveSdTab(!!force);
    },
    loadOilWorld: () => loadOilWorldModule(),
    ensureDataOnly: () => ensureSdDataOnly(),
    getData: () => sdState.data,
    getReleaseSchedule: () => buildMonthlyReleaseSchedule(),
    resize: () => resizeSdCharts(),
  };

  bindSdEvents();
})();
