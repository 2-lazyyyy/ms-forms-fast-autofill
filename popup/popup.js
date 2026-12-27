const {
  DEFAULT_RULES,
  cloneRules,
  normalizeSettings,
  getActiveProfile
} = globalThis.MS_FORMS_DEFAULTS;

const state = {
  settings: null,
  expandedRuleIds: new Set(),
  searchQuery: '',
  readyOnly: false,
  saveTimer: null,
  dialogResolver: null
};

const els = {
  fillBtn: document.getElementById('fill-btn'),
  savePill: document.getElementById('save-pill'),
  profileSelect: document.getElementById('profile-select'),
  newProfileBtn: document.getElementById('new-profile-btn'),
  renameProfileBtn: document.getElementById('rename-profile-btn'),
  deleteProfileBtn: document.getElementById('delete-profile-btn'),
  statusBanner: document.getElementById('status-banner'),
  tabRules: document.getElementById('tab-rules'),
  tabSettings: document.getElementById('tab-settings'),
  panelRules: document.getElementById('panel-rules'),
  panelSettings: document.getElementById('panel-settings'),
  rulesCountBadge: document.getElementById('rules-count-badge'),
  ruleSearch: document.getElementById('rule-search'),
  filterReadyBtn: document.getElementById('filter-ready-btn'),
  toggleKeywordsBtn: document.getElementById('toggle-keywords-btn'),
  toggleAllBtn: document.getElementById('toggle-all-btn'),
  profileList: document.getElementById('profile-list'),
  emptyRulesState: document.getElementById('empty-rules-state'),
  addFieldBtn: document.getElementById('add-field-btn'),
  autoFillOnLoad: document.getElementById('auto-fill-on-load'),
  overwriteExisting: document.getElementById('overwrite-existing'),
  useKeywordRules: document.getElementById('use-keyword-rules'),
  useLocalModel: document.getElementById('use-local-model'),
  exportJsonBtn: document.getElementById('export-json-btn'),
  importJsonBtn: document.getElementById('import-json-btn'),
  importFileInput: document.getElementById('import-file-input'),
  resetDefaultsBtn: document.getElementById('reset-defaults-btn'),
  appDialog: document.getElementById('app-dialog'),
  dialogForm: document.getElementById('dialog-form'),
  dialogTitle: document.getElementById('dialog-title'),
  dialogMessage: document.getElementById('dialog-message'),
  dialogInputGroup: document.getElementById('dialog-input-group'),
  dialogInput: document.getElementById('dialog-input'),
  dialogCloneGroup: document.getElementById('dialog-clone-group'),
  dialogCloneCheck: document.getElementById('dialog-clone-check'),
  dialogCancelBtn: document.getElementById('dialog-cancel-btn'),
  dialogConfirmBtn: document.getElementById('dialog-confirm-btn')
};

function setStatus(text, tone = 'info') {
  els.statusBanner.textContent = text;
  els.statusBanner.className = 'status-banner';
  if (tone === 'success') els.statusBanner.classList.add('is-success');
  if (tone === 'warn') els.statusBanner.classList.add('is-warn');
  if (tone === 'error') els.statusBanner.classList.add('is-error');
}

function setSaveState(saving) {
  els.savePill.textContent = saving ? 'Saving...' : 'Saved';
  els.savePill.classList.toggle('is-saving', saving);
}

async function persistSettingsNow() {
  clearTimeout(state.saveTimer);
  setSaveState(true);
  await chrome.storage.local.set({ settings: state.settings });
  setSaveState(false);
}

function schedulePersist() {
  setSaveState(true);
  clearTimeout(state.saveTimer);
  state.saveTimer = setTimeout(async () => {
    await chrome.storage.local.set({ settings: state.settings });
    setSaveState(false);
  }, 200);
}

function getCurrentProfile() {
  if (!state.settings || !Array.isArray(state.settings.profiles) || state.settings.profiles.length === 0) {
    state.settings = normalizeSettings(state.settings);
  }
  return (
    state.settings.profiles.find((p) => p.id === state.settings.activeProfileId) ||
    state.settings.profiles[0]
  );
}

