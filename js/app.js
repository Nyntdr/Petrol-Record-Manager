/**
 * FuelTrack - Main Application Orchestrator
 * Coordinates form input handling, event listeners, router navigation,
 * and initializes all system modules on page load.
 */
'use strict';

/**
 * Handle Add/Edit Fuel Entry Form submission with comprehensive validation
 */
function handleFormSubmit(e) {
  e.preventDefault();
  clearFormErrors();

  const dateVal = document.getElementById('field-date').value;
  const odoVal = parseFloat(document.getElementById('field-odometer').value);
  const volVal = parseFloat(document.getElementById('field-volume').value);
  const costVal = parseFloat(document.getElementById('field-cost').value);
  const isFullTank = document.getElementById('field-fulltank').checked;
  const stationVal = document.getElementById('field-station').value.trim();
  const notesVal = document.getElementById('field-notes').value.trim();

  let hasErrors = false;

  // 1. Date Validation
  if (!dateVal) {
    document.getElementById('field-date').classList.add('has-error');
    document.getElementById('err-date').classList.add('visible');
    hasErrors = true;
  }

  // 2. Odometer Validation
  const sorted = records.slice().sort((a, b) => (Number(a.odometer) || 0) - (Number(b.odometer) || 0));

  if (isNaN(odoVal) || odoVal < 0) {
    document.getElementById('field-odometer').classList.add('has-error');
    document.getElementById('err-odometer').textContent = 'Please enter a valid odometer number.';
    document.getElementById('err-odometer').classList.add('visible');
    hasErrors = true;
  } else {
    if (editingRecordId) {
      const editIdx = sorted.findIndex(r => r.id === editingRecordId);
      const prev = editIdx > 0 ? sorted[editIdx - 1] : null;
      const next = editIdx < sorted.length - 1 ? sorted[editIdx + 1] : null;

      if (prev && odoVal <= Number(prev.odometer)) {
        document.getElementById('field-odometer').classList.add('has-error');
        document.getElementById('err-odometer').textContent = `Must be greater than previous entry (${Number(prev.odometer).toLocaleString()} ${prefs.distanceUnit}).`;
        document.getElementById('err-odometer').classList.add('visible');
        hasErrors = true;
      } else if (next && odoVal >= Number(next.odometer)) {
        document.getElementById('field-odometer').classList.add('has-error');
        document.getElementById('err-odometer').textContent = `Must be less than next entry (${Number(next.odometer).toLocaleString()} ${prefs.distanceUnit}).`;
        document.getElementById('err-odometer').classList.add('visible');
        hasErrors = true;
      }
    } else {
      if (sorted.length > 0) {
        const last = sorted[sorted.length - 1];
        if (odoVal <= Number(last.odometer)) {
          document.getElementById('field-odometer').classList.add('has-error');
          document.getElementById('err-odometer').textContent = `Must be greater than last entry (${Number(last.odometer).toLocaleString()} ${prefs.distanceUnit}).`;
          document.getElementById('err-odometer').classList.add('visible');
          hasErrors = true;
        }
      }
    }
  }

  // 3. Volume Validation
  if (isNaN(volVal) || volVal <= 0) {
    document.getElementById('field-volume').classList.add('has-error');
    document.getElementById('err-volume').classList.add('visible');
    hasErrors = true;
  }

  // 4. Cost Validation
  if (isNaN(costVal) || costVal <= 0) {
    document.getElementById('field-cost').classList.add('has-error');
    document.getElementById('err-cost').classList.add('visible');
    hasErrors = true;
  }

  if (hasErrors) {
    showToast('Please correct form errors before saving', 'error');
    const firstErr = document.querySelector('#fuel-form .has-error');
    if (firstErr) {
      firstErr.scrollIntoView({ behavior: 'smooth', block: 'center' });
      firstErr.focus({ preventScroll: true });
    }
    return;
  }

  // Build standard record object
  const recordPayload = {
    id: editingRecordId || generateUUID(),
    date: dateVal,
    odometer: odoVal,
    volume: volVal,
    totalCost: costVal,
    isFullTank: Boolean(isFullTank),
    station: stationVal || '',
    notes: notesVal || ''
  };

  if (editingRecordId) {
    const index = records.findIndex(r => r.id === editingRecordId);
    if (index !== -1) {
      records[index] = recordPayload;
      saveRecords();
      showToast('Fill-up record updated!', 'success');
    }
  } else {
    records.push(recordPayload);
    saveRecords();
    showToast('Fill-up recorded successfully!', 'success');
  }

  editingRecordId = null;
  setupFormDefaults();
  switchView('records');
}

