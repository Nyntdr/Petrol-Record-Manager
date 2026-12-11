/**
 * FuelTrack - UI & View Rendering Module
 * Manages view switching, card rendering, responsive SVG charts,
 * themes, toast notifications, and modal dialogs.
 */
'use strict';

/**
 * Render the Dashboard view with statistics, extremes, and spending chart
 */
function renderDashboard() {
  const container = document.getElementById('dashboard-content');
  const calcRecords = computeCalculatedRecords(records);

  // Empty state if fewer than 2 records
  if (calcRecords.length < 2) {
    const totalSpentSoFar = records.reduce((sum, r) => sum + (Number(r.totalCost) || 0), 0);

    container.innerHTML = `
      <div class="hero-stat-card">
        <div class="hero-label">Total Fuel Expenditure</div>
        <div class="hero-value">${formatCurrency(totalSpentSoFar)}</div>
        <div class="hero-sub">
          <span>${records.length} fill-up logged</span>
        </div>
      </div>

      <div class="empty-state">
        <div class="empty-state-icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>
          </svg>
        </div>
        <h3 class="empty-state-title">Awaiting Second Fill-Up</h3>
        <p class="empty-state-desc">
          Log at least 2 sequential fill-ups to unlock trip distance, running cost, and fuel efficiency trends.
        </p>
        <button type="button" class="btn btn-primary" onclick="switchView('add')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          ${records.length === 0 ? 'Log First Fill-Up' : 'Log Next Fill-Up'}
        </button>
        ${records.length === 0 ? `
          <div style="margin-top: 14px;">
            <button type="button" class="chip-btn" onclick="loadSampleData()" style="padding:6px 14px; font-weight:600;">
              Or Load Demo Data
            </button>
          </div>
        ` : ''}
      </div>
    `;
    return;
  }

  // Calculations for 2+ records
  const totalCost = calcRecords.reduce((sum, r) => sum + r.totalCost, 0);
  const totalVolume = calcRecords.reduce((sum, r) => sum + r.volume, 0);
  const firstOdo = calcRecords[0].odometer;
  const latestOdo = calcRecords[calcRecords.length - 1].odometer;
  const totalDistance = Math.max(0, latestOdo - firstOdo);

  const runningCostPerDist = totalDistance > 0 ? (totalCost / totalDistance) : 0;

  // Overall Fuel Economy between first full tank and last full tank
  const fullTankIndices = [];
  calcRecords.forEach((r, idx) => {
    if (r.isFullTank) fullTankIndices.push(idx);
  });

  let overallEconomyText = '—';
  if (fullTankIndices.length >= 2) {
    const startIdx = fullTankIndices[0];
    const endIdx = fullTankIndices[fullTankIndices.length - 1];
    const fullSpanDistance = calcRecords[endIdx].odometer - calcRecords[startIdx].odometer;
    
    let fullSpanVolume = 0;
    for (let i = startIdx + 1; i <= endIdx; i++) {
      fullSpanVolume += calcRecords[i].volume;
    }

    if (fullSpanDistance > 0 && fullSpanVolume > 0) {
      const overallKmL = fullSpanDistance / fullSpanVolume;
      const overallL100km = (100 * fullSpanVolume) / fullSpanDistance;
      const overallMpg = (fullSpanDistance / KM_PER_MILE) / (fullSpanVolume / LITERS_PER_GAL);

      if (prefs.efficiencyFormat === 'L/100km') {
        overallEconomyText = `${overallL100km.toFixed(2)} L/100km`;
      } else if (prefs.efficiencyFormat === 'MPG') {
        overallEconomyText = `${overallMpg.toFixed(1)} MPG`;
      } else {
        overallEconomyText = `${overallKmL.toFixed(2)} km/L`;
      }
    }
  }

  // Extremes: Best and Worst leg across calculated legs
  const legsWithEconomy = calcRecords.filter(r => r.efficiencyKmL !== null);
  let bestLeg = null;
  let worstLeg = null;

  if (legsWithEconomy.length > 0) {
    if (prefs.efficiencyFormat === 'L/100km') {
      // For L/100km, lower is better
      bestLeg = legsWithEconomy.slice().sort((a, b) => a.efficiencyL100km - b.efficiencyL100km)[0];
      worstLeg = legsWithEconomy.slice().sort((a, b) => b.efficiencyL100km - a.efficiencyL100km)[0];
    } else if (prefs.efficiencyFormat === 'MPG') {
      bestLeg = legsWithEconomy.slice().sort((a, b) => b.efficiencyMpg - a.efficiencyMpg)[0];
      worstLeg = legsWithEconomy.slice().sort((a, b) => a.efficiencyMpg - b.efficiencyMpg)[0];
    } else {
      // km/L, higher is better
      bestLeg = legsWithEconomy.slice().sort((a, b) => b.efficiencyKmL - a.efficiencyKmL)[0];
      worstLeg = legsWithEconomy.slice().sort((a, b) => a.efficiencyKmL - b.efficiencyKmL)[0];
    }
  }

  // Monthly Spending Breakdown (Last 6 Months)
  const monthlySpend = getMonthlySpending(calcRecords);

  // Time Frame Between Fuel Recordings
  const dateSorted = calcRecords.slice().sort((a, b) => new Date(a.date) - new Date(b.date));
  const intervals = [];
  for (let i = 1; i < dateSorted.length; i++) {
    const prevTime = new Date(dateSorted[i - 1].date).getTime();
    const currTime = new Date(dateSorted[i].date).getTime();
    const diff = Math.abs(currTime - prevTime) / (1000 * 60 * 60 * 24);
    if (!isNaN(diff)) {
      intervals.push(diff);
    }
  }

  let avgIntervalDays = 0;
  let minIntervalDays = 0;
  let maxIntervalDays = 0;
  let totalDaysSpan = 0;

  if (intervals.length > 0) {
    const sumDays = intervals.reduce((acc, val) => acc + val, 0);
    avgIntervalDays = sumDays / intervals.length;
    minIntervalDays = Math.min(...intervals);
    maxIntervalDays = Math.max(...intervals);
    totalDaysSpan = sumDays;
  }

  let intervalValueHtml = '—';
  let intervalSubHtml = 'No intervals recorded';

  if (intervals.length > 0) {
    if (avgIntervalDays < 1) {
      const avgHours = Math.round(avgIntervalDays * 24);
      intervalValueHtml = `${avgHours} <span style="font-size:0.8rem; font-weight:500;">hrs</span>`;
    } else {
      intervalValueHtml = `${formatNumber(avgIntervalDays, 1)} <span style="font-size:0.8rem; font-weight:500;">days</span>`;
    }

    if (intervals.length === 1) {
      intervalSubHtml = `1 interval logged`;
    } else {
      intervalSubHtml = `Min ${formatDurationDays(minIntervalDays, true)} • Max ${formatDurationDays(maxIntervalDays, true)}`;
    }
  }

  let html = `
    <!-- Top Row: Hero Spending Card & Extremes Card (Side-by-side on desktop) -->
    <div class="dashboard-hero-row">
      <div class="hero-stat-card">
        <div class="hero-label">Total Fuel Expenditure</div>
        <div class="hero-value">${formatCurrency(totalCost)}</div>
        <div class="hero-sub">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="23 6 13.5 15.5 8.5 10.5 1 18"/><polyline points="17 6 23 6 23 12"/>
          </svg>
          <span>${calcRecords.length} fills recorded across ${formatNumber(totalDistance, 0)} ${prefs.distanceUnit}${totalDaysSpan > 0 ? ` • ${formatDurationDays(totalDaysSpan, false)} span` : ''}</span>
        </div>
      </div>

      <div class="card card-extremes">
        <h3 class="card-title">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M14 9V5a3 3 0 0 0-3-3l-4 9v11h11.28a2 2 0 0 0 2-1.7l1.38-9a2 2 0 0 0-2-2.3zM7 22H4a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2h3"/>
          </svg>
          Efficiency Extremes
        </h3>
        <div class="extremes-grid">
          <div class="extreme-box best">
            <div class="extreme-tag">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>
              Best Leg
            </div>
            <div class="extreme-val">
              ${bestLeg ? formatEfficiencyValue(bestLeg).text : '—'}
            </div>
            <div class="extreme-meta" title="${bestLeg ? escapeHtml(bestLeg.station || 'Fuel Station') : ''}">
              ${bestLeg ? `${formatDateDisplay(bestLeg.date).split(',')[0]} • ${escapeHtml(bestLeg.station || 'Station')}` : 'Requires 2 full fills'}
            </div>
          </div>

          <div class="extreme-box worst">
            <div class="extreme-tag">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>
              Worst Leg
            </div>
            <div class="extreme-val">
              ${worstLeg ? formatEfficiencyValue(worstLeg).text : '—'}
            </div>
            <div class="extreme-meta" title="${worstLeg ? escapeHtml(worstLeg.station || 'Fuel Station') : ''}">
              ${worstLeg ? `${formatDateDisplay(worstLeg.date).split(',')[0]} • ${escapeHtml(worstLeg.station || 'Station')}` : 'Requires 2 full fills'}
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- 5 Stats Grid (5 columns on desktop, 2x2+1 on mobile) -->
    <div class="stats-grid">
      <div class="mini-stat-card">
        <div class="mini-stat-label">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><path d="M12 2v10l4 2"/></svg>
          Total Distance
        </div>
        <div class="mini-stat-value">${formatNumber(totalDistance, 0)} <span style="font-size:0.8rem; font-weight:500;">${prefs.distanceUnit}</span></div>
        <div class="mini-stat-sub">From ${formatNumber(firstOdo, 0)} to ${formatNumber(latestOdo, 0)}</div>
      </div>

      <div class="mini-stat-card">
        <div class="mini-stat-label">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 22h12M4 9h10M4 22V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v18"/></svg>
          Fuel Consumed
        </div>
        <div class="mini-stat-value">${formatNumber(totalVolume, 1)} <span style="font-size:0.8rem; font-weight:500;">${prefs.volumeUnit}</span></div>
        <div class="mini-stat-sub">Across all logged stops</div>
      </div>

      <div class="mini-stat-card">
        <div class="mini-stat-label">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="1" x2="12" y2="23"/><path d="M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/></svg>
          Running Cost
        </div>
        <div class="mini-stat-value">${formatCurrency(runningCostPerDist)} <span style="font-size:0.8rem; font-weight:500;">/ ${prefs.distanceUnit}</span></div>
        <div class="mini-stat-sub">Average cost per unit</div>
      </div>

      <div class="mini-stat-card">
        <div class="mini-stat-label">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M18 20V10M12 20V4M6 20v-6"/></svg>
          Overall Economy
        </div>
        <div class="mini-stat-value" style="color:var(--primary);">${overallEconomyText}</div>
        <div class="mini-stat-sub">Full-to-full average</div>
      </div>

      <div class="mini-stat-card" title="Average fill-up interval: ${formatNumber(avgIntervalDays, 1)} days across ${intervals.length} interval${intervals.length === 1 ? '' : 's'}${totalDaysSpan > 0 ? ` (Total tracking span: ${formatDurationDays(totalDaysSpan, false)})` : ''}">
        <div class="mini-stat-label">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
          Time Between Fills
        </div>
        <div class="mini-stat-value" style="color:var(--primary);">${intervalValueHtml}</div>
        <div class="mini-stat-sub">${intervalSubHtml}</div>
      </div>
    </div>

    <!-- Charts Grid: Monthly Spending + Efficiency Trend -->
    <div class="dashboard-charts-grid">
      <div class="card card-chart">
        <div class="card-header-row">
          <h3 class="card-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <rect x="3" y="4" width="18" height="18" rx="2" ry="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/>
            </svg>
            Last 6 Months Spending
          </h3>
          <span class="chart-readout" id="monthly-chart-readout">Tap or hover a bar</span>
        </div>
        <div class="chart-container" id="monthly-chart-box">
          ${generateMonthlySvgChart(monthlySpend)}
        </div>
      </div>

      <div class="card card-chart">
        <div class="card-header-row">
          <h3 class="card-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>
            </svg>
            Efficiency Trend
          </h3>
          <span class="chart-readout" id="efficiency-chart-readout">${legsWithEconomy.length >= 2 ? `Last ${Math.min(legsWithEconomy.length, 10)} legs` : 'Needs 2+ full legs'}</span>
        </div>
        <div class="chart-container" id="efficiency-chart-box">
          ${generateEfficiencyTrendSvgChart(legsWithEconomy)}
        </div>
      </div>
    </div>

    <!-- Bottom Row: Recent Fill-Ups & Top Stations -->
    <div class="dashboard-bottom-grid ${hasStationsData(calcRecords) ? '' : 'is-single'}">
      <div class="card card-recent-fills">
        <div class="card-header-row">
          <h3 class="card-title">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/>
            </svg>
            Recent Fill-Ups
          </h3>
          <button type="button" class="btn-link-action" onclick="switchView('records')">
            View All (${calcRecords.length}) →
          </button>
        </div>
        <div class="recent-fills-list">
          ${calcRecords.slice(-3).reverse().map(rec => {
            const eff = formatEfficiencyValue(rec);
            return `
              <button type="button" class="recent-fill-item" onclick="showRecordDetailsModal('${rec.id}')">
                <div class="recent-fill-left">
                  <div class="recent-fill-date">${formatDateDisplay(rec.date)}</div>
                  <div class="recent-fill-meta">
                    ${rec.station ? escapeHtml(rec.station) + ' · ' : ''}${formatNumber(rec.volume, 2)} ${prefs.volumeUnit}${rec.deltaOdo > 0 ? ` · +${formatNumber(rec.deltaOdo, 0)} ${prefs.distanceUnit}` : ''}
                  </div>
                </div>
                <div class="recent-fill-right">
                  <div class="recent-fill-cost">${formatCurrency(rec.totalCost)}</div>
                  <div class="recent-fill-eff">${eff.text}</div>
                </div>
              </button>
            `;
          }).join('')}
        </div>
      </div>

      ${renderTopStationsCard(calcRecords)}
    </div>
  `;

  container.innerHTML = html;
}