function renderProfileSelector() {
  const { profiles, activeProfileId } = state.settings;
  els.profileSelect.replaceChildren();
  for (const profile of profiles) {
    const opt = document.createElement('option');
    opt.value = profile.id;
    const readyCount = profile.rules.filter((r) => r.value.trim() !== '').length;
    opt.textContent = `${profile.name} (${readyCount}/${profile.rules.length})`;
    if (profile.id === activeProfileId) opt.selected = true;
    els.profileSelect.appendChild(opt);
  }
  els.deleteProfileBtn.disabled = profiles.length <= 1;
}

function updateRulesCounters(profile) {
  const total = profile.rules.length;
  const ready = profile.rules.filter((r) => r.value.trim() !== '').length;
  els.rulesCountBadge.textContent = `${ready}/${total}`;
}

function ruleMatchesFilter(rule) {
  if (state.readyOnly && rule.value.trim() === '') return false;
  if (!state.searchQuery) return true;
  const q = state.searchQuery.toLowerCase();
  return (
    rule.label.toLowerCase().includes(q) ||
    rule.value.toLowerCase().includes(q) ||
    rule.keywords.toLowerCase().includes(q)
  );
}

function updateCardSummary(card, rule) {
  const isReady = rule.value.trim() !== '';
  card.classList.toggle('is-ready', isReady);
  card.querySelector('.rule-title-text').textContent = rule.label || 'Untitled rule';
  card.querySelector('.rule-preview').textContent = isReady ? rule.value : 'Not set';
}

const ML_CATEGORY_OPTIONS = [
  { value: 'auto', text: 'Auto-detect (Recommended)' },
  { value: 'full_name_en', text: 'Full Name (English)' },
  { value: 'full_name_mm', text: 'Full Name (မြန်မာ)' },
  { value: 'father_name_en', text: "Father's Name (English)" },
  { value: 'father_name_mm', text: 'Father Name (မြန်မာ)' },
  { value: 'mother_name_en', text: "Mother's Name (English)" },
  { value: 'mother_name_mm', text: 'Mother Name (မြန်မာ)' },
  { value: 'phone', text: 'Phone Number' },
  { value: 'email', text: 'Email' },
  { value: 'nrc_id', text: 'NRC / ID' },
  { value: 'dob', text: 'Date of Birth (DOB)' },
  { value: 'age', text: 'Age' },
  { value: 'gender', text: 'Gender' },
  { value: 'organization', text: 'Company / Dept / School' },
  { value: 'position', text: 'Position / Role' },
  { value: 'address', text: 'Address / City' },
  { value: 'none', text: 'None (Keywords only)' }
];

