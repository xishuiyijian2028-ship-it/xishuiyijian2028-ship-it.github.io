/* ==========================================================================
   Global ECharts Anti-Overlap & Layout Hygiene Guard
   Non-destructively wraps echarts.init() -> inst.setOption() so data labels,
   axis ticks, legends, and yAxis unit titles never collide across any chart.
   ========================================================================== */
(function () {
  "use strict";
  if (!window.echarts || typeof window.echarts.init !== "function" || window.echarts.__zpPolished) return;

  function toArray(x) {
    if (!x) return [];
    return Array.isArray(x) ? x : [x];
  }

  function polishOption(opt) {
    if (!opt || typeof opt !== "object") return opt;
    try {
      const seriesArr = toArray(opt.series);
      const isGeoOnly = seriesArr.length > 0 && seriesArr.every((s) => s && (s.type === "lines" || s.type === "effectScatter" || s.type === "map" || s.coordinateSystem === "geo"));
      if (isGeoOnly) return opt;

      // 1. Prevent colliding bar / line / scatter / pie data labels
      seriesArr.forEach((s) => {
        if (!s || typeof s !== "object") return;
        if (s.type === "heatmap" || s.type === "custom" || s.type === "map") return;
        if (s.label && s.label.show && !s.labelLayout) {
          s.labelLayout = { hideOverlap: true };
        }
        if (s.markPoint && s.markPoint.data && !s.markPoint.labelLayout) {
          s.markPoint.labelLayout = { hideOverlap: true };
        }
      });

      // 2. Prevent colliding axis ticks & give yAxis unit names breathing room
      const xAxes = toArray(opt.xAxis);
      const yAxes = toArray(opt.yAxis);
      let hasYName = false;
      let hasRightY = yAxes.length > 1;
      let hasCategoryX = false;

      xAxes.forEach((ax) => {
        if (!ax || typeof ax !== "object") return;
        if (!ax.type || ax.type === "category") hasCategoryX = true;
        ax.axisLabel = Object.assign({ hideOverlap: true }, ax.axisLabel || {});
        if (ax.axisLabel.hideOverlap === undefined) ax.axisLabel.hideOverlap = true;
      });

      yAxes.forEach((ay, idx) => {
        if (!ay || typeof ay !== "object") return;
        if (ay.name) {
          hasYName = true;
          if (ay.nameGap === undefined || ay.nameGap < 10) ay.nameGap = 11;
          ay.nameTextStyle = Object.assign({ align: idx === 0 ? "left" : "right" }, ay.nameTextStyle || {});
        }
        ay.axisLabel = Object.assign({ hideOverlap: true }, ay.axisLabel || {});
        if (ay.axisLabel.hideOverlap === undefined) ay.axisLabel.hideOverlap = true;
      });

      // 3. Ensure safe grid padding so legend/yAxis-name and rightmost dates never clip
      if (opt.grid && !Array.isArray(opt.grid)) {
        const g = opt.grid;
        const hasTopLegend = opt.legend && !Array.isArray(opt.legend) && opt.legend.show !== false && opt.legend.bottom === undefined;
        if (hasTopLegend && hasYName && typeof g.top === "number" && g.top < 52) {
          g.top = 54;
        }
        if (hasCategoryX && !hasRightY && typeof g.right === "number" && g.right < 30) {
          g.right = 34;
        }
      }
    } catch (e) {
      // Never block chart rendering
    }
    return opt;
  }

  const origInit = window.echarts.init.bind(window.echarts);
  window.echarts.init = function () {
    const inst = origInit.apply(window.echarts, arguments);
    if (inst && typeof inst.setOption === "function" && !inst.__zpSetOptWrapped) {
      const origSetOption = inst.setOption.bind(inst);
      inst.setOption = function (option, notMerge, lazyUpdate) {
        return origSetOption(polishOption(option), notMerge, lazyUpdate);
      };
      inst.__zpSetOptWrapped = true;
    }
    return inst;
  };
  window.echarts.__zpPolished = true;
})();