/**
 * Reset all active search and date filters
 */
function clearAllFilters() {
  filters.search = '';
  filters.startDate = '';
  filters.endDate = '';
  filters.tankType = 'all';
  recordsCurrentPage = 1;
  document.getElementById('search-input').value = '';
  document.getElementById('filter-start-date').value = '';
  document.getElementById('filter-end-date').value = '';
  document.getElementById('btn-search-clear').classList.remove('visible');
  document.querySelectorAll('#tank-filter-chips .chip-btn').forEach(btn => {
    btn.classList.toggle('selected', btn.getAttribute('data-tank') === 'all');
  });
  document.querySelectorAll('#date-preset-chips .chip-btn').forEach(btn => {
    btn.classList.remove('selected');
  });
  renderRecords();
}

/**
 * Bind all interactive UI event handlers
 */
function setupEventListeners() {
  // Bottom Navigation Switching
  document.querySelectorAll('.bottom-nav .nav-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const targetView = btn.getAttribute('data-view');
      if (targetView === 'add' && editingRecordId) {
        editingRecordId = null;
        setupFormDefaults();
      }
      switchView(targetView);
    });
  });

  // Top App Bar & Sidebar Theme Toggles
  const topThemeBtn = document.getElementById('btn-theme-toggle');
  const sidebarThemeBtn = document.getElementById('btn-sidebar-theme-toggle');
  if (topThemeBtn) topThemeBtn.addEventListener('click', toggleThemeHeader);
  if (sidebarThemeBtn) sidebarThemeBtn.addEventListener('click', toggleThemeHeader);

  // System Theme Preference Change
  if (window.matchMedia) {
    window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => {
      if (prefs.theme === 'system') {
        applyTheme('system');
      }
    });
  }

  // Form Submission & Live Input Calculators
  document.getElementById('fuel-form').addEventListener('submit', handleFormSubmit);
  document.getElementById('field-odometer').addEventListener('input', updateOdometerHelper);
  document.getElementById('field-volume').addEventListener('input', () => updateUnitPriceLive('volume'));
  document.getElementById('field-cost').addEventListener('input', () => updateUnitPriceLive('cost'));
  const unitPriceInput = document.getElementById('field-unit-price');
  if (unitPriceInput) unitPriceInput.addEventListener('input', () => updateUnitPriceLive('unitPrice'));

  // Cancel Edit Button
  document.getElementById('btn-cancel-edit').addEventListener('click', () => {
    editingRecordId = null;
    setupFormDefaults();
    switchView('records');
  });

  // Optional Fields Accordion Toggle
  const accordionBtn = document.getElementById('btn-toggle-accordion');
  const accordionContent = document.getElementById('accordion-optional-fields');
  accordionBtn.addEventListener('click', () => {
    const isOpen = accordionContent.classList.toggle('open');
    accordionBtn.classList.toggle('open', isOpen);
    accordionBtn.setAttribute('aria-expanded', String(isOpen));
  });

  // Search & Date Filter Inputs
  const searchInput = document.getElementById('search-input');
  const searchClear = document.getElementById('btn-search-clear');
  const startDateInput = document.getElementById('filter-start-date');
  const endDateInput = document.getElementById('filter-end-date');

  searchInput.addEventListener('input', () => {
    filters.search = searchInput.value;
    recordsCurrentPage = 1;
    searchClear.classList.toggle('visible', Boolean(searchInput.value));
    renderRecords();
  });

  searchClear.addEventListener('click', () => {
    searchInput.value = '';
    filters.search = '';
    recordsCurrentPage = 1;
    searchClear.classList.remove('visible');
    renderRecords();
  });

  startDateInput.addEventListener('change', () => {
    filters.startDate = startDateInput.value;
    document.querySelectorAll('#date-preset-chips .chip-btn').forEach(b => b.classList.remove('selected'));
    recordsCurrentPage = 1;
    renderRecords();
  });

  endDateInput.addEventListener('change', () => {
    filters.endDate = endDateInput.value;
    document.querySelectorAll('#date-preset-chips .chip-btn').forEach(b => b.classList.remove('selected'));
    recordsCurrentPage = 1;
    renderRecords();
  });

  // Quick Date Range Preset Chips
  document.querySelectorAll('#date-preset-chips .chip-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const range = btn.getAttribute('data-range');
      const isAlreadySelected = btn.classList.contains('selected');

      document.querySelectorAll('#date-preset-chips .chip-btn').forEach(b => b.classList.remove('selected'));
      if (isAlreadySelected) {
        filters.startDate = '';
        filters.endDate = '';
      } else {
        btn.classList.add('selected');
        const now = new Date();
        const toIsoDate = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const endStr = toIsoDate(now);
        let start = new Date(now);
        if (range === 'month') {
          start = new Date(now.getFullYear(), now.getMonth(), 1);
        } else if (range === '30d') {
          start.setDate(now.getDate() - 30);
        } else if (range === 'year') {
          start = new Date(now.getFullYear(), 0, 1);
        }
        filters.startDate = toIsoDate(start);
        filters.endDate = endStr;
      }

      startDateInput.value = filters.startDate;
      endDateInput.value = filters.endDate;
      recordsCurrentPage = 1;
      renderRecords();
    });
  });

  document.getElementById('btn-clear-all-filters').addEventListener('click', clearAllFilters);

  // Tank Type Filter Chips
  document.querySelectorAll('#tank-filter-chips .chip-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      filters.tankType = btn.getAttribute('data-tank');
      recordsCurrentPage = 1;
      document.querySelectorAll('#tank-filter-chips .chip-btn').forEach(b => {
        b.classList.toggle('selected', b === btn);
      });
      renderRecords();
    });
  });

  // Records Sort Toggle
  const sortBtn = document.getElementById('btn-sort-records');
  if (sortBtn) {
    sortBtn.addEventListener('click', () => {
      filters.sort = filters.sort === 'desc' ? 'asc' : 'desc';
      document.getElementById('sort-records-label').textContent = filters.sort === 'desc' ? 'Newest' : 'Oldest';
      sortBtn.classList.toggle('is-asc', filters.sort === 'asc');
      recordsCurrentPage = 1;
      renderRecords();
    });
  }

  // Records View Mode Switcher (Cards vs Table)
  const btnViewCards = document.getElementById('btn-view-cards');
  const btnViewTable = document.getElementById('btn-view-table');
  if (btnViewCards) btnViewCards.addEventListener('click', () => setRecordsViewMode('cards'));
  if (btnViewTable) btnViewTable.addEventListener('click', () => setRecordsViewMode('table'));

  // Settings: Currency Preset Selection
  document.querySelectorAll('#currency-chip-group .chip-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      prefs.currencySymbol = btn.getAttribute('data-curr');
      savePrefs();
      updateSettingsUI();
      renderDashboard();
      showToast(`Currency updated to ${prefs.currencySymbol}`, 'success');
    });
  });

  // Settings: Custom Currency Input
  document.getElementById('setting-custom-currency').addEventListener('change', (e) => {
    const val = e.target.value.trim();
    if (val) {
      prefs.currencySymbol = val;
      savePrefs();
      updateSettingsUI();
      renderDashboard();
      showToast(`Custom currency set to ${prefs.currencySymbol}`, 'success');
    }
  });

  // Settings: Unit System Switcher (Metric vs Imperial)
  document.querySelectorAll('#seg-unit-system .segmented-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const sys = btn.getAttribute('data-system');
      if (sys === 'metric') {
        prefs.distanceUnit = 'km';
        prefs.volumeUnit = 'L';
        prefs.efficiencyFormat = 'km/L';
      } else {
        prefs.distanceUnit = 'miles';
        prefs.volumeUnit = 'gal';
        prefs.efficiencyFormat = 'MPG';
      }
      savePrefs();
      updateSettingsUI();
      renderDashboard();
      renderRecords();
      showToast(`Switched to ${sys.toUpperCase()} units`, 'success');
    });
  });

  // Settings: Efficiency Format Selector
  document.querySelectorAll('#seg-efficiency-format .segmented-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      prefs.efficiencyFormat = btn.getAttribute('data-eff');
      savePrefs();
      updateSettingsUI();
      renderDashboard();
      renderRecords();
      showToast(`Efficiency format: ${prefs.efficiencyFormat}`, 'success');
    });
  });

  // Settings: Theme Mode Selector
  document.querySelectorAll('#seg-theme-mode .segmented-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      prefs.theme = btn.getAttribute('data-theme');
      savePrefs();
      applyTheme(prefs.theme);
      updateSettingsUI();
      showToast(`Theme mode set to ${prefs.theme}`, 'success');
    });
  });

  // Settings: Backup & Restore Actions
  document.getElementById('btn-export-json').addEventListener('click', exportJSONBackup);
  document.getElementById('btn-export-csv').addEventListener('click', exportCSVBackup);
  document.getElementById('btn-trigger-import').addEventListener('click', () => {
    document.getElementById('file-import-json').click();
  });
  document.getElementById('file-import-json').addEventListener('change', handleFileImport);
  document.getElementById('btn-load-sample').addEventListener('click', loadSampleData);
  document.getElementById('btn-factory-reset').addEventListener('click', promptFactoryReset);

  // PWA Install Triggers (Mobile Header, Desktop Sidebar, Banner, Settings)
  const topInstallBtn = document.getElementById('btn-top-install');
  if (topInstallBtn) topInstallBtn.addEventListener('click', promptPwaInstall);

  const sidebarInstallBtn = document.getElementById('btn-sidebar-install');
  if (sidebarInstallBtn) sidebarInstallBtn.addEventListener('click', promptPwaInstall);

  const bannerInstallBtn = document.getElementById('btn-banner-install');
  if (bannerInstallBtn) bannerInstallBtn.addEventListener('click', promptPwaInstall);

  const bannerDismissBtn = document.getElementById('btn-banner-dismiss');
  if (bannerDismissBtn) bannerDismissBtn.addEventListener('click', dismissPwaBanner);

  const settingsInstallBtn = document.getElementById('btn-settings-install');
  if (settingsInstallBtn) settingsInstallBtn.addEventListener('click', promptPwaInstall);

  // Modal Backdrop Click & Escape Key Dismiss
  document.getElementById('app-modal-backdrop').addEventListener('click', (e) => {
    if (e.target.id === 'app-modal-backdrop') closeModal();
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
      return;
    }

    // Skip shortcuts when typing in form controls or when modal is open
    const tag = (e.target && e.target.tagName) ? e.target.tagName.toLowerCase() : '';
    const isTyping = tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable;
    const modalOpen = document.getElementById('app-modal-backdrop').classList.contains('active');
    if (isTyping || modalOpen || e.metaKey || e.ctrlKey || e.altKey) return;

    if (e.key === '1') switchView('dashboard');
    else if (e.key === '2' || e.key.toLowerCase() === 'n') {
      if (editingRecordId) {
        editingRecordId = null;
        setupFormDefaults();
      }
      switchView('add');
    } else if (e.key === '3') switchView('records');
    else if (e.key === '4') switchView('settings');
    else if (e.key === '/') {
      e.preventDefault();
      switchView('records');
      setTimeout(() => document.getElementById('search-input').focus(), 50);
    }
  });
}

/**
 * Bootstraps the application state and UI
 */
function initApp() {
  loadStorageData();
  applyTheme(prefs.theme);
  initPwaServices();
  setupFormDefaults();
  setupEventListeners();
  updateSettingsUI();
  switchView('dashboard');
}

// Start application when DOM is parsed
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', initApp);
} else {
  initApp();
}
