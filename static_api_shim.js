/* Static Cloud Mode API Shim — zero-backend support for GitHub Pages / Cloudflare Pages / Vercel */
(function () {
  "use strict";
  const curScript = document.currentScript;
  const BASE_URL = curScript ? new URL("./", curScript.src).href : new URL("./", window.location.href).href;
  const origFetch = window.fetch.bind(window);
  const cache = {};

  function resolveRel(path) {
    return new URL(path.replace(/^\/+/, ""), BASE_URL).href;
  }

  async function loadJson(relPath) {
    if (!cache[relPath]) {
      cache[relPath] = origFetch(resolveRel(relPath)).then((r) => r.json());
    }
    return cache[relPath];
  }

  function jsonResponse(obj, status = 200) {
    return new Response(JSON.stringify(obj), {
      status,
      headers: { "Content-Type": "application/json; charset=utf-8" },
    });
  }

  function calcStats(vals) {
    const clean = vals.filter((v) => v !== null && v !== undefined && !isNaN(v)).sort((a, b) => a - b);
    const n = clean.length;
    if (!n) return { min: null, max: null, median: null, p10: null, p90: null, pctl: null, count: 0 };
    const mid = clean[Math.floor(n / 2)];
    const p10 = clean[Math.min(n - 1, Math.floor(n * 0.1))];
    const p90 = clean[Math.min(n - 1, Math.floor(n * 0.9))];
    const last = vals.filter((v) => v !== null && v !== undefined && !isNaN(v)).slice(-1)[0];
    const below = clean.filter((x) => x <= last).length;
    return {
      min: Number(clean[0].toFixed(2)),
      max: Number(clean[n - 1].toFixed(2)),
      median: Number(mid.toFixed(2)),
      p10: Number(p10.toFixed(2)),
      p90: Number(p90.toFixed(2)),
      pctl: Number(((below / n) * 100).toFixed(1)),
      count: n,
    };
  }

  function rangeCutoff(maxDate, rng) {
    if (!maxDate || rng === "all") return "2000-01-01";
    const dt = new Date(maxDate + "T00:00:00Z");
    const daysMap = { "1m": 32, "3m": 95, "6m": 186, "1y": 366, "3y": 1098, "5y": 1830 };
    const days = daysMap[rng] || 366;
    dt.setUTCDate(dt.getUTCDate() - days);
    return dt.toISOString().slice(0, 10);
  }

  async function handleSeries(params) {
    const codes = (params.get("codes") || "").split(",").map((s) => s.trim()).filter(Boolean);
    const rng = params.get("range") || "all";
    const um = params.get("unit_mode") || "native";
    if (!codes.length) return jsonResponse({ dates: [], series: {} });

    const bundle = await loadJson("static_api/series_all.json");
    const cutoff = rangeCutoff(bundle.max_date, rng);
    const metaMap = bundle.meta || {};
    const allSeries = bundle.series || {};

    const dateSet = new Set();
    const filteredByCode = {};
    for (const c of codes) {
      const pts = (allSeries[c] || []).filter((p) => p[0] >= cutoff);
      filteredByCode[c] = pts;
      for (const p of pts) dateSet.add(p[0]);
    }
    const dates = Array.from(dateSet).sort();
    const dIdx = {};
    dates.forEach((d, i) => { dIdx[d] = i; });

    const seriesOut = {};
    for (const c of codes) {
      if (!metaMap[c]) continue;
      const arr = new Array(dates.length).fill(null);
      const rawVals = [];
      let lastChg = null;
      let lastDt = null;
      for (const p of filteredByCode[c] || []) {
        // p = [date, mid, chg, usd_t]
        const val = um === "usd_t" && p[3] !== null && p[3] !== undefined ? p[3] : p[1];
        if (val !== null && val !== undefined) {
          arr[dIdx[p[0]]] = Number(Number(val).toFixed(2));
          rawVals.push(val);
          lastChg = p[2];
          lastDt = p[0];
        }
      }
      seriesOut[c] = {
        meta: metaMap[c],
        values: arr,
        latest: rawVals.length ? Number(rawVals[rawVals.length - 1].toFixed(2)) : null,
        latest_date: lastDt,
        chg: lastChg !== null && lastChg !== undefined ? Number(Number(lastChg).toFixed(2)) : null,
        stats: calcStats(rawVals),
      };
    }
    return jsonResponse({ dates, series: seriesOut, range: rng, unit_mode: um });
  }

  async function handleQuotes(params) {
    const qAll = await loadJson("static_api/quotes_recent.json");
    const region = params.get("region") || "ALL";
    const category = params.get("category") || "ALL";
    const code = params.get("code") || "ALL";
    const kw = (params.get("keyword") || "").trim().toLowerCase();
    const df = (params.get("date_from") || "").trim();
    const dt = (params.get("date_to") || "").trim();
    const page = Math.max(1, parseInt(params.get("page") || "1", 10) || 1);
    const pageSize = Math.min(200, Math.max(10, parseInt(params.get("page_size") || "60", 10) || 60));

    let rows = qAll.rows || [];
    rows = rows.filter((r) => {
      if (region !== "ALL" && r.region !== region) return false;
      if (category !== "ALL" && r.category !== category) return false;
      if (code !== "ALL" && r.code !== code) return false;
      if (df && r.trade_date < df) return false;
      if (dt && r.trade_date > dt) return false;
      if (kw) {
        const hay = `${r.name_zh || ""} ${r.name_en || ""} ${r.code || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
    const total = rows.length;
    const start = (page - 1) * pageSize;
    return jsonResponse({ total, page, page_size: pageSize, rows: rows.slice(start, start + pageSize) });
  }

  async function handleNews(params) {
    const nAll = await loadJson("static_api/news_all.json");
    const region = params.get("region") || "ALL";
    const kw = (params.get("keyword") || "").trim().toLowerCase();
    const limit = Math.min(300, Math.max(10, parseInt(params.get("limit") || "90", 10) || 90));
    let rows = (nAll.rows || []).filter((r) => {
      if (region !== "ALL" && r.region !== region) return false;
      if (kw) {
        const hay = `${r.headline || ""} ${r.summary || ""}`.toLowerCase();
        if (!hay.includes(kw)) return false;
      }
      return true;
    });
    return jsonResponse({ total: rows.length, rows: rows.slice(0, limit) });
  }

  window.fetch = async function (input, init) {
    const rawUrl = typeof input === "string" ? input : (input && input.url) || "";
    let u;
    try {
      u = new URL(rawUrl, window.location.href);
    } catch (e) {
      return origFetch(input, init);
    }
    const p = u.pathname;
    if (p.endsWith("/api/overview")) return jsonResponse(await loadJson("static_api/overview.json"));
    if (p.endsWith("/api/arbs")) return jsonResponse(await loadJson("static_api/arbs.json"));
    if (p.endsWith("/api/swaps")) return jsonResponse(await loadJson("static_api/swaps.json"));
    if (p.endsWith("/api/sd_overview")) return jsonResponse(await loadJson("static_api/sd_overview.json"));
    if (p.endsWith("/api/trading_overview")) return jsonResponse(await loadJson("static_api/trading_overview.json"));
    if (p.endsWith("/api/series")) return handleSeries(u.searchParams);
    if (p.endsWith("/api/quotes")) return handleQuotes(u.searchParams);
    if (p.endsWith("/api/news")) return handleNews(u.searchParams);
    if (p.endsWith("/api/track")) return jsonResponse({ ok: true });
    if (p.endsWith("/api/rebuild")) return jsonResponse({ ok: false, error: "云端24小时静态版不支持在线重建，请在本机同步后重新发布。" });

    // Rewrite root-relative static assets (e.g. /world.json, /briefings/..., /us_tradeflow.json) for subpath hosting
    if (typeof input === "string" && input.startsWith("/") && !input.startsWith("//")) {
      return origFetch(resolveRel(input), init);
    }
    return origFetch(input, init);
  };

  // Disable sendBeacon tracking silently & hide owner-only local buttons in cloud mode
  if (navigator.sendBeacon) {
    const origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      if (String(url).includes("/api/track")) return true;
      return origBeacon(url, data);
    };
  }
  document.addEventListener("DOMContentLoaded", () => {
    const btnRebuild = document.getElementById("btnRebuild");
    if (btnRebuild) btnRebuild.style.display = "none";
    document.querySelectorAll("a[href^='/exports/']").forEach((a) => {
      a.setAttribute("href", resolveRel(a.getAttribute("href")));
    });
  });
})();