function createRuleCard(rule, index, totalCount) {
  const isExpanded = state.expandedRuleIds.has(rule.id);
  const isReady = rule.value.trim() !== '';

  const card = document.createElement('div');
  card.className = `rule-card${isReady ? ' is-ready' : ''}`;
  card.dataset.ruleId = rule.id;

  const bodyId = `rule-body-${rule.id}`;

  const summaryRow = document.createElement('div');
  summaryRow.className = 'rule-summary-row';

  const summaryBtn = document.createElement('button');
  summaryBtn.type = 'button';
  summaryBtn.className = 'rule-summary-btn';
  summaryBtn.setAttribute('aria-expanded', String(isExpanded));
  summaryBtn.setAttribute('aria-controls', bodyId);

  const left = document.createElement('span');
  left.className = 'rule-summary-left';

  const dot = document.createElement('span');
  dot.className = 'rule-dot';
  dot.setAttribute('aria-hidden', 'true');

  const titleSpan = document.createElement('span');
  titleSpan.className = 'rule-title-text';
  titleSpan.textContent = rule.label || 'Untitled rule';

  left.append(dot, titleSpan);

  const right = document.createElement('span');
  right.className = 'rule-summary-right';

  const previewSpan = document.createElement('span');
  previewSpan.className = 'rule-preview';
  previewSpan.textContent = isReady ? rule.value : 'Not set';

  const chevron = document.createElement('span');
  chevron.className = 'chevron';
  chevron.setAttribute('aria-hidden', 'true');
  chevron.textContent = '▼';

  right.append(previewSpan, chevron);
  summaryBtn.append(left, right);

  const quickDeleteBtn = document.createElement('button');
  quickDeleteBtn.type = 'button';
  quickDeleteBtn.className = 'rule-quick-delete';
  quickDeleteBtn.title = 'Delete this rule';
  quickDeleteBtn.setAttribute('aria-label', `Delete ${rule.label || 'rule'}`);
  quickDeleteBtn.textContent = '✕';
  quickDeleteBtn.addEventListener('click', async () => {
    const profile = getCurrentProfile();
    const removeIdx = profile.rules.findIndex((r) => r.id === rule.id);
    if (removeIdx === -1) return;
    profile.rules.splice(removeIdx, 1);
    state.expandedRuleIds.delete(rule.id);
    await persistSettingsNow();
    renderAll();
    setStatus(`Deleted "${rule.label || 'Untitled rule'}".`, 'info');
  });

  summaryRow.append(summaryBtn, quickDeleteBtn);

  const body = document.createElement('div');
  body.className = 'rule-body';
  body.id = bodyId;
  body.hidden = !isExpanded;

  summaryBtn.addEventListener('click', () => {
    const nextExpanded = !state.expandedRuleIds.has(rule.id);
    if (nextExpanded) {
      state.expandedRuleIds.add(rule.id);
    } else {
      state.expandedRuleIds.delete(rule.id);
    }
    summaryBtn.setAttribute('aria-expanded', String(nextExpanded));
    body.hidden = !nextExpanded;
    syncToggleAllButton();
    if (nextExpanded) {
      card.scrollIntoView({ block: 'nearest' });
    }
  });

  const makeField = (labelText, value, placeholder, onInput) => {
    const wrap = document.createElement('div');
    wrap.className = 'field';
    const inputId = `${rule.id}-${labelText.replace(/\W+/g, '').toLowerCase()}`;
    const label = document.createElement('label');
    label.setAttribute('for', inputId);
    label.textContent = labelText;

    const input = document.createElement('input');
    input.type = 'text';
    input.id = inputId;
    input.value = value;
    input.placeholder = placeholder;
    input.addEventListener('input', () => {
      onInput(input.value);
      updateCardSummary(card, rule);
      const profile = getCurrentProfile();
      updateRulesCounters(profile);
      renderProfileSelector();
      schedulePersist();
    });

    wrap.append(label, input);
    return { wrap, input };
  };

  const nameField = makeField(
    'Rule name',
    rule.label,
    'e.g. Full Name (နာမည် / အမည်)',
    (v) => { rule.label = v; }
  );
  nameField.input.className = 'rule-name-input';

  const valueField = makeField(
    'Answer to fill (comma-separate alternatives for Radio/Dropdown)',
    rule.value,
    'Your saved answer value',
    (v) => { rule.value = v; }
  );

  const kwField = makeField(
    'Match keywords (comma-separated EN & MM)',
    rule.keywords,
    'e.g. နာမည်, အမည်, full name, name',
    (v) => { rule.keywords = v; }
  );

  const exField = makeField(
    'Exclude keywords (optional)',
    rule.excludes,
    'e.g. company, manager, ကုမ္ပဏီ',
    (v) => { rule.excludes = v; }
  );

  const mlWrap = document.createElement('div');
  mlWrap.className = 'field';
  const mlId = `${rule.id}-mlcategory`;
  const mlLabel = document.createElement('label');
  mlLabel.setAttribute('for', mlId);
  mlLabel.textContent = 'Local ML Category (Fallback if keywords miss)';
  const mlSelect = document.createElement('select');
  mlSelect.id = mlId;
  for (const optDef of ML_CATEGORY_OPTIONS) {
    const opt = document.createElement('option');
    opt.value = optDef.value;
    opt.textContent = optDef.text;
    if ((rule.mlCategory || 'auto') === optDef.value) opt.selected = true;
    mlSelect.appendChild(opt);
  }
  mlSelect.addEventListener('change', () => {
    rule.mlCategory = mlSelect.value;
    schedulePersist();
  });
  mlWrap.append(mlLabel, mlSelect);

  const actions = document.createElement('div');
  actions.className = 'rule-card-actions';

  const moveGroup = document.createElement('div');
  moveGroup.className = 'move-group';

  const upBtn = document.createElement('button');
  upBtn.type = 'button';
  upBtn.className = 'btn-icon';
  upBtn.textContent = 'Up';
  upBtn.disabled = index === 0;
  upBtn.setAttribute('aria-label', `Move ${rule.label || 'rule'} up`);
  upBtn.addEventListener('click', async () => {
    const profile = getCurrentProfile();
    if (index <= 0) return;
    [profile.rules[index - 1], profile.rules[index]] = [profile.rules[index], profile.rules[index - 1]];
    await persistSettingsNow();
    renderAll();
  });

  const downBtn = document.createElement('button');
  downBtn.type = 'button';
  downBtn.className = 'btn-icon';
  downBtn.textContent = 'Down';
  downBtn.disabled = index >= totalCount - 1;
  downBtn.setAttribute('aria-label', `Move ${rule.label || 'rule'} down`);
  downBtn.addEventListener('click', async () => {
    const profile = getCurrentProfile();
    if (index >= profile.rules.length - 1) return;
    [profile.rules[index + 1], profile.rules[index]] = [profile.rules[index], profile.rules[index + 1]];
    await persistSettingsNow();
    renderAll();
  });

  const dupBtn = document.createElement('button');
  dupBtn.type = 'button';
  dupBtn.className = 'btn-icon';
  dupBtn.textContent = 'Duplicate';
  dupBtn.addEventListener('click', async () => {
    const profile = getCurrentProfile();
    const copy = {
      ...rule,
      id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      label: `${rule.label || 'Rule'} (Copy)`
    };
    profile.rules.splice(index + 1, 0, copy);
    state.expandedRuleIds.add(copy.id);
    await persistSettingsNow();
    renderAll();
  });

  moveGroup.append(upBtn, downBtn, dupBtn);

  const removeBtn = document.createElement('button');
  removeBtn.type = 'button';
  removeBtn.className = 'btn-danger';
  removeBtn.textContent = 'Remove';
  removeBtn.addEventListener('click', async () => {
    const profile = getCurrentProfile();
    const removeIdx = profile.rules.findIndex((r) => r.id === rule.id);
    if (removeIdx === -1) return;
    profile.rules.splice(removeIdx, 1);
    state.expandedRuleIds.delete(rule.id);
    await persistSettingsNow();
    renderAll();
    setStatus(`Deleted "${rule.label || 'Untitled rule'}".`, 'info');
  });

  actions.append(moveGroup, removeBtn);
  body.append(nameField.wrap, valueField.wrap, kwField.wrap, exField.wrap, mlWrap, actions);
  card.append(summaryRow, body);

  return card;
}