/**
 * Check if any records have a station name
 */
function hasStationsData(calcRecords) {
  return calcRecords.some(r => (r.station || '').trim().length > 0);
}

/**
 * Filter records by station name and switch to Records view
 */
function filterByStation(stationName) {
  filters.search = stationName;
  recordsCurrentPage = 1;
  const searchInput = document.getElementById('search-input');
  const searchClear = document.getElementById('btn-search-clear');
  if (searchInput) searchInput.value = stationName;
  if (searchClear) searchClear.classList.toggle('visible', Boolean(stationName));
  switchView('records');
}

/**
 * Render Top Stations breakdown card for the Dashboard
 */
function renderTopStationsCard(calcRecords) {
  const map = new Map();
  let totalStationSpend = 0;

  calcRecords.forEach(r => {
    const name = (r.station || '').trim();
    if (!name) return;
    const key = name.toLowerCase();
    const existing = map.get(key) || { name, count: 0, cost: 0, volume: 0 };
    existing.count += 1;
    existing.cost += r.totalCost;
    existing.volume += r.volume;
    map.set(key, existing);
    totalStationSpend += r.totalCost;
  });

  if (map.size === 0) return '';

  const top = Array.from(map.values())
    .sort((a, b) => b.cost - a.cost)
    .slice(0, 4);

  return `
    <div class="card card-top-stations">
      <div class="card-header-row">
        <h3 class="card-title">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/>
          </svg>
          Top Stations
        </h3>
        <span class="chart-readout">${map.size} station${map.size === 1 ? '' : 's'}</span>
      </div>
      <div class="stations-breakdown-list">
        ${top.map(st => {
          const avgPrice = st.volume > 0 ? st.cost / st.volume : 0;
          const pct = totalStationSpend > 0 ? Math.round((st.cost / totalStationSpend) * 100) : 0;
          const safeName = escapeHtml(st.name);
          const jsName = safeName.replace(/'/g, "\\'");
          return `
            <button type="button" class="station-stat-row" onclick="filterByStation('${jsName}')" title="Filter records by ${safeName}">
              <div class="station-stat-top">
                <span class="station-stat-name">${safeName}</span>
                <span class="station-stat-cost">${formatCurrency(st.cost)}</span>
              </div>
              <div class="station-stat-bar-bg">
                <div class="station-stat-bar-fill" style="width: ${pct}%;"></div>
              </div>
              <div class="station-stat-meta">
                <span>${st.count} fill${st.count === 1 ? '' : 's'} · ${pct}%</span>
                <span>Avg ${formatCurrency(avgPrice)}/${prefs.volumeUnit}</span>
              </div>
            </button>
          `;
        }).join('')}
      </div>
    </div>
  `;
}

