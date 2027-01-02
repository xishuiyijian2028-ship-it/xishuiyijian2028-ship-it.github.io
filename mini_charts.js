/* Zero-dependency Canvas fallback if CDN ECharts is offline */
window.MiniCharts = (function () {
  function ensureCanvas(dom) {
    dom.innerHTML = "";
    const c = document.createElement("canvas");
    const dpr = window.devicePixelRatio || 1;
    const w = dom.clientWidth || 600;
    const h = dom.clientHeight || 360;
    c.width = w * dpr;
    c.height = h * dpr;
    c.style.width = w + "px";
    c.style.height = h + "px";
    dom.appendChild(c);
    const ctx = c.getContext("2d");
    ctx.scale(dpr, dpr);
    return { ctx, w, h };
  }

  function renderFallback(dom, option) {
    const { ctx, w, h } = ensureCanvas(dom);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, w, h);
    const series = (option.series || []).filter(s => s && s.data && s.data.length);
    if (!series.length) {
      ctx.fillStyle = "#64748b";
      ctx.font = "13px Microsoft YaHei, sans-serif";
      ctx.fillText("暂无符合筛选条件的数据", w / 2 - 70, h / 2);
      return;
    }

    const isHorizBar = Array.isArray(option.yAxis) ? option.yAxis[0]?.type === "category" : option.yAxis?.type === "category";
    const pad = { top: 34, right: 32, bottom: 38, left: isHorizBar ? 140 : 62 };
    const pw = w - pad.left - pad.right;
    const ph = h - pad.top - pad.bottom;

    if (isHorizBar) {
      const cats = (Array.isArray(option.yAxis) ? option.yAxis[0].data : option.yAxis.data) || [];
      const vals = series[0].data.map(d => (typeof d === "object" && d !== null ? d.value : d));
      const minV = Math.min(0, ...vals.filter(v => v != null));
      const maxV = Math.max(0, ...vals.filter(v => v != null));
      const span = (maxV - minV) || 1;
      const x0 = pad.left + ((0 - minV) / span) * pw;
      const rowH = ph / Math.max(1, cats.length);

      ctx.strokeStyle = "#cbd5e1";
      ctx.beginPath(); ctx.moveTo(x0, pad.top); ctx.lineTo(x0, pad.top + ph); ctx.stroke();

      cats.forEach((cat, i) => {
        const v = vals[i];
        if (v == null) return;
        const y = pad.top + i * rowH + rowH * 0.18;
        const bh = Math.max(6, rowH * 0.64);
        const x1 = pad.left + ((v - minV) / span) * pw;
        const col = series[0].data[i]?.itemStyle?.color || (v >= 0 ? "#163a5f" : "#15803d");
        ctx.fillStyle = col;
        ctx.fillRect(Math.min(x0, x1), y, Math.max(2, Math.abs(x1 - x0)), bh);
        ctx.fillStyle = "#334155";
        ctx.font = "11px Microsoft YaHei, sans-serif";
        ctx.textAlign = "right";
        ctx.fillText(String(cat), pad.left - 8, y + bh * 0.78);
        ctx.textAlign = v >= 0 ? "left" : "right";
        ctx.fillText(Math.round(v), x1 + (v >= 0 ? 4 : -4), y + bh * 0.78);
      });
      return;
    }

    const xCats = (Array.isArray(option.xAxis) ? option.xAxis[0]?.data : option.xAxis?.data) || [];
    let allY = [];
    series.forEach(s => {
      if ((s.yAxisIndex || 0) === 0 && s.type !== "scatter") {
        s.data.forEach(d => {
          const val = Array.isArray(d) ? d[1] : (typeof d === "object" && d !== null ? d.value : d);
          if (typeof val === "number" && !isNaN(val)) allY.push(val);
        });
      }
    });
    if (!allY.length) return;
    let minY = Math.min(...allY), maxY = Math.max(...allY);
    const margin = (maxY - minY) * 0.08 || 10;
    minY -= margin; maxY += margin;

    ctx.strokeStyle = "#e2e8f0"; ctx.fillStyle = "#64748b";
    ctx.font = "11px Segoe UI, sans-serif"; ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const gy = pad.top + (ph * i) / 4;
      const gv = maxY - ((maxY - minY) * i) / 4;
      ctx.beginPath(); ctx.moveTo(pad.left, gy); ctx.lineTo(pad.left + pw, gy); ctx.stroke();
      ctx.fillText(Math.round(gv), pad.left - 6, gy + 4);
    }

    const palette = ["#163a5f", "#d93025", "#2563eb", "#0d9488", "#d97706", "#7c3aed", "#db2777", "#15803d"];
    let lx = pad.left;
    series.forEach((s, si) => {
      if ((s.yAxisIndex || 0) !== 0 || s.type === "scatter") return;
      const col = s.itemStyle?.color || s.lineStyle?.color || palette[si % palette.length];
      ctx.strokeStyle = col; ctx.fillStyle = col; ctx.lineWidth = 1.8;
      ctx.fillRect(lx, 10, 10, 8);
      ctx.fillStyle = "#334155"; ctx.textAlign = "left";
      ctx.fillText(s.name || "", lx + 14, 18);
      lx += (s.name || "").length * 11 + 28;

      if (s.type === "bar") {
        const bw = Math.max(2, pw / Math.max(1, s.data.length) * 0.6);
        s.data.forEach((d, i) => {
          const v = typeof d === "object" && d !== null ? d.value : d;
          if (v == null) return;
          const x = pad.left + (i / Math.max(1, s.data.length - 1)) * pw;
          const y = pad.top + ((maxY - v) / (maxY - minY)) * ph;
          const y0 = pad.top + ((maxY - Math.max(minY, Math.min(maxY, 0))) / (maxY - minY)) * ph;
          ctx.fillStyle = col;
          ctx.fillRect(x - bw / 2, Math.min(y, y0), bw, Math.abs(y - y0));
        });
      } else {
        ctx.beginPath();
        let started = false;
        s.data.forEach((d, i) => {
          const v = Array.isArray(d) ? d[1] : (typeof d === "object" && d !== null ? d.value : d);
          if (v == null || isNaN(v)) { started = false; return; }
          const x = pad.left + (i / Math.max(1, s.data.length - 1)) * pw;
          const y = pad.top + ((maxY - v) / (maxY - minY)) * ph;
          if (!started) { ctx.moveTo(x, y); started = true; } else { ctx.lineTo(x, y); }
        });
        ctx.stroke();
      }
    });

    ctx.fillStyle = "#64748b"; ctx.textAlign = "center";
    const step = Math.max(1, Math.floor(xCats.length / 6));
    for (let i = 0; i < xCats.length; i += step) {
      const x = pad.left + (i / Math.max(1, xCats.length - 1)) * pw;
      ctx.fillText(String(xCats[i]), x, pad.top + ph + 18);
    }
  }

  return {
    init(dom) {
      return {
        _opt: null,
        setOption(opt) { this._opt = opt; renderFallback(dom, opt); },
        resize() { if (this._opt) renderFallback(dom, this._opt); },
        dispose() { dom.innerHTML = ""; }
      };
    }
  };
})();