function syncToggleAllButton() {
  const profile = getCurrentProfile();
  const visible = profile.rules.filter(ruleMatchesFilter);
  const anyCollapsed = visible.some((r) => !state.expandedRuleIds.has(r.id));
  els.toggleAllBtn.textContent = anyCollapsed ? 'Expand all' : 'Collapse all';
}

function renderRulesList() {
  const profile = getCurrentProfile();
  updateRulesCounters(profile);
  els.profileList.replaceChildren();

  let renderedCount = 0;
  profile.rules.forEach((rule, idx) => {
    if (!ruleMatchesFilter(rule)) return;
    renderedCount += 1;
    els.profileList.appendChild(createRuleCard(rule, idx, profile.rules.length));
  });

  els.emptyRulesState.hidden = renderedCount > 0;
  syncToggleAllButton();
}

function syncKeywordToggleUI() {
  const enabled = state.settings.useKeywordRules !== false;
  els.useKeywordRules.checked = enabled;
  els.toggleKeywordsBtn.setAttribute('aria-pressed', String(enabled));
  els.toggleKeywordsBtn.textContent = enabled ? 'Keywords: ON' : 'Keywords: OFF (ML Only)';
  els.toggleKeywordsBtn.classList.toggle('is-ml-only', !enabled);
}

