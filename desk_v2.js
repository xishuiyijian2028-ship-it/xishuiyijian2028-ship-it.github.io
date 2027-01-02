/* ==========================================================================
   Global Biodiesel Monitor — Trading Desk V2.1 (95-Point 4-Zone Architecture)
   100% Strict-CSP Safe (Pure DOM API, Zero Restricted Vendor Names)
     Zone 1: 30秒一眼达驾驶舱 (+ 催化倒计时条 + 生柴→豆油/棕油/菜油 3联传导信号灯)
     Zone 2: 四大核心战场 (🇺🇸美国 / 🇪🇺欧洲 / 🌴东南亚与中国 / 🇧🇷南美)
             Each: Policy Hard-Anchor + Screen-1 Core 4 Charts + Regional Official Timeline + Collapsible Drawers
     Zone 3: 全球海运地图 · 裂解 · 政策与测算 (地图前置 + 裂解 + 政策壁垒保留 + 年度平衡 + 测算器)
     Zone 4: 投研资料库 (日度点评 / 全量报价 / 油世界 / 10家上市龙头 / 乙醇暗线·18条科普与渠道 / 焦点问答)
   ========================================================================== */
(function () {
  "use strict";

  var $ = function (sel, root) { return (root || document).querySelector(sel); };
  var $$ = function (sel, root) { return Array.from((root || document).querySelectorAll(sel)); };

  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text !== undefined && text !== null) node.textContent = String(text);
    return node;
  }

  function clearNode(node) {
    while (node && node.firstChild) node.removeChild(node.firstChild);
  }

  function appendChildren(parent, list) {
    list.forEach(function (ch) { if (ch) parent.appendChild(ch); });
    return parent;
  }

  var v2State = {
    zone: "cockpit",  // cockpit | battlefields | global | library
    bf: "us",         // us | eu | asia | latam
    globalTab: "map", // map | refined | policy | annual | margins
    libTab: "intel",  // intel | quotes | oilworld | equities | edu | qa
    qaIssueId: "issue-01",
    euFwdMode: "margin", // margin | curve
    usFwdMode: "rd",     // rd | boho
    usWeeklyKey: "eth_prod", // eth_prod | eth_stk | dist_stk | dist_dem | gas_dem
    refinedCache: null,
    alphaCharts: {},
    sandbox: {
      usEvPct: 70,     // 0..100 (% of 5.7 bgal EV=1.5 realized)
      usUtilDelta: 0,  // -15..+15 (% RD/BD utilization delta)
      deThgSell: 55,   // 0..100 (% of 10.32 Mt CO2e THG sold in 2027)
      idB50Delay: 1,   // 0..4 (quarters B50 delayed)
      brBlend: 15.0,   // 14.0..16.5 (% Brazil blend rate)
      euArSme: 60,     // 0..120 (10kt = 万吨 AR SME imported to EU)
      preset: "base",
    },
    thesisFormOpen: false,
  };

  function fmt(v, dec) {
    var d = dec === undefined ? 1 : dec;
    if (v === null || v === undefined || isNaN(Number(v))) return "--";
    return Number(v).toLocaleString("en-US", { minimumFractionDigits: d, maximumFractionDigits: d });
  }

  function fmtSigned(v, dec) {
    var d = dec === undefined ? 1 : dec;
    if (v === null || v === undefined || isNaN(Number(v))) return "--";
    var n = Number(v);
    return (n > 0 ? "+" : "") + fmt(n, d);
  }

  function cardOf(chartOrInnerId) {
    var node = document.getElementById(chartOrInnerId);
    return node ? node.closest(".card") : null;
  }

  function resizeChartsIn(container) {
    if (!container || !window.echarts || !window.echarts.getInstanceByDom) return;
    var nodes = container.querySelectorAll('[id^="chart"], .chart-box, .chart-box-sm, .chart-box-tall, .tr-chart-box, .map-box');
    nodes.forEach(function (n) {
      try {
        var inst = window.echarts.getInstanceByDom(n);
        if (inst) inst.resize();
      } catch (e) {}
    });
  }

  function scheduleResize(container) {
    setTimeout(function () {
      resizeChartsIn(container);
      if (window.ZpApp && typeof window.ZpApp.resizeVisibleCharts === "function") {
        try { window.ZpApp.resizeVisibleCharts(); } catch (e) {}
      }
      if (window.ZpSd && typeof window.ZpSd.resize === "function") {
        try { window.ZpSd.resize(); } catch (e) {}
      }
      if (typeof window.resizeBiofuelEthanolCharts === "function") {
        try { window.resizeBiofuelEthanolCharts(); } catch (e) {}
      }
      try { window.dispatchEvent(new Event("resize")); } catch (e) {}
    }, 80);
  }

  async function ensureBioethanolLoaded(subTabs) {
    if (window.ZpSd && typeof window.ZpSd.ensureDataOnly === "function") {
      await window.ZpSd.ensureDataOnly();
    }
    var sd = window.ZpSd && typeof window.ZpSd.getData === "function" ? window.ZpSd.getData() : null;
    if (typeof window.loadBiofuelEthanolModule === "function") {
      await window.loadBiofuelEthanolModule(sd && sd.biofuel_ethanol ? sd.biofuel_ethanol : null, subTabs);
    }
  }

  function getOverviewKpis() {
    var ov = window.ZpApp && typeof window.ZpApp.getOverview === "function" ? window.ZpApp.getOverview() : null;
    return (ov && ov.kpis) || {};
  }

  function getAlphaChart(domId) {
    var dom = document.getElementById(domId);
    if (!dom || !window.echarts) return null;
    if (!v2State.alphaCharts[domId]) {
      v2State.alphaCharts[domId] = (window.echarts.getInstanceByDom && window.echarts.getInstanceByDom(dom)) || window.echarts.init(dom);
    }
    return v2State.alphaCharts[domId];
  }

  async function ensureRefinedCache() {
    if (v2State.refinedCache) return v2State.refinedCache;
    var rootAttr = document.documentElement.getAttribute("data-root");
    var url = rootAttr ? (rootAttr.replace(/\/$/, "") + "/data/refined_products.json") : "/refined_products.json";
    try {
      var r = await fetch(url, { cache: "no-cache" });
      if (r.ok) v2State.refinedCache = await r.json();
    } catch (e) {}
    return v2State.refinedCache;
  }

  function makeChipEl(text, cls) {
    return el("span", "v2-alpha-chip" + (cls ? (" " + cls) : ""), text);
  }

  /* ==================== HEADER FEICUI AI CIRCULAR JADE ORB (Pure SVG DOM, Strict CSP) ==================== */
  function buildHeaderEmblem() {
    var left = $(".topbar-left");
    if (!left || $("#v2HeaderEmblem") || left.querySelector(".fc-brand-emblem")) return;
    var ns = "http://www.w3.org/2000/svg";
    function sEl(tag, attrs) {
      var n = document.createElementNS(ns, tag);
      Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, String(attrs[k])); });
      return n;
    }

    var wrap = el("div", "fc-brand-emblem");
    wrap.id = "v2HeaderEmblem";
    wrap.title = "翡翠AI × 全球生物柴油全景监测系统";

    var svg = sEl("svg", { viewBox: "0 0 64 64", width: 38, height: 38, "aria-hidden": "true" });
    var defs = sEl("defs");

    var gBg = sEl("radialGradient", { id: "bdv2OrbBg", cx: "38%", cy: "24%", r: "74%" });
    gBg.appendChild(sEl("stop", { offset: "0%", "stop-color": "#ffffff" }));
    gBg.appendChild(sEl("stop", { offset: "44%", "stop-color": "#ecfaf3" }));
    gBg.appendChild(sEl("stop", { offset: "78%", "stop-color": "#bcefd9" }));
    gBg.appendChild(sEl("stop", { offset: "100%", "stop-color": "#60cda4" }));

    var gBack = sEl("linearGradient", { id: "bdv2PeakBack", x1: "18%", y1: "18%", x2: "82%", y2: "90%" });
    gBack.appendChild(sEl("stop", { offset: "0%", "stop-color": "#6be0b6" }));
    gBack.appendChild(sEl("stop", { offset: "52%", "stop-color": "#1ab584" }));
    gBack.appendChild(sEl("stop", { offset: "100%", "stop-color": "#0b8560" }));

    var gFront = sEl("linearGradient", { id: "bdv2PeakFront", x1: "15%", y1: "92%", x2: "88%", y2: "22%" });
    gFront.appendChild(sEl("stop", { offset: "0%", "stop-color": "#03563e" }));
    gFront.appendChild(sEl("stop", { offset: "48%", "stop-color": "#098661" }));
    gFront.appendChild(sEl("stop", { offset: "100%", "stop-color": "#16b280" }));

    var gRim = sEl("linearGradient", { id: "bdv2OrbRim", x1: "25%", y1: "0%", x2: "75%", y2: "100%" });
    gRim.appendChild(sEl("stop", { offset: "0%", "stop-color": "#9ad7c2" }));
    gRim.appendChild(sEl("stop", { offset: "55%", "stop-color": "#2ea57f" }));
    gRim.appendChild(sEl("stop", { offset: "100%", "stop-color": "#066549" }));

    var clip = sEl("clipPath", { id: "bdv2OrbClip" });
    clip.appendChild(sEl("circle", { cx: 32, cy: 32, r: 29.2 }));

    defs.appendChild(gBg);
    defs.appendChild(gBack);
    defs.appendChild(gFront);
    defs.appendChild(gRim);
    defs.appendChild(clip);
    svg.appendChild(defs);

    svg.appendChild(sEl("circle", { cx: 32, cy: 32, r: 29.4, fill: "url(#bdv2OrbBg)" }));
    var grp = sEl("g", { "clip-path": "url(#bdv2OrbClip)" });
    grp.appendChild(sEl("ellipse", { cx: 27, cy: 14, rx: 14, ry: 7, fill: "#ffffff", opacity: "0.62" }));
    grp.appendChild(sEl("path", { d: "M 2 45 L 15 36 Q 17 34.4 19 36 L 25 39.5 L 41 22.5 Q 43.5 20 46 22.5 L 54 29 L 64 21 L 64 65 L 0 65 Z", fill: "url(#bdv2PeakBack)", opacity: "0.68" }));
    grp.appendChild(sEl("path", { d: "M 1 48 L 16 35.5 Q 18 33.8 20 35.6 L 23.5 38.8 L 30.2 23.5 Q 32 19.6 34 23.5 L 41.2 37.5 Q 42.6 39.5 44.5 37.8 L 54.5 27.5 Q 57 25 60 27.2 L 65 32 L 65 65 L 0 65 Z", fill: "url(#bdv2PeakFront)" }));
    svg.appendChild(grp);
    svg.appendChild(sEl("circle", { cx: 32, cy: 32, r: 29.3, fill: "none", stroke: "url(#bdv2OrbRim)", "stroke-width": "1.5" }));

    wrap.appendChild(svg);
    wrap.appendChild(el("span", "fc-emblem-sep"));

    var txt = el("div", "fc-emblem-txt");
    var topRow = el("div", "fc-emblem-top");
    topRow.appendChild(el("span", "fc-emblem-main", "翡翠AI"));
    topRow.appendChild(el("span", "fc-emblem-tag", "生柴全景"));
    txt.appendChild(topRow);
    txt.appendChild(el("span", "fc-emblem-sub", "FEICUI AI · BIODIESEL DESK"));
    wrap.appendChild(txt);

    left.insertBefore(wrap, left.firstChild);
  }

  /* ==================== ALPHA WEAPON #2: VEG-OIL DEMAND TONNAGE SANDBOX ==================== */
  var SB_BASE = { usEvPct: 70, usUtilDelta: 0, deThgSell: 55, idB50Delay: 1, brBlend: 15.0, euArSme: 60 };
  var SB_PRESETS = {
    base: { label: "⚖️ 2027 基准情景", vals: { usEvPct: 70, usUtilDelta: 0, deThgSell: 55, idB50Delay: 1, brBlend: 15.0, euArSme: 60 } },
    bull: { label: "🚀 极致多油情景", vals: { usEvPct: 100, usUtilDelta: 8, deThgSell: 30, idB50Delay: 0, brBlend: 16.0, euArSme: 40 } },
    bear: { label: "🐻 政策证伪空油", vals: { usEvPct: 35, usUtilDelta: -8, deThgSell: 90, idB50Delay: 3, brBlend: 14.5, euArSme: 90 } },
    yp:   { label: "⚔️ 极致豆棕分化 (Y−P)", vals: { usEvPct: 100, usUtilDelta: 5, deThgSell: 75, idB50Delay: 2, brBlend: 16.0, euArSme: 80 } },
  };

  function calcVegOilSandboxDelta(s) {
    // Delta vs SB_BASE (2027 base case), all in 万吨 (10kt)
    var dEv = (s.usEvPct - SB_BASE.usEvPct) / 100.0; // 5.7 bgal * 0.338 = 192.7 万吨 total feedstock
    var f1Sbo = dEv * 192.7 * 0.60;
    var f1Rso = dEv * 192.7 * 0.15;
    var f1Wst = dEv * 192.7 * 0.25;

    var dUtil = s.usUtilDelta - SB_BASE.usUtilDelta; // 1% of 52 bgal = 17.58 万吨 total feedstock
    var f2Sbo = dUtil * 17.58 * 0.50;
    var f2Rso = dUtil * 17.58 * 0.10;
    var f2Wst = dUtil * 17.58 * 0.40;

    // Germany 10.32 Mt CO2e ~= 325 万吨 physical biodiesel displaced; more sell-down -> negative demand
    var dThg = (s.deThgSell - SB_BASE.deThgSell) / 100.0;
    var f3Rso = -dThg * 325.0 * 0.35 * 1.02;
    var f3Wst = -dThg * 325.0 * 0.55 * 1.06;
    var f3Sbo = -dThg * 325.0 * 0.10 * 1.02;

    // Indonesia B40->B50 full-year +235 万吨 CPO -> each quarter delayed = -58.75 万吨 CPO
    var dDelay = s.idB50Delay - SB_BASE.idB50Delay;
    var f4Palm = -dDelay * 58.75;

    // Brazil blend +/-1% = 58.5 万吨 biodiesel * 73% SBO * 1.03 = 44.0 万吨 SBO, 15% tallow = 9.0 万吨
    var dBr = s.brBlend - SB_BASE.brBlend;
    var f5Sbo = dBr * 44.0;
    var f5Wst = dBr * 9.0;

    // EU warm-season AR SME import: +30 万吨 -> +30.6 万吨 AR SBO, displaces -18 万吨 EU RSO & -12 万吨 UCO
    var dAr = s.euArSme - SB_BASE.euArSme;
    var f6Sbo = dAr * 1.02;
    var f6Rso = -dAr * 0.60;
    var f6Wst = -dAr * 0.40;

    var totUsSbo = f1Sbo + f2Sbo;
    var totSaSbo = f5Sbo + f6Sbo + f3Sbo;
    var totSbo = totUsSbo + totSaSbo;
    var totPalm = f4Palm;
    var totRso = f1Rso + f2Rso + f3Rso + f6Rso;
    var totWst = f1Wst + f2Wst + f3Wst + f5Wst + f6Wst;

    return {
      totSbo: Number(totSbo.toFixed(1)),
      totUsSbo: Number(totUsSbo.toFixed(1)),
      totSaSbo: Number(totSaSbo.toFixed(1)),
      totPalm: Number(totPalm.toFixed(1)),
      totRso: Number(totRso.toFixed(1)),
      totWst: Number(totWst.toFixed(1)),
      factors: [
        { name: "美2027\nEV=1.5", sbo: Number(f1Sbo.toFixed(1)), palm: 0, rso: Number(f1Rso.toFixed(1)) },
        { name: "美RD/BD\n开机率", sbo: Number(f2Sbo.toFixed(1)), palm: 0, rso: Number(f2Rso.toFixed(1)) },
        { name: "德碳票\n解冻抛压", sbo: Number(f3Sbo.toFixed(1)), palm: 0, rso: Number(f3Rso.toFixed(1)) },
        { name: "印尼B50\n推迟季数", sbo: 0, palm: Number(f4Palm.toFixed(1)), rso: 0 },
        { name: "巴西\n掺混率", sbo: Number(f5Sbo.toFixed(1)), palm: 0, rso: 0 },
        { name: "阿SME\n进欧量", sbo: Number(f6Sbo.toFixed(1)), palm: 0, rso: Number(f6Rso.toFixed(1)) },
      ],
    };
  }

  function renderVegOilDemandSandbox() {
    var kpiWrap = $("#v2SbKpis");
    var pairBox = $("#v2SbPairBanner");
    var chart = getAlphaChart("chartV2OilSandbox");
    if (!kpiWrap) return;

    var res = calcVegOilSandboxDelta(v2State.sandbox);
    clearNode(kpiWrap);

    function addSbKpi(lbl, val, sub) {
      var cls = val > 5 ? " kpi-pos" : (val < -5 ? " kpi-neg" : "");
      var card = el("div", "v2-sb-kpi" + cls);
      card.appendChild(el("div", "v2-sb-kpi-lbl", lbl));
      card.appendChild(el("div", "v2-sb-kpi-val", fmtSigned(val, 1) + " 万吨"));
      card.appendChild(el("div", "v2-sb-kpi-sub", sub));
      kpiWrap.appendChild(card);
    }

    var sboTradePct = Number((res.totSbo / 1250 * 100).toFixed(1));
    var palmMyStk = Number((res.totPalm / 200 * 100).toFixed(0));
    var rsoTradePct = Number((res.totRso / 700 * 100).toFixed(1));
    addSbKpi("🟡 全球豆油需求净变动", res.totSbo, "美豆油 " + fmtSigned(res.totUsSbo, 1) + " · 南美/欧 " + fmtSigned(res.totSaSbo, 1) + "（占全球贸易量 " + fmtSigned(sboTradePct, 1) + "%）");
    addSbKpi("🟠 全球棕榈油需求净变动", res.totPalm, "印尼 B50 弹性主导（相当于马棕月均库存约 " + fmtSigned(palmMyStk, 0) + "%）");
    addSbKpi("🟢 全球菜油需求净变动", res.totRso, "德碳票与阿SME替代主导（占全球贸易量 " + fmtSigned(rsoTradePct, 1) + "%）");
    addSbKpi("♻️ 废油脂 (UCO/牛油/DCO)", res.totWst, res.totWst > 20 ? "废油现硬缺口 → 将二次外溢推升豆油/棕油" : (res.totWst < -20 ? "废油供给转松 → 边际压制植物油溢价" : "废油供需相对均衡"));

    if (pairBox) {
      var ypSpread = res.totSbo - res.totPalm;
      var oiYSpread = res.totRso - res.totSbo;
      var hint = "⚖️ 相对 2027 基准情景：三大植物油需求变动总体温和，跨油价差暂维持区间震荡。";
      if (ypSpread >= 60) {
        hint = "⚔️ 跨油交易提示：生柴端驱动「豆油强于棕榈油（Δ=" + fmtSigned(ypSpread, 0) + " 万吨）」——偏向做扩豆棕价差（多 Y / 空 P）或单边偏多 CBOT 豆油。";
      } else if (ypSpread <= -60) {
        hint = "⚔️ 跨油交易提示：生柴端驱动「棕榈油强于豆油（Δ=" + fmtSigned(-ypSpread, 0) + " 万吨）」——偏向做缩豆棕价差（多 P / 空 Y）。";
      } else if (oiYSpread <= -50) {
        hint = "⚔️ 跨油交易提示：德国冻结碳票与南美 SME 挤压欧洲菜油需求（「豆油强于菜油 Δ=" + fmtSigned(-oiYSpread, 0) + " 万吨」）——菜豆价差（OI−Y）偏承压。";
      } else if (res.totSbo + res.totPalm + res.totRso >= 100) {
        hint = "🚀 板块共振提示：三大植物油合计新增生柴需求 +" + fmt(res.totSbo + res.totPalm + res.totRso, 0) + " 万吨，油脂板块整体获强政策托底。";
      } else if (res.totSbo + res.totPalm + res.totRso <= -100) {
        hint = "🐻 板块承压提示：三大植物油合计流失生柴需求 " + fmt(res.totSbo + res.totPalm + res.totRso, 0) + " 万吨，防范高估值油脂回调风险。";
      }
      pairBox.textContent = hint;
    }

    if (chart) {
      var cats = res.factors.map(function (f) { return f.name; });
      chart.setOption({
        animation: false,
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { type: "plain", top: 4, left: 6, right: 6, textStyle: { fontSize: 11 } },
        grid: { left: 54, right: 24, top: 52, bottom: 44 },
        xAxis: { type: "category", data: cats, axisLabel: { color: "#334155", fontSize: 10.5, interval: 0, lineHeight: 14 } },
        yAxis: { type: "value", name: "需求变动 (万吨)", nameGap: 11, nameTextStyle: { color: "#475569", fontSize: 11, align: "left" }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [
          { name: "🟡 豆油 (SBO)", type: "bar", barMaxWidth: 22, itemStyle: { color: "#eab308", borderRadius: [3, 3, 0, 0] }, data: res.factors.map(function (f) { return f.sbo; }) },
          { name: "🟠 棕榈油 (CPO)", type: "bar", barMaxWidth: 22, itemStyle: { color: "#ea580c", borderRadius: [3, 3, 0, 0] }, data: res.factors.map(function (f) { return f.palm; }) },
          { name: "🟢 菜油 (RSO)", type: "bar", barMaxWidth: 22, itemStyle: { color: "#16a34a", borderRadius: [3, 3, 0, 0] }, data: res.factors.map(function (f) { return f.rso; }) },
        ],
      }, true);
    }
  }

  function buildVegOilDemandSandbox(mountTarget) {
    if (!mountTarget || $("#v2VegOilSandboxCard")) return;
    var card = el("div", "v2-sb-card");
    card.id = "v2VegOilSandboxCard";

    var head = el("div", "v2-sb-head");
    var left = el("div");
    left.appendChild(el("span", "v2-alpha-title", "🧮 Alpha 沙盘：生柴政策/开机变量 → 全球三大植物油需求变动（万吨）"));
    left.appendChild(el("span", "v2-alpha-sub", "6 大实盘杠杆实时折算相对 2027 基准情景的豆油 / 棕榈油 / 菜油 / 废油净需求增量（公式透明可审计）"));
    head.appendChild(left);

    var presetsWrap = el("div", "v2-sb-presets");
    presetsWrap.id = "v2SbPresets";
    Object.keys(SB_PRESETS).forEach(function (pk) {
      var b = el("button", "v2-sb-preset-btn" + (pk === "base" ? " active" : ""), SB_PRESETS[pk].label);
      b.type = "button";
      b.setAttribute("data-sb-preset", pk);
      b.addEventListener("click", function () {
        v2State.sandbox = Object.assign({}, SB_PRESETS[pk].vals, { preset: pk });
        $$("#v2SbPresets .v2-sb-preset-btn").forEach(function (x) { x.classList.toggle("active", x.getAttribute("data-sb-preset") === pk); });
        syncSandboxSliders();
        renderVegOilDemandSandbox();
      });
      presetsWrap.appendChild(b);
    });
    head.appendChild(presetsWrap);
    card.appendChild(head);

    var body = el("div", "v2-sb-body");
    var kpis = el("div", "v2-sb-kpis");
    kpis.id = "v2SbKpis";
    body.appendChild(kpis);

    var layout = el("div", "v2-sb-layout");
    var slidersBox = el("div", "v2-sb-sliders");

    var sliderSpecs = [
      { key: "usEvPct", name: "1. 🇺🇸 美 2027 EV=1.5 兑现度（满兑 +5.7亿加仑）", min: 0, max: 100, step: 5, fmtVal: function (v) { return v + "%"; }, leftLbl: "0% (落空)", rightLbl: "100% (+116万t豆油)" },
      { key: "usUtilDelta", name: "2. 🇺🇸 美国 RD/BD 炼厂开机率变动", min: -15, max: 15, step: 1, fmtVal: function (v) { return (v > 0 ? "+" : "") + v + "%"; }, leftLbl: "-15% (大幅降负)", rightLbl: "+15% (满产冲量)" },
      { key: "deThgSell", name: "3. 🇩🇪 德国 1,032 万t 冻结碳票当年抛售比", min: 0, max: 100, step: 5, fmtVal: function (v) { return v + "%"; }, leftLbl: "0% (继续囤票)", rightLbl: "100% (全抛挤出325万t)" },
      { key: "idB50Delay", name: "4. 🇮🇩 印尼 B40→B50 落地推迟季度数", min: 0, max: 4, step: 1, fmtVal: function (v) { return v === 0 ? "准点满产" : ("推迟 " + v + " 季"); }, leftLbl: "0季 (全年满产)", rightLbl: "4季 (维持B40, -235万t棕油)" },
      { key: "brBlend", name: "5. 🇧🇷 巴西 2027 实际强制掺混率 (B15→B16)", min: 14.0, max: 16.5, step: 0.5, fmtVal: function (v) { return "B" + Number(v).toFixed(1); }, leftLbl: "B14.0 (-44万t)", rightLbl: "B16.5 (+66万t豆油)" },
      { key: "euArSme", name: "6. 🇪🇺 欧盟暖季阿根廷 SME 进口量（配额120万t）", min: 0, max: 120, step: 10, fmtVal: function (v) { return v + " 万吨"; }, leftLbl: "0 万吨", rightLbl: "120 万吨 (满配额)" },
    ];

    var sliderRefs = {};
    sliderSpecs.forEach(function (sp) {
      var item = el("div", "v2-sb-sl-item");
      var top = el("div", "v2-sb-sl-top");
      top.appendChild(el("span", "v2-sb-sl-name", sp.name));
      var valEl = el("span", "v2-sb-sl-val", sp.fmtVal(v2State.sandbox[sp.key]));
      top.appendChild(valEl);
      item.appendChild(top);

      var inp = document.createElement("input");
      inp.type = "range";
      inp.min = String(sp.min);
      inp.max = String(sp.max);
      inp.step = String(sp.step);
      inp.value = String(v2State.sandbox[sp.key]);
      inp.addEventListener("input", function () {
        v2State.sandbox[sp.key] = Number(inp.value);
        v2State.sandbox.preset = "custom";
        valEl.textContent = sp.fmtVal(v2State.sandbox[sp.key]);
        $$("#v2SbPresets .v2-sb-preset-btn").forEach(function (x) { x.classList.remove("active"); });
        renderVegOilDemandSandbox();
      });
      item.appendChild(inp);

      var meta = el("div", "v2-sb-sl-meta");
      meta.appendChild(el("span", "", sp.leftLbl));
      meta.appendChild(el("span", "", sp.rightLbl));
      item.appendChild(meta);

      sliderRefs[sp.key] = { inp: inp, valEl: valEl, fmtVal: sp.fmtVal };
      slidersBox.appendChild(item);
    });

    function syncSandboxSliders() {
      Object.keys(sliderRefs).forEach(function (k) {
        var r = sliderRefs[k];
        r.inp.value = String(v2State.sandbox[k]);
        r.valEl.textContent = r.fmtVal(v2State.sandbox[k]);
      });
    }

    var rightCol = el("div");
    var chBox = el("div", "chart-box");
    chBox.id = "chartV2OilSandbox";
    rightCol.appendChild(chBox);
    var pairBanner = el("div", "v2-sb-pair-banner");
    pairBanner.id = "v2SbPairBanner";
    rightCol.appendChild(pairBanner);

    layout.appendChild(slidersBox);
    layout.appendChild(rightCol);
    body.appendChild(layout);
    card.appendChild(body);

    mountTarget.insertBefore(card, mountTarget.firstChild);
  }

  /* ==================== ALPHA WEAPON #3: THESIS & INVALIDATION TRACKER ==================== */
  var THESIS_STORAGE_KEY = "zp_bd_thesis_tracker_v1";
  var THESIS_INDICATORS = [
    { code: "us_rin_d4", label: "美国 D4 RIN (¢/RIN)", unit: "¢/RIN", dec: 1 },
    { code: "us_rd_margin_avg", label: "美湾 RD 综合利润 (¢/USG)", unit: "¢/USG", dec: 1 },
    { code: "us_boho_spread", label: "美国 BOHO 价差 (¢/USG)", unit: "¢/USG", dec: 1 },
    { code: "us_uco_usgc", label: "美湾 UCO 废油 (¢/lb)", unit: "¢/lb", dec: 1 },
    { code: "us_bft_usgc", label: "美湾牛羊油 BFT (¢/lb)", unit: "¢/lb", dec: 1 },
    { code: "us_cbot_sbo", label: "CBOT 豆油主力 (¢/lb)", unit: "¢/lb", dec: 2 },
    { code: "us_spread_rd_sbo_br_tallow", label: "RD利差(美豆油−巴西牛油)", unit: "¢/USG", dec: 1 },
    { code: "sea_pogo", label: "东南亚 POGO (棕油−柴油 $/t)", unit: "$/t", dec: 1 },
    { code: "dce_palm_p0", label: "DCE 棕榈油主力 P0 (¥/t)", unit: "¥/t", dec: 0 },
    { code: "eu_de_ghg_adv", label: "德国先进 GHG 碳票 (€/t)", unit: "€/t", dec: 1 },
    { code: "eu_nl_lre_g", label: "荷兰 LRE 碳票 (€c/kg)", unit: "€c/kg", dec: 1 },
    { code: "eu_margin_rme", label: "欧洲 RME 加工净毛利 ($/t)", unit: "$/t", dec: 1 },
    { code: "eu_rme_fob", label: "欧洲 RME ARA ($/t)", unit: "$/t", dec: 0 },
    { code: "eu_hvo4_fob", label: "欧洲 HVO IV ARA ($/t)", unit: "$/t", dec: 0 },
    { code: "cn_uco_dap_cny", label: "中国 UCO 含税到厂 (¥/t)", unit: "¥/t", dec: 0 },
  ];
  var DEFAULT_THESES = [
    { id: "t1", name: "🇺🇸 盯防美国生柴政策底（D4 RIN 失守警报）", code: "us_rin_d4", op: "lt", threshold: 150, note: "若 D4 RIN 跌破 150¢，说明 RVO/SRE 预期松动，美豆油政策溢价承压" },
    { id: "t2", name: "🌴 盯防棕榈油经济性反转（POGO 转负警报）", code: "sea_pogo", op: "lt", threshold: 0, note: "若 POGO 跌破 0 $/t，棕榈油恢复直接掺混经济性，空棕逻辑需止盈" },
    { id: "t3", name: "🇪🇺 盯防欧洲碳票抛压证伪（德先进 GHG 反抽）", code: "eu_de_ghg_adv", op: "gt", threshold: 380, note: "若德国先进 GHG 反弹站上 380€/t，说明 1,032 万t 解冻冲击被吸收" },
    { id: "t4", name: "🇺🇸 盯防美湾废油深贴水（UCO 挤出美豆油）", code: "us_uco_usgc", op: "lt", threshold: 52, note: "若美湾 UCO 跌破 52¢/lb 且扩大对豆油贴水，炼厂将边际切回废油" },
  ];

  function loadTheses() {
    try {
      var raw = localStorage.getItem(THESIS_STORAGE_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length) return parsed;
      }
    } catch (e) {}
    return DEFAULT_THESES.map(function (x) { return Object.assign({}, x); });
  }

  function saveTheses(list) {
    try { localStorage.setItem(THESIS_STORAGE_KEY, JSON.stringify(list)); } catch (e) {}
  }

  function renderThesisTracker() {
    var box = $("#ckThesisTracker");
    if (!box) return;
    clearNode(box);

    var k = getOverviewKpis();
    var list = loadTheses();
    var indMap = {};
    THESIS_INDICATORS.forEach(function (it) { indMap[it.code] = it; });

    var triggeredCount = 0;
    var nearCount = 0;

    var evaluated = list.map(function (item) {
      var kpi = k[item.code] || {};
      var meta = indMap[item.code] || { label: kpi.name_zh || item.code, unit: kpi.unit || "", dec: 1 };
      var live = kpi.latest != null ? Number(kpi.latest) : null;
      var thr = Number(item.threshold);
      var status = "ok";
      var cushionTxt = "--";
      if (live != null && !isNaN(thr)) {
        var isTrig = item.op === "lt" ? (live < thr) : (live > thr);
        var margin = item.op === "lt" ? (live - thr) : (thr - live);
        var scale = Math.max(Math.abs(thr), Math.abs(live), 10);
        if (isTrig) {
          status = "triggered";
          triggeredCount += 1;
          cushionTxt = "已击穿 " + fmt(Math.abs(margin), meta.dec);
        } else if (margin / scale <= 0.12) {
          status = "near";
          nearCount += 1;
          cushionTxt = "距阈值仅 " + fmt(margin, meta.dec);
        } else {
          cushionTxt = "安全垫 +" + fmt(margin, meta.dec);
        }
      }
      return { item: item, meta: meta, live: live, thr: thr, status: status, cushionTxt: cushionTxt };
    });

    // Header
    var head = el("div", "v2-th-head");
    var tWrap = el("div", "v2-th-title-wrap");
    tWrap.appendChild(el("span", "v2-th-title", "🎯 个人交易假设与证伪触发器（Thesis & Invalidation Watchlist）"));
    var sumTxt = triggeredCount > 0
      ? ("🔴 " + triggeredCount + " 条已触发报警 · 共 " + list.length + " 条")
      : (nearCount > 0 ? ("🟠 " + nearCount + " 条临近警戒 · 共 " + list.length + " 条") : ("🟢 全部 " + list.length + " 条逻辑有效"));
    tWrap.appendChild(el("span", "v2-th-summary-pill" + (triggeredCount > 0 ? " has-alert" : ""), sumTxt));
    head.appendChild(tWrap);

    var acts = el("div", "v2-th-actions");
    var addBtn = el("button", "v2-th-btn primary", v2State.thesisFormOpen ? "收起表单" : "＋ 新增假设/证伪线");
    addBtn.type = "button";
    addBtn.addEventListener("click", function () {
      v2State.thesisFormOpen = !v2State.thesisFormOpen;
      renderThesisTracker();
    });
    var rstBtn = el("button", "v2-th-btn", "↻ 重置默认");
    rstBtn.type = "button";
    rstBtn.addEventListener("click", function () {
      saveTheses(DEFAULT_THESES);
      v2State.thesisFormOpen = false;
      renderThesisTracker();
    });
    acts.appendChild(addBtn);
    acts.appendChild(rstBtn);
    head.appendChild(acts);
    box.appendChild(head);

    var body = el("div", "v2-th-body");
    var grid = el("div", "v2-th-grid");

    evaluated.forEach(function (ev) {
      var stCls = ev.status === "triggered" ? " st-triggered" : (ev.status === "near" ? " st-near" : "");
      var badgeTxt = ev.status === "triggered" ? "🔴 已触发证伪" : (ev.status === "near" ? "🟠 临近阈值" : "🟢 逻辑有效");
      var card = el("div", "v2-th-item" + stCls);

      var top = el("div", "v2-th-item-top");
      top.appendChild(el("span", "v2-th-name", ev.item.name));
      top.appendChild(el("span", "v2-th-badge " + ev.status, badgeTxt));
      card.appendChild(top);

      var met = el("div", "v2-th-metrics");
      var leftM = el("span");
      leftM.appendChild(document.createTextNode(ev.meta.label + "：现价 "));
      var liveBtn = el("button", "v2-th-live-btn", (ev.live != null ? fmt(ev.live, ev.meta.dec) : "--") + " " + ev.meta.unit);
      liveBtn.type = "button";
      liveBtn.title = "点击查看历史曲线";
      liveBtn.addEventListener("click", function () {
        if (window.ZpApp && typeof window.ZpApp.openTrend === "function") window.ZpApp.openTrend(ev.item.code);
      });
      leftM.appendChild(liveBtn);
      met.appendChild(leftM);

      var condTxt = "触发线 " + (ev.item.op === "lt" ? "< " : "> ") + fmt(ev.thr, ev.meta.dec) + " · " + ev.cushionTxt;
      met.appendChild(el("span", "", condTxt));
      card.appendChild(met);

      var foot = el("div", "v2-th-foot");
      foot.appendChild(el("span", "", ev.item.note || "自定义监控条件"));
      var delBtn = el("button", "v2-th-del", "✕ 删除");
      delBtn.type = "button";
      delBtn.addEventListener("click", function () {
        var next = list.filter(function (x) { return x.id !== ev.item.id; });
        saveTheses(next.length ? next : DEFAULT_THESES);
        renderThesisTracker();
      });
      foot.appendChild(delBtn);
      card.appendChild(foot);
      grid.appendChild(card);
    });
    body.appendChild(grid);

    // Inline add form
    var form = el("div", "v2-th-form" + (v2State.thesisFormOpen ? " open" : ""));
    var inpName = document.createElement("input");
    inpName.className = "v2-th-input";
    inpName.style.flex = "1 1 200px";
    inpName.placeholder = "假设名称（如：多豆油空棕油 / 盯防BOHO）";

    var selCode = document.createElement("select");
    selCode.className = "v2-th-input";
    THESIS_INDICATORS.forEach(function (ind) {
      var opt = document.createElement("option");
      opt.value = ind.code;
      opt.textContent = ind.label;
      selCode.appendChild(opt);
    });

    var selOp = document.createElement("select");
    selOp.className = "v2-th-input";
    [["lt", "跌破 (<)"], ["gt", "突破 (>)"]].forEach(function (p) {
      var opt = document.createElement("option");
      opt.value = p[0];
      opt.textContent = p[1];
      selOp.appendChild(opt);
    });

    var inpThr = document.createElement("input");
    inpThr.type = "number";
    inpThr.step = "any";
    inpThr.className = "v2-th-input";
    inpThr.style.width = "105px";
    inpThr.placeholder = "阈值数字";

    var inpNote = document.createElement("input");
    inpNote.className = "v2-th-input";
    inpNote.style.flex = "1 1 220px";
    inpNote.placeholder = "证伪后的应对动作/备注（选填）";

    var saveBtn = el("button", "v2-th-btn primary", "保存监控");
    saveBtn.type = "button";
    saveBtn.addEventListener("click", function () {
      var nm = (inpName.value || "").trim();
      var th = Number(inpThr.value);
      if (!nm || inpThr.value === "" || isNaN(th)) return;
      var curList = loadTheses();
      curList.push({
        id: "t_" + Date.now(),
        name: nm,
        code: selCode.value,
        op: selOp.value,
        threshold: th,
        note: (inpNote.value || "").trim(),
      });
      saveTheses(curList);
      v2State.thesisFormOpen = false;
      renderThesisTracker();
    });

    appendChildren(form, [inpName, selCode, selOp, inpThr, inpNote, saveBtn]);
    body.appendChild(form);
    box.appendChild(body);
  }

  /* ==================== ALPHA WEAPON #1A: EU 2027 FORWARD MARGIN CURVE ==================== */
  function renderEuForwardMarginCard() {
    var chart = getAlphaChart("chartV2EuFwdMargin");
    var strip = $("#v2EuFwdChips");
    var sub = $("#v2EuFwdSub");
    if (!chart) return;

    var sw = window.ZpApp && typeof window.ZpApp.getSwaps === "function" ? window.ZpApp.getSwaps() : null;
    var k = getOverviewKpis();
    if (!sw || !sw.latest || !sw.latest.RME || !sw.latest.RME.length) return;

    var tenors = sw.latest.RME.map(function (x) { return x.tenor; });
    var mapTenor = function (arr) {
      var m = {};
      (arr || []).forEach(function (x) { m[x.tenor] = x.mid; });
      return m;
    };
    var rmeL = mapTenor(sw.latest.RME);
    var ucomeL = mapTenor(sw.latest.UCOME);
    var fame0L = mapTenor(sw.latest.FAME0);
    var hvoL = mapTenor(sw.latest.HVO_II);
    var safL = mapTenor(sw.latest.SAF);
    var ucoSwL = mapTenor(sw.latest.UCO);
    var rmeP = mapTenor(sw.prev && sw.prev.RME);
    var ucomeP = mapTenor(sw.prev && sw.prev.UCOME);
    var hvoP = mapTenor(sw.prev && sw.prev.HVO_II);

    var rsoSpot = (k.eu_rso_usd && k.eu_rso_usd.latest != null) ? Number(k.eu_rso_usd.latest) : 1275;
    var ucoSpot = (k.eu_uco_fob && k.eu_uco_fob.latest != null) ? Number(k.eu_uco_fob.latest) : 1245;
    var ucoHydroSpot = (k.eu_uco_hydro_fob && k.eu_uco_hydro_fob.latest != null) ? Number(k.eu_uco_hydro_fob.latest) : ucoSpot;
    var rmeSpot = (k.eu_rme_fob && k.eu_rme_fob.latest != null) ? Number(k.eu_rme_fob.latest) : null;
    var ucomeSpot = (k.eu_ucome_fob && k.eu_ucome_fob.latest != null) ? Number(k.eu_ucome_fob.latest) : null;
    var hvoSpot = (k.eu_hvo2_fob && k.eu_hvo2_fob.latest != null) ? Number(k.eu_hvo2_fob.latest) : null;
    var safSpot = (k.eu_saf_ara && k.eu_saf_ara.latest != null) ? Number(k.eu_saf_ara.latest) : null;

    var calcRmeM = function (px) { return px != null ? Number((px - 1.02 * rsoSpot - 110).toFixed(1)) : null; };
    var calcUcomeM = function (px, t) {
      var feed = ucoSwL[t] != null ? ucoSwL[t] : ucoSpot;
      return px != null ? Number((px - 1.05 * feed - 120).toFixed(1)) : null;
    };
    var calcHvoM = function (px, t) {
      var feed = ucoSwL[t] != null ? ucoSwL[t] : ucoHydroSpot;
      return px != null ? Number((px - 1.18 * feed - 180).toFixed(1)) : null;
    };
    var calcSafM = function (px, t) {
      var feed = ucoSwL[t] != null ? ucoSwL[t] : ucoHydroSpot;
      return px != null ? Number((px - 1.25 * feed - 260).toFixed(1)) : null;
    };

    var rmeMarginL = tenors.map(function (t) { return calcRmeM(rmeL[t]); });
    var ucomeMarginL = tenors.map(function (t) { return calcUcomeM(ucomeL[t], t); });
    var hvoMarginL = tenors.map(function (t) { return calcHvoM(hvoL[t], t); });
    var safMarginL = tenors.map(function (t) { return calcSafM(safL[t], t); });
    var rmeMarginP = tenors.map(function (t) { return calcRmeM(rmeP[t]); });

    if (v2State.euFwdMode === "margin") {
      if (sub) {
        sub.textContent = "最新远期掉期 (" + sw.latest_date + " 实线) vs 1月前 (" + (sw.prev_date || "--") + " 虚线) · 按现货同口径公式测算 2027 远期锁定净毛利 ($/t)";
      }
      chart.setOption({
        animation: false,
        tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { type: "scroll", top: 2, left: 6, right: 6, textStyle: { fontSize: 11 } },
        grid: { left: 56, right: 28, top: 56, bottom: 28 },
        xAxis: { type: "category", data: tenors, axisLabel: { color: "#334155", fontSize: 11 } },
        yAxis: { type: "value", name: "远期净毛利 ($/t)", nameGap: 11, nameTextStyle: { color: "#475569", fontSize: 11, align: "left" }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [
          { name: "RME 远期毛利 (" + sw.latest_date + ")", type: "line", symbolSize: 7, lineStyle: { width: 2.8, color: "#dc2626" }, itemStyle: { color: "#dc2626" }, data: rmeMarginL, markLine: { silent: true, symbol: "none", data: [{ yAxis: 0, lineStyle: { color: "#64748b", type: "dashed" }, label: { show: false } }] } },
          { name: "RME 1月前 (" + (sw.prev_date || "") + ")", type: "line", symbol: "none", lineStyle: { width: 1.6, type: "dashed", color: "#f87171" }, itemStyle: { color: "#f87171" }, data: rmeMarginP },
          { name: "UCOME 远期毛利", type: "line", symbolSize: 6, lineStyle: { width: 2.3, color: "#2563eb" }, itemStyle: { color: "#2563eb" }, data: ucomeMarginL },
          { name: "HVO II 远期加氢毛利", type: "line", symbolSize: 6, lineStyle: { width: 2.3, color: "#0d9488" }, itemStyle: { color: "#0d9488" }, data: hvoMarginL },
          { name: "SAF 远期加氢毛利", type: "line", symbolSize: 6, lineStyle: { width: 2.1, color: "#7c3aed" }, itemStyle: { color: "#7c3aed" }, data: safMarginL },
        ],
      }, true);
    } else {
      var xCurve = ["现货"].concat(tenors);
      if (sub) {
        sub.textContent = "现货 ARA vs 2027 全期限掉期 ($/t · " + sw.latest_date + ") · 直观暴露 RME 近高远低深度贴水 vs SAF 远期升水";
      }
      chart.setOption({
        animation: false,
        tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { type: "scroll", top: 2, left: 6, right: 6, textStyle: { fontSize: 11 } },
        grid: { left: 58, right: 28, top: 56, bottom: 28 },
        xAxis: { type: "category", data: xCurve, axisLabel: { color: "#334155", fontSize: 11 } },
        yAxis: { type: "value", name: "美元/吨 ($/t)", scale: true, nameGap: 11, nameTextStyle: { color: "#475569", fontSize: 11, align: "left" }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [
          { name: "RME 期限结构", type: "line", symbolSize: 7, lineStyle: { width: 2.6, color: "#dc2626" }, itemStyle: { color: "#dc2626" }, data: [rmeSpot].concat(tenors.map(function (t) { return rmeL[t]; })) },
          { name: "UCOME 期限结构", type: "line", symbolSize: 6, lineStyle: { width: 2.2, color: "#2563eb" }, itemStyle: { color: "#2563eb" }, data: [ucomeSpot].concat(tenors.map(function (t) { return ucomeL[t]; })) },
          { name: "FAME0 期限结构", type: "line", symbolSize: 5, lineStyle: { width: 1.8, type: "dashed", color: "#64748b" }, itemStyle: { color: "#64748b" }, data: [k.eu_fame0_fob ? k.eu_fame0_fob.latest : null].concat(tenors.map(function (t) { return fame0L[t]; })) },
          { name: "HVO II 期限结构", type: "line", symbolSize: 6, lineStyle: { width: 2.3, color: "#0d9488" }, itemStyle: { color: "#0d9488" }, data: [hvoSpot].concat(tenors.map(function (t) { return hvoL[t]; })) },
          { name: "SAF 期限结构", type: "line", symbolSize: 6, lineStyle: { width: 2.3, color: "#7c3aed" }, itemStyle: { color: "#7c3aed" }, data: [safSpot].concat(tenors.map(function (t) { return safL[t]; })) },
        ],
      }, true);
    }

    if (strip) {
      clearNode(strip);
      var rmeBack = (rmeSpot != null && rmeL["3Q27"] != null) ? (rmeL["3Q27"] - rmeSpot) : null;
      var rmeQ2 = calcRmeM(rmeL["2Q27"]);
      var ucomeQ2 = calcUcomeM(ucomeL["2Q27"], "2Q27");
      var hvoQ2 = calcHvoM(hvoL["2Q27"], "2Q27");
      var rmeMomQ2 = (rmeL["2Q27"] != null && rmeP["2Q27"] != null) ? (rmeL["2Q27"] - rmeP["2Q27"]) : null;
      if (rmeBack != null) strip.appendChild(makeChipEl("RME 现货→3Q27 贴水：" + fmtSigned(rmeBack, 0) + " $/t（远期已深度计价解冻压力）", rmeBack < -50 ? "hot" : "warn"));
      strip.appendChild(makeChipEl("2Q27 远期毛利：RME " + fmtSigned(rmeQ2, 1) + " · UCOME " + fmtSigned(ucomeQ2, 1) + " · HVO II " + fmtSigned(hvoQ2, 1) + " $/t", rmeQ2 != null && rmeQ2 < 0 ? "hot" : "ok"));
      if (rmeMomQ2 != null) strip.appendChild(makeChipEl("RME 2Q27 掉期月变动：" + fmtSigned(rmeMomQ2, 0) + " $/t（vs " + (sw.prev_date || "上月") + "）", rmeMomQ2 < 0 ? "hot" : "ok"));
    }
  }

  /* ==================== ALPHA WEAPON #1B: US 2027 FORWARD RD CURVE ==================== */
  async function renderUsForwardRdCard() {
    var chart = getAlphaChart("chartV2UsFwdRd");
    var strip = $("#v2UsFwdChips");
    var sub = $("#v2UsFwdSub");
    if (!chart) return;

    var rp = await ensureRefinedCache();
    var fc = rp && rp.forward_curves;
    var k = getOverviewKpis();
    if (!fc || !fc.months || !fc.ulsd_latest) return;

    var months = fc.months;
    var ulsd = fc.ulsd_latest;
    var baseUlsd = ulsd.find(function (v) { return v != null; });
    if (baseUlsd == null) return;

    var sboM0 = (k.us_rd_margin_sbo && k.us_rd_margin_sbo.latest != null) ? Number(k.us_rd_margin_sbo.latest) : 190;
    var ucoM0 = (k.us_rd_margin_uco && k.us_rd_margin_uco.latest != null) ? Number(k.us_rd_margin_uco.latest) : 240;
    var talM0 = (k.us_rd_margin_tallow && k.us_rd_margin_tallow.latest != null) ? Number(k.us_rd_margin_tallow.latest) : 225;
    var sboPx = (k.us_cbot_sbo && k.us_cbot_sbo.latest != null) ? Number(k.us_cbot_sbo.latest) : 58.0;

    // 1:1 diesel pass-through in ¢/USG holding feedstock + D4 RIN + 45Z constant at spot
    var deltaCents = ulsd.map(function (u) { return u != null ? Number(((u - baseUlsd) * 100).toFixed(1)) : null; });
    var fwdSboRd = deltaCents.map(function (dc) { return dc != null ? Number((sboM0 + dc).toFixed(1)) : null; });
    var fwdUcoRd = deltaCents.map(function (dc) { return dc != null ? Number((ucoM0 + dc).toFixed(1)) : null; });
    var fwdTalRd = deltaCents.map(function (dc) { return dc != null ? Number((talM0 + dc).toFixed(1)) : null; });
    var fwdBoho = ulsd.map(function (u) { return u != null ? Number((7.65 * sboPx - u * 100).toFixed(1)) : null; });

    var asOf = (fc.dates_label && fc.dates_label.latest) || "--";
    if (v2State.usFwdMode === "rd") {
      if (sub) sub.textContent = "基于 NYMEX 2027 ULSD 远期曲线 (" + asOf + ") × 现行原料/D4 RIN/45Z · 刻画柴油贴水对远期 RD 利润的压缩斜率";
      chart.setOption({
        animation: false,
        tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { type: "scroll", top: 2, left: 6, right: 6, textStyle: { fontSize: 11 } },
        grid: { left: 54, right: 32, top: 54, bottom: 28 },
        xAxis: { type: "category", data: months.map(function (m) { return m.slice(2); }), axisLabel: { color: "#334155", fontSize: 10.5 } },
        yAxis: { type: "value", name: "隐含 RD 利润 (¢/USG)", scale: true, nameGap: 11, nameTextStyle: { color: "#475569", fontSize: 11, align: "left" }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
        series: [
          { name: "美湾 UCO RD 远期", type: "line", symbolSize: 6, lineStyle: { width: 2.3, color: "#0d9488" }, itemStyle: { color: "#0d9488" }, data: fwdUcoRd },
          { name: "美湾牛油 RD 远期", type: "line", symbolSize: 6, lineStyle: { width: 2.1, color: "#d97706" }, itemStyle: { color: "#d97706" }, data: fwdTalRd },
          { name: "美湾豆油 RD 远期", type: "line", symbolSize: 7, lineStyle: { width: 2.8, color: "#dc2626" }, itemStyle: { color: "#dc2626" }, data: fwdSboRd },
        ],
      }, true);
    } else {
      if (sub) sub.textContent = "NYMEX 2027 ULSD 贴水 (" + asOf + ") 直接抬高远期 BOHO 价差 · 若 D4 RIN 不同步走高将倒逼美豆油回落";
      chart.setOption({
        animation: false,
        tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
        legend: { type: "scroll", top: 2, left: 6, right: 6, textStyle: { fontSize: 11 } },
        grid: { left: 54, right: 56, top: 54, bottom: 28 },
        xAxis: { type: "category", data: months.map(function (m) { return m.slice(2); }), axisLabel: { color: "#334155", fontSize: 10.5 } },
        yAxis: [
          { type: "value", name: "隐含 BOHO (¢/USG)", scale: true, nameGap: 11, nameTextStyle: { color: "#dc2626", fontSize: 11, align: "left" }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
          { type: "value", name: "ULSD ($/gal)", scale: true, nameGap: 11, nameTextStyle: { color: "#2563eb", fontSize: 11, align: "right" }, splitLine: { show: false } },
        ],
        series: [
          { name: "2027 远期隐含 BOHO (左)", type: "line", yAxisIndex: 0, symbolSize: 6, lineStyle: { width: 2.6, color: "#dc2626" }, itemStyle: { color: "#dc2626" }, data: fwdBoho },
          { name: "NYMEX ULSD 远期价 (右)", type: "line", yAxisIndex: 1, symbolSize: 6, lineStyle: { width: 2.3, type: "dashed", color: "#2563eb" }, itemStyle: { color: "#2563eb" }, data: ulsd },
        ],
      }, true);
    }

    if (strip) {
      clearNode(strip);
      var lastDc = deltaCents[deltaCents.length - 1];
      var lastU = ulsd[ulsd.length - 1];
      strip.appendChild(makeChipEl("ULSD 2027-01→12 贴水：" + fmtSigned(lastDc, 1) + " ¢/gal（$" + fmt(baseUlsd, 2) + " → $" + fmt(lastU, 2) + "）", lastDc < -15 ? "warn" : "ok"));
      strip.appendChild(makeChipEl("豆油 RD 1月→12月隐含：" + fmt(fwdSboRd[0], 1) + " → " + fmt(fwdSboRd[fwdSboRd.length - 1], 1) + " ¢/USG", "ok"));
      strip.appendChild(makeChipEl("BOHO 1月→12月隐含走阔：" + fmt(fwdBoho[0], 1) + " → " + fmt(fwdBoho[fwdBoho.length - 1], 1) + " ¢", "hot"));
    }
  }

  /* ==================== ALPHA WEAPON #1C: US EIA WEEKLY LEADING RADAR ==================== */
  async function renderUsWeeklyEiaCard() {
    var chart = getAlphaChart("chartV2UsWeeklyEia");
    var strip = $("#v2UsWeeklyChips");
    var sub = $("#v2UsWeeklySub");
    if (!chart) return;

    if (window.ZpSd && typeof window.ZpSd.ensureDataOnly === "function") {
      try { await window.ZpSd.ensureDataOnly(); } catch (e) {}
    }
    var sd = window.ZpSd && typeof window.ZpSd.getData === "function" ? window.ZpSd.getData() : null;
    var wl = sd && sd.us_monthly && sd.us_monthly.weekly_leading;
    var sMap = wl && wl.series;
    var cur = sMap && sMap[v2State.usWeeklyKey];
    if (!cur) return;

    if (sub) {
      sub.textContent = "官方 U.S. EIA WPSR 周报（截至 " + cur.latest_date + "，仅滞后 ~5 天 · 比月报提前 6–8 周）· 灰带=近5年同期区间";
    }

    var band = cur.band || [];
    var yrs = cur.years || {};
    var yrKeys = Object.keys(yrs).sort();
    var latestYr = yrKeys[yrKeys.length - 1] || "2026";
    var prevYr = yrKeys[yrKeys.length - 2] || "2025";

    var series = [];
    if (band.length) {
      series.push({
        name: "5年区间 (2021–2025)",
        type: "custom",
        silent: true,
        z: 1,
        itemStyle: { color: "rgba(148,163,184,0.22)" },
        renderItem: function (params, api) {
          if (params.dataIndex !== 0) return null;
          var up = [];
          var dn = [];
          for (var i = 0; i < band.length; i++) {
            up.push(api.coord([band[i][0], band[i][2]]));
            dn.push(api.coord([band[i][0], band[i][1]]));
          }
          dn.reverse();
          return {
            type: "polygon",
            shape: { points: up.concat(dn) },
            style: { fill: "rgba(148,163,184,0.22)", stroke: "rgba(148,163,184,0.35)", lineWidth: 0.7 },
          };
        },
        data: [0],
      });
      series.push({
        name: "5年均值",
        type: "line",
        z: 2,
        symbol: "none",
        lineStyle: { color: "#d97706", width: 1.6, type: "dashed" },
        itemStyle: { color: "#d97706" },
        data: band.map(function (b) { return [b[0], b[3]]; }),
      });
    }
    if (yrs[prevYr]) {
      series.push({
        name: prevYr + "年",
        type: "line",
        z: 3,
        symbol: "none",
        lineStyle: { color: "#2563eb", width: 1.6, opacity: 0.85 },
        itemStyle: { color: "#2563eb" },
        data: yrs[prevYr],
      });
    }
    if (yrs[latestYr]) {
      series.push({
        name: latestYr + "年 (当年)",
        type: "line",
        z: 5,
        symbol: "circle",
        symbolSize: 4,
        showSymbol: false,
        lineStyle: { color: "#dc2626", width: 2.6 },
        itemStyle: { color: "#dc2626" },
        data: yrs[latestYr],
      });
    }

    chart.setOption({
      animation: false,
      tooltip: { trigger: "axis", confine: true, backgroundColor: "rgba(15,23,42,0.95)", textStyle: { color: "#f8fafc", fontSize: 12 } },
      legend: { type: "scroll", top: 2, left: 6, right: 6, textStyle: { fontSize: 11 } },
      grid: { left: 54, right: 24, top: 54, bottom: 28 },
      xAxis: { type: "value", min: 1, max: 52, interval: 4, axisLabel: { color: "#475569", fontSize: 10.5, formatter: function (v) { return "W" + v; } }, splitLine: { show: false } },
      yAxis: { type: "value", name: cur.unit, scale: true, nameGap: 11, nameTextStyle: { color: "#475569", fontSize: 11, align: "left" }, splitLine: { lineStyle: { color: "#f1f5f9" } } },
      series: series,
    }, true);

    if (strip) {
      clearNode(strip);
      var hintMap = {
        eth_prod: "高开机=DCO玉米油副产充沛 & D6供给充足",
        eth_stk: "乙醇累库压制D6，支撑D4−D6溢价",
        dist_stk: "柴油低库存支撑ULSD裂解与RD利润底",
        dist_dem: "化石柴油消费决定BD/RD总掺混基池",
        gas_dem: "汽油需求决定E10/E15及D6刚性天花板",
      };
      strip.appendChild(makeChipEl("最新 (" + cur.latest_date + ")：" + fmt(cur.latest, cur.dec) + " " + cur.unit + "（周环比 " + fmtSigned(cur.wow, cur.dec) + "）", "ok"));
      strip.appendChild(makeChipEl("同比：" + fmtSigned(cur.yoy_pct, 1) + "% · 较5年均值：" + fmtSigned(cur.vs_5y_pct, 1) + "% · 4周均 " + fmt(cur.avg4, cur.dec), cur.vs_5y_pct != null && Math.abs(cur.vs_5y_pct) >= 5 ? "warn" : ""));
      strip.appendChild(makeChipEl("传导：" + (hintMap[cur.key] || ""), ""));
    }
  }

  /* ==================== 1. CATALYST COUNTDOWN BAR (Cockpit Top) ==================== */
  function calcNextMonthlyDay(targetDay, today) {
    var y = today.getFullYear();
    var m = today.getMonth();
    var d = today.getDate();
    var dt;
    if (targetDay === "end") {
      dt = new Date(y, m + 1, 0);
      if (dt < today) dt = new Date(y, m + 2, 0);
    } else {
      dt = new Date(y, m, targetDay);
      if (d > targetDay) dt = new Date(y, m + 1, targetDay);
    }
    return dt;
  }

  function daysBetween(a, b) {
    var t0 = new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime();
    var t1 = new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime();
    return Math.round((t1 - t0) / 86400000);
  }

  function formatDateShort(d) {
    return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  }

  function buildCatalystAndOilBars() {
    var cockpit = $("#module-cockpit");
    if (!cockpit || $("#ckCatalystBar")) return;

    var today = new Date();
    var jan1 = new Date(today.getFullYear() < 2027 ? 2027 : today.getFullYear(), 0, 1);
    var nextMpob = calcNextMonthlyDay(10, today);
    var nextEpa = calcNextMonthlyDay(15, today);
    var nextEia = calcNextMonthlyDay("end", today);
    var qMonth = Math.floor(today.getMonth() / 3) * 3 + 3;
    var nextMip = new Date(today.getFullYear(), qMonth, 1);
    var qDays = daysBetween(today, nextMip);
    var jan1Days = daysBetween(today, jan1);

    var items = [
      {
        region: "🇩🇪🇪🇺 欧洲碳票",
        days: jan1Days,
        dateLabel: "2027-01-01",
        name: "德国 1,032 万t 冻结 THG 解冻 & 荷兰取消双倍",
        meta: "折 ~300–350万t生柴 · 点进欧洲战场",
        target: { zone: "battlefields", bf: "eu" },
      },
      {
        region: "🇺🇸 美国政策",
        days: jan1Days,
        dateLabel: "2027-01-01",
        name: "美国 45Z 税抵新规 & 2027 EV=1.5 切换",
        meta: "非北美废油归零 · 隐含 +5.7亿加仑刚需",
        target: { zone: "battlefields", bf: "us" },
      },
      {
        region: "🇪🇺🇦🇷 欧盟贸易",
        days: qDays,
        dateLabel: formatDateShort(nextMip),
        name: "欧盟季度阿根廷 SME MIP 限价重算",
        meta: "120万t免税配额 · 随南美豆油季度重置",
        target: { zone: "battlefields", bf: "latam" },
      },
      {
        region: "🇲🇾 棕榈油月报",
        days: daysBetween(today, nextMpob),
        dateLabel: formatDateShort(nextMpob),
        name: "MPOB 马棕月报（产量/库存/出口）",
        meta: "每月10日前后 · 检验库存与 POGO 底部",
        target: { zone: "battlefields", bf: "asia" },
      },
      {
        region: "🇺🇸 RIN 序时",
        days: daysBetween(today, nextEpa),
        dateLabel: formatDateShort(nextEpa),
        name: "EPA EMTS 月度 D4/D6 RIN 生成与注销",
        meta: "每月15日前后 · 追踪 90.7亿 RVO 完成度",
        target: { zone: "battlefields", bf: "us", drawer: "v2-dr-us-sd" },
      },
      {
        region: "🇺🇸 原料投料",
        days: daysBetween(today, nextEia),
        dateLabel: formatDateShort(nextEia),
        name: "EIA Biofuels 月度豆油/UCO/牛油投料",
        meta: "每月底 · 检验美豆油生柴实际消费量",
        target: { zone: "battlefields", bf: "us", drawer: "v2-dr-us-sd" },
      },
    ];

    var bar = el("section", "v2-catalyst-bar");
    bar.id = "ckCatalystBar";
    var head = el("div", "v2-cat-head");
    head.appendChild(el("span", "v2-cat-title", "⏰ 全球生柴「政策与数据催化倒计时」"));
    head.appendChild(el("span", "v2-cat-sub", "生柴 70% 大行情由政策硬开关与月度官方实绩触发 · 点击卡片直达对应核心战场"));
    bar.appendChild(head);

    var grid = el("div", "v2-cat-grid");
    items.forEach(function (it) {
      var d = it.days;
      var urg = d <= 5 ? " urg-hot" : (d <= 15 ? " urg-soon" : "");
      var cdTxt = d < 0 ? "已生效" : (d === 0 ? "今日窗口" : (d === 1 ? "明日生效" : ("D-" + d + "天")));
      var pill = el("button", "v2-cat-pill" + urg);
      pill.type = "button";
      pill.title = it.dateLabel + " · " + it.name;
      var top = el("div", "v2-cat-pill-top");
      top.appendChild(el("span", "v2-cat-region", it.region));
      top.appendChild(el("span", "v2-cat-cd", cdTxt));
      pill.appendChild(top);
      pill.appendChild(el("div", "v2-cat-name", it.name));
      pill.appendChild(el("div", "v2-cat-meta", it.dateLabel + " · " + it.meta));
      pill.addEventListener("click", function () { navigateV2(it.target); });
      grid.appendChild(pill);
    });
    bar.appendChild(grid);

    // 3-Oil Transmission Signal Bar + Thesis & Invalidation Tracker right below catalyst bar
    var oilBar = el("section", "v2-oil-sig-bar");
    oilBar.id = "ckVegOilSignalBar";

    var thesisCard = el("section", "v2-th-card");
    thesisCard.id = "ckThesisTracker";

    cockpit.insertBefore(thesisCard, cockpit.firstChild);
    cockpit.insertBefore(oilBar, cockpit.firstChild);
    cockpit.insertBefore(bar, cockpit.firstChild);

    // Add prominent Map & Policy quick-link buttons in cockpit
    var qLinks = $("#ckQuickLinks");
    if (qLinks && !$("#ckBtnMapQuick")) {
      var mapBtn = el("button", "ck-jump-btn", "🗺️ 全球海运贸易地图");
      mapBtn.id = "ckBtnMapQuick";
      mapBtn.type = "button";
      mapBtn.addEventListener("click", function () { navigateV2({ zone: "global", sub: "map" }); });

      var polBtn = el("button", "ck-jump-btn", "🏛️ 政策与壁垒矩阵");
      polBtn.id = "ckBtnPolicyQuick";
      polBtn.type = "button";
      polBtn.addEventListener("click", function () { navigateV2({ zone: "global", sub: "policy" }); });

      qLinks.insertBefore(polBtn, qLinks.firstChild);
      qLinks.insertBefore(mapBtn, qLinks.firstChild);
    }
  }

  /* ==================== 1B. BIODIESEL -> 3 VEG-OIL SIGNAL BAR ==================== */
  function renderVegOilSignalBar() {
    var box = $("#ckVegOilSignalBar");
    if (!box) return;
    clearNode(box);

    var k = getOverviewKpis();
    var rdAvg = k.us_rd_margin_avg || {};
    var d4 = k.us_rin_d4 || {};
    var sboBr = k.us_spread_rd_sbo_br_tallow || {};
    var pogo = k.sea_pogo || {};
    var hvo4 = k.eu_hvo4_fob || {};
    var hvo2 = k.eu_hvo2_fob || {};
    var rmeM = k.eu_margin_rme || {};
    var ghgAdv = k.eu_de_ghg_adv || {};

    var hvo42 = (hvo4.latest != null && hvo2.latest != null) ? (Number(hvo4.latest) - Number(hvo2.latest)) : null;

    // Objective telemetry classification (strictly rule-based on live spreads/margins)
    var sboSig = { cls: "sig-neutral", lampCls: "neutral", lampTxt: "中性博弈" };
    if (rdAvg.latest != null && Number(rdAvg.latest) >= 120 && (sboBr.latest == null || Number(sboBr.latest) >= -50)) {
      sboSig = { cls: "sig-bull", lampCls: "bull", lampTxt: "偏多支撑" };
    } else if (rdAvg.latest != null && Number(rdAvg.latest) < 50) {
      sboSig = { cls: "sig-bear", lampCls: "bear", lampTxt: "利润承压" };
    }

    var palmSig = { cls: "sig-neutral", lampCls: "neutral", lampTxt: "中性观望" };
    if (pogo.latest != null && Number(pogo.latest) <= 0) {
      palmSig = { cls: "sig-bull", lampCls: "bull", lampTxt: "经济性偏多" };
    } else if (pogo.latest != null && Number(pogo.latest) > 120) {
      palmSig = { cls: "sig-bear", lampCls: "bear", lampTxt: "高POGO承压" };
    }

    var rsoSig = { cls: "sig-neutral", lampCls: "neutral", lampTxt: "中性震荡" };
    if (rmeM.latest != null && Number(rmeM.latest) < 0) {
      rsoSig = { cls: "sig-bear", lampCls: "bear", lampTxt: "碳票解冻承压" };
    } else if (rmeM.latest != null && Number(rmeM.latest) >= 80 && (ghgAdv.chg == null || Number(ghgAdv.chg) >= 0)) {
      rsoSig = { cls: "sig-bull", lampCls: "bull", lampTxt: "毛利偏多" };
    }

    var head = el("div", "v2-oil-sig-head");
    head.appendChild(el("span", "v2-oil-sig-title", "🚦 生柴侧 → 三大植物油（豆油 / 棕榈油 / 菜油）边际传导信号灯"));
    var rightH = el("div");
    rightH.style.display = "flex";
    rightH.style.alignItems = "center";
    rightH.style.gap = "8px";
    rightH.appendChild(el("span", "v2-oil-sig-sub", "实时按利润、价差与碳票硬锚自动定调 · 点击直达对应核心战场"));
    var sbJump = el("button", "v2-th-btn primary", "🧮 需求吨数沙盘 →");
    sbJump.type = "button";
    sbJump.addEventListener("click", function () { navigateV2({ zone: "global", sub: "margins" }); });
    rightH.appendChild(sbJump);
    head.appendChild(rightH);
    box.appendChild(head);

    var cards = [
      {
        name: "🟡 豆油链（CBOT SBO / DCE Y）",
        sig: sboSig,
        metrics: "美湾 RD 利润 " + fmt(rdAvg.latest, 1) + "¢ · D4 RIN " + fmt(d4.latest, 1) + "¢ · 美豆油−巴牛油 " + fmtSigned(sboBr.latest, 1) + "¢",
        logic: "主锚：美国 45Z 北美围墙（豆油 +$0.53–$0.64/USG vs 外国废油 $0）+ 2027 EV=1.5 刚需增量与巴西 B15 托底。",
        target: { zone: "battlefields", bf: "us" },
      },
      {
        name: "🟠 棕榈油链（DCE P0 / BMD M3）",
        sig: palmSig,
        metrics: "POGO " + fmtSigned(pogo.latest, 1) + " $/t · 欧 HVO IV−II " + (hvo42 != null ? fmtSigned(hvo42, 0) + " $/t" : "--") + " · 印尼 B50 配额 16.7 mn kl",
        logic: "主锚：POGO 决定印尼 BPDPKS 补贴压力；欧洲 HVO IV−II（POME 基）溢价实证领先 DCE P0 约 +2 个交易日。",
        target: { zone: "battlefields", bf: "asia" },
      },
      {
        name: "🟢 菜油链（CZCE OI / 荷兰 RSO）",
        sig: rsoSig,
        metrics: "欧 RME 净毛利 " + fmtSigned(rmeM.latest, 1) + " $/t · 德先进 GHG " + fmt(ghgAdv.latest, 0) + " €/t · 冻结碳票 10.32 Mt",
        logic: "主锚：德国 1,032 万t 冻结 THG 于 2027-01-01 解冻（折 ~300–350万t 生柴）压制欧洲溢价，但冬季 CFPP 仍锁死菜油刚需。",
        target: { zone: "battlefields", bf: "eu" },
      },
    ];

    var grid = el("div", "v2-oil-sig-grid");
    cards.forEach(function (c) {
      var btn = el("button", "v2-oil-sig-card " + c.sig.cls);
      btn.type = "button";
      var top = el("div", "v2-oil-sig-top");
      top.appendChild(el("span", "v2-oil-sig-name", c.name));
      top.appendChild(el("span", "v2-oil-lamp " + c.sig.lampCls, c.sig.lampTxt));
      btn.appendChild(top);
      btn.appendChild(el("div", "v2-oil-sig-metrics", c.metrics));
      btn.appendChild(el("div", "v2-oil-sig-logic", c.logic));
      btn.addEventListener("click", function () { navigateV2(c.target); });
      grid.appendChild(btn);
    });
    box.appendChild(grid);
  }

  /* ==================== 2. POLICY HARD-ANCHOR CARDS (Pure DOM) ==================== */
  function makeAnchorKpi(lbl, valText, unitText, subText, valCls, clickCode) {
    var d = el("div", "v2-akpi");
    if (clickCode) {
      d.setAttribute("data-ck-code", clickCode);
      d.title = "点击查看历史曲线";
      d.addEventListener("click", function () {
        if (window.ZpApp && typeof window.ZpApp.openTrend === "function") {
          window.ZpApp.openTrend(clickCode);
        }
      });
    }
    d.appendChild(el("div", "v2-akpi-lbl", lbl));
    var v = el("div", "v2-akpi-val" + (valCls ? (" " + valCls) : ""), valText);
    if (unitText) v.appendChild(el("small", "", unitText));
    d.appendChild(v);
    d.appendChild(el("div", "v2-akpi-sub", subText));
    return d;
  }

  function makeAnchorTable(headers, rows) {
    var wrap = el("div", "v2-anchor-table-wrap");
    var tbl = el("table", "v2-anchor-table");
    var thead = el("thead");
    var hr = el("tr");
    headers.forEach(function (h) {
      hr.appendChild(el("th", h.cls || "", h.text));
    });
    thead.appendChild(hr);
    tbl.appendChild(thead);
    var tbody = el("tbody");
    rows.forEach(function (r) {
      var tr = el("tr");
      r.forEach(function (cell, idx) {
        var td = el("td", cell.cls || "");
        if (idx === 0 || cell.bold) {
          td.appendChild(el("b", "", cell.text));
        } else {
          td.textContent = cell.text;
        }
        tr.appendChild(td);
      });
      tbody.appendChild(tr);
    });
    tbl.appendChild(tbody);
    wrap.appendChild(tbl);
    return wrap;
  }

  function renderPolicyAnchors() {
    var k = getOverviewKpis();

    // --- 1. US 45Z + D4-D6 + 2027 EV=1.5 Anchor ---
    var usBox = $("#us45zPolicyAnchor");
    if (usBox) {
      clearNode(usBox);
      var d4 = k.us_rin_d4 || {};
      var d6 = k.us_rin_d6 || {};
      var sbo = k.us_cbot_sbo || {};
      var uco = k.us_uco_usgc || {};
      var bft = k.us_bft_usgc || {};
      var spread46 = d4.latest != null && d6.latest != null ? Number(d4.latest) - Number(d6.latest) : null;
      var ucoDiff = uco.latest != null && sbo.latest != null ? Number(uco.latest) - Number(sbo.latest) : null;

      var h1 = el("div", "v2-anchor-head");
      h1.appendChild(el("span", "v2-anchor-title", "🏛️ 美国政策硬锚：45Z 分原料 CI 税抵围墙 × D4−D6 脱钩 × 2027 EV=1.5 物理增量"));
      h1.appendChild(el("span", "v2-anchor-tag", "北美本土独享 45Z · 非北美废油归零"));
      usBox.appendChild(h1);

      var k1 = el("div", "v2-anchor-kpis");
      appendChildren(k1, [
        makeAnchorKpi("D4 − D6 RIN 脱钩价差 📈", spread46 != null ? fmtSigned(spread46, 1) : "--", "¢/RIN", "D4 " + fmt(d4.latest, 1) + "¢ vs D6 " + fmt(d6.latest, 1) + "¢ · 反映生柴独立溢价", spread46 != null && spread46 >= 20 ? "pos" : "", "us_rin_d4"),
        makeAnchorKpi("2026 BBD RVO 刚性义务", "90.7 亿", "RIN", "88.6 亿基础 + 2.1 亿 SRE 70%回补（1–11月净完成 77.0%）", "", "us_rvo"),
        makeAnchorKpi("2027 EV 压至 1.5 隐含增量", "+5.7 亿", "加仑", "RD 等价系数 1.7→1.5（+10% 物理刚需跳升）", "pos", null),
        makeAnchorKpi("美湾 UCO / 牛油 BFT 📈", fmt(uco.latest, 1) + " / " + fmt(bft.latest, 1), "¢/lb", "CBOT 豆油 " + fmt(sbo.latest, 2) + "¢ · UCO−SBO " + (ucoDiff != null ? fmtSigned(ucoDiff, 1) + "¢" : "--"), "", "us_uco_usgc"),
      ]);
      usBox.appendChild(k1);
    }

    // --- 2. EU 10.32 Mt Frozen THG + Tariff/MIP Firewall Anchor ---
    var euBox = $("#euCarbonFirewallAnchor");
    if (euBox) {
      clearNode(euBox);
      var ghgAdv = k.eu_de_ghg_adv || {};
      var ghgConv = k.eu_de_ghg_conv || {};
      var lre = k.eu_nl_lre_g || {};
      var rme = k.eu_rme_fob || {};
      var fame0 = k.eu_fame0_fob || {};
      var arSme = k.ar_sme_fob || {};
      var rmeArSp = rme.latest != null && arSme.latest != null ? Number(rme.latest) - Number(arSme.latest) : null;
      var f0ArSp = fame0.latest != null && arSme.latest != null ? Number(fame0.latest) - Number(arSme.latest) : null;

      var h2 = el("div", "v2-anchor-head");
      h2.appendChild(el("span", "v2-anchor-title", "🛡️ 欧洲政策与贸易防火墙：德国 1,032 万吨冻结 THG 解冻 (2027-01-01) × 欧盟反倾销/阿根廷 MIP"));
      h2.appendChild(el("span", "v2-anchor-tag", "近期 RME 暴跌主因 · 碳票过剩 vs 跨洋套利受阻"));
      euBox.appendChild(h2);

      var k2 = el("div", "v2-anchor-kpis");
      appendChildren(k2, [
        makeAnchorKpi("德国冻结 THG 官方总量", "10.32 Mt", "CO₂e", "2024结转 ~6.70 + 2025新增 3.61 · 2027-01-01 解冻", "neg", null),
        makeAnchorKpi("折合实体生柴替代冲击", "≈ 300–350", "万吨", "占欧盟全年生柴需求 18%–21% · 压制 2027 现货溢价", "warn", null),
        makeAnchorKpi("德国先进 GHG / 荷兰 LRE 📈", fmt(ghgAdv.latest, 0) + " €", "/ " + fmt(lre.latest, 1) + " €c", "常规 GHG " + fmt(ghgConv.latest, 0) + " €/t · 碳票自高点急跌 -21%~-25%", "", "eu_de_ghg_adv"),
        makeAnchorKpi("欧 RME / FAME0 − 阿 SME 📈", "+" + fmt(rmeArSp, 0) + " / +" + fmt(f0ArSp, 0), "$/t", "冷滤点壁垒：SME (0°C) 仅对标 FAME0，不直接替代 -14°C RME", "", "eu_rme_fob"),
      ]);
      euBox.appendChild(k2);

      euBox.appendChild(makeAnchorTable(
        [
          { text: "出口来源国" },
          { text: "欧盟关税 / 配额防火墙" },
          { text: "非关税 / 冷滤点 (CFPP) 壁垒" },
          { text: "实证进口放量条件与历史上限" },
        ],
        [
          [{ text: "🇺🇸 美国 SME" }, { text: "€211–237/t CVD + €0–198/t AD + 6.5% MFN", cls: "neg" }, { text: "CFPP 0°C（仅夏季掺混）+ RED 可持续认证" }, { text: "关税墙锁死：即便 2021Q4 溢价 +$1,017/t，EU27 年进口仅 0.2–2.3 kt" }],
          [{ text: "🇦🇷 阿根廷 SME" }, { text: "120 万吨/年免税配额 + 季度 SBO 挂钩 MIP（超额 25–33.4% CVD）", cls: "warn" }, { text: "CFPP 0°C 冬季归零；81–86% 集中于暖季发运" }, { text: "有效窗口 = FAME0 − 阿SME 覆盖海运($70–95)+6.5%税+MIP底价，冬季无法冲垮 RME" }],
          [{ text: "🇮🇩 印尼 PME" }, { text: "8%–18% CVD + 2030 棕油淘汰路线 + EUDR", cls: "neg" }, { text: "CFPP +12°C 极差 + 2027 德剔除 POME 资格" }, { text: "传统 PME 基本退出欧洲道路燃料，仅副产废油与合规 HVO 渠道博弈" }],
          [{ text: "🇨🇳 中国 UCOME/HVO" }, { text: "10.0%–35.6% 正式反倾销税（SAF 豁免）", cls: "neg" }, { text: "欧盟 UDB 溯源核查 + 反欺诈审计" }, { text: "FAME/HVO 出口受关税压制，SAF 与 UCO 原料成为对欧核心突破口" }],
        ]
      ));
    }

    // --- 3. Asia (SEA & China) Palm + Waste Oil Anchor ---
    var asiaBox = $("#asiaPolicyAnchor");
    if (asiaBox) {
      clearNode(asiaBox);
      var dceP = k.dce_palm_p0 || {};
      var bmd = k.sea_bmd_palm_m3 || {};
      var pogo = k.sea_pogo || {};
      var cnUco = k.cn_uco_dap_cny || {};
      var cnSafM = k.cn_margin_saf || {};
      var hvo4 = k.eu_hvo4_fob || {};
      var hvo2 = k.eu_hvo2_fob || {};
      var hvo42 = (hvo4.latest != null && hvo2.latest != null) ? (Number(hvo4.latest) - Number(hvo2.latest)) : null;

      var h3 = el("div", "v2-anchor-head");
      h3.appendChild(el("span", "v2-anchor-title", "🌴 东南亚与中国核心锚：印尼 B40→B50 与 BPDPKS 资金池 × 欧 HVO IV 领先信号 × 中国 SAF/UCO 出口"));
      h3.appendChild(el("span", "v2-anchor-tag", "DCE / BMD 棕榈油 & 亚洲废油定价中心"));
      asiaBox.appendChild(h3);

      var k3 = el("div", "v2-anchor-kpis");
      appendChildren(k3, [
        makeAnchorKpi("DCE 棕榈油 P0 / BMD M3 📈", fmt(dceP.latest, 0) + " ¥", "/ BMD " + fmt(bmd.latest, 0), "日变动 " + fmtSigned(dceP.chg, 0) + " · 与 BMD 刚性同步 r=+0.937", "", "dce_palm_p0"),
        makeAnchorKpi("东南亚 POGO (棕油−柴油) 📈", fmtSigned(pogo.latest, 1), "$/t", "印尼 B50 配额 16.7 mn kl · 价差越高 BPDPKS 补贴压力越大", pogo.latest != null && pogo.latest < 0 ? "pos" : "warn", "sea_pogo"),
        makeAnchorKpi("欧 HVO IV−II (POME 领先锚) 📈", hvo42 != null ? fmtSigned(hvo42, 0) : "--", "$/t", "HVO IV $" + fmt(hvo4.latest, 0) + " vs HVO II $" + fmt(hvo2.latest, 0) + " · 领先 DCE +2日", "", "eu_hvo4_fob"),
        makeAnchorKpi("中国 UCO 到厂 / SAF 毛利 📈", fmt(cnUco.latest, 0) + " ¥", "/ $" + fmt(cnSafM.latest, 0), "中国 1–10 月 SAF 出口 832.6 kt（欧盟豁免反倾销）", "", "cn_uco_dap_cny"),
      ]);
      asiaBox.appendChild(k3);
    }

    // --- 4. South America (Brazil & Argentina) Anchor ---
    var latamBox = $("#latamPolicyAnchor");
    if (latamBox) {
      clearNode(latamBox);
      var brB100 = k.br_b100_paulinia || {};
      var arSme = k.ar_sme_fob || {};
      var brSbo = k.br_sbo_paranagua || {};
      var arDiff = k.ar_sbo_diff || {};
      var brDiff = k.br_sbo_paranagua_diff || {};

      var h4 = el("div", "v2-anchor-head");
      h4.appendChild(el("span", "v2-anchor-title", "🇧🇷 南美核心锚：巴西 B15→B16 强制掺混 × 糖醇比 × 阿根廷 120 万吨欧 MIP 配额 × 南美豆油基差"));
      h4.appendChild(el("span", "v2-anchor-tag", "南美豆油基差温度计 & 全球糖醇联动中枢"));
      latamBox.appendChild(h4);

      var k4 = el("div", "v2-anchor-kpis");
      appendChildren(k4, [
        makeAnchorKpi("巴西 B100 (Paulinia) 📈", "$" + fmt(brB100.latest, 0), "/m³", "日变动 " + fmtSigned(brB100.chg, 1) + " · 巴西 B15 推进至 B16 锁定本土豆油需求", "", "br_b100_paulinia"),
        makeAnchorKpi("阿根廷 SME FOB 📈", "$" + fmt(arSme.latest, 0), "/t", "欧盟 120 万t 免税配额 + 季度 MIP 底价（暖季集中发运）", "", "ar_sme_fob"),
        makeAnchorKpi("巴西/阿根廷豆油 CBOT 基差 📈", fmtSigned(brDiff.latest, 2) + " / " + fmtSigned(arDiff.latest, 2), "¢/lb", "与 CBOT 豆油呈完美镜像负相关 r = -0.97（45Z 围墙温度计）", "", "ar_sbo_diff"),
        makeAnchorKpi("巴拉那瓜毛豆油 FOB 📈", "$" + fmt(brSbo.latest, 0), "/t", "日变动 " + fmtSigned(brSbo.chg, 1) + " · 决定巴西压榨与生柴原料边际成本", "", "br_sbo_paranagua"),
      ]);
      latamBox.appendChild(k4);
    }
  }

  /* ==================== 2B. PER-REGION OFFICIAL RELEASE TIMELINES ==================== */
  async function renderRegionalTimelines() {
    if (window.ZpSd && typeof window.ZpSd.ensureDataOnly === "function") {
      try { await window.ZpSd.ensureDataOnly(); } catch (e) {}
    }
    if (!window.ZpSd || typeof window.ZpSd.getReleaseSchedule !== "function") return;
    var sched = window.ZpSd.getReleaseSchedule();
    var yr = sched.yr;
    var mo = sched.mo;
    var day = sched.day;
    var rowsMeta = sched.rowsMeta;
    var todayLbl = "今日 " + yr + "-" + String(mo).padStart(2, "0") + "-" + String(day).padStart(2, "0") + "（本月第 " + day + " 日）";

    var metaByBf = {
      us: { elId: "v2-tl-us", title: "📅 美国官方生柴数据 · 月度发布时间轴与到点提醒", sub: "EPA EMTS (RIN/产量) · US Census 海关 · EIA PSM / Form 819 原料与消费" },
      eu: { elId: "v2-tl-eu", title: "📅 欧洲官方生柴数据 · 月度/周度发布时间轴与到点提醒", sub: "欧盟 Taxud (每周二) · Eurostat 月度平衡 · 德 BAFA / 西 Cores · 英 RTFO / 季度 MIP" },
      asia: { elId: "v2-tl-asia", title: "📅 东南亚与中国官方生柴数据 · 月度发布时间轴与到点提醒", sub: "印尼 ESDM/GAPKI · 马来 MPOB · 新加坡 MPA · 中国海关 GACC · 泰国 EPPO · 韩国 MOTIE" },
      latam: { elId: "v2-tl-latam", title: "📅 南美官方生柴数据 · 月度发布时间轴与到点提醒", sub: "巴西 ANP 月报（产量/消费/豆油牛油投料） · 阿根廷能源部 / INDEC（内销/出口）" },
    };

    Object.keys(metaByBf).forEach(function (bfKey) {
      var m = metaByBf[bfKey];
      var box = document.getElementById(m.elId);
      if (!box) return;
      clearNode(box);

      var hd = el("div", "v2-reg-tl-head");
      var left = el("div");
      left.appendChild(el("span", "v2-reg-tl-title", m.title));
      var subEl = el("span", "v2-reg-tl-sub", m.sub);
      subEl.style.marginLeft = "8px";
      left.appendChild(subEl);
      hd.appendChild(left);
      hd.appendChild(el("span", "badge badge-us", todayLbl));
      box.appendChild(hd);

      var grid = el("div", "v2-reg-tl-grid");
      rowsMeta.filter(function (r) { return r.bf === bfKey; }).forEach(function (r) {
        var stCls = r.st.level === "now" ? " st-now" : (r.st.level === "soon" ? " st-soon" : "");
        var card = el("div", "v2-reg-tl-item" + stCls);
        var top = el("div", "v2-reg-tl-top");
        top.appendChild(el("span", "v2-reg-tl-agency", r.country));
        top.appendChild(el("span", "v2-reg-tl-win", r.win));
        card.appendChild(top);
        card.appendChild(el("div", "v2-reg-tl-metrics", r.metrics));

        var foot = el("div", "v2-reg-tl-foot");
        var fLeft = el("span");
        fLeft.appendChild(document.createTextNode("最新入库："));
        fLeft.appendChild(el("span", "v2-reg-tl-latest", r.latest));
        fLeft.appendChild(document.createTextNode("（" + r.lag + "）"));
        foot.appendChild(fLeft);
        var bdg = el("span", "badge " + r.st.cls, r.st.txt);
        bdg.style.fontSize = "10px";
        bdg.style.padding = "1px 6px";
        foot.appendChild(bdg);
        card.appendChild(foot);
        grid.appendChild(card);
      });
      box.appendChild(grid);
    });
  }

  /* ==================== 3. DRAWER & SUB-NAV FACTORIES ==================== */
  function createDrawer(id, title, desc, badgeText, onOpenLoad) {
    var det = el("details", "v2-drawer");
    det.id = id;
    var sum = el("summary");
    var left = el("span", "v2-drawer-left");
    left.appendChild(el("span", "v2-drawer-chev", "▶"));
    left.appendChild(el("span", "v2-drawer-title", title));
    left.appendChild(el("span", "v2-drawer-desc", desc));
    sum.appendChild(left);
    sum.appendChild(el("span", "v2-drawer-badge", badgeText));
    det.appendChild(sum);
    det.appendChild(el("div", "v2-drawer-body"));

    det.addEventListener("toggle", async function () {
      if (!det.open) return;
      if (typeof onOpenLoad === "function") {
        try { await onOpenLoad(); } catch (e) {}
      }
      scheduleResize(det);
    });
    return det;
  }

  function addDivider(container, text) {
    container.appendChild(el("div", "v2-subsec-divider", text));
  }

  function moveNode(node, target) {
    if (node && target) target.appendChild(node);
  }

  function makeBfTabBtn(attrName, attrVal, label, sub, isActive) {
    var btn = el("button", "v2-bf-btn" + (isActive ? " active" : ""), label);
    btn.type = "button";
    btn.setAttribute("data-" + attrName, attrVal);
    if (sub) {
      btn.appendChild(document.createTextNode(" "));
      btn.appendChild(el("small", "", sub));
    }
    return btn;
  }

  function makeHeroLabel(title, sub) {
    var d = el("div", "v2-hero-label");
    d.appendChild(el("span", "", title));
    d.appendChild(el("span", "sub", sub));
    return d;
  }

  /* ==================== 3.9 ZONE 4 TAB 6: FOCUS Q&A ARCHIVE ==================== */
  var QA_ISSUES = [
    {
      id: "issue-01",
      shortTitle: "第一期：近期 RME 暴跌归因于德国政策影响",
      issueNo: "第 01 期",
      date: "2026-12-29",
      eyebrow: "GLOBAL BIODIESEL PANORAMA RESEARCH · 焦点问答 第 01 期",
      fullTitle: "近期 RME 暴跌归因于德国政策影响：1,032 万吨 CO₂e 碳票解冻拆解与跨洋 SME 套利壁垒深度复盘",
      metaLeft: "报告日期：2026 年 12 月 29 日 ｜ 价格基准截止：2026-12-24（Argus 官方日频）",
      metaRight: "数据源：Argus Biofuels · Eurostat Comext (HS 3826) · 德国 38. BImSchV / BImSchG",
      tags: ["🇪🇺 欧洲生柴", "德国 10.32 Mt CO₂e 碳票解冻", "12月 RME 四重归因", "跨洋 SME 套利与冷滤壁垒"],
    },
  ];

  function makeQaRichItem(lead, body) {
    var li = el("li");
    li.appendChild(el("strong", "", lead));
    li.appendChild(document.createTextNode(body));
    return li;
  }

  function makeQaTable(headers, rows) {
    var wrap = el("div", "v2-qa-table-wrap");
    var tbl = el("table", "v2-qa-table");
    var thead = el("thead");
    var trH = el("tr");
    headers.forEach(function (h) {
      var th = el("th", h.cls || "", h.text);
      trH.appendChild(th);
    });
    thead.appendChild(trH);
    tbl.appendChild(thead);
    var tbody = el("tbody");
    rows.forEach(function (r) {
      var tr = el("tr");
      r.forEach(function (cell) {
        if (typeof cell === "string") {
          tr.appendChild(el("td", "", cell));
        } else {
          tr.appendChild(el("td", cell.cls || "", cell.text));
        }
      });
      tbody.appendChild(tr);
    });
    tbl.appendChild(tbody);
    wrap.appendChild(tbl);
    return wrap;
  }

  function makeQaChartCard(title, sub, domId) {
    var card = el("div", "v2-qa-chart-card");
    card.appendChild(el("div", "v2-qa-chart-title", title));
    card.appendChild(el("div", "v2-qa-chart-sub", sub));
    var box = el("div", "v2-qa-chart-box");
    box.id = domId;
    card.appendChild(box);
    return card;
  }

  function buildFocusQaIssue01(article) {
    var meta = QA_ISSUES[0];
    article.appendChild(el("div", "v2-qa-eyebrow", meta.eyebrow));
    article.appendChild(el("h2", "v2-qa-title", meta.fullTitle));

    var metaRow = el("div", "v2-qa-meta");
    metaRow.appendChild(el("span", "", meta.metaLeft));
    var tagsWrap = el("div", "v2-qa-tags");
    meta.tags.forEach(function (t) { tagsWrap.appendChild(el("span", "v2-qa-tag", t)); });
    metaRow.appendChild(tagsWrap);
    article.appendChild(metaRow);

    // 1. Executive Summary
    var exec = el("div", "v2-qa-exec");
    exec.id = "qa01-summary";
    exec.appendChild(el("div", "v2-qa-exec-title", "核心研究结论（30 秒交易台摘要）"));
    var ulExec = el("ul", "v2-qa-list");
    appendChildren(ulExec, [
      makeQaRichItem("1,032 万吨冻结碳票实数与单位纠偏：", "德国 38. BImSchV §4a 冻结的 2024–2025 超额碳票确实达 1,032 万吨 并于 2027-01-01 解冻，但单位是 CO₂e（二氧化碳当量）而非物理生柴——折合约 300–350 万吨物理生柴当量（相当于德国 1.3–1.5 年用量、全欧盟 18%–21%），而非“全欧盟 2027 停产”。"),
      makeQaRichItem("12 月 RME 暴跌 -$354/t（-19.2%）的“四重共振”：", "① 11-12 公布 10.32 Mt CO₂e 解冻实数直接砸塌德/荷碳票（-21% ~ -25%，抽走 ~$200–260/t 合规估值）；② ICE 柴油回落 -$247/t（-20%）；③ 荷兰菜油跌 -$251/t（-16.6%）；④ 莱茵河水位回升一次性挤掉此前 RME 逼空泡沫（同期 FAME 0 仅跌 -6.5%）。"),
      makeQaRichItem("跨洋套利壁垒：", "美洲发往欧洲的是 SME（冷滤点 0°C），对标的是 EU FAME 0（$1,333/t）而非抗冻 RME（$1,486/t）；扣完冷滤品质差、海运费（$70–95/t）与 6.5% MFN 关税后有效利润极薄。叠加美国 €211–€237/t 反补贴税（死锁对欧一代出口 <2 kt/年）、阿根廷 120 万吨 + MIP 限价及冬季 EN 590 冷滤硬墙，美洲 SME 无法在深冬冲击欧洲。"),
      makeQaRichItem("2027 节奏推演：", "2027 Q1 碳票解冻压制近端溢价；Q2–Q3 随着旧票被“取消双倍计数 + RED III 提标”快速消耗，叠加德国 HVO 现场审核与欧盟 SAF 反倾销初裁（7–8 月），欧洲物理硬缺口有望主导反转。"),
    ]);
    exec.appendChild(ulExec);
    article.appendChild(exec);

    // 4 KPI Highlights
    var kpiGrid = el("div", "v2-qa-kpis");
    [
      { lbl: "欧洲 RME 12 月峰值回撤", val: "-$354/t (-19.2%)", sub: "$1,840 (12-02) → $1,486/t (12-24) · 同期 FAME 0 仅跌 -$92/t (-6.5%)", tone: "tone-red" },
      { lbl: "德国 THG 碳票峰值回撤", val: "-21% ~ -25%", sub: "常规 €380→€300 · IX-B €300→€225 · 荷兰 LRE-B/G 同步跌 -23%/-21%", tone: "tone-red" },
      { lbl: "2027-01-01 德国解冻碳票", val: "10.32 Mt CO₂e", sub: "≈ 300–350 万吨物理生柴当量 · 占全欧盟年消费约 18%–21%", tone: "tone-amber" },
      { lbl: "美欧历史极值下美对欧 FAME", val: "仅 1.4 kt/年", sub: "2021 Q4 价差冲至 +$1,017/t 时 €211–€237/t 重税彻底锁死通道", tone: "tone-navy" },
    ].forEach(function (k) {
      var card = el("div", "v2-qa-kpi " + k.tone);
      card.appendChild(el("div", "v2-qa-kpi-lbl", k.lbl));
      card.appendChild(el("div", "v2-qa-kpi-val", k.val));
      card.appendChild(el("div", "v2-qa-kpi-sub", k.sub));
      kpiGrid.appendChild(card);
    });
    article.appendChild(kpiGrid);

    // ==================== SECTION 1: GERMAN POLICY & 4-FACTOR RME DROP ====================
    var secPolicy = el("section", "v2-qa-sec");
    secPolicy.id = "qa01-policy";
    secPolicy.appendChild(el("h3", "v2-qa-sec-title", "问答一：反直觉暴跌拆解——德国 1,032 万吨 CO₂e 碳票解冻与 12 月 RME 四重归因"));

    var q1 = el("div", "v2-qa-question");
    q1.appendChild(el("strong", "", "焦点问题 1："));
    q1.appendChild(document.createTextNode("2025 年欧洲冻结的碳票是否有 1,030 万吨并于 2027-01-01 解冻？欧盟一年仅 1,600 多万吨生柴，若贸易通畅欧盟 2027 年岂非可以不生产？当下 EUDR 与 SAF 反倾销齐发，欧盟生柴为何反而暴跌——冻结碳票解冻是否是主要矛盾？"));
    secPolicy.appendChild(q1);

    secPolicy.appendChild(el("div", "v2-qa-h3", "1.1 核实“1,030 万吨冻结碳票”：实数确凿，但必须先纠正关键单位"));
    var alertBox = el("div", "v2-qa-alert");
    alertBox.appendChild(el("strong", "", "核心纠偏：1,032 万吨的单位是 CO₂e（二氧化碳当量），而非物理生物柴油吨数！ "));
    alertBox.appendChild(document.createTextNode("按单倍计数 1 吨物理生柴（减排 80%–88%，热值 37–44 GJ/t）对应 2.9–3.4 吨 CO₂e 折算，1,032 万吨 CO₂e ≈ 300–350 万吨物理生柴当量。尽管并非 1,030 万吨物理生柴，但冲击力依然极大——全德国一年生柴总消费仅 ~220–250 万吨（全欧盟约 1,600–1,800 万吨），单德国解冻的旧票就顶得上德国 1.3–1.5 年用量、全欧盟年消费的 18%–21%！"));
    secPolicy.appendChild(alertBox);

    var pPol1 = el("p", "v2-qa-p");
    pPol1.appendChild(el("strong", "", "政策依据与精确口径："));
    pPol1.appendChild(document.createTextNode("2024 年底德国修订《第 38 联邦排放控制条例》（38. BImSchV §4a），为阻止廉价/疑似掺假废油冲击，强制冻结 2024、2025 合规年超额履约碳票向 2025–2026 年结转，统一延期至 2027 年 1 月 1 日解冻申请使用。2026 年 11 月 12 日德国官方公布正式统计：2024 年冻结 ~670 万吨 CO₂e + 2025 年新增超额 361 万吨 CO₂e（2025 实际减排 10.93% vs 法定 10.6%）= 合计 1,032 万吨 CO₂e。"));
    secPolicy.appendChild(pPol1);

    var pPol2 = el("p", "v2-qa-p");
    pPol2.appendChild(el("strong", "", "为何欧盟 2027 年不会“不生产”？两大硬对冲："));
    pPol2.appendChild(document.createTextNode("① 德国新版《联邦排放控制法》（RED III 转化）自 2026 年起彻底取消先进生柴双倍计数（物理需求直接翻倍），同时将 2027 年法定 THG 减排目标陡峭上调（专门扩大合规“分母”以吸纳历史冻结旧票）；② 如问答二所证，美国 SME 被重税死锁、阿根廷 SME 受 120 万吨配额/MIP/冬季冷滤约束，欧洲无法靠美洲进口替代本土产能。"));
    secPolicy.appendChild(pPol2);

    secPolicy.appendChild(el("div", "v2-qa-h3", "1.2 12 月欧洲生柴“反直觉暴跌”全景：碳票解冻叠加三重共振（Argus 实测）"));
    secPolicy.appendChild(el("p", "v2-qa-p", "将 2026 年 11 月中旬至 12 月 24 日全品种回撤放在同一张账本上，即可看清：碳票解冻预期确实砸塌了政策估值底，但 RME 单月重挫 -$354/t（-19.2%）是“碳票 + 柴油 + 菜油 + 莱茵河物流泡沫破裂”四杀共振的结果（无物流逼空的 FAME 0 同期仅跌 6.5%）："));

    secPolicy.appendChild(makeQaTable(
      [
        { text: "欧洲核心品种 / 碳票 (Argus)" },
        { text: "11月中–12月初高点", cls: "num" },
        { text: "2026-12-24 最新", cls: "num" },
        { text: "峰值 → 最新变化", cls: "num" },
        { text: "对应独立驱动因子" },
      ],
      [
        [{ text: "德国 THG IX-B 废油碳票", cls: "emph" }, { text: "€300.0/t (11-26)", cls: "num" }, { text: "€225.0/t", cls: "num" }, { text: "-€75.0 (-25.0%)", cls: "num neg" }, "① 11-12 公布 10.32 Mt CO₂e 实数 + 2027-01-01 解冻临近"],
        [{ text: "德国 THG 常规碳票", cls: "emph" }, { text: "€380.0/t (11-16)", cls: "num" }, { text: "€300.0/t", cls: "num" }, { text: "-€80.0 (-21.1%)", cls: "num neg" }, "碳票曲线深度贴水，抽走生柴约 $200–$260/t 合规估值"],
        [{ text: "荷兰 LRE-B / LRE-G 碳票", cls: "emph" }, { text: "30.5 / 31.0 €c", cls: "num" }, { text: "23.5 / 24.5 €c", cls: "num" }, { text: "-23.0% / -21.0%", cls: "num neg" }, "荷兰 2027 海运与道路减排票同步走软"],
        [{ text: "ICE Gasoil 欧洲柴油", cls: "emph" }, { text: "$1,237.6/t (11-16)", cls: "num" }, { text: "$990.6/t", cls: "num" }, { text: "-$247.0 (-20.0%)", cls: "num neg" }, "② 中东冲突担忧缓和，能源基准单月重挫 $247/t"],
        [{ text: "荷兰菜籽油 RSO (折美元)", cls: "emph" }, { text: "$1,510.3/t (11-19)", cls: "num" }, { text: "$1,259.6/t", cls: "num" }, { text: "-$250.7 (-16.6%)", cls: "num neg" }, "③ 菜油原料端同步回落 $251/t"],
        [{ text: "欧洲 RME FOB ARA", cls: "emph" }, { text: "$1,840.0/t (12-02)", cls: "num" }, { text: "$1,486.0/t", cls: "num" }, { text: "-$354.0 (-19.2%)", cls: "num neg" }, "④ 莱茵河水位预报回升，枯水逼空解除（升水狂杀 -$259/t）"],
        [{ text: "欧洲 FAME 0 FOB ARA", cls: "emph" }, { text: "$1,425.0/t (11-17)", cls: "num" }, { text: "$1,333.0/t", cls: "num" }, { text: "-$92.0 (-6.5%)", cls: "num" }, "关键参照：FAME 0 仅跌 6.5%，印证 RME 暴跌主因挤泡沫"],
        [{ text: "欧洲 HVO II / SAF ARA", cls: "emph" }, { text: "$2,522 / $2,552", cls: "num" }, { text: "$2,161 / $2,101", cls: "num" }, { text: "-14.3% / -17.6%", cls: "num neg" }, "随柴油回落 + 12-18 SAF 进口登记前抢出口令 ARA 短期宽裕"],
      ]
    ));

    var chartsRow1 = el("div", "v2-qa-charts");
    chartsRow1.appendChild(makeQaChartCard(
      "图 1A：11 月中–12 月 24 日全品种峰值回撤对比",
      "德荷碳票领跌 -21% ~ -25%，同期无物流逼空的 FAME 0 仅跌 -6.5%",
      "chartQaEuDrawdown"
    ));
    chartsRow1.appendChild(makeQaChartCard(
      "图 1B：2026 年 11–12 月四维走势归一化拆解 (11-16 = 100)",
      "德国 THG 碳票先破位，12 月初莱茵河回升 + 柴油回调集中挤掉 RME 泡沫",
      "chartQaEuNormPath"
    ));
    secPolicy.appendChild(chartsRow1);

    secPolicy.appendChild(el("div", "v2-qa-h3", "1.3 为何 EUDR 与 SAF 反倾销没挡住 12 月下跌？及 2027 Q1–Q3 交易节奏"));
    var pMis = el("p", "v2-qa-p");
    pMis.appendChild(el("strong", "", "政策利多的“时间错配”："));
    pMis.appendChild(document.createTextNode("12 月 18 日欧盟对中国/新加坡 SAF 启动为期 9 个月反倾销进口登记之前，亚洲出口商抢跑提前发船，短期反而充实了 ARA 港口现货库存；真正的临时反倾销税初裁要等 7–8 个月（2027 年 7–8 月）才落地，而 EUDR 亦存过渡缓冲，远水救不了 12 月底近月挤泡沫的近火。"));
    secPolicy.appendChild(pMis);

    var cad = el("div", "v2-qa-cadence");
    cad.id = "qa01-cadence";
    cad.appendChild(el("strong", "", "2027 年交易节奏推演（核心跟踪指标）："));
    var ulCad = el("ul", "v2-qa-list");
    appendChildren(ulCad, [
      makeQaRichItem("① 2027 Q1（压制震荡期）：", "2027-01-01 10.32 Mt CO₂e 冻结碳票正式解冻，炼厂与履约商优先核销低成本旧票，德国 THG 碳票（€225–€300）与欧洲生柴溢价近端承压；深冬期间南美 SME 受冷滤点限制无法放量，关注 3–4 月欧洲切回夏季 FAME 0 规格前阿根廷是否借低价重启船期。"),
      makeQaRichItem("② 2027 Q2–Q3（物理缺口反扑窗）：", "随着旧票被取消双倍计数 + 更高的 RED III 年度目标加速消化过半，叠加德国 2027 现场审核机制限制亚洲 HVO 供给与欧盟 SAF 反倾销临时税落地（7–8 月），欧洲生柴的真实物理硬缺口将重新接管定价权。"),
    ]);
    cad.appendChild(ulCad);
    secPolicy.appendChild(cad);
    article.appendChild(secPolicy);

    // ==================== SECTION 2: TRANSATLANTIC SME BARRIERS & 2018-2026 REPLAY ====================
    var secTrade = el("section", "v2-qa-sec");
    secTrade.id = "qa01-trade";
    secTrade.appendChild(el("h3", "v2-qa-sec-title", "问答二（延伸深挖）：欧洲 RME 高溢价美洲 SME 背后的贸易壁垒、冷滤约束与 2018–2026 历史复盘"));

    var q2 = el("div", "v2-qa-question");
    q2.appendChild(el("strong", "", "焦点问题 2："));
    q2.appendChild(document.createTextNode("尽管欧洲 RME 近期暴跌，仍溢价美国与南美 SME 约 $340–$390/t。欧洲 BD 进口关税、配额及非关税壁垒有哪些？冷滤点差异是否导致欧洲进口不积极？历史上出现此类高价差时，欧洲自北美与南美进口 SME 的实际情况如何？"));
    secTrade.appendChild(q2);

    secTrade.appendChild(el("div", "v2-qa-h3", "2.1 破除“$390/t 价差幻觉”：美洲 SME 对标 FAME 0，而非抗冻 RME"));
    secTrade.appendChild(el("p", "v2-qa-p", "按 2026-12-24 Argus 官方日频价：欧洲 RME FOB ARA 为 $1,486/t，欧洲 FAME 0 FOB ARA 为 $1,333/t（RME − FAME 0 冬季冷滤溢价仍有 +$153/t，12 月 3 日曾高达 +$459/t），欧洲 SME 为 $1,403/t，而阿根廷 SME FOB Upriver 为 $1,145/t（美国 B100 含 RIN 报 $1,520/t，扣 RIN 出口平价亦贴水 RME 约 $350–$400/t）。"));
    secTrade.appendChild(el("p", "v2-qa-p", "由于北美与南美发往欧洲的是一代豆油甲酯 SME（CFPP 0°C ~ -2°C），抵港后根本无法按抗冻 RME（-12°C ~ -14°C）交割，实际对标 EU FAME 0（$1,333/t）：有效毛价差瞬间缩窄至 +$188/t，再扣除南美→ARA 液货海运费（$70–$95/t）、欧盟 6.5% MFN 基础关税（~$75–$85/t）及港杂融资成本后，净套利利润已贴近盈亏线。"));

    secTrade.appendChild(el("div", "v2-qa-h3", "2.2 欧洲 BD（HS 3826 一代 FAME）进口关税、配额与 MIP 壁垒全景"));
    secTrade.appendChild(makeQaTable(
      [
        { text: "来源地" },
        { text: "基础 MFN 税", cls: "num" },
        { text: "贸易救济壁垒（AD / CVD / 配额 / MIP 最低限价）" },
        { text: "实际封堵效果与实证" },
      ],
      [
        [{ text: "美国 SME (B100/B99)", cls: "emph" }, { text: "6.5% (~$75/t)", cls: "num" }, "反补贴税 €211.2–€237/t + 反倾销税 €0–€198/t（2009 年起征收，2021 年 Reg 2021/1267 续期，2026 年进入新一轮日落复审；不叠加取高者，含 MFN 总税负 ~$310–$350/t）", "彻底锁死：2018–2026 无论价差多大，EU27 自美 HS 3826 进口仅 0.2–2.3 kt/年（此前对欧放量的是 HS 2710 二代 RD，2026-09 后亦因荷兰禁 45Z 叠加归零）"],
        [{ text: "阿根廷 SME", cls: "emph" }, { text: "6.5% (~$75–85/t)", cls: "num" }, "配额 + 最低限价 (MIP) 协议（2019-02 签署，2025 年日落复审 Reg 2025/835 延续）：每年 120 万吨免反补贴税配额，须遵守与豆油价联动的季度 MIP；超额或破 MIP 征 25%–33.4% 反补贴税", "半开阀门：MIP 托高离岸底价并叠加 6.5% 关税，2023–2026 年实际仅用掉配额约 1/4（21–32 万吨/年）"],
        [{ text: "巴西 SME", cls: "emph" }, { text: "6.5%", cls: "num" }, "无反倾销/反补贴税，无配额限制", "本土 B15 强掺混消化为主，近年小量溢流对欧（2024 51 kt → 2025 76 kt → 2026 前 10 月 91 kt）"],
      ]
    ));

    secTrade.appendChild(el("div", "v2-qa-h3", "2.3 非关税壁垒：冷滤点（CFPP）+ 7% 粮食上限 + 45Z 本土锁仓"));
    var ulNtb = el("ul", "v2-qa-list");
    appendChildren(ulNtb, [
      makeQaRichItem("EN 590 冬季冷滤点硬墙（10 月–次年 3 月）：", "西北欧与中欧冬季道路柴油要求 CFPP 达 -10°C ~ -20°C。RME（-12°C ~ -14°C）可直拉 B7；而 SME（0°C ~ -2°C）遇冷析蜡堵滤清器，冬季在西北欧几乎无法高比例直掺，主要只能销往南欧地中海（西班牙/意大利/葡萄牙）。Eurostat 月度数据提供铁证：2024 年 1–4 月及 2026 年 1–2 月、4–6 月，EU27 自阿根廷进口均为 0 kt，81%–86% 全年到港集中在夏秋温暖窗（见图 2B）。"),
      makeQaRichItem("RED II/III 7% 粮食上限 & 合规溯源（ISCC EU / UDB / EUDR）：", "欧盟锁死粮食基生柴最高 7% 掺混红线，新增减碳刚需全面转向 Annex IX 废油（UCOME/HVO/SAF）；南美豆油 SME 叠加 UDB 全链条溯源与 EUDR 零毁林审查，降低欧洲大油企采购积极性。"),
      makeQaRichItem("美国 45Z + RIN 补贴反向锁仓：", "美本土 B100 绑定 1.5× D4 RIN 与 45Z 税抵（含补贴报价 $1,520/t），出口欧洲须放弃/注销美国补贴，令美国 SME 毫无对欧出口经济性。"),
    ]);
    secTrade.appendChild(ulNtb);

    var chartsRow2 = el("div", "v2-qa-charts");
    chartsRow2.appendChild(makeQaChartCard(
      "图 2A：2018–2026 EU27 生柴进口 (HS 3826) vs 欧美价差峰值",
      "美国一代 SME 进口常年 <2.3 kt，彻底被关税死锁；阿根廷配额红线 120 万吨",
      "chartQaEuImportsSpread"
    ));
    chartsRow2.appendChild(makeQaChartCard(
      "图 2B：冷滤点 (CFPP) 季节性断流实证 (2024 vs 2026)",
      "2024/2026 阿根廷发运 81%–86% 集中在夏秋温暖窗，深冬 1–3 月近乎断流",
      "chartQaCfppMonthly"
    ));
    secTrade.appendChild(chartsRow2);

    secTrade.appendChild(el("div", "v2-qa-h3", "2.4 2018–2026 历史高价差大复盘（Eurostat Comext 官方 HS 3826 实绩）"));
    secTrade.appendChild(makeQaTable(
      [
        { text: "年份" },
        { text: "EU RME−US SME 峰值", cls: "num" },
        { text: "≥$390 天数", cls: "num" },
        { text: "自阿根廷 (kt)", cls: "num" },
        { text: "自美国 (kt)", cls: "num" },
        { text: "自巴西 (kt)", cls: "num" },
        { text: "历史价差催化与实际进口表现复盘" },
      ],
      [
        [{ text: "2018", cls: "emph" }, { text: "+$653/t", cls: "num neg" }, { text: "35 天", cls: "num" }, { text: "1,647.5", cls: "num pos" }, { text: "2.3", cls: "num" }, { text: "0.0", cls: "num" }, "2017 末欧盟暂停对阿反倾销、MIP 未落地，阿根廷井喷 165 万吨（8–12 月均 12–19 万吨）；美国受重税仅 2.3 kt"],
        [{ text: "2019", cls: "emph" }, { text: "+$311/t", cls: "num" }, { text: "0 天", cls: "num" }, { text: "876.2", cls: "num" }, { text: "0.2", cls: "num" }, { text: "0.0", cls: "num" }, "2019-02 阿根廷 120 万吨 + MIP 协议落地，2–3 月瞬间清零换挡，随后稳态履约"],
        [{ text: "2020", cls: "emph" }, { text: "+$189/t", cls: "num" }, { text: "0 天", cls: "num" }, { text: "874.2", cls: "num" }, { text: "0.9", cls: "num" }, { text: "3.1", cls: "num" }, "疫情冲击全球交通燃料需求，进口维持平稳"],
        [{ text: "2021", cls: "emph" }, { text: "+$1,017/t", cls: "num neg" }, { text: "69 天", cls: "num" }, { text: "1,292.8", cls: "num pos" }, { text: "1.4", cls: "num" }, { text: "6.6", cls: "num" }, "史上最极端价差（10 月均 +$909/t）：欧菜籽减产推爆 RME，阿根廷打满并略超 120 万吨配额；美国仍仅 1.4 kt"],
        [{ text: "2022", cls: "emph" }, { text: "+$502/t", cls: "num neg" }, { text: "8 天", cls: "num" }, { text: "997.1", cls: "num" }, { text: "1.0", cls: "num" }, { text: "31.7", cls: "num" }, "俄乌战争菜油暴涨，3–6 月阿根廷月均再冲 10–18 万吨；巴西开始试水对欧出口"],
        [{ text: "2023", cls: "emph" }, { text: "-$52/t", cls: "num" }, { text: "0 天", cls: "num" }, { text: "311.9", cls: "num" }, { text: "1.0", cls: "num" }, { text: "52.0", cls: "num" }, "阿根廷世纪大旱缺豆油，出口暴跌 70%"],
        [{ text: "2024", cls: "emph" }, { text: "+$148/t", cls: "num" }, { text: "0 天", cls: "num" }, { text: "323.1", cls: "num" }, { text: "1.9", cls: "num" }, { text: "50.8", cls: "num" }, "欧洲转向废油 UCOME/HVO；阿根廷 81% 发货集中在 5–8 月夏季，冬季几乎断流"],
        [{ text: "2025", cls: "emph" }, { text: "+$313/t", cls: "num" }, { text: "0 天", cls: "num" }, { text: "303.2", cls: "num" }, { text: "1.5", cls: "num" }, { text: "76.0", cls: "num" }, "年末价差走阔带动 8–12 月回升至 31–89 kt/月，但全年仍仅用掉 1/4 配额"],
        [{ text: "2026 (1–10月)", cls: "emph" }, { text: "+$217/t*", cls: "num" }, { text: "—", cls: "num" }, { text: "215.6", cls: "num" }, { text: "1.8", cls: "num" }, { text: "91.1", cls: "num pos" }, "7–10 月集中到港 185 kt（占前 10 月 86%，深冬为 0）；巴西升至 91 kt 创纪录（*12 月初 RME−AR 曾达 +$659/t）"],
      ]
    ));
    article.appendChild(secTrade);

    // Provenance Footer
    article.appendChild(el("div", "v2-qa-foot", "数据溯源与说明：本报告日频价格、升水与碳票数据均来自本地实测 Argus Biofuels 数据库（截至 2026-12-24）；欧盟 2018–2026 分国别生柴进口数据提取自欧盟统计局 Eurostat Comext 官方接口（DS-045409，HS 38260010+38260090）；法规条款核对自欧盟官方公报（Reg (EU) 2019/244、2021/1267、2025/835）及德国 38. BImSchV / BImSchG 公开文本。本栏目用于投研复盘归档，不构成任何投资建议。"));
  }

  function buildFocusQaTab(container) {
    if (!container) return;
    clearNode(container);
    var shell = el("div", "v2-qa-shell");

    // Issue Selector & Quick-Jump TOC
    var sel = el("div", "v2-qa-selector");
    var left = el("div", "v2-qa-sel-left");
    left.appendChild(el("span", "v2-qa-sel-label", "🎯 焦点问答归档"));
    QA_ISSUES.forEach(function (iss) {
      var btn = el("button", "v2-qa-issue-btn" + (iss.id === v2State.qaIssueId ? " active" : ""), iss.shortTitle);
      btn.type = "button";
      btn.setAttribute("data-qa-issue", iss.id);
      left.appendChild(btn);
    });
    sel.appendChild(left);

    var toc = el("div", "v2-qa-toc");
    [
      ["qa01-summary", "30秒结论"],
      ["qa01-policy", "一 · 德国碳票与四重归因"],
      ["qa01-cadence", "2027节奏"],
      ["qa01-trade", "二 · 跨洋SME壁垒与复盘"],
    ].forEach(function (pair) {
      var b = el("button", "v2-qa-toc-btn", pair[1]);
      b.type = "button";
      b.addEventListener("click", function () {
        var target = document.getElementById(pair[0]);
        if (target) target.scrollIntoView({ behavior: "smooth", block: "start" });
      });
      toc.appendChild(b);
    });
    sel.appendChild(toc);
    shell.appendChild(sel);

    var article = el("article", "v2-qa-article");
    article.id = "v2QaArticle";
    buildFocusQaIssue01(article);
    shell.appendChild(article);

    container.appendChild(shell);
  }

  function renderFocusQaCharts() {
    if (!window.echarts) return;

    // Chart 1A: Peak -> Dec 24 Drawdowns (%)
    var c1a = getAlphaChart("chartQaEuDrawdown");
    if (c1a) {
      var ddLabels = [
        "德国 THG IX-B 废油票", "荷兰 LRE-B 碳票", "德国 THG 常规碳票", "荷兰 LRE-G 碳票",
        "ICE Gasoil 欧洲柴油", "欧洲 RME FOB ARA", "欧洲 SAF FOB ARA", "荷兰菜籽油 RSO ($/t)",
        "欧洲 HVO II FOB ARA", "欧洲 UCOME FOB ARA", "欧洲 FAME 0 FOB ARA",
      ];
      var ddVals = [-25.0, -23.0, -21.1, -21.0, -20.0, -19.2, -17.6, -16.6, -14.3, -9.6, -6.5];
      var ddColors = ["#b91c1c", "#dc2626", "#dc2626", "#ef4444", "#0f2942", "#d97706", "#7c3aed", "#0d9488", "#2563eb", "#475569", "#16a34a"];
      c1a.setOption({
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: function (v) { return v.toFixed(1) + "%"; } },
        grid: { left: 146, right: 24, top: 14, bottom: 34 },
        xAxis: { type: "value", min: -31, max: 2, axisLabel: { formatter: "{value}%", fontSize: 10.5 }, splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
        yAxis: { type: "category", inverse: true, data: ddLabels, axisLabel: { fontSize: 10.5, color: "#1e293b" } },
        series: [{
          name: "峰值回撤",
          type: "bar",
          barWidth: 15,
          data: ddVals.map(function (v, idx) { return { value: v, itemStyle: { color: ddColors[idx], borderRadius: [3, 0, 0, 3] } }; }),
          label: { show: true, position: "left", distance: 4, fontSize: 10.5, fontWeight: 700, color: "#1e293b", formatter: function (p) { return p.value.toFixed(1) + "%"; } },
        }],
      }, true);
    }

    // Chart 1B: 2026 Nov-Dec 4-Factor Normalized Path (2026-11-16 = 100)
    var c1b = getAlphaChart("chartQaEuNormPath");
    if (c1b) {
      var dts = ["11-10", "11-11", "11-12", "11-13", "11-16", "11-17", "11-18", "11-19", "11-20", "11-23", "11-24", "11-25", "11-26", "11-27", "11-30", "12-01", "12-02", "12-03", "12-04", "12-07", "12-08", "12-09", "12-10", "12-11", "12-14", "12-15", "12-16", "12-17", "12-18", "12-21", "12-22", "12-23", "12-24"];
      var sRme = [107.2, 103.57, 106.06, 104.02, 100.0, 98.53, 102.32, 101.25, 100.91, 98.75, 99.83, 101.87, 102.66, 103.46, 100.45, 103.57, 104.25, 102.95, 101.59, 99.49, 100.4, 97.17, 94.67, 92.92, 87.88, 89.29, 92.07, 93.14, 90.48, 90.71, 92.52, 89.24, 84.19];
      var sF0 = [100.14, 99.5, 100.57, 99.65, 100.0, 100.99, 100.07, 100.78, 100.35, 98.37, 98.02, 97.31, 96.88, 97.87, 94.68, 97.31, 97.59, 96.24, 94.9, 92.56, 94.68, 95.68, 96.31, 96.03, 96.1, 92.56, 92.77, 92.63, 96.1, 93.98, 94.33, 95.89, 94.47];
      var sGo = [99.21, 103.31, 100.77, 103.54, 100.0, 97.36, 94.27, 93.06, 93.09, 89.13, 87.51, 89.12, 90.25, 90.69, 89.75, 91.73, 91.46, 88.4, 83.94, 83.03, 83.57, 83.45, 82.06, 79.45, 78.08, 77.27, 79.56, 82.84, 82.87, 81.72, 84.32, 81.62, 80.04];
      var sThg = [103.95, 103.95, 100.0, 100.0, 100.0, 100.0, 100.0, 92.11, 92.11, 92.11, 92.11, 92.11, 88.82, 88.82, 88.82, 88.82, 88.82, 89.47, 89.47, 89.47, 89.47, 89.47, 84.87, 82.89, 82.89, 78.95, 77.63, 77.63, 77.63, 77.63, 78.95, 78.95, 78.95];
      c1b.setOption({
        tooltip: { trigger: "axis" },
        legend: { top: 0, textStyle: { fontSize: 10.5 } },
        grid: { left: 46, right: 20, top: 52, bottom: 28 },
        xAxis: { type: "category", data: dts, axisLabel: { fontSize: 10 } },
        yAxis: { type: "value", min: 74, max: 116, name: "11-16=100", nameTextStyle: { fontSize: 10 }, splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
        series: [
          {
            name: "欧洲 RME", type: "line", data: sRme, showSymbol: false, lineStyle: { width: 2.3, color: "#d97706" }, itemStyle: { color: "#d97706" },
            markLine: {
              symbol: "none",
              silent: true,
              lineStyle: { type: "dotted", color: "#64748b", width: 1.2 },
              label: { fontSize: 9.8, color: "#475569", position: "end", distance: 3, backgroundColor: "rgba(255,255,255,0.92)", padding: [1, 4], borderRadius: 3 },
              data: [
                { xAxis: "11-12", name: "11-12 公布10.3Mt", label: { formatter: "11-12 公布10.3Mt" } },
                { xAxis: "12-02", name: "12-02 逼空顶", label: { formatter: "12-02 莱茵河逼空顶" } },
              ],
            },
          },
          { name: "欧洲 FAME 0", type: "line", data: sF0, showSymbol: false, lineStyle: { width: 2.0, color: "#16a34a" }, itemStyle: { color: "#16a34a" } },
          { name: "ICE 柴油", type: "line", data: sGo, showSymbol: false, lineStyle: { width: 1.8, type: "dashed", color: "#0f2942" }, itemStyle: { color: "#0f2942" } },
          { name: "德国 THG 常规碳票", type: "line", data: sThg, showSymbol: false, lineStyle: { width: 2.2, color: "#dc2626" }, itemStyle: { color: "#dc2626" } },
        ],
      }, true);
    }

    // Chart 2A: 2018-2026 EU27 HS3826 Imports vs Peak Spread
    var c2a = getAlphaChart("chartQaEuImportsSpread");
    if (c2a) {
      var yrs = ["2018", "2019", "2020", "2021", "2022", "2023", "2024", "2025", "2026\n(1-10月)"];
      var arKt = [1647.5, 876.2, 874.2, 1292.8, 997.1, 311.9, 323.1, 303.2, 215.6];
      var brKt = [0.0, 0.0, 3.1, 6.6, 31.7, 52.0, 50.8, 76.0, 91.1];
      var usKt = [2.3, 0.2, 0.9, 1.4, 1.0, 1.0, 1.9, 1.5, 1.8];
      var peakSp = [653, 311, 189, 1017, 502, -52, 148, 313, 217];
      c2a.setOption({
        tooltip: { trigger: "axis", axisPointer: { type: "cross" } },
        legend: { top: 0, textStyle: { fontSize: 10.2 } },
        grid: { left: 50, right: 54, top: 44, bottom: 32 },
        xAxis: { type: "category", data: yrs, axisLabel: { fontSize: 10, interval: 0 } },
        yAxis: [
          { type: "value", name: "进口 (kt)", min: 0, max: 1950, nameTextStyle: { fontSize: 10 }, splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
          { type: "value", name: "价差 ($/t)", min: -250, max: 1200, nameTextStyle: { fontSize: 10, color: "#b91c1c" }, axisLabel: { color: "#b91c1c", fontSize: 10 }, splitLine: { show: false } },
        ],
        series: [
          {
            name: "自阿根廷 (kt)", type: "bar", stack: "imp", barMaxWidth: 28, data: arKt, itemStyle: { color: "#0f2942" },
            markLine: {
              symbol: "none", silent: true,
              lineStyle: { type: "dashed", color: "#64748b", width: 1.2 },
              data: [{ yAxis: 1200, label: { formatter: "阿根廷配额 120万t", position: "insideEndTop", fontSize: 9.8, color: "#475569" } }],
            },
          },
          { name: "自巴西 (kt)", type: "bar", stack: "imp", barMaxWidth: 28, data: brKt, itemStyle: { color: "#0d9488" } },
          { name: "自美国 (kt)", type: "bar", stack: "imp", barMaxWidth: 28, data: usKt, itemStyle: { color: "#94a3b8" } },
          { name: "EU RME−US SME 年峰值", type: "line", yAxisIndex: 1, data: peakSp, symbolSize: 6, lineStyle: { width: 2.2, color: "#dc2626" }, itemStyle: { color: "#dc2626" } },
        ],
      }, true);
    }

    // Chart 2B: CFPP Monthly Seasonality (2024 vs 2026 AR -> EU27)
    var c2b = getAlphaChart("chartQaCfppMonthly");
    if (c2b) {
      var months = ["1月", "2月", "3月", "4月", "5月", "6月", "7月", "8月", "9月", "10月", "11月", "12月"];
      var ar2024 = [0.0, 0.0, 0.0, 0.0, 61.1, 39.3, 34.5, 125.9, 4.0, 27.8, 0.0, 30.6];
      var ar2026 = [0.0, 0.0, 30.4, 0.0, 0.0, 0.0, 45.1, 14.0, 76.1, 50.0, null, null];
      c2b.setOption({
        tooltip: { trigger: "axis", axisPointer: { type: "shadow" } },
        legend: { top: 0, textStyle: { fontSize: 10.2 } },
        grid: { left: 46, right: 18, top: 40, bottom: 28 },
        xAxis: { type: "category", data: months, axisLabel: { fontSize: 10, interval: 0 } },
        yAxis: { type: "value", name: "月度进口 (kt)", min: 0, max: 145, nameTextStyle: { fontSize: 10 }, splitLine: { lineStyle: { type: "dashed", color: "#e2e8f0" } } },
        series: [
          {
            name: "2024 阿根廷→EU27 (kt)", type: "bar", barGap: "12%", barMaxWidth: 16, data: ar2024, itemStyle: { color: "#94a3b8", borderRadius: [3, 3, 0, 0] },
            markArea: {
              silent: true,
              itemStyle: { color: "rgba(186, 230, 253, 0.38)" },
              label: { fontSize: 9.8, color: "#0369a1", position: "insideTop" },
              data: [
                [{ name: "深冬冷滤受限窗", xAxis: "1月" }, { xAxis: "3月" }],
                [{ xAxis: "12月" }, { xAxis: "12月" }],
              ],
            },
          },
          { name: "2026 (1–10月) 阿根廷→EU27 (kt)", type: "bar", barMaxWidth: 16, data: ar2026, itemStyle: { color: "#d97706", borderRadius: [3, 3, 0, 0] } },
        ],
      }, true);
    }
  }

  /* ==================== 4. BUILD 4-ZONE WORKSPACE & REPARENT DOM ==================== */
  function buildDeskV2() {
    var main = $("main.container");
    var switcher = $("#moduleSwitcher");
    if (!main || !switcher || $("#v2-zone-battlefields")) return;

    // 1. Header Biodiesel Emblem + Clean 4-Zone Switcher (pure DOM)
    buildHeaderEmblem();
    switcher.classList.add("v2-switcher");
    clearNode(switcher);
    var topButtons = [
      { zone: "cockpit", title: "⚡ 30秒一眼达驾驶舱", tag: "倒计时 · 3油脂信号灯 · 价格/策略", active: true },
      { zone: "battlefields", title: "🌍 四大核心战场", tag: "美·欧·东南亚中国·南美 · 4图+时间轴" },
      { zone: "global", title: "🗺️ 全球地图 · 裂解 · 政策与测算", tag: "贸易地图前置 · 裂解/壁垒/平衡/测算" },
      { zone: "library", title: "📚 投研资料库", tag: "点评归档 · 全量报价 · 油世界 · 科普 · 焦点问答" },
    ];
    topButtons.forEach(function (tb) {
      var btn = el("button", "module-btn" + (tb.active ? " active" : ""), tb.title);
      btn.type = "button";
      btn.setAttribute("data-v2-zone", tb.zone);
      btn.appendChild(el("span", "mod-tag", tb.tag));
      switcher.appendChild(btn);
    });

    // 2. Inject Catalyst Countdown Bar + 3-Oil Signal Bar into Cockpit
    buildCatalystAndOilBars();

    // 3. Create Zone 2: 4 Core Battlefields (US / EU / Asia / Latam)
    var zBf = el("div", "v2-zone");
    zBf.id = "v2-zone-battlefields";
    var bfBar = el("div", "v2-bf-bar");
    var bfTabs = el("div", "v2-bf-tabs");
    bfTabs.id = "v2BfTabs";
    appendChildren(bfTabs, [
      makeBfTabBtn("v2-bf", "us", "🇺🇸 美国战场", "CBOT豆油 · 45Z/RIN · RD利润", true),
      makeBfTabBtn("v2-bf", "eu", "🇪🇺 欧洲战场", "德1032万t碳票 · 菜油/柴油 · MIP", false),
      makeBfTabBtn("v2-bf", "asia", "🌴 东南亚与中国", "DCE/BMD棕油 · 印马B50 · UCO/SAF", false),
      makeBfTabBtn("v2-bf", "latam", "🇧🇷 南美战场", "巴西B15/糖醇 · 阿根廷SME/MIP · 豆油基差", false),
    ]);
    bfBar.appendChild(bfTabs);
    bfBar.appendChild(el("span", "v2-bf-tip", "每战场固定「政策硬锚 + 首屏 4 图 + 本区域官方发布时间轴」· 深挖抽屉点开即现"));
    zBf.appendChild(bfBar);

    ["us", "eu", "asia", "latam"].forEach(function (bfKey, idx) {
      var sec = el("section", "v2-subpanel" + (idx === 0 ? " active" : ""));
      sec.id = "v2-bf-" + bfKey;
      zBf.appendChild(sec);
    });

    // 4. Create Zone 3: Global Map (FIRST!) + Cracks + Policy Barriers + Annual + Margins
    var zGl = el("div", "v2-zone");
    zGl.id = "v2-zone-global";
    var glKpiMount = el("div");
    glKpiMount.id = "v2GlobalKpiMount";
    zGl.appendChild(glKpiMount);
    var glBar = el("div", "v2-bf-bar");
    var glTabs = el("div", "v2-bf-tabs");
    glTabs.id = "v2GlTabs";
    appendChildren(glTabs, [
      makeBfTabBtn("v2-gl", "map", "🗺️ 1. 全球海运贸易地图与套利", "", true),
      makeBfTabBtn("v2-gl", "refined", "⛽ 2. 汽柴油裂解与远期结构", "", false),
      makeBfTabBtn("v2-gl", "policy", "🏛️ 3. 政策强制掺混与贸易壁垒", "", false),
      makeBfTabBtn("v2-gl", "annual", "📊 4. 全球年度平衡与 2027 情景", "", false),
      makeBfTabBtn("v2-gl", "margins", "🧮 5. 全球利润对比与测算器", "", false),
    ]);
    glBar.appendChild(glTabs);
    zGl.appendChild(glBar);
    ["map", "refined", "policy", "annual", "margins"].forEach(function (k, idx) {
      var sec = el("section", "v2-subpanel" + (idx === 0 ? " active" : ""));
      sec.id = "v2-gl-" + k;
      zGl.appendChild(sec);
    });

    // 5. Create Zone 4: Research Library (6 reference & research tabs)
    var zLib = el("div", "v2-zone");
    zLib.id = "v2-zone-library";
    var libBar = el("div", "v2-bf-bar");
    var libTabs = el("div", "v2-bf-tabs");
    libTabs.id = "v2LibTabs";
    appendChildren(libTabs, [
      makeBfTabBtn("v2-lib", "intel", "1. 日度价格变化与点评归档", "", true),
      makeBfTabBtn("v2-lib", "quotes", "2. 全量报价库与快讯检索", "", false),
      makeBfTabBtn("v2-lib", "oilworld", "3. 油世界专题归档", "", false),
      makeBfTabBtn("v2-lib", "equities", "4. 欧美中 10 家生柴上市龙头", "", false),
      makeBfTabBtn("v2-lib", "edu", "5. 乙醇跨维暗线 · 18 条科普与渠道", "", false),
      makeBfTabBtn("v2-lib", "qa", "6. 焦点问答", "", false),
    ]);
    libBar.appendChild(libTabs);
    zLib.appendChild(libBar);
    ["intel", "quotes", "oilworld", "equities", "edu", "qa"].forEach(function (k, idx) {
      var sec = el("section", "v2-subpanel" + (idx === 0 ? " active" : ""));
      sec.id = "v2-lib-" + k;
      zLib.appendChild(sec);
    });

    main.appendChild(zBf);
    main.appendChild(zGl);
    main.appendChild(zLib);

    // ==================== BATTLEFIELD 1: US ====================
    var bfUs = $("#v2-bf-us");
    moveNode($("#usStatsStrip"), bfUs);
    var usAnchor = el("div", "v2-anchor-card anchor-us");
    usAnchor.id = "us45zPolicyAnchor";
    bfUs.appendChild(usAnchor);
    bfUs.appendChild(makeHeroLabel("📊 美国战场 · 首屏必看核心 4 图", "覆盖：RD分原料加工利润 · BOHO/RIN联动 · 美湾原料与LCFS · 美豆油−巴西牛油RD利差"));

    var usHero = el("div", "v2-hero-grid");
    moveNode(cardOf("chartUsRdMargin"), usHero);
    moveNode(cardOf("chartUsBohoRin"), usHero);
    moveNode(cardOf("chartUsFeedLcfs"), usHero);
    moveNode(cardOf("chartUsBrTallowArb"), usHero);
    bfUs.appendChild(usHero);

    // Alpha Weapon #1 (US): 2027 Forward RD Margin Curve + Official EIA Weekly Leading Radar
    var usAlphaRow = el("div", "v2-alpha-row");
    usAlphaRow.id = "v2UsAlphaRow";

    var usFwdCard = el("div", "v2-alpha-card");
    var usFwdHead = el("div", "v2-alpha-head");
    var usFwdLeft = el("div");
    usFwdLeft.appendChild(el("span", "v2-alpha-title", "📈 2027 美国远期 RD 隐含利润与 BOHO 曲线 (NYMEX ULSD 远期)"));
    var usFwdSub = el("span", "v2-alpha-sub", "基于 NYMEX 2027 ULSD 远期贴水推演全年 RD 利润与 BOHO 压力…");
    usFwdSub.id = "v2UsFwdSub";
    usFwdLeft.appendChild(usFwdSub);
    usFwdHead.appendChild(usFwdLeft);
    var usFwdSw = el("div", "seg-switch");
    usFwdSw.id = "v2UsFwdSwitch";
    [["rd", "远期RD利润"], ["boho", "2027 BOHO/ULSD"]].forEach(function (pair, i) {
      var b = el("button", "seg-btn" + (i === 0 ? " active" : ""), pair[1]);
      b.type = "button";
      b.setAttribute("data-usfwd", pair[0]);
      usFwdSw.appendChild(b);
    });
    usFwdHead.appendChild(usFwdSw);
    usFwdCard.appendChild(usFwdHead);
    var usFwdBody = el("div", "v2-alpha-body");
    var chUsFwd = el("div", "chart-box-sm");
    chUsFwd.id = "chartV2UsFwdRd";
    usFwdBody.appendChild(chUsFwd);
    var chUsFwdChips = el("div", "v2-alpha-chips");
    chUsFwdChips.id = "v2UsFwdChips";
    usFwdBody.appendChild(chUsFwdChips);
    usFwdCard.appendChild(usFwdBody);
    usAlphaRow.appendChild(usFwdCard);

    var usWkCard = el("div", "v2-alpha-card");
    var usWkHead = el("div", "v2-alpha-head");
    var usWkLeft = el("div");
    usWkLeft.appendChild(el("span", "v2-alpha-title", "⚡ 美国 EIA 周度高频先行雷达 (WPSR · 比月报提前 6–8 周)"));
    var usWkSub = el("span", "v2-alpha-sub", "每周三官方实绩：追踪乙醇产量(DCO/D6)与柴油库存(ULSD裂解)5年季节性…");
    usWkSub.id = "v2UsWeeklySub";
    usWkLeft.appendChild(usWkSub);
    usWkHead.appendChild(usWkLeft);
    var usWkSw = el("div", "seg-switch");
    usWkSw.id = "v2UsWeeklySwitch";
    [
      ["eth_prod", "乙醇产量"],
      ["eth_stk", "乙醇库存"],
      ["dist_stk", "柴油库存"],
      ["dist_dem", "柴油需求"],
      ["gas_dem", "汽油需求"],
    ].forEach(function (pair, i) {
      var b = el("button", "seg-btn" + (i === 0 ? " active" : ""), pair[1]);
      b.type = "button";
      b.setAttribute("data-uswk", pair[0]);
      usWkSw.appendChild(b);
    });
    usWkHead.appendChild(usWkSw);
    usWkCard.appendChild(usWkHead);
    var usWkBody = el("div", "v2-alpha-body");
    var chUsWk = el("div", "chart-box-sm");
    chUsWk.id = "chartV2UsWeeklyEia";
    usWkBody.appendChild(chUsWk);
    var chUsWkChips = el("div", "v2-alpha-chips");
    chUsWkChips.id = "v2UsWeeklyChips";
    usWkBody.appendChild(chUsWkChips);
    usWkCard.appendChild(usWkBody);
    usAlphaRow.appendChild(usWkCard);
    bfUs.appendChild(usAlphaRow);

    var tlUs = el("div", "v2-reg-tl");
    tlUs.id = "v2-tl-us";
    bfUs.appendChild(tlUs);

    var usDrawers = el("div", "v2-drawers-wrap");
    var drUsSd = createDrawer(
      "v2-dr-us-sd",
      "🇺🇸 美国月度供需 · RVO/D4 序时进度 · EIA 原料 · EPA 产能与更多利润拆解",
      "含 4 个子页签 + 利润归因/压榨分化/美RD出口欧洲/R100-B100",
      "点击展开深挖",
      async function () {
        if (window.ZpApp) await window.ZpApp.loadTab("us");
        if (window.ZpSd) await window.ZpSd.loadTab("monthly");
      }
    );
    var drUsSdBody = $(".v2-drawer-body", drUsSd);
    moveNode($('.mc-section[data-mc-sec="US"]'), drUsSdBody);
    addDivider(drUsSdBody, "📈 更多美湾加工利差、出口套利、利润归因与成品价");
    var usMoreGrid = el("div", "grid-2-eq");
    ["chartUsRdMarginDiff", "chartUsEuRdArb", "chartUsProfitAttrib", "chartUsCrushDiv", "chartUsFuels"].forEach(function (cid) {
      moveNode(cardOf(cid), usMoreGrid);
    });
    drUsSdBody.appendChild(usMoreGrid);
    usDrawers.appendChild(drUsSd);

    var drUsTf = createDrawer(
      "v2-dr-us-tf",
      "🚢 美国海关全量贸易流与原料进口台账 (US Tradeflow)",
      "Census HS 3826/1518/1502/1507 全量月度图表与自定义 Excel 导出",
      "点击展开台账",
      async function () {
        if (window.ZpSd) await window.ZpSd.loadTab("us_tradeflow");
      }
    );
    moveNode($("#sdtab-us_tradeflow"), $(".v2-drawer-body", drUsTf));
    usDrawers.appendChild(drUsTf);

    var drUsTr = createDrawer(
      "v2-dr-us-tr",
      "🎯 CBOT 豆油 Top 3 量化归因 & 🌽 美国乙醇 / E15 / D6−D4 嵌套链",
      "南美基差温度计 · 低CI废油滞后验证 · EPA E15 零售终端瓶颈",
      "点击展开归因",
      async function () {
        if (typeof window.loadTradingModule === "function") await window.loadTradingModule("cbot");
        await ensureBioethanolLoaded(["us_chain"]);
      }
    );
    var drUsTrBody = $(".v2-drawer-body", drUsTr);
    moveNode($("#trtab-cbot"), drUsTrBody);
    addDivider(drUsTrBody, "🌽 美国燃料乙醇 · 汽油 · E15 与 D6−D4 RIN 嵌套专题");
    moveNode($("#be-tab-us_chain"), drUsTrBody);
    usDrawers.appendChild(drUsTr);
    bfUs.appendChild(usDrawers);

    // ==================== BATTLEFIELD 2: EUROPE ====================
    var bfEu = $("#v2-bf-eu");
    moveNode($("#euStatsStrip"), bfEu);
    var euAnchor = el("div", "v2-anchor-card anchor-eu");
    euAnchor.id = "euCarbonFirewallAnchor";
    bfEu.appendChild(euAnchor);
    bfEu.appendChild(makeHeroLabel("📊 欧洲战场 · 首屏必看核心 4 图", "覆盖：ARA全品类生柴 · 加工毛利与价差 · 菜油/UCO/牛油原料 · 德国GHG/荷兰LRE碳票"));

    var euHero = el("div", "v2-hero-grid");
    moveNode(cardOf("chartEuPrices"), euHero);
    moveNode(cardOf("chartEuMargins"), euHero);
    moveNode(cardOf("chartEuFeedstocks"), euHero);
    moveNode(cardOf("chartEuTickets"), euHero);
    bfEu.appendChild(euHero);

    // Alpha Weapon #1 (EU): 2027 Forward Biofuel Processing Margin Curve
    var euFwdCard = el("div", "v2-alpha-card");
    euFwdCard.id = "v2EuFwdMarginCard";
    var euFwdHead = el("div", "v2-alpha-head");
    var euFwdLeft = el("div");
    euFwdLeft.appendChild(el("span", "v2-alpha-title", "📈 2027 欧洲远期生柴加工利润曲线 (RED Forward Swap Implied Margin)"));
    var euFwdSub = el("span", "v2-alpha-sub", "基于最新远期掉期合成 Q1–Q4 2027 锁定加工毛利（实线）vs 1个月前（虚线）…");
    euFwdSub.id = "v2EuFwdSub";
    euFwdLeft.appendChild(euFwdSub);
    euFwdHead.appendChild(euFwdLeft);
    var euFwdSw = el("div", "seg-switch");
    euFwdSw.id = "v2EuFwdSwitch";
    [["margin", "远期加工净毛利 ($/t)"], ["curve", "现货 vs 远期期限结构 ($/t)"]].forEach(function (pair, i) {
      var b = el("button", "seg-btn" + (i === 0 ? " active" : ""), pair[1]);
      b.type = "button";
      b.setAttribute("data-eufwd", pair[0]);
      euFwdSw.appendChild(b);
    });
    euFwdHead.appendChild(euFwdSw);
    euFwdCard.appendChild(euFwdHead);
    var euFwdBody = el("div", "v2-alpha-body");
    var chEuFwd = el("div", "chart-box-sm");
    chEuFwd.id = "chartV2EuFwdMargin";
    euFwdBody.appendChild(chEuFwd);
    var chEuFwdChips = el("div", "v2-alpha-chips");
    chEuFwdChips.id = "v2EuFwdChips";
    euFwdBody.appendChild(chEuFwdChips);
    euFwdCard.appendChild(euFwdBody);
    bfEu.appendChild(euFwdCard);

    var tlEu = el("div", "v2-reg-tl");
    tlEu.id = "v2-tl-eu";
    bfEu.appendChild(tlEu);

    var euDrawers = el("div", "v2-drawers-wrap");
    var drEuTa = createDrawer(
      "v2-dr-eu-ta",
      "🌊 美欧跨大西洋价差季节性 · 相关性验证 & 欧洲 RED 远期掉期曲线",
      "2016–2026 跨洋价差季节性 · EIA/Census 船期滞后检验 · FAME/HEFA 掉期",
      "点击展开套利",
      async function () {
        if (window.ZpApp) await window.ZpApp.loadTab("europe");
        if (typeof window.renderEuTransatlanticSection === "function") await window.renderEuTransatlanticSection();
      }
    );
    var drEuTaBody = $(".v2-drawer-body", drEuTa);
    var taGrid = el("div", "grid-2-eq");
    moveNode(cardOf("chartEuUsSpreadSeasonal"), taGrid);
    moveNode(cardOf("chartEuUsArbCorr"), taGrid);
    drEuTaBody.appendChild(taGrid);
    moveNode(cardOf("chartEuSwaps"), drEuTaBody);
    euDrawers.appendChild(drEuTa);

    var drEuTf = createDrawer(
      "v2-dr-eu-tf",
      "🇪🇺 欧洲 Eurostat 月度海关贸易流 · 废油/SAF 进口结构与月度需求",
      "EU27 域外净进口 14 年作物年度 · 原产国 Top 12 · 欧洲月度消费",
      "点击展开海关",
      async function () {
        if (window.ZpSd) {
          await window.ZpSd.loadTab("map");
          await window.ZpSd.loadTab("monthly");
        }
      }
    );
    var drEuTfBody = $(".v2-drawer-body", drEuTf);
    var sdMapPanel = $("#sdtab-map");
    if (sdMapPanel) {
      var euHeroStart = $("#euTfKpiStrip") ? $("#euTfKpiStrip").closest(".ustf-hero") : null;
      if (euHeroStart) {
        var cur = euHeroStart;
        while (cur) {
          var next = cur.nextElementSibling;
          if (cur.querySelector && cur.querySelector("#tradeFlowBody")) break;
          drEuTfBody.appendChild(cur);
          cur = next;
        }
      }
    }
    addDivider(drEuTfBody, "🇪🇺 欧洲月度生柴与道路柴油需求实绩");
    moveNode($('.mc-section[data-mc-sec="EU"]'), drEuTfBody);
    euDrawers.appendChild(drEuTf);

    var drEuTr = createDrawer(
      "v2-dr-eu-tr",
      "🎯 欧洲主线 Top 3 量化归因 (ICE 柴油 / RME / HVO)",
      "柴油权重传导 · 碳票/原料驱动归因审计表",
      "点击展开归因",
      async function () {
        if (typeof window.loadTradingModule === "function") await window.loadTradingModule("eu");
      }
    );
    moveNode($("#trtab-eu"), $(".v2-drawer-body", drEuTr));
    euDrawers.appendChild(drEuTr);
    bfEu.appendChild(euDrawers);

    // ==================== BATTLEFIELD 3: SOUTHEAST ASIA & CHINA ====================
    var bfAsia = $("#v2-bf-asia");
    moveNode($("#seaStatsStrip"), bfAsia);
    moveNode($("#cnStatsStrip"), bfAsia);
    var asiaAnchor = el("div", "v2-anchor-card anchor-apac");
    asiaAnchor.id = "asiaPolicyAnchor";
    bfAsia.appendChild(asiaAnchor);
    bfAsia.appendChild(makeHeroLabel("📊 东南亚与中国战场 · 首屏必看核心 4 图", "覆盖：POGO/BOGO价差 · 印马棕油/POME/PFAD原料 · 中国出口毛利 · 中国生柴全谱系价格"));

    var asiaHero = el("div", "v2-hero-grid");
    moveNode(cardOf("chartSeaPogo"), asiaHero);
    moveNode(cardOf("chartSeaFeeds"), asiaHero);
    moveNode(cardOf("chartCnMargins"), asiaHero);
    moveNode(cardOf("chartCnProducts"), asiaHero);
    bfAsia.appendChild(asiaHero);

    var tlAsia = el("div", "v2-reg-tl");
    tlAsia.id = "v2-tl-asia";
    bfAsia.appendChild(tlAsia);

    var asiaDrawers = el("div", "v2-drawers-wrap");
    var drAsiaMore = createDrawer(
      "v2-dr-asia-more",
      "🌏 印尼 B50/BPDPKS 压力测试 · 印马/中/新/泰月度需求与其余价格套利",
      "含 GAPKI/MPOB/中国1-10月出口/新加坡船燃/UCO国内外价差/马六甲溢价",
      "点击展开深挖",
      async function () {
        if (window.ZpApp) {
          await window.ZpApp.loadTab("sea");
          await window.ZpApp.loadTab("china");
        }
        if (window.ZpSd) await window.ZpSd.loadTab("monthly");
      }
    );
    var drAsiaMoreBody = $(".v2-drawer-body", drAsiaMore);
    moveNode($('.mc-section[data-mc-sec="ID"]'), drAsiaMoreBody);
    moveNode($('.mc-section[data-mc-sec="OTHER"]'), drAsiaMoreBody);
    addDivider(drAsiaMoreBody, "📈 东南亚与中国其余产品价格、废油与跨区套利走势");
    var asiaExtraGrid = el("div", "grid-2-eq");
    ["chartSeaProducts", "chartSeaMargins", "chartCnFeeds", "chartCnArb"].forEach(function (cid) {
      moveNode(cardOf(cid), asiaExtraGrid);
    });
    drAsiaMoreBody.appendChild(asiaExtraGrid);
    asiaDrawers.appendChild(drAsiaMore);

    var drAsiaTr = createDrawer(
      "v2-dr-asia-tr",
      "🎯 DCE 棕榈油主力 (P0) Top 3 量化归因（POME / 欧 HVO IV 领先锚）",
      "欧洲 HVO IV−II 溢价领先 DCE +2日实证 · UCOME毛利关联审计",
      "点击展开归因",
      async function () {
        if (typeof window.loadTradingModule === "function") await window.loadTradingModule("dce");
      }
    );
    moveNode($("#trtab-dce"), $(".v2-drawer-body", drAsiaTr));
    asiaDrawers.appendChild(drAsiaTr);
    bfAsia.appendChild(asiaDrawers);

    // ==================== BATTLEFIELD 4: SOUTH AMERICA (BRAZIL & ARGENTINA) ====================
    var bfLatam = $("#v2-bf-latam");
    moveNode($("#latamStatsStrip"), bfLatam);
    var latamAnchor = el("div", "v2-anchor-card anchor-latam");
    latamAnchor.id = "latamPolicyAnchor";
    bfLatam.appendChild(latamAnchor);
    bfLatam.appendChild(makeHeroLabel("📊 南美战场 · 首屏必看核心 4 图", "覆盖：巴西B100与阿根廷SME · 加工利润 · 南美豆油CBOT基差贴水 · 拉美RD/SAF/牛油与乙醇"));

    var latamHero = el("div", "v2-hero-grid");
    moveNode(cardOf("chartLatamPrices"), latamHero);
    moveNode(cardOf("chartLatamMargins"), latamHero);
    moveNode(cardOf("chartLatamFeeds"), latamHero);
    moveNode(cardOf("chartLatamExtra"), latamHero);
    bfLatam.appendChild(latamHero);

    var tlLatam = el("div", "v2-reg-tl");
    tlLatam.id = "v2-tl-latam";
    bfLatam.appendChild(tlLatam);

    var latamDrawers = el("div", "v2-drawers-wrap");
    var drLatamBr = createDrawer(
      "v2-dr-latam-br",
      "🇧🇷 巴西 ANP 月度生柴产消与豆油/牛油原料投料实绩",
      "B15→B16 年度同比进展与原料结构拆分",
      "点击展开供需",
      async function () {
        if (window.ZpSd) await window.ZpSd.loadTab("monthly");
      }
    );
    moveNode($('.mc-section[data-mc-sec="BR"]'), $(".v2-drawer-body", drLatamBr));
    latamDrawers.appendChild(drLatamBr);

    var drLatamEth = createDrawer(
      "v2-dr-latam-eth",
      "🌽 巴西燃料乙醇 · 糖醇比 / 甘蔗玉米制醇 & 全球主产国",
      "巴西 TCO / 含水无水乙醇与国际糖价传导机制",
      "点击展开乙醇",
      async function () {
        await ensureBioethanolLoaded(["br_global"]);
      }
    );
    moveNode($("#be-tab-br_global"), $(".v2-drawer-body", drLatamEth));
    latamDrawers.appendChild(drLatamEth);
    bfLatam.appendChild(latamDrawers);

    // ==================== ZONE 3: GLOBAL MAP (FIRST!) / REFINED / POLICY / ANNUAL / MARGINS ====================
    var priceKpiGrid = $("#module-price > .kpi-grid");
    moveNode(priceKpiGrid, $("#v2GlobalKpiMount"));

    var glMap = $("#v2-gl-map");
    moveNode(cardOf("chartWorldMap"), glMap);
    if (sdMapPanel) {
      Array.from(sdMapPanel.children).forEach(function (ch) { glMap.appendChild(ch); });
    }
    addDivider(glMap, "📊 五大区域最新价格天梯 · 跨区套利窗口与监测矩阵");
    moveNode($("#tab-global"), glMap);

    var refChannelCard = $$("#tab-refined .card").find(function (c) {
      return c.textContent && c.textContent.indexOf("数据更新渠道与自动化覆盖矩阵") >= 0;
    });
    moveNode($("#tab-refined"), $("#v2-gl-refined"));
    moveNode($("#sdtab-policy"), $("#v2-gl-policy"));

    var glAnnual = $("#v2-gl-annual");
    moveNode($("#sdtab-annual"), glAnnual);
    moveNode($("#releaseTimelineCard"), glAnnual);

    var glMargins = $("#v2-gl-margins");
    moveNode($("#tab-margins"), glMargins);
    buildVegOilDemandSandbox(glMargins);

    // ==================== ZONE 4: RESEARCH LIBRARY ====================
    // Rename seasonal heatmap button label to match upgraded 5Y seasonal band chart
    $$('[data-rm="heatmap"], [data-ustf-right="heatmap"], [data-ur="heatmap"]').forEach(function (btn) {
      if (btn.textContent && btn.textContent.indexOf("热力") >= 0) btn.textContent = "📊 5年季节性";
    });

    // Relocate duplicate 38-item US Tradeflow master workbench out of US Battlefield drawer into Zone 4 Tab 2 (Quotes & Ledger)
    var usMasterCard = ($("#usTfMasterTableBody") && $("#usTfMasterTableBody").closest(".card")) || null;
    var libQuotes = $("#v2-lib-quotes");
    moveNode($("#tab-daily"), $("#v2-lib-intel"));
    moveNode($("#tab-explorer"), libQuotes);
    if (usMasterCard && libQuotes) {
      var drUsMaster = createDrawer(
        "v2-dr-lib-us-master",
        "🇺🇸 美国生物燃料与原料全量月度实证台账（钻取与 Excel 导出）",
        "原美国战场重复的全量工作台已精简归档至此 · 含 UCO/牛油/菜油/RD/BD/EIA 全部月度序列",
        "点击展开台账",
        async function () {
          if (window.ZpSd) await window.ZpSd.loadTab("us_tradeflow");
        }
      );
      moveNode(usMasterCard, $(".v2-drawer-body", drUsMaster));
      libQuotes.appendChild(drUsMaster);
    }

    var libOw = $("#v2-lib-oilworld");
    var owMod = $("#module-oilworld");
    if (owMod) Array.from(owMod.children).forEach(function (ch) { libOw.appendChild(ch); });

    moveNode($("#trtab-equities"), $("#v2-lib-equities"));

    var libEdu = $("#v2-lib-edu");
    var beHero = $("#module-bioethanol > .be-hero");
    moveNode(beHero, libEdu);
    moveNode($("#be-tab-trading_edu"), libEdu);
    addDivider(libEdu, "🏛️ 美国 45Z 地理围墙税抵与加州 LCFS 碳强度 (CI) 科普对照表");
    var edu45zCard = el("div", "v2-anchor-card anchor-us");
    edu45zCard.id = "v2Edu45zRefCard";
    var edu45zHead = el("div", "v2-anchor-head");
    edu45zHead.appendChild(el("span", "v2-anchor-title", "🏛️ 美国 45Z 清洁燃料税抵 ($/USG) 与加州 LCFS 碳强度 (CI) 核心对照表"));
    edu45zHead.appendChild(el("span", "v2-anchor-tag", "北美本土独享 45Z · 非北美进口归零"));
    edu45zCard.appendChild(edu45zHead);
    edu45zCard.appendChild(makeAnchorTable(
      [
        { text: "原料路径（45Z 地理围墙核心对比）" },
        { text: "北美本土 2026 BD", cls: "r" },
        { text: "北美本土 2026 RD", cls: "r" },
        { text: "非北美进口 45Z", cls: "r" },
        { text: "加州 RD CI", cls: "r" },
        { text: "加州 LCFS 价值", cls: "r" },
        { text: "交易含义" },
      ],
      [
        [{ text: "豆油 Soybean Oil" }, { text: "$0.64/USG", cls: "r pos" }, { text: "$0.53/USG", cls: "r pos" }, { text: "$0.00", cls: "r neg" }, { text: "62.59", cls: "r" }, { text: "23.0¢", cls: "r" }, { text: "剔除 ILUC 后税抵翻倍，筑牢 CBOT 豆油政策底" }],
        [{ text: "菜籽油 Canola Oil" }, { text: "$0.32/USG", cls: "r pos" }, { text: "$0.21/USG", cls: "r pos" }, { text: "$0.00", cls: "r neg" }, { text: "~65.0", cls: "r" }, { text: "~20.0¢", cls: "r" }, { text: "2026 起纳入资格，承接加菜油北美内循环" }],
        [{ text: "牛羊油 Tallow (BFT)" }, { text: "$0.74/USG", cls: "r" }, { text: "$0.64/USG", cls: "r" }, { text: "$0.00", cls: "r neg" }, { text: "40.75", cls: "r" }, { text: "51.6¢", cls: "r" }, { text: "南美/澳牛油丧失 45Z 后，美豆油相对优势骤扩" }],
        [{ text: "餐厨废油 UCO" }, { text: "$0.74/USG", cls: "r" }, { text: "$0.64/USG", cls: "r" }, { text: "$0.00", cls: "r neg" }, { text: "29.12", cls: "r" }, { text: "66.9¢", cls: "r pos" }, { text: "亚洲 UCO 退出美国本土合规池，转向欧洲" }],
        [{ text: "蒸馏玉米油 DCO" }, { text: "$0.85/USG", cls: "r pos" }, { text: "$0.74/USG", cls: "r pos" }, { text: "$0.00", cls: "r neg" }, { text: "33.92", cls: "r" }, { text: "60.6¢", cls: "r pos" }, { text: "全美最高税抵原料，与 CBOT 豆油同步 r=+0.966" }],
      ]
    ));
    libEdu.appendChild(edu45zCard);
    addDivider(libEdu, "⚡ 跨维暗线：豆玉争地 / DCO / 同碳池 / 糖醇传导");
    moveNode($("#be-tab-hidden_lenses"), libEdu);
    addDivider(libEdu, "🔗 乙醇×生柴实证相关性、贸易流与政策壁垒");
    moveNode($("#be-tab-corr_trade"), libEdu);
    if (refChannelCard) {
      addDivider(libEdu, "📡 成品油裂解与全套指标 · 数据更新渠道与自动化覆盖矩阵");
      libEdu.appendChild(refChannelCard);
    }

    buildFocusQaTab($("#v2-lib-qa"));

    // Hide now-emptied legacy module wrappers
    ["module-price", "module-sd", "module-trading", "module-oilworld", "module-bioethanol"].forEach(function (id) {
      var node = document.getElementById(id);
      if (node) {
        node.classList.remove("active");
        node.classList.add("v2-legacy-hidden");
      }
    });

    renderVegOilSignalBar();
    renderThesisTracker();
    renderPolicyAnchors();
    renderRegionalTimelines();
    bindV2Events();
  }

  /* ==================== 5. NAVIGATION & LAZY LOADING ==================== */
  var ZONE_HINTS = {
    cockpit: "当前区域：30秒交易员一眼达驾驶舱 — 政策催化倒计时 · 生柴→三大油脂信号灯 · 美欧亚核心价格/UCO牛油/策略",
    battlefields: "当前区域：四大核心定价战场（美 · 欧 · 东南亚与中国 · 南美）— 政策硬锚 + 首屏 4 图 + 本区域官方发布时间轴 + 抽屉",
    global: "当前区域：全球贸易地图 · 裂解 · 政策与测算 — 全球生物柴油/SAF/原料海运地图前置 · 裂解曲线 · 政策强制掺混与贸易壁垒 · 测算器",
    library: "当前区域：投研资料库 — 日度点评归档 · 180+全量报价检索 · 油世界专题 · 10家上市龙头 · 18条生柴/乙醇科普 · 焦点问答深度复盘",
  };

  async function loadBattlefield(bf) {
    v2State.bf = bf;
    $$("#v2BfTabs .v2-bf-btn").forEach(function (b) { b.classList.toggle("active", b.dataset.v2Bf === bf); });
    $$("#v2-zone-battlefields > .v2-subpanel").forEach(function (p) { p.classList.toggle("active", p.id === ("v2-bf-" + bf)); });

    renderPolicyAnchors();
    renderRegionalTimelines();

    if (bf === "us") {
      if (window.ZpApp) await window.ZpApp.loadTab("us");
      await renderUsForwardRdCard();
      await renderUsWeeklyEiaCard();
    } else if (bf === "eu") {
      if (window.ZpApp) await window.ZpApp.loadTab("europe");
      renderEuForwardMarginCard();
    } else if (bf === "asia") {
      if (window.ZpApp) {
        await window.ZpApp.loadTab("sea");
        await window.ZpApp.loadTab("china");
      }
    } else if (bf === "latam") {
      if (window.ZpApp) await window.ZpApp.loadTab("latam");
    }
    scheduleResize($("#v2-bf-" + bf));
  }

  async function loadGlobalSub(sub) {
    v2State.globalTab = sub;
    $$("#v2GlTabs .v2-bf-btn").forEach(function (b) { b.classList.toggle("active", b.dataset.v2Gl === sub); });
    $$("#v2-zone-global > .v2-subpanel").forEach(function (p) { p.classList.toggle("active", p.id === ("v2-gl-" + sub)); });

    if (sub === "map") {
      if (window.ZpSd) await window.ZpSd.loadTab("map");
      if (window.ZpApp) await window.ZpApp.loadTab("global");
    } else if (sub === "refined") {
      if (window.ZpApp) await window.ZpApp.loadTab("refined");
    } else if (sub === "policy") {
      if (window.ZpSd) await window.ZpSd.loadTab("policy");
    } else if (sub === "annual") {
      if (window.ZpSd) {
        await window.ZpSd.loadTab("annual");
        await window.ZpSd.loadTab("monthly");
      }
    } else if (sub === "margins") {
      if (window.ZpApp) await window.ZpApp.loadTab("margins");
      renderVegOilDemandSandbox();
    }
    scheduleResize($("#v2-gl-" + sub));
  }

  async function loadLibSub(sub) {
    v2State.libTab = sub;
    $$("#v2LibTabs .v2-bf-btn").forEach(function (b) { b.classList.toggle("active", b.dataset.v2Lib === sub); });
    $$("#v2-zone-library > .v2-subpanel").forEach(function (p) { p.classList.toggle("active", p.id === ("v2-lib-" + sub)); });

    if (sub === "intel") {
      if (window.ZpApp) await window.ZpApp.loadTab("daily");
    } else if (sub === "quotes") {
      if (window.ZpApp) await window.ZpApp.loadTab("explorer");
    } else if (sub === "oilworld") {
      if (window.ZpSd && typeof window.ZpSd.loadOilWorld === "function") await window.ZpSd.loadOilWorld();
    } else if (sub === "equities") {
      if (typeof window.loadTradingModule === "function") await window.loadTradingModule("equities");
    } else if (sub === "edu") {
      await ensureBioethanolLoaded(["trading_edu", "hidden_lenses", "corr_trade"]);
    } else if (sub === "qa") {
      renderFocusQaCharts();
    }
    scheduleResize($("#v2-lib-" + sub));
  }

  async function activateZone(zone) {
    v2State.zone = zone;
    $$("#moduleSwitcher .module-btn").forEach(function (b) { b.classList.toggle("active", b.dataset.v2Zone === zone); });

    var cockpit = $("#module-cockpit");
    if (cockpit) cockpit.classList.toggle("active", zone === "cockpit");
    $$(".v2-zone").forEach(function (z) { z.classList.toggle("active", z.id === ("v2-zone-" + zone)); });

    var hint = $("#moduleHintText");
    if (hint && ZONE_HINTS[zone]) hint.textContent = ZONE_HINTS[zone];

    if (zone === "cockpit") {
      renderVegOilSignalBar();
      renderThesisTracker();
      if (typeof window.loadCockpitModule === "function") await window.loadCockpitModule();
    } else if (zone === "battlefields") {
      await loadBattlefield(v2State.bf);
    } else if (zone === "global") {
      await loadGlobalSub(v2State.globalTab);
    } else if (zone === "library") {
      await loadLibSub(v2State.libTab);
    }
  }

  async function navigateV2(opts) {
    if (!opts) return;
    if (opts.zone === "battlefields" && opts.bf) v2State.bf = opts.bf;
    if (opts.zone === "global" && opts.sub) v2State.globalTab = opts.sub;
    if (opts.zone === "library" && opts.sub) v2State.libTab = opts.sub;
    if (opts.zone) await activateZone(opts.zone);
    if (opts.drawer) {
      var det = document.getElementById(opts.drawer);
      if (det) {
        det.open = true;
        det.dispatchEvent(new Event("toggle"));
        setTimeout(function () { det.scrollIntoView({ behavior: "smooth", block: "start" }); }, 120);
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function bindV2Events() {
    var sw = $("#moduleSwitcher");
    if (sw) {
      sw.addEventListener("click", function (e) {
        var btn = e.target.closest(".module-btn[data-v2-zone]");
        if (!btn) return;
        e.stopImmediatePropagation();
        activateZone(btn.dataset.v2Zone);
      }, true);
    }

    var bfTabs = $("#v2BfTabs");
    if (bfTabs) {
      bfTabs.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-v2-bf]");
        if (btn) loadBattlefield(btn.dataset.v2Bf);
      });
    }

    var glTabs = $("#v2GlTabs");
    if (glTabs) {
      glTabs.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-v2-gl]");
        if (btn) loadGlobalSub(btn.dataset.v2Gl);
      });
    }

    var libTabs = $("#v2LibTabs");
    if (libTabs) {
      libTabs.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-v2-lib]");
        if (btn) loadLibSub(btn.dataset.v2Lib);
      });
    }

    var euFwdSw = $("#v2EuFwdSwitch");
    if (euFwdSw) {
      euFwdSw.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-eufwd]");
        if (!btn) return;
        $$("#v2EuFwdSwitch .seg-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        v2State.euFwdMode = btn.getAttribute("data-eufwd");
        renderEuForwardMarginCard();
      });
    }

    var usFwdSw = $("#v2UsFwdSwitch");
    if (usFwdSw) {
      usFwdSw.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-usfwd]");
        if (!btn) return;
        $$("#v2UsFwdSwitch .seg-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        v2State.usFwdMode = btn.getAttribute("data-usfwd");
        renderUsForwardRdCard();
      });
    }

    var usWkSw = $("#v2UsWeeklySwitch");
    if (usWkSw) {
      usWkSw.addEventListener("click", function (e) {
        var btn = e.target.closest("[data-uswk]");
        if (!btn) return;
        $$("#v2UsWeeklySwitch .seg-btn").forEach(function (b) { b.classList.remove("active"); });
        btn.classList.add("active");
        v2State.usWeeklyKey = btn.getAttribute("data-uswk");
        renderUsWeeklyEiaCard();
      });
    }

    $$(".pill-btn[data-range]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        setTimeout(function () {
          if (v2State.zone === "battlefields") loadBattlefield(v2State.bf);
          else if (v2State.zone === "global") loadGlobalSub(v2State.globalTab);
        }, 80);
      });
    });

    window.addEventListener("zp:overview-ready", function () {
      renderVegOilSignalBar();
      renderThesisTracker();
      renderPolicyAnchors();
      renderRegionalTimelines();
    });

    window.jumpToBoard = async function (mod, subTab) {
      if (mod === "cockpit") return navigateV2({ zone: "cockpit" });
      if (mod === "price") {
        if (subTab === "us") return navigateV2({ zone: "battlefields", bf: "us" });
        if (subTab === "europe") return navigateV2({ zone: "battlefields", bf: "eu" });
        if (subTab === "sea" || subTab === "china") return navigateV2({ zone: "battlefields", bf: "asia" });
        if (subTab === "latam") return navigateV2({ zone: "battlefields", bf: "latam" });
        if (subTab === "refined") return navigateV2({ zone: "global", sub: "refined" });
        if (subTab === "global") return navigateV2({ zone: "global", sub: "map" });
        if (subTab === "margins") return navigateV2({ zone: "global", sub: "margins" });
        if (subTab === "daily") return navigateV2({ zone: "library", sub: "intel" });
        if (subTab === "explorer") return navigateV2({ zone: "library", sub: "quotes" });
        return navigateV2({ zone: "battlefields", bf: "us" });
      }
      if (mod === "trading") {
        if (subTab === "cbot") return navigateV2({ zone: "battlefields", bf: "us", drawer: "v2-dr-us-tr" });
        if (subTab === "eu") return navigateV2({ zone: "battlefields", bf: "eu", drawer: "v2-dr-eu-tr" });
        if (subTab === "dce") return navigateV2({ zone: "battlefields", bf: "asia", drawer: "v2-dr-asia-tr" });
        if (subTab === "equities") return navigateV2({ zone: "library", sub: "equities" });
        return navigateV2({ zone: "battlefields", bf: "us", drawer: "v2-dr-us-tr" });
      }
      if (mod === "sd") {
        if (subTab === "us_tradeflow") return navigateV2({ zone: "battlefields", bf: "us", drawer: "v2-dr-us-tf" });
        if (subTab === "monthly") return navigateV2({ zone: "battlefields", bf: "us", drawer: "v2-dr-us-sd" });
        if (subTab === "annual") return navigateV2({ zone: "global", sub: "annual" });
        if (subTab === "policy") return navigateV2({ zone: "global", sub: "policy" });
        return navigateV2({ zone: "global", sub: "map" });
      }
      if (mod === "oilworld") return navigateV2({ zone: "library", sub: "oilworld" });
      if (mod === "bioethanol") {
        if (subTab === "us_chain") return navigateV2({ zone: "battlefields", bf: "us", drawer: "v2-dr-us-tr" });
        if (subTab === "br_global") return navigateV2({ zone: "battlefields", bf: "latam", drawer: "v2-dr-latam-eth" });
        return navigateV2({ zone: "library", sub: "edu" });
      }
      return navigateV2({ zone: "cockpit" });
    };

    window.ZpDeskV2 = {
      navigate: navigateV2,
      refreshAnchors: renderPolicyAnchors,
      refreshTimelines: renderRegionalTimelines,
      refreshOilSignals: renderVegOilSignalBar,
    };
  }

  try {
    buildDeskV2();
  } catch (err) {
    console.error("Desk V2 init failed:", err);
  }
})();