/**
 * Update an inline chart readout pill safely
 */
function setChartReadout(elementId, text) {
  const el = document.getElementById(elementId);
  if (el) el.textContent = text;
}

/**
 * Generate an interactive SVG Bar Chart without external libraries
 */
function generateMonthlySvgChart(monthlyData) {
  const maxVal = Math.max(...monthlyData.map(d => d.amount), 50);
  const width = 480;
  const height = 190;
  const padTop = 26;
  const padBottom = 28;
  const padLeft = 16;
  const padRight = 16;
  const plotHeight = height - padTop - padBottom;
  const plotWidth = width - padLeft - padRight;
  const barCount = monthlyData.length;
  const colWidth = plotWidth / barCount;
  const barWidth = 38;

  let gridLines = '';
  for (let p = 0.25; p <= 1.0; p += 0.25) {
    const yPos = padTop + plotHeight * (1 - p);
    gridLines += `<line x1="${padLeft}" y1="${yPos}" x2="${width - padRight}" y2="${yPos}" class="chart-grid-line" />`;
  }

  let barsHtml = '';
  monthlyData.forEach((item, idx) => {
    const xCenter = padLeft + idx * colWidth + colWidth / 2;
    const xPos = xCenter - barWidth / 2;
    const barH = item.amount > 0 ? Math.max(6, (item.amount / maxVal) * plotHeight) : 2;
    const yPos = padTop + plotHeight - barH;
    const isCurrentMonth = idx === barCount - 1;

    const fill = isCurrentMonth ? 'var(--primary)' : 'rgba(16, 185, 129, 0.4)';
    const formattedAmount = `${prefs.currencySymbol}${Math.round(item.amount)}`;
    const readoutText = `${item.label}: ${formatCurrency(item.amount)}`.replace(/'/g, "\\'");

    barsHtml += `
      <g>
        <rect 
          x="${xPos}" 
          y="${yPos}" 
          width="${barWidth}" 
          height="${barH}" 
          rx="6" 
          ry="6" 
          fill="${fill}" 
          class="chart-bar"
          onmouseenter="setChartReadout('monthly-chart-readout', '${readoutText}')"
          onclick="setChartReadout('monthly-chart-readout', '${readoutText}')"
        >
          <title>${item.label}: ${formatCurrency(item.amount)}</title>
        </rect>
        ${item.amount > 0 ? `
          <text x="${xCenter}" y="${yPos - 6}" class="chart-value-label">${formattedAmount}</text>
        ` : ''}
        <text x="${xCenter}" y="${height - 8}" class="chart-label" style="${isCurrentMonth ? 'font-weight:700; fill:var(--primary);' : ''}">${item.label}</text>
      </g>
    `;
  });

  return `
    <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet">
      ${gridLines}
      ${barsHtml}
    </svg>
  `;
}

/**
 * Generate an interactive SVG Line/Area Chart for recent full-tank efficiency legs
 */
function generateEfficiencyTrendSvgChart(legsWithEconomy) {
  const recentLegs = legsWithEconomy.slice(-10);
  if (recentLegs.length < 2) {
    return `
      <div class="chart-empty-inline">
        <span>Log at least 2 full-tank legs to visualize your fuel efficiency trend.</span>
      </div>
    `;
  }

  const getEffNum = (leg) => {
    if (prefs.efficiencyFormat === 'L/100km') return leg.efficiencyL100km;
    if (prefs.efficiencyFormat === 'MPG') return leg.efficiencyMpg;
    return leg.efficiencyKmL;
  };

  const values = recentLegs.map(getEffNum);
  const minRaw = Math.min(...values);
  const maxRaw = Math.max(...values);
  const padRange = Math.max((maxRaw - minRaw) * 0.25, 0.5);
  const minVal = Math.max(0, minRaw - padRange);
  const maxVal = maxRaw + padRange;
  const avgVal = values.reduce((a, b) => a + b, 0) / values.length;

  const width = 480;
  const height = 190;
  const padTop = 24;
  const padBottom = 28;
  const padLeft = 24;
  const padRight = 24;
  const plotHeight = height - padTop - padBottom;
  const plotWidth = width - padLeft - padRight;

  const points = recentLegs.map((leg, idx) => {
    const val = values[idx];
    const x = padLeft + (idx / (recentLegs.length - 1)) * plotWidth;
    const norm = maxVal > minVal ? (val - minVal) / (maxVal - minVal) : 0.5;
    const y = padTop + plotHeight * (1 - norm);
    return { x, y, val, leg };
  });

  const linePoints = points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const areaPath = `M ${points[0].x.toFixed(1)},${padTop + plotHeight} L ${points.map(p => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' L ')} L ${points[points.length - 1].x.toFixed(1)},${padTop + plotHeight} Z`;

  const avgNorm = maxVal > minVal ? (avgVal - minVal) / (maxVal - minVal) : 0.5;
  const avgY = (padTop + plotHeight * (1 - avgNorm)).toFixed(1);

  const dotsHtml = points.map((p, idx) => {
    const effText = formatEfficiencyValue(p.leg).text;
    const shortDate = formatDateDisplay(p.leg.date).split(',')[0];
    const readout = `${shortDate}: ${effText}`.replace(/'/g, "\\'");
    const isLast = idx === points.length - 1;
    return `
      <g>
        <circle
          cx="${p.x.toFixed(1)}"
          cy="${p.y.toFixed(1)}"
          r="${isLast ? 5.5 : 4.2}"
          class="chart-line-dot ${isLast ? 'is-latest' : ''}"
          onmouseenter="setChartReadout('efficiency-chart-readout', '${readout}')"
          onclick="setChartReadout('efficiency-chart-readout', '${readout}')"
        >
          <title>${shortDate}: ${effText}</title>
        </circle>
        ${idx === 0 || isLast ? `
          <text x="${p.x.toFixed(1)}" y="${(p.y - 10).toFixed(1)}" class="chart-value-label">${effText.split(' ')[0]}</text>
        ` : ''}
        <text x="${p.x.toFixed(1)}" y="${height - 8}" class="chart-label">${shortDate}</text>
      </g>
    `;
  }).join('');

  return `
    <svg viewBox="0 0 ${width} ${height}" preserveAspectRatio="xMidYMid meet">
      <defs>
        <linearGradient id="effAreaGrad" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="var(--accent)" stop-opacity="0.28" />
          <stop offset="100%" stop-color="var(--accent)" stop-opacity="0.02" />
        </linearGradient>
      </defs>
      <line x1="${padLeft}" y1="${avgY}" x2="${width - padRight}" y2="${avgY}" class="chart-avg-line" />
      <path d="${areaPath}" fill="url(#effAreaGrad)" />
      <polyline points="${linePoints}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" />
      ${dotsHtml}
    </svg>
  `;
}

/**
 * Reset Add Entry form to fresh state
 */
function setupFormDefaults() {
  const dateField = document.getElementById('field-date');
  const odoField = document.getElementById('field-odometer');
  const volField = document.getElementById('field-volume');
  const costField = document.getElementById('field-cost');
  const fullTankSwitch = document.getElementById('field-fulltank');
  const stationField = document.getElementById('field-station');
  const notesField = document.getElementById('field-notes');

  dateField.value = getLocalDatetimeString();
  odoField.value = '';
  volField.value = '';
  costField.value = '';
  fullTankSwitch.checked = true;
  stationField.value = '';
  notesField.value = '';

  clearFormErrors();
  updateUnitPriceLive();
  updateOdometerHelper();
  renderRecentStationChips();

  document.getElementById('form-view-title').textContent = 'Log Fill-Up';
  document.getElementById('form-view-subtitle').textContent = 'Enter odometer, volume & cost';
  document.getElementById('btn-submit-text').textContent = 'Save Fill-Up';
  document.getElementById('edit-mode-actions').style.display = 'none';

  document.getElementById('accordion-optional-fields').classList.remove('open');
  document.getElementById('btn-toggle-accordion').classList.remove('open');
}

/**
 * Pre-populate form for editing an existing record
 */
function populateFormForEdit(recordId) {
  const record = records.find(r => r.id === recordId);
  if (!record) return;

  editingRecordId = recordId;

  document.getElementById('field-date').value = record.date;
  document.getElementById('field-odometer').value = record.odometer;
  document.getElementById('field-volume').value = record.volume;
  document.getElementById('field-cost').value = record.totalCost;
  document.getElementById('field-fulltank').checked = Boolean(record.isFullTank);
  document.getElementById('field-station').value = record.station || '';
  document.getElementById('field-notes').value = record.notes || '';

  if (record.station || record.notes) {
    document.getElementById('accordion-optional-fields').classList.add('open');
    document.getElementById('btn-toggle-accordion').classList.add('open');
  }

  document.getElementById('form-view-title').textContent = 'Edit Fill-Up';
  document.getElementById('form-view-subtitle').textContent = 'Modify logged fuel record details';
  document.getElementById('btn-submit-text').textContent = 'Update Entry';
  document.getElementById('edit-mode-actions').style.display = 'flex';

  clearFormErrors();
  updateUnitPriceLive();
  updateOdometerHelper();
  renderRecentStationChips();
  switchView('add');
}

/**
 * Update previous odometer helper label and live trip distance preview
 */
function updateOdometerHelper() {
  const helper = document.getElementById('odometer-prev-text');
  const odoVal = parseFloat(document.getElementById('field-odometer').value);
  const sorted = records.slice().sort((a, b) => (Number(a.odometer) || 0) - (Number(b.odometer) || 0));

  let refOdo = null;
  let baseText = '';

  if (editingRecordId) {
    const editIdx = sorted.findIndex(r => r.id === editingRecordId);
    if (editIdx > 0) {
      const prev = sorted[editIdx - 1];
      refOdo = Number(prev.odometer);
      baseText = `Prev: ${refOdo.toLocaleString()} ${prefs.distanceUnit}`;
    } else {
      baseText = `First chronological entry`;
    }
  } else if (sorted.length > 0) {
    const last = sorted[sorted.length - 1];
    refOdo = Number(last.odometer);
    baseText = `Last: ${refOdo.toLocaleString()} ${prefs.distanceUnit}`;
  } else {
    baseText = `No previous reading logged`;
  }

  if (refOdo !== null && !isNaN(odoVal) && odoVal > refOdo) {
    const trip = odoVal - refOdo;
    helper.innerHTML = `${baseText} <span class="trip-preview-badge">+${formatNumber(trip, 0)} ${prefs.distanceUnit} trip</span>`;
  } else {
    helper.textContent = baseText;
  }
}

/**
 * Live bidirectional unit price & cost calculator
 */
function updateUnitPriceLive(source = 'cost') {
  const volEl = document.getElementById('field-volume');
  const costEl = document.getElementById('field-cost');
  const unitPriceEl = document.getElementById('field-unit-price');
  if (!unitPriceEl) return;

  const vol = parseFloat(volEl.value);
  const cost = parseFloat(costEl.value);
  const unitPrice = parseFloat(unitPriceEl.value);

  if (source === 'unitPrice') {
    if (vol > 0 && unitPrice > 0) {
      costEl.value = (vol * unitPrice).toFixed(2);
    }
    return;
  }

  if (vol > 0 && cost > 0) {
    unitPriceEl.value = (cost / vol).toFixed(2);
  } else if (source !== 'volume' || !unitPrice) {
    unitPriceEl.value = '';
  } else if (vol > 0 && unitPrice > 0) {
    costEl.value = (vol * unitPrice).toFixed(2);
  }
}

/**
 * Render clickable recent station chips for fast 1-tap entry
 */
function renderRecentStationChips() {
  const container = document.getElementById('recent-station-chips');
  if (!container) return;

  const seen = new Set();
  const recentStations = [];
  records.slice().sort((a, b) => new Date(b.date) - new Date(a.date)).forEach(r => {
    const st = (r.station || '').trim();
    if (st && !seen.has(st.toLowerCase()) && recentStations.length < 5) {
      seen.add(st.toLowerCase());
      recentStations.push(st);
    }
  });

  if (recentStations.length === 0) {
    container.innerHTML = '';
    container.style.display = 'none';
    return;
  }

  container.style.display = 'flex';
  container.innerHTML = recentStations.map(st =>
    `<button type="button" class="chip-btn station-quick-chip" onclick="selectQuickStation('${escapeHtml(st).replace(/'/g, "\\'")}')">${escapeHtml(st)}</button>`
  ).join('');
}

/**
 * Populate station input from a quick-pick chip
 */
function selectQuickStation(stationName) {
  const input = document.getElementById('field-station');
  if (input) {
    input.value = stationName;
    input.focus();
  }
}

/**
 * Clear inline validation errors
 */
function clearFormErrors() {
  ['date', 'odometer', 'volume', 'cost'].forEach(id => {
    const field = document.getElementById(`field-${id}`);
    const err = document.getElementById(`err-${id}`);
    if (field) field.classList.remove('has-error');
    if (err) err.classList.remove('visible');
  });
}

// View mode and pagination state for records
let recordsViewMode = localStorage.getItem('fueltrack_records_view_mode') || 'cards';
let recordsCurrentPage = 1;
const RECORDS_PER_PAGE = 24;

/**
 * Switch records view mode between 'cards' and 'table'
 */
function setRecordsViewMode(mode) {
  recordsViewMode = mode;
  localStorage.setItem('fueltrack_records_view_mode', mode);
  updateViewToggleButtons();
  renderRecords();
}

/**
 * Update active button states on view switcher
 */
function updateViewToggleButtons() {
  const btnCards = document.getElementById('btn-view-cards');
  const btnTable = document.getElementById('btn-view-table');
  if (btnCards) btnCards.classList.toggle('active', recordsViewMode === 'cards');
  if (btnTable) btnTable.classList.toggle('active', recordsViewMode === 'table');
}

/**
 * Change records pagination page
 */
function changeRecordsPage(page) {
  recordsCurrentPage = page;
  renderRecords();
  const mainArea = document.getElementById('main-scroll-area');
  const recordsSection = document.getElementById('view-records');
  if (mainArea && recordsSection) {
    mainArea.scrollTo({ top: recordsSection.offsetTop - 10, behavior: 'smooth' });
  }
}

/**
 * Display comprehensive full details modal for a specific fuel record
 */
function showRecordDetailsModal(recordId) {
  const calcRecords = computeCalculatedRecords(records);
  const rec = calcRecords.find(r => r.id === recordId);
  if (!rec) return;

  const eff = formatEfficiencyValue(rec);
  let effBadgeClass = 'active-mileage';
  if (eff.isPartial) effBadgeClass = 'partial';
  if (eff.isBaseline) effBadgeClass = 'baseline';

  const runningCostPerDist = (rec.deltaOdo > 0 && rec.totalCost > 0)
    ? `${prefs.currencySymbol}${(rec.totalCost / rec.deltaOdo).toFixed(2)} / ${prefs.distanceUnit}`
    : null;

  const bodyHtml = `
    <div class="record-details-dialog-content">
      <!-- Cost & Efficiency Top Banner -->
      <div class="record-details-highlight-card">
        <div class="record-details-cost-group">
          <span class="detail-label">Total Spend</span>
          <span class="detail-cost-value">${formatCurrency(rec.totalCost)}</span>
        </div>
        <div style="display:flex; flex-direction:column; align-items:flex-end; gap:4px;">
          <span class="detail-label">Calculated Economy</span>
          <span class="efficiency-badge ${effBadgeClass}">
            ${!eff.isPartial && !eff.isBaseline ? `
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
            ` : ''}
            ${eff.text}
          </span>
        </div>
      </div>

      <!-- Structured Grid of Key Metrics -->
      <div class="record-details-grid">
        <div class="record-detail-item">
          <span class="detail-lbl">Date & Time</span>
          <span class="detail-val">${formatDateDisplay(rec.date)}</span>
        </div>
        <div class="record-detail-item">
          <span class="detail-lbl">Odometer Reading</span>
          <span class="detail-val">${formatNumber(rec.odometer, 0)} ${prefs.distanceUnit}</span>
        </div>
        <div class="record-detail-item">
          <span class="detail-lbl">Trip Distance</span>
          <span class="detail-val">
            ${rec.deltaOdo > 0 ? `<span class="val-delta">+${formatNumber(rec.deltaOdo, 0)}</span> ${prefs.distanceUnit}` : '<span style="color:var(--text-muted);">Baseline Fill</span>'}
          </span>
        </div>
        <div class="record-detail-item">
          <span class="detail-lbl">Time Since Last Fill</span>
          <span class="detail-val">
            ${rec.daysSinceLast !== null ? `<span class="val-delta">+${formatDetailedDuration(rec.daysSinceLast)}</span>` : '<span style="color:var(--text-muted);">Baseline Fill</span>'}
          </span>
        </div>
        <div class="record-detail-item">
          <span class="detail-lbl">Pumped Volume</span>
          <span class="detail-val">${formatNumber(rec.volume, 2)} ${prefs.volumeUnit}</span>
        </div>
        <div class="record-detail-item">
          <span class="detail-lbl">Unit Price</span>
          <span class="detail-val">${formatCurrency(rec.unitPrice)} / ${prefs.volumeUnit}</span>
        </div>
        <div class="record-detail-item">
          <span class="detail-lbl">Tank Status</span>
          <span class="detail-val">
            <span class="status-pill ${rec.isFullTank ? 'full' : 'partial'}">
              ${rec.isFullTank ? 'Full Tank' : 'Partial Fill'}
            </span>
          </span>
        </div>
        <div class="record-detail-item">
          <span class="detail-lbl">Fuel Station</span>
          <span class="detail-val">${escapeHtml(rec.station || 'Not specified')}</span>
        </div>
        ${runningCostPerDist ? `
          <div class="record-detail-item">
            <span class="detail-lbl">Cost per ${prefs.distanceUnit}</span>
            <span class="detail-val">${runningCostPerDist}</span>
          </div>
        ` : ''}
      </div>

      <!-- Notes Callout -->
      ${rec.notes ? `
        <div class="record-details-note-box">
          <div class="note-box-title">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            <span>Notes & Annotations</span>
          </div>
          <p class="note-box-text">${escapeHtml(rec.notes)}</p>
        </div>
      ` : ''}
    </div>
  `;

  openModal({
    title: 'Fuel Record Details',
    bodyHtml: bodyHtml,
    iconSvg: `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M3 22h12M4 9h10M4 22V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v18"/><path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"/><circle cx="9" cy="6" r="1.5"/></svg>`,
    iconClass: 'info',
    wide: true,
    buttons: [
      {
        text: 'Edit Record',
        class: 'btn-primary',
        onClick: () => {
          closeModal();
          populateFormForEdit(rec.id);
        }
      },
      {
        text: 'Log Similar',
        class: 'btn-secondary',
        onClick: () => {
          closeModal();
          editingRecordId = null;
          setupFormDefaults();
          document.getElementById('field-fulltank').checked = Boolean(rec.isFullTank);
          if (rec.station) {
            document.getElementById('field-station').value = rec.station;
            document.getElementById('accordion-optional-fields').classList.add('open');
            document.getElementById('btn-toggle-accordion').classList.add('open');
          }
          switchView('add');
          showToast('Pre-filled station & tank type', 'info');
        }
      },
      {
        text: 'Delete',
        class: 'btn-outline-danger',
        onClick: () => {
          closeModal();
          promptDeleteRecord(rec.id);
        }
      },
      {
        text: 'Close',
        class: 'btn-secondary',
        onClick: closeModal
      }
    ]
  });
}

/**
 * Render the Records history screen with search, date filters, view modes & pagination
 */
function renderRecords() {
  const container = document.getElementById('records-list-container');
  const calcRecords = computeCalculatedRecords(records);
  updateViewToggleButtons();

  if (calcRecords.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-state-icon">
          <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="M3 22h12M4 9h10M4 22V4a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v18"/>
            <path d="M14 13h2a2 2 0 0 1 2 2v2a2 2 0 0 0 2 2h0a2 2 0 0 0 2-2V9.83a2 2 0 0 0-.59-1.42L18 5"/>
          </svg>
        </div>
        <h3 class="empty-state-title">No Fuel Records Yet</h3>
        <p class="empty-state-desc">
          Start keeping track of your fill-ups, distance, fuel prices, and fuel economy today.
        </p>
        <button type="button" class="btn btn-primary" onclick="switchView('add')">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
            <line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/>
          </svg>
          Add First Fill-Up
        </button>
        <div style="margin-top: 14px;">
          <button type="button" class="chip-btn" onclick="loadSampleData()" style="padding:6px 14px; font-weight:600;">
            Load Demo Data
          </button>
        </div>
      </div>
    `;
    document.getElementById('filter-count-label').textContent = '0 records';
    document.getElementById('btn-clear-all-filters').style.display = 'none';
    return;
  }

  // Filter processing
  const searchTerms = filters.search.toLowerCase().trim();
  const filtered = calcRecords.filter(rec => {
    if (searchTerms) {
      const station = (rec.station || '').toLowerCase();
      const notes = (rec.notes || '').toLowerCase();
      if (!station.includes(searchTerms) && !notes.includes(searchTerms)) {
        return false;
      }
    }

    if (filters.startDate) {
      const recDateOnly = rec.date.split('T')[0];
      if (recDateOnly < filters.startDate) return false;
    }
    if (filters.endDate) {
      const recDateOnly = rec.date.split('T')[0];
      if (recDateOnly > filters.endDate) return false;
    }

    if (filters.tankType === 'full' && !rec.isFullTank) return false;
    if (filters.tankType === 'partial' && rec.isFullTank) return false;

    return true;
  });

  const displayList = filters.sort === 'asc' ? filtered.slice() : filtered.slice().reverse();
  const totalItems = displayList.length;
  const isFiltered = Boolean(filters.search || filters.startDate || filters.endDate || filters.tankType !== 'all');

  document.getElementById('btn-clear-all-filters').style.display = isFiltered ? 'inline-block' : 'none';

  if (totalItems === 0) {
    document.getElementById('filter-count-label').textContent = '0 matching records';
    container.innerHTML = `
      <div class="empty-state">
        <h3 class="empty-state-title">No Matching Records</h3>
        <p class="empty-state-desc">No records match your active search and date filters.</p>
        <button type="button" class="btn btn-secondary" onclick="clearAllFilters()">Reset Filters</button>
      </div>
    `;
    return;
  }

  // Pagination calculation (24 records per page)
  const totalPages = Math.ceil(totalItems / RECORDS_PER_PAGE) || 1;
  if (recordsCurrentPage > totalPages) recordsCurrentPage = totalPages;
  if (recordsCurrentPage < 1) recordsCurrentPage = 1;

  const startIndex = (recordsCurrentPage - 1) * RECORDS_PER_PAGE;
  const endIndex = Math.min(startIndex + RECORDS_PER_PAGE, totalItems);
  const pageRecords = displayList.slice(startIndex, endIndex);

  document.getElementById('filter-count-label').textContent = isFiltered 
    ? `Showing ${startIndex + 1}–${endIndex} of ${totalItems} filtered (${records.length} total)`
    : `Showing ${startIndex + 1}–${endIndex} of ${totalItems} records`;

  // Filtered Summary Strip
  const sumCost = filtered.reduce((s, r) => s + r.totalCost, 0);
  const sumVol = filtered.reduce((s, r) => s + r.volume, 0);
  const sumDist = filtered.reduce((s, r) => s + (r.deltaOdo > 0 ? r.deltaOdo : 0), 0);
  const filteredLegs = filtered.filter(r => r.efficiencyKmL !== null);
  let avgEffStr = '—';
  if (filteredLegs.length > 0) {
    if (prefs.efficiencyFormat === 'L/100km') {
      const avg = filteredLegs.reduce((s, r) => s + r.efficiencyL100km, 0) / filteredLegs.length;
      avgEffStr = `${avg.toFixed(1)} L/100km`;
    } else if (prefs.efficiencyFormat === 'MPG') {
      const avg = filteredLegs.reduce((s, r) => s + r.efficiencyMpg, 0) / filteredLegs.length;
      avgEffStr = `${avg.toFixed(1)} MPG`;
    } else {
      const avg = filteredLegs.reduce((s, r) => s + r.efficiencyKmL, 0) / filteredLegs.length;
      avgEffStr = `${avg.toFixed(2)} km/L`;
    }
  }

  const summaryStripHtml = `
    <div class="records-summary-strip">
      <div class="summary-pill">
        <span class="summary-pill-lbl">Total Spent</span>
        <span class="summary-pill-val">${formatCurrency(sumCost)}</span>
      </div>
      <div class="summary-pill">
        <span class="summary-pill-lbl">Volume</span>
        <span class="summary-pill-val">${formatNumber(sumVol, 1)} ${prefs.volumeUnit}</span>
      </div>
      <div class="summary-pill">
        <span class="summary-pill-lbl">Distance</span>
        <span class="summary-pill-val">${formatNumber(sumDist, 0)} ${prefs.distanceUnit}</span>
      </div>
      <div class="summary-pill">
        <span class="summary-pill-lbl">Avg Economy</span>
        <span class="summary-pill-val is-primary">${avgEffStr}</span>
      </div>
    </div>
  `;

  let mainContentHtml = '';

  if (recordsViewMode === 'cards') {
    // 1. CARDS VIEW
    let cardsHtml = '<div class="records-cards-grid">';
    pageRecords.forEach(rec => {
      const eff = formatEfficiencyValue(rec);
      let effBadgeClass = 'active-mileage';
      if (eff.isPartial) effBadgeClass = 'partial';
      if (eff.isBaseline) effBadgeClass = 'baseline';

      cardsHtml += `
        <article class="record-card" data-id="${rec.id}" onclick="showRecordDetailsModal('${rec.id}')" title="Click to view full record details">
          <!-- Top Row: Date, Station, Cost -->
          <div class="record-top-row">
            <div style="display:flex; align-items:center; gap:8px; flex-wrap:wrap;">
              <span class="record-date">${formatDateDisplay(rec.date)}</span>
              ${rec.station ? `
                <span class="record-station-badge" title="${escapeHtml(rec.station)}">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z"/><circle cx="12" cy="10" r="3"/></svg>
                  ${escapeHtml(rec.station)}
                </span>
              ` : ''}
              ${rec.daysSinceLast !== null ? `
                <span class="record-interval-badge" title="${formatDetailedDuration(rec.daysSinceLast)} since previous fill">
                  <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
                  +${formatDurationDays(rec.daysSinceLast, true)}
                </span>
              ` : ''}
            </div>
            <div class="record-total-cost">${formatCurrency(rec.totalCost)}</div>
          </div>

          <!-- Middle Row: Odometer, Delta Distance, Volume -->
          <div class="record-middle-row">
            <div class="record-stat-item">
              <span class="lbl">Odometer</span>
              <span class="val">${formatNumber(rec.odometer, 0)} <span style="font-size:0.75rem; color:var(--text-secondary);">${prefs.distanceUnit}</span></span>
            </div>
            <div class="record-stat-item">
              <span class="lbl">Trip ΔOdo</span>
              <span class="val">
                ${rec.deltaOdo > 0 ? `<span class="val-delta">+${formatNumber(rec.deltaOdo, 0)}</span> ${prefs.distanceUnit}` : '<span style="color:var(--text-muted);">—</span>'}
              </span>
            </div>
            <div class="record-stat-item">
              <span class="lbl">Pumped</span>
              <span class="val">${formatNumber(rec.volume, 2)} <span style="font-size:0.75rem; color:var(--text-secondary);">${prefs.volumeUnit}</span></span>
            </div>
          </div>

          <!-- Bottom Row: Efficiency Badge & Unit Price -->
          <div class="record-bottom-row">
            <span class="efficiency-badge ${effBadgeClass}">
              ${!eff.isPartial && !eff.isBaseline ? `
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2"/></svg>
              ` : ''}
              ${eff.text}
            </span>
            <span class="record-unit-price">${formatCurrency(rec.unitPrice)} / ${prefs.volumeUnit}</span>
          </div>

          <!-- Optional Notes -->
          ${rec.notes ? `
            <div class="record-details-note">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
              <span>${escapeHtml(rec.notes)}</span>
            </div>
          ` : ''}

          <!-- Quick Action Buttons -->
          <div class="record-actions" onclick="event.stopPropagation()">
            <button type="button" class="record-action-btn details-btn" onclick="showRecordDetailsModal('${rec.id}')" title="View fuel details" aria-label="View record details">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
              Details
            </button>
            <button type="button" class="record-action-btn edit-btn" onclick="populateFormForEdit('${rec.id}')" title="Edit entry" aria-label="Edit record">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
              Edit
            </button>
            <button type="button" class="record-action-btn delete-btn" onclick="promptDeleteRecord('${rec.id}')" title="Delete entry" aria-label="Delete record">
              <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              Delete
            </button>
          </div>
        </article>
      `;
    });
    cardsHtml += '</div>';
    mainContentHtml = cardsHtml;
  } else {
    // 2. TABULAR VIEW
    let tableHtml = `
      <div class="records-table-wrap">
        <table class="records-table" aria-label="Fuel fill-up records table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Odometer</th>
              <th>Trip Δ</th>
              <th>Volume</th>
              <th>Total Cost</th>
              <th>Economy</th>
              <th>Notes</th>
              <th class="th-sticky-action" style="text-align:right;">Actions</th>
            </tr>
          </thead>
          <tbody>
    `;

    pageRecords.forEach(rec => {
      const eff = formatEfficiencyValue(rec);
      let effBadgeClass = 'active-mileage';
      if (eff.isPartial) effBadgeClass = 'partial';
      if (eff.isBaseline) effBadgeClass = 'baseline';

      tableHtml += `
        <tr class="table-record-row" onclick="showRecordDetailsModal('${rec.id}')" title="Click row to view full record details">
          <td>
            <div class="table-date-cell">
              <span class="cell-main">${formatDateDisplay(rec.date)}</span>
              ${rec.station ? `<span class="cell-sub station-pill" title="${escapeHtml(rec.station)}">${escapeHtml(rec.station)}</span>` : ''}
            </div>
          </td>
          <td>
            <span class="cell-num">${formatNumber(rec.odometer, 0)}</span>
            <span class="cell-unit">${prefs.distanceUnit}</span>
          </td>
          <td>
            ${rec.deltaOdo > 0 
              ? `<span class="val-delta">+${formatNumber(rec.deltaOdo, 0)} ${prefs.distanceUnit}</span>`
              : '<span class="cell-muted">—</span>'
            }
            ${rec.daysSinceLast !== null 
              ? `<span class="cell-sub" style="display:block; font-size:0.72rem; color:var(--text-secondary); margin-top:2px;" title="${formatDetailedDuration(rec.daysSinceLast)} since previous fill">⏱ +${formatDurationDays(rec.daysSinceLast, true)}</span>`
              : ''
            }
          </td>
          <td>
            <span class="cell-num">${formatNumber(rec.volume, 2)}</span>
            <span class="cell-unit">${prefs.volumeUnit}</span>
          </td>
          <td>
            <span class="cell-bold">${formatCurrency(rec.totalCost)}</span>
          </td>
          <td>
            <span class="efficiency-badge ${effBadgeClass}">
              ${eff.text}
            </span>
          </td>
          <td>
            <span class="cell-note" title="${escapeHtml(rec.notes || '')}">
              ${escapeHtml(rec.notes || '—')}
            </span>
          </td>
          <td class="td-sticky-action" onclick="event.stopPropagation()">
            <div class="table-row-actions">
              <button type="button" class="table-action-btn view-details" onclick="showRecordDetailsModal('${rec.id}')" title="View details" aria-label="View record details">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>
              </button>
              <button type="button" class="table-action-btn edit" onclick="populateFormForEdit('${rec.id}')" title="Edit entry" aria-label="Edit record">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
              </button>
              <button type="button" class="table-action-btn delete" onclick="promptDeleteRecord('${rec.id}')" title="Delete entry" aria-label="Delete record">
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>
              </button>
            </div>
          </td>
        </tr>
      `;
    });

    tableHtml += `
          </tbody>
        </table>
      </div>
    `;
    mainContentHtml = tableHtml;
  }

  // 3. PAGINATION BAR
  let paginationHtml = '';
  if (totalPages > 1) {
    let pagesButtonsHtml = '';
    
    // Previous button
    pagesButtonsHtml += `
      <button type="button" class="page-btn nav-arrow" ${recordsCurrentPage === 1 ? 'disabled' : ''} onclick="changeRecordsPage(${recordsCurrentPage - 1})" aria-label="Previous page">
        ‹
      </button>
    `;

    // Numeric page buttons
    if (totalPages <= 7) {
      for (let p = 1; p <= totalPages; p++) {
        pagesButtonsHtml += `
          <button type="button" class="page-btn ${p === recordsCurrentPage ? 'active' : ''}" onclick="changeRecordsPage(${p})">
            ${p}
          </button>
        `;
      }
    } else {
      // First page
      pagesButtonsHtml += `
        <button type="button" class="page-btn ${1 === recordsCurrentPage ? 'active' : ''}" onclick="changeRecordsPage(1)">1</button>
      `;

      if (recordsCurrentPage > 3) {
        pagesButtonsHtml += `<span class="page-ellipsis">…</span>`;
      }

      const startWindow = Math.max(2, recordsCurrentPage - 1);
      const endWindow = Math.min(totalPages - 1, recordsCurrentPage + 1);

      for (let p = startWindow; p <= endWindow; p++) {
        pagesButtonsHtml += `
          <button type="button" class="page-btn ${p === recordsCurrentPage ? 'active' : ''}" onclick="changeRecordsPage(${p})">
            ${p}
          </button>
        `;
      }

      if (recordsCurrentPage < totalPages - 2) {
        pagesButtonsHtml += `<span class="page-ellipsis">…</span>`;
      }

      // Last page
      pagesButtonsHtml += `
        <button type="button" class="page-btn ${totalPages === recordsCurrentPage ? 'active' : ''}" onclick="changeRecordsPage(${totalPages})">${totalPages}</button>
      `;
    }

    // Next button
    pagesButtonsHtml += `
      <button type="button" class="page-btn nav-arrow" ${recordsCurrentPage === totalPages ? 'disabled' : ''} onclick="changeRecordsPage(${recordsCurrentPage + 1})" aria-label="Next page">
        ›
      </button>
    `;

    paginationHtml = `
      <div class="pagination-container" role="navigation" aria-label="Records pagination">
        <div class="pagination-info">
          Showing <strong>${startIndex + 1}–${endIndex}</strong> of <strong>${totalItems}</strong> records
        </div>
        <div class="pagination-controls">
          ${pagesButtonsHtml}
        </div>
      </div>
    `;
  }

  container.innerHTML = summaryStripHtml + mainContentHtml + paginationHtml;
}

/**
 * Synchronize settings form controls with current state
 */
function updateSettingsUI() {
  document.querySelectorAll('#currency-chip-group .chip-btn').forEach(btn => {
    btn.classList.toggle('selected', btn.getAttribute('data-curr') === prefs.currencySymbol);
  });
  document.getElementById('setting-custom-currency').value = 
    ['$', '€', '₹', 'Rs', '£'].includes(prefs.currencySymbol) ? '' : prefs.currencySymbol;

  const isMetric = prefs.distanceUnit === 'km' && prefs.volumeUnit === 'L';
  document.querySelectorAll('#seg-unit-system .segmented-btn').forEach(btn => {
    const sys = btn.getAttribute('data-system');
    btn.classList.toggle('active', (isMetric && sys === 'metric') || (!isMetric && sys === 'imperial'));
  });

  document.querySelectorAll('#seg-efficiency-format .segmented-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-eff') === prefs.efficiencyFormat);
  });

  document.querySelectorAll('#seg-theme-mode .segmented-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-theme') === prefs.theme);
  });

  const formattedUnit = `${prefs.distanceUnit} · ${prefs.volumeUnit}`;
  const topBadge = document.getElementById('top-units-badge');
  const sidebarBadge = document.getElementById('sidebar-units-badge');
  if (topBadge) topBadge.textContent = formattedUnit;
  if (sidebarBadge) sidebarBadge.textContent = formattedUnit;

  document.getElementById('addon-distance-unit').textContent = prefs.distanceUnit;
  document.getElementById('addon-volume-unit').textContent = prefs.volumeUnit;
  document.getElementById('addon-currency').textContent = prefs.currencySymbol;
  const unitCurr = document.getElementById('addon-unit-price-curr');
  const unitVol = document.getElementById('addon-unit-price-unit');
  if (unitCurr) unitCurr.textContent = prefs.currencySymbol;
  if (unitVol) unitVol.textContent = prefs.volumeUnit;
}

/**
 * Switch view section with smooth transition
 */
function switchView(viewName) {
  currentView = viewName;

  document.querySelectorAll('.view-section').forEach(sec => {
    sec.classList.remove('active');
  });
  const targetSec = document.getElementById(`view-${viewName}`);
  if (targetSec) targetSec.classList.add('active');

  document.querySelectorAll('.bottom-nav .nav-btn').forEach(btn => {
    btn.classList.toggle('active', btn.getAttribute('data-view') === viewName);
  });

  if (viewName === 'dashboard') {
    renderDashboard();
  } else if (viewName === 'records') {
    renderRecords();
  } else if (viewName === 'settings') {
    updateSettingsUI();
  } else if (viewName === 'add') {
    updateOdometerHelper();
    updateUnitPriceLive();
    renderRecentStationChips();
  }

  document.getElementById('main-scroll-area').scrollTo({ top: 0, behavior: 'smooth' });
}

/**
 * Generic Modal Dialog Opener
 * Supports title, body HTML, icon SVG/class, dynamic action buttons, and width options.
 */
function openModal({ title = '', bodyHtml = '', iconSvg = '', iconClass = 'info', buttons = [], wide = false }) {
  const modal = document.getElementById('app-modal-backdrop');
  const dialog = document.getElementById('app-modal-dialog');
  const icon = document.getElementById('modal-icon-container');
  const titleEl = document.getElementById('modal-title-text');
  const bodyEl = document.getElementById('modal-body-text');
  const footer = document.getElementById('modal-footer-buttons');

  if (!modal || !dialog) return;

  if (icon) {
    icon.className = `modal-icon-wrap ${iconClass}`;
    icon.innerHTML = iconSvg || '';
    icon.style.display = iconSvg ? 'flex' : 'none';
  }

  if (titleEl) titleEl.textContent = title;
  if (bodyEl) bodyEl.innerHTML = bodyHtml;

  if (footer) {
    footer.innerHTML = '';
    if (buttons && buttons.length > 0) {
      buttons.forEach(btnConfig => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `btn ${btnConfig.class || 'btn-secondary'}`;
        btn.textContent = btnConfig.text || 'OK';
        btn.onclick = function() {
          if (typeof btnConfig.onClick === 'function') {
            btnConfig.onClick();
          } else {
            closeModal();
          }
        };
        footer.appendChild(btn);
      });
    } else {
      const closeBtn = document.createElement('button');
      closeBtn.type = 'button';
      closeBtn.className = 'btn btn-secondary';
      closeBtn.textContent = 'Close';
      closeBtn.onclick = closeModal;
      footer.appendChild(closeBtn);
    }
  }

  if (wide) {
    dialog.classList.add('modal-dialog-wide');
  } else {
    dialog.classList.remove('modal-dialog-wide');
  }

  modal.classList.add('open');
}

/**
 * Close active modal dialog
 */
function closeModal() {
  const modal = document.getElementById('app-modal-backdrop');
  if (modal) modal.classList.remove('open');
}

// Global exposure for event callbacks & external scripts
window.openModal = openModal;
window.closeModal = closeModal;
window.showRecordDetailsModal = showRecordDetailsModal;

/**
 * Open confirmation modal for deleting a record
 */
function promptDeleteRecord(recordId) {
  const rec = records.find(r => r.id === recordId);
  if (!rec) return;

  openModal({
    title: 'Delete Fill-Up Record?',
    iconSvg: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>`,
    iconClass: 'danger',
    wide: false,
    bodyHtml: `
      Are you sure you want to delete this record?<br><br>
      <strong>Date:</strong> ${formatDateDisplay(rec.date)}<br>
      <strong>Odometer:</strong> ${formatNumber(rec.odometer, 0)} ${prefs.distanceUnit}<br>
      <strong>Cost:</strong> ${formatCurrency(rec.totalCost)}<br><br>
      <span style="color:var(--danger); font-size:0.8rem; font-weight:600;">This action cannot be undone.</span>
    `,
    buttons: [
      {
        text: 'Cancel',
        class: 'btn-secondary',
        onClick: closeModal
      },
      {
        text: 'Delete',
        class: 'btn-danger',
        onClick: () => {
          records = records.filter(r => r.id !== recordId);
          saveRecords();
          closeModal();
          showToast('Record deleted', 'info');
          renderRecords();
          renderDashboard();
        }
      }
    ]
  });
}

/**
 * Open modal for Factory Reset with typed confirmation
 */
function promptFactoryReset() {
  const modal = document.getElementById('app-modal-backdrop');
  const icon = document.getElementById('modal-icon-container');
  const title = document.getElementById('modal-title-text');
  const body = document.getElementById('modal-body-text');
  const footer = document.getElementById('modal-footer-buttons');

  icon.className = 'modal-icon-wrap danger';
  icon.innerHTML = `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>`;
  title.textContent = 'Factory Reset App?';
  body.innerHTML = `
    This will permanently erase all <strong>${records.length}</strong> fuel records and restore default preferences.<br><br>
    To confirm, please type <strong>DELETE</strong> below:
    <input type="text" id="input-reset-confirm" class="input-field" placeholder="Type DELETE" style="margin-top:10px; text-transform:uppercase;">
  `;

  footer.innerHTML = `
    <button type="button" class="btn btn-secondary" onclick="closeModal()">Cancel</button>
    <button type="button" class="btn btn-danger" id="btn-modal-confirm-reset" disabled style="opacity:0.5;">Reset Everything</button>
  `;

  const confirmInput = document.getElementById('input-reset-confirm');
  const confirmBtn = document.getElementById('btn-modal-confirm-reset');

  confirmInput.oninput = function() {
    if (confirmInput.value.trim().toUpperCase() === 'DELETE') {
      confirmBtn.disabled = false;
      confirmBtn.style.opacity = '1';
    } else {
      confirmBtn.disabled = true;
      confirmBtn.style.opacity = '0.5';
    }
  };

  confirmBtn.onclick = function() {
    records = [];
    prefs = Object.assign({}, DEFAULT_PREFS);
    saveRecords();
    savePrefs();
    applyTheme(prefs.theme);
    closeModal();
    showToast('App has been reset to factory defaults', 'info');
    switchView('dashboard');
  };

  modal.classList.add('open');
  setTimeout(() => confirmInput.focus(), 100);
}

/**
 * Display toast notification
 */
function showToast(message, type = 'info') {
  const container = document.getElementById('toast-container');
  if (!container) return;

  const toast = document.createElement('div');
  toast.className = `toast-pill toast-${type}`;

  let iconSvg = '';
  if (type === 'success') {
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><polyline points="20 6 9 17 4 12"/></svg>`;
  } else if (type === 'error') {
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`;
  } else {
    iconSvg = `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5"><circle cx="12" cy="12" r="10"/><line x1="12" y1="16" x2="12" y2="12"/><line x1="12" y1="8" x2="12.01" y2="8"/></svg>`;
  }

  toast.innerHTML = `
    <div class="toast-icon-wrap ${type}">
      ${iconSvg}
    </div>
    <span class="toast-text">${escapeHtml(message)}</span>
  `;
  container.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('toast-hiding');
    setTimeout(() => toast.remove(), 250);
  }, 3200);
}

/**
 * Apply Dark, Light, or System theme
 */
function applyTheme(themeChoice) {
  let resolved = 'dark';
  if (themeChoice === 'system') {
    resolved = window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
  } else {
    resolved = themeChoice;
  }

  const isLight = resolved === 'light';
  if (isLight) {
    document.documentElement.setAttribute('data-theme', 'light');
    updateMetaThemeColor('#ffffff');
  } else {
    document.documentElement.removeAttribute('data-theme');
    updateMetaThemeColor('#1e293b');
  }

  document.querySelectorAll('.theme-icon-sun').forEach(el => {
    el.style.display = isLight ? 'none' : 'block';
  });
  document.querySelectorAll('.theme-icon-moon').forEach(el => {
    el.style.display = isLight ? 'block' : 'none';
  });
}

/**
 * Toggle theme from Top Bar or Sidebar icon button
 */
function toggleThemeHeader() {
  const current = document.documentElement.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
  const next = current === 'dark' ? 'light' : 'dark';
  prefs.theme = next;
  savePrefs();
  applyTheme(next);
  updateSettingsUI();
  showToast(`Switched to ${next} theme`, 'info');
}

/**
 * Update browser header theme-color meta tag
 */
function updateMetaThemeColor(color) {
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', color);
}