function renderAll() {
  els.autoFillOnLoad.checked = Boolean(state.settings.autoFillOnLoad);
  els.overwriteExisting.checked = Boolean(state.settings.overwriteExisting);
  els.useLocalModel.checked = state.settings.useLocalModel !== false;
  syncKeywordToggleUI();
  renderProfileSelector();
  renderRulesList();
}

function switchTab(activeTab) {
  const isRules = activeTab === 'rules';
  els.tabRules.setAttribute('aria-selected', String(isRules));
  els.tabRules.tabIndex = isRules ? 0 : -1;
  els.panelRules.hidden = !isRules;

  els.tabSettings.setAttribute('aria-selected', String(!isRules));
  els.tabSettings.tabIndex = isRules ? -1 : 0;
  els.panelSettings.hidden = isRules;
}

function openDialog({ title, message = '', showInput = false, inputValue = '', showClone = false, confirmText = 'Confirm' }) {
  els.dialogTitle.textContent = title;
  els.dialogMessage.textContent = message;
  els.dialogMessage.hidden = !message;

  els.dialogInputGroup.hidden = !showInput;
  els.dialogInput.value = inputValue;
  els.dialogInput.required = showInput;

  els.dialogCloneGroup.hidden = !showClone;
  els.dialogCloneCheck.checked = true;
  els.dialogConfirmBtn.textContent = confirmText;

  return new Promise((resolve) => {
    state.dialogResolver = resolve;
    els.appDialog.showModal();
    if (showInput) {
      els.dialogInput.focus();
      els.dialogInput.select();
    } else {
      els.dialogConfirmBtn.focus();
    }
  });
}

els.dialogForm.addEventListener('submit', (event) => {
  event.preventDefault();
  const resolver = state.dialogResolver;
  state.dialogResolver = null;
  els.appDialog.close();
  if (resolver) {
    resolver({
      confirmed: true,
      value: els.dialogInput.value.trim(),
      cloneRules: els.dialogCloneCheck.checked
    });
  }
});

els.dialogCancelBtn.addEventListener('click', () => {
  const resolver = state.dialogResolver;
  state.dialogResolver = null;
  els.appDialog.close();
  if (resolver) resolver({ confirmed: false });
});

els.appDialog.addEventListener('cancel', () => {
  const resolver = state.dialogResolver;
  state.dialogResolver = null;
  if (resolver) resolver({ confirmed: false });
});

// Tabs events + Arrow key navigation
[els.tabRules, els.tabSettings].forEach((tab) => {
  tab.addEventListener('click', () => {
    switchTab(tab === els.tabRules ? 'rules' : 'settings');
  });
  tab.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      const next = tab === els.tabRules ? els.tabSettings : els.tabRules;
      next.focus();
      switchTab(next === els.tabRules ? 'rules' : 'settings');
    }
  });
});

// Profile management
els.profileSelect.addEventListener('change', async () => {
  state.settings.activeProfileId = els.profileSelect.value;
  state.expandedRuleIds.clear();
  await persistSettingsNow();
  renderAll();
  setStatus(`Switched to "${getCurrentProfile().name}".`, 'info');
});

