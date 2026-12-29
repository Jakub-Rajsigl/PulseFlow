(function (global) {
  const CATEGORY_COLORS = {
    'Práce / Studium': '#06b6d4',
    Hry: '#f43f5e',
    'Zábava / Videa': '#f59e0b',
    'Sociální sítě': '#d946ef',
    Komunikace: '#10b981',
    Ostatní: '#8b5cf6',
  };

  function formatDuration(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    const rem = s % 60;
    if (h > 0) return `${h}h ${m}m`;
    if (m > 0) return `${m}m ${rem}s`;
    return `${rem}s`;
  }

  function formatDurationCompact(sec) {
    const s = Math.max(0, Math.floor(sec));
    const h = Math.floor(s / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (h > 0) return `${h} h ${m} min`;
    if (m > 0) return `${m} min`;
    return '< 1 min';
  }

  function showTooltip(e, html) {
    const tip = document.getElementById('chart-tooltip');
    if (!tip) return;
    tip.innerHTML = html;
    tip.classList.remove('hidden');
    tip.style.left = `${e.clientX + 12}px`;
    tip.style.top = `${e.clientY + 12}px`;
  }

  function hideTooltip() {
    const tip = document.getElementById('chart-tooltip');
    if (tip) tip.classList.add('hidden');
  }

  function renderDonut(container, breakdown, totalSeconds) {
    if (!breakdown.length || totalSeconds <= 0) {
      container.innerHTML = '<div style="text-align:center;padding:48px 0;color:var(--text-muted);font-size:13px;">Zatím žádná data.</div>';
      return;
    }

    const size = 210;
    const cx = size / 2;
    const cy = size / 2;
    const r = 72;
    const circ = 2 * Math.PI * r;
    let offset = 0;

    const slices = breakdown.map((item) => {
      const frac = item.durationSeconds / totalSeconds;
      const len = frac * circ;
      const gap = breakdown.length > 1 ? 3 : 0;
      const dash = `${Math.max(1, len - gap)} ${circ}`;
      const curOffset = -offset;
      offset += len;
      const pct = Math.round(frac * 100);
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${CATEGORY_COLORS[item.category] || '#64748b'}"
        stroke-width="24" stroke-dasharray="${dash}" stroke-dashoffset="${curOffset}"
        class="donut-slice" data-cat="${item.category}" data-sec="${item.durationSeconds}" data-pct="${pct}"
        style="cursor:pointer;transition:opacity 0.2s;" />`;
    });

    container.innerHTML = `
      <div style="position:relative;width:${size}px;height:${size}px;margin:0 auto;">
        <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg);">
          ${slices.join('')}
        </svg>
        <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;pointer-events:none;">
          <span style="font-size:10px;text-transform:uppercase;letter-spacing:0.08em;color:var(--text-muted);font-weight:700;">Celkem</span>
          <span style="font-size:15px;font-weight:800;">${formatDurationCompact(totalSeconds)}</span>
        </div>
      </div>
    `;

    container.querySelectorAll('.donut-slice').forEach((el) => {
      el.addEventListener('mousemove', (e) => {
        const cat = el.getAttribute('data-cat');
        const sec = Number(el.getAttribute('data-sec'));
        const pct = el.getAttribute('data-pct');
        showTooltip(e, `<strong>${cat}</strong><br>${formatDuration(sec)} (${pct} %)`);
      });
      el.addEventListener('mouseleave', hideTooltip);
    });
  }

  function renderBarChart(container, history, onSelectDate) {
    if (!history.length) {
      container.innerHTML = '<div style="text-align:center;padding:48px 0;color:var(--text-muted);">Žádná data.</div>';
      return;
    }

    const w = 720;
    const h = 230;
    const padL = 38;
    const padB = 28;
    const padT = 12;
    const chartH = h - padB - padT;
    const maxMin = Math.max(30, ...history.map((d) => Math.ceil(d.totalSeconds / 60)));
    const barSlot = (w - padL - 10) / history.length;
    const barW = Math.max(6, Math.min(32, barSlot * 0.62));

    const bars = history.map((d, idx) => {
      const x = padL + idx * barSlot + (barSlot - barW) / 2;
      const pMin = d.productiveSeconds / 60;
      const nMin = d.neutralSeconds / 60;
      const uMin = d.unproductiveSeconds / 60;

      const pH = (pMin / maxMin) * chartH;
      const nH = (nMin / maxMin) * chartH;
      const uH = (uMin / maxMin) * chartH;

      const yP = padT + chartH - pH;
      const yN = yP - nH;
      const yU = yN - uH;

      const dt = new Date(d.date + 'T00:00:00');
      const lbl = dt.toLocaleDateString('cs-CZ', { day: 'numeric', month: 'numeric' });
      const showLbl = history.length <= 14 || idx % 3 === 0 || idx === history.length - 1;

      return `
        <g class="bar-col" data-date="${d.date}" data-p="${Math.round(pMin)}" data-n="${Math.round(nMin)}" data-u="${Math.round(uMin)}" style="cursor:pointer;">
          <rect x="${x}" y="${yP}" width="${barW}" height="${pH}" fill="#6366f1" />
          <rect x="${x}" y="${yN}" width="${barW}" height="${nH}" fill="#10b981" />
          <rect x="${x}" y="${yU}" width="${barW}" height="${uH}" rx="3" fill="#ef4444" />
          ${showLbl ? `<text x="${x + barW / 2}" y="${h - 8}" text-anchor="middle" font-size="10" fill="#94a3b8">${lbl}</text>` : ''}
        </g>
      `;
    });

    container.innerHTML = `
      <svg viewBox="0 0 ${w} ${h}" style="width:100%;height:240px;">
        <line x1="${padL}" y1="${padT}" x2="${padL}" y2="${padT + chartH}" stroke="rgba(148,163,184,0.25)" />
        <line x1="${padL}" y1="${padT + chartH}" x2="${w - 10}" y2="${padT + chartH}" stroke="rgba(148,163,184,0.25)" />
        <text x="${padL - 6}" y="${padT + 10}" text-anchor="end" font-size="10" fill="#94a3b8">${maxMin}m</text>
        <text x="${padL - 6}" y="${padT + chartH}" text-anchor="end" font-size="10" fill="#94a3b8">0</text>
        ${bars.join('')}
      </svg>
    `;

    container.querySelectorAll('.bar-col').forEach((el) => {
      el.addEventListener('mousemove', (e) => {
        const dt = el.getAttribute('data-date');
        const p = el.getAttribute('data-p');
        const n = el.getAttribute('data-n');
        const u = el.getAttribute('data-u');
        showTooltip(e, `<strong>${dt}</strong><br>Produktivní: ${p} min<br>Komunikace/Ost.: ${n} min<br>Neproduktivní: ${u} min`);
      });
      el.addEventListener('mouseleave', hideTooltip);
      el.addEventListener('click', () => {
        const dt = el.getAttribute('data-date');
        if (dt && onSelectDate) onSelectDate(dt);
      });
    });
  }

  function renderTimelineStrip(container, segments) {
    if (!container) return;
    if (!segments || !segments.length) {
      container.innerHTML = '<div style="font-size:12px;color:var(--text-muted);">Zatím žádné dnešní bloky na časové ose.</div>';
      return;
    }

    const totalMs = segments.reduce((s, seg) => s + Math.max(1000, seg.endTs - seg.startTs), 0);
    const fmtTime = (ts) => new Date(ts).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });

    const blocks = segments.map((seg) => {
      const durMs = Math.max(1000, seg.endTs - seg.startTs);
      const flexGrow = Math.max(1, Math.round((durMs / totalMs) * 1000));
      const color = CATEGORY_COLORS[seg.category] || '#8b5cf6';
      const range = `${fmtTime(seg.startTs)} – ${fmtTime(seg.endTs)}`;
      return `<div class="timeline-seg" style="flex:${flexGrow} 1 0%;background:${color};"
        data-range="${range}" data-app="${seg.appName}" data-cat="${seg.category}"></div>`;
    });

    container.innerHTML = `
      <div class="timeline-strip">${blocks.join('')}</div>
      <div style="display:flex;justify-content:space-between;font-size:11px;color:var(--text-muted);margin-top:6px;">
        <span>${fmtTime(segments[0].startTs)}</span>
        <span>Najeďte na blok pro detail</span>
        <span>${fmtTime(segments[segments.length - 1].endTs)}</span>
      </div>
    `;

    container.querySelectorAll('.timeline-seg').forEach((el) => {
      el.addEventListener('mousemove', (e) => {
        showTooltip(
          e,
          `<strong>${el.getAttribute('data-app')}</strong><br>${el.getAttribute('data-range')} • ${el.getAttribute('data-cat')}`
        );
      });
      el.addEventListener('mouseleave', hideTooltip);
    });
  }

  global.PulseCharts = {
    CATEGORY_COLORS,
    formatDuration,
    formatDurationCompact,
    renderDonut,
    renderBarChart,
    renderTimelineStrip,
  };
})(window);