els.newProfileBtn.addEventListener('click', async () => {
  const res = await openDialog({
    title: 'Create New Profile',
    showInput: true,
    inputValue: `Profile ${state.settings.profiles.length + 1}`,
    showClone: true,
    confirmText: 'Create'
  });
  if (!res.confirmed || !res.value) return;

  const newProfile = {
    id: `profile_${Date.now()}`,
    name: res.value,
    rules: res.cloneRules ? cloneRules(getCurrentProfile().rules) : cloneRules(DEFAULT_RULES)
  };
  state.settings.profiles.push(newProfile);
  state.settings.activeProfileId = newProfile.id;
  state.expandedRuleIds.clear();
  await persistSettingsNow();
  renderAll();
  setStatus(`Created profile "${newProfile.name}".`, 'success');
});

els.renameProfileBtn.addEventListener('click', async () => {
  const profile = getCurrentProfile();
  const res = await openDialog({
    title: 'Rename Profile',
    showInput: true,
    inputValue: profile.name,
    confirmText: 'Save Name'
  });
  if (!res.confirmed || !res.value) return;
  profile.name = res.value;
  await persistSettingsNow();
  renderProfileSelector();
  setStatus(`Renamed profile to "${profile.name}".`, 'success');
});

els.deleteProfileBtn.addEventListener('click', async () => {
  if (state.settings.profiles.length <= 1) return;
  const profile = getCurrentProfile();
  const res = await openDialog({
    title: 'Delete Profile',
    message: `Delete "${profile.name}" and all of its rules?`,
    confirmText: 'Delete'
  });
  if (!res.confirmed) return;

  state.settings.profiles = state.settings.profiles.filter((p) => p.id !== profile.id);
  state.settings.activeProfileId = state.settings.profiles[0].id;
  state.expandedRuleIds.clear();
  await persistSettingsNow();
  renderAll();
  setStatus(`Deleted "${profile.name}".`, 'info');
});

// Rules toolbar & Add rule
els.ruleSearch.addEventListener('input', () => {
  state.searchQuery = els.ruleSearch.value.trim();
  renderRulesList();
});

els.filterReadyBtn.addEventListener('click', () => {
  state.readyOnly = !state.readyOnly;
  els.filterReadyBtn.setAttribute('aria-pressed', String(state.readyOnly));
  renderRulesList();
});

els.toggleKeywordsBtn.addEventListener('click', async () => {
  const next = state.settings.useKeywordRules === false;
  state.settings.useKeywordRules = next;
  syncKeywordToggleUI();
  await persistSettingsNow();
  setStatus(
    next
      ? 'Match keywords re-enabled (Rules + ML fallback).'
      : 'Match keywords temporarily disabled — testing Local ML Model only.',
    next ? 'info' : 'warn'
  );
});

els.toggleAllBtn.addEventListener('click', () => {
  const profile = getCurrentProfile();
  const visible = profile.rules.filter(ruleMatchesFilter);
  const shouldExpand = visible.some((r) => !state.expandedRuleIds.has(r.id));
  for (const r of visible) {
    if (shouldExpand) state.expandedRuleIds.add(r.id);
    else state.expandedRuleIds.delete(r.id);
  }
  renderRulesList();
});

els.addFieldBtn.addEventListener('click', async () => {
  const profile = getCurrentProfile();
  const newRule = {
    id: `rule_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    label: '',
    value: '',
    keywords: '',
    excludes: ''
  };
  profile.rules.push(newRule);
  state.searchQuery = '';
  state.readyOnly = false;
  els.ruleSearch.value = '';
  els.filterReadyBtn.setAttribute('aria-pressed', 'false');
  state.expandedRuleIds.add(newRule.id);

  await persistSettingsNow();
  renderAll();

  const newCard = els.profileList.querySelector(`[data-rule-id="${newRule.id}"]`);
  const input = newCard?.querySelector('.rule-name-input');
  if (input) {
    newCard.scrollIntoView({ block: 'nearest' });
    input.focus();
  }
});

// Options & Backup
els.autoFillOnLoad.addEventListener('change', async () => {
  state.settings.autoFillOnLoad = els.autoFillOnLoad.checked;
  await persistSettingsNow();
});

els.overwriteExisting.addEventListener('change', async () => {
  state.settings.overwriteExisting = els.overwriteExisting.checked;
  await persistSettingsNow();
});

els.useKeywordRules.addEventListener('change', async () => {
  state.settings.useKeywordRules = els.useKeywordRules.checked;
  syncKeywordToggleUI();
  await persistSettingsNow();
});

els.useLocalModel.addEventListener('change', async () => {
  state.settings.useLocalModel = els.useLocalModel.checked;
  await persistSettingsNow();
});

els.exportJsonBtn.addEventListener('click', async () => {
  await persistSettingsNow();
  const payload = JSON.stringify(state.settings, null, 2);
  const blob = new Blob([payload], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const dateStamp = new Date().toISOString().slice(0, 10);

  const link = document.createElement('a');
  link.href = url;
  link.download = `ms-forms-autofill-backup-${dateStamp}.json`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  setStatus('Exported JSON backup.', 'success');
});

els.importJsonBtn.addEventListener('click', () => {
  els.importFileInput.value = '';
  els.importFileInput.click();
});

els.importFileInput.addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  try {
    const text = await file.text();
    const parsed = JSON.parse(text);
    const imported = normalizeSettings(parsed);
    state.settings = imported;
    state.expandedRuleIds.clear();
    await persistSettingsNow();
    renderAll();
    switchTab('rules');
    setStatus(`Imported ${imported.profiles.length} profile(s) successfully.`, 'success');
  } catch (err) {
    setStatus(`Invalid JSON backup: ${err.message}`, 'error');
  }
});

els.resetDefaultsBtn.addEventListener('click', async () => {
  const profile = getCurrentProfile();
  const res = await openDialog({
    title: 'Reset Active Profile',
    message: `Restore default MM/EN rules for "${profile.name}"? Your saved answers in this profile will be cleared.`,
    confirmText: 'Reset'
  });
  if (!res.confirmed) return;

  profile.rules = cloneRules(DEFAULT_RULES);
  state.expandedRuleIds.clear();
  await persistSettingsNow();
  renderAll();
  switchTab('rules');
  setStatus(`Reset "${profile.name}" to default rules.`, 'info');
});

// Fill Active Tab
els.fillBtn.addEventListener('click', async () => {
  els.fillBtn.disabled = true;
  els.fillBtn.textContent = 'Filling...';
  setStatus('Scanning Microsoft Form fields...', 'info');

  try {
    await persistSettingsNow();
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id) {
      setStatus('No active tab found.', 'error');
      return;
    }

    const response = await chrome.runtime.sendMessage({
      type: 'FILL_ACTIVE_TAB',
      tabId: tab.id,
      tabUrl: tab.url || ''
    });

    if (!response?.ok) {
      setStatus(response?.error || 'Failed to fill form.', 'error');
      return;
    }

    const { filledCount, totalCount, skippedCount, elapsedMs, profileName } = response;
    const msg = `[${profileName}] Filled ${filledCount}/${totalCount} fields in ${elapsedMs}ms (${skippedCount} unmatched). Review & Submit!`;
    if (totalCount === 0) {
      setStatus('No form fields detected on this tab.', 'warn');
    } else if (filledCount === totalCount) {
      setStatus(msg, 'success');
    } else {
      setStatus(msg, 'warn');
    }
  } catch (err) {
    setStatus(`Error: ${err.message}`, 'error');
  } finally {
    els.fillBtn.disabled = false;
    els.fillBtn.textContent = 'Fill Now';
  }
});

async function init() {
  const stored = await chrome.storage.local.get(['settings', 'lastRun']);
  state.settings = normalizeSettings(stored.settings);
  renderAll();

  if (stored.lastRun?.summary) {
    setStatus(stored.lastRun.summary, stored.lastRun.tone || 'info');
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden' && state.settings) {
    clearTimeout(state.saveTimer);
    chrome.storage.local.set({ settings: state.settings });
  }
});

document.addEventListener('DOMContentLoaded', () => {
  init().catch((err) => {
    setStatus(`Failed to load: ${err.message}`, 'error');
  });
});
