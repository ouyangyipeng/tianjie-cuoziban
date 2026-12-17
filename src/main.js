// 《天界错字办》 · 主逻辑
// 零构建 ESM。所有文案与题目数据见 data.js。

import { INTRO, GENERIC_QUIPS, CASES, ENDINGS, getRank, getVariantList, TOTAL_VARIANTS } from './data.js';
import * as audio from './audio.js';
import { generateReport } from './report.js';

const SAVE_KEY = 'celestial-errata-office-v1';
const ROLLBACK_MS = 3400;
const PUNCT = '，。！？；：、“”‘’《》…—·「」『』（）';
const CN_NUM = ['零', '一', '二', '三', '四', '五', '六', '七', '八', '九', '十'];
const VARIANT_LIST = getVariantList();
const VARIANT_BY_KEY = new Map(VARIANT_LIST.map(function (v, i) { return [v.key, Object.assign({}, v, { no: i + 1 })]; }));

const FX_GLYPHS = {
  eye: ['眼', '睛', '目', '看'],
  spark: ['勤', '卷', '精', '奋'],
  fire: ['焰', '火', '焚', '红'],
  bubble: ['泡', '雹', '冰', '咕'],
  leaves: ['叶', '秋', '米', '穗'],
  sound: ['呱', '娃', '声', '鸣'],
  grass: ['草', '青', '禾', '苗'],
  blush: ['情', '爱', '脸', '花'],
  lift: ['举', '抬', '重', '铁'],
  soot: ['炭', '灰', '黑', '烟'],
  puddle: ['河', '水', '波', '泡'],
  gold: ['金', '麦', '粮', '丰'],
  sun: ['阳', '光', '晒', '暖'],
  meet: ['晤', '聚', '见', '约'],
  hand: ['捂', '手', '藏', '按']
};

function $(id) { return document.getElementById(id); }
function esc(v) {
  return String(v).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function pad2(n) { return String(n).padStart(2, '0'); }
function retrigger(el) {
  if (!el) return;
  el.style.animation = 'none';
  void el.offsetWidth;
  el.style.animation = '';
}
function speakerLabel(s) { return s === 'tian' ? '天机' : (s === 'narrator' ? '旁白' : '老编'); }
function isPunct(ch) { return PUNCT.includes(ch) || !ch.trim(); }
function initialCharOf(t) {
  const cur = t.options.find(function (o) { return o.role === 'current' || o.role === 'seal'; });
  return cur ? cur.char : t.base;
}
function correctCharOf(t) {
  const c = t.options.find(function (o) { return o.role === 'correct'; });
  return c ? c.char : t.base;
}

/* ───────────── 存档与状态 ───────────── */

function freshState() {
  return { version: 1, started: false, currentCase: 0, solved: {}, entries: [], wrong: 0, variants: [], hintLevels: {}, endings: { bad: false, true: false }, muted: false };
}

function loadState() {
  const base = freshState();
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (!raw) return base;
    const d = JSON.parse(raw);
    if (!d || typeof d !== 'object') return base;
    base.started = !!d.started;
    base.currentCase = Number.isInteger(d.currentCase) ? Math.min(Math.max(d.currentCase, 0), CASES.length - 1) : 0;
    if (d.solved && typeof d.solved === 'object') {
      for (const c of CASES) {
        const arr = Array.isArray(d.solved[c.id]) ? d.solved[c.id] : [];
        base.solved[c.id] = arr.filter(function (i) { return c.targets.some(function (t) { return t.index === i; }); });
      }
    }
    const caseIds = new Set(CASES.map(function (c) { return c.id; }));
    if (Array.isArray(d.entries)) base.entries = [...new Set(d.entries.filter(function (id) { return caseIds.has(id); }))];
    base.entries = base.entries.filter(function (id) {
      const c = CASES.find(function (x) { return x.id === id; });
      return !!c && c.targets.every(function (t) { return (base.solved[c.id] || []).includes(t.index); });
    });
    base.entries.sort(function (a, b) {
      return CASES.findIndex(function (c) { return c.id === a; }) - CASES.findIndex(function (c) { return c.id === b; });
    });
    base.wrong = Math.max(0, Number.isFinite(d.wrong) ? Math.floor(d.wrong) : 0);
    if (Array.isArray(d.variants)) base.variants = [...new Set(d.variants.filter(function (k) { return VARIANT_BY_KEY.has(k); }))];
    if (d.hintLevels && typeof d.hintLevels === 'object') {
      for (const c of CASES) {
        const m = d.hintLevels[c.id];
        if (!m || typeof m !== 'object') continue;
        for (const t of c.targets) {
          const lv = Math.min(3, Math.max(0, Math.floor(Number(m[t.index]) || 0)));
          if (lv > 0) {
            if (!base.hintLevels[c.id]) base.hintLevels[c.id] = {};
            base.hintLevels[c.id][t.index] = lv;
          }
        }
      }
    }
    if (d.endings && typeof d.endings === 'object') {
      base.endings.bad = !!d.endings.bad;
      base.endings.true = !!d.endings.true;
    }
    base.muted = !!d.muted;
    base.pendingReveal = null;
    if (typeof d.pendingReveal === 'string') {
      const pc = CASES.find(function (x) { return x.id === d.pendingReveal; });
      if (pc && pc.id !== '0404' && base.entries.includes(pc.id) && pc.targets.every(function (t) { return (base.solved[pc.id] || []).includes(t.index); })) base.pendingReveal = pc.id;
    }
    if (base.started && base.entries.includes(CASES[base.currentCase].id)) {
      const next = CASES.findIndex(function (c) { return !base.entries.includes(c.id); });
      if (next >= 0) base.currentCase = next;
    }
    return base;
  } catch (err) {
    return base;
  }
}

let state = loadState();
function saveState() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(state)); } catch (err) { /* 存档不可用时仍可游玩 */ }
}

const ui = {
  screen: 'title',
  cinemaIndex: 0,
  cinemaTimer: null,
  activeTarget: null,
  busy: false,
  working: false,
  briefIndex: 0,
  briefStep: -1,
  archiveTab: 'entries',
  endingKind: 'true',
  endingIndex: 0,
  endingTimer: null,
  endingRun: 0,
  spectacleOpen: false,
  spectacleTarget: null,
  spectacleTimer: null,
  transcriptTimer: null,
  transcriptRun: 0,
  confirmOnOk: null,
  confirmOnCancel: null,
  reportUrl: '',
  reportFor: '',
  toastTimer: null,
  lastQuip: '',
  successTimer: null
};

function curCase() { return CASES[state.currentCase] || CASES[0]; }
function solvedFor(c) { return state.solved[c.id] || []; }
function isCaseSolved(c) {
  const s = solvedFor(c);
  return c.targets.every(function (t) { return s.includes(t.index); });
}
function allCasesSolved() { return state.entries.length === CASES.length; }
function endingsCount() { return (state.endings.true ? 1 : 0) + (state.endings.bad ? 1 : 0); }
function hintLevelOf(caseId, idx) {
  const m = state.hintLevels[caseId];
  if (!m) return 0;
  const v = Number(m[idx]);
  return Number.isFinite(v) ? v : 0;
}
function totalHints() {
  let n = 0;
  for (const c of CASES) {
    for (const t of c.targets) n += hintLevelOf(c.id, t.index);
  }
  return n;
}
function updateStats() {
  $('wrong-count').textContent = String(state.wrong);
  $('hint-count').textContent = String(totalHints());
}

/* ───────────── 静音 / 轻提示 ───────────── */

const ICON_ON = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor"/><path d="M16 8.5a5 5 0 0 1 0 7M18.7 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
const ICON_OFF = '<svg viewBox="0 0 24 24" width="19" height="19" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4Z" fill="currentColor"/><path d="m16.4 9.6 4.2 4.8m0-4.8-4.2 4.8" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';

function renderMuteButtons() {
  const muted = audio.isMuted();
  document.querySelectorAll('[data-testid="mute-btn"]').forEach(function (btn) {
    btn.innerHTML = muted ? ICON_OFF : ICON_ON;
    btn.setAttribute('aria-label', '静音');
    btn.setAttribute('aria-pressed', String(muted));
    btn.title = muted ? '打开声音' : '静音';
    btn.dataset.muted = muted ? '1' : '0';
  });
}
function toggleMute() {
  audio.unlock();
  const next = !audio.isMuted();
  audio.setMuted(next);
  state.muted = next;
  saveState();
  renderMuteButtons();
  toast(next ? '已静音 · 天界安静了一瞬' : '声音回来了 · 继续当班');
}
function clearToast() {
  const el = $('toast');
  clearTimeout(ui.toastTimer);
  ui.toastTimer = null;
  if (el) el.classList.remove('is-show');
}
function toast(text, ms) {
  const el = $('toast');
  el.textContent = text;
  el.classList.add('is-show');
  clearTimeout(ui.toastTimer);
  ui.toastTimer = setTimeout(function () { el.classList.remove('is-show'); }, ms || 2400);
}

/* ───────────── 屏幕切换 ───────────── */

function setScreen(name) {
  clearToast();
  const map = { title: 'screen-title', cinema: 'screen-cinema', game: 'screen-game', ending: 'screen-ending' };
  Object.keys(map).forEach(function (key) { $(map[key]).hidden = key !== name; });
  $('app').dataset.phase = name;
  ui.screen = name;
  if (name !== 'cinema') {
    const v = $('intro-video');
    if (v && !v.paused) { try { v.pause(); } catch (err) {} }
  }
  if (name === 'title' || name === 'game') audio.setMood(name);
  if (name === 'ending') audio.setMood(ui.endingKind === 'bad' ? 'bad' : 'true');
}

/* ───────────── 扉页 ───────────── */

function renderTitle() {
  const replay = allCasesSolved() && state.endings.true;
  $('btn-start-label').textContent = replay ? '重温终审 · 落一枚印' : (state.started ? '继续当班' : '推门入厂 · 开始当班');
  const note = $('title-save-note');
  if (state.started) {
    note.textContent = '夜班进度已存档 · 校毕 ' + state.entries.length + ' / ' + CASES.length + ' 件 · 离谱指数 ' + state.wrong + ' · 歧笔 ' + state.variants.length + ' / ' + TOTAL_VARIANTS + ' · 已见人间 ' + endingsCount() + ' / 2';
  } else {
    note.textContent = '今夜当班 · 八件急件待校 · 进度会自动留存';
  }
  renderMuteButtons();
}
function onStart() {
  audio.unlock();
  if (!state.started) {
    state.started = true;
    state.currentCase = 0;
    saveState();
    startIntro();
    return;
  }
  if (allCasesSolved() && state.endings.true) resetFinalForReplay();
  resumeGame();
}
function resetFinalForReplay() {
  state.entries = state.entries.filter(function (id) { return id !== '0404'; });
  state.solved['0404'] = [];
  state.currentCase = CASES.length - 1;
  saveState();
}
function resumeGame() {
  clearTimeout(ui.endingTimer);
  ui.endingRun++;
  audio.stopVoice();
  setScreen('game');
  state.currentCase = Math.min(Math.max(0, state.currentCase || 0), CASES.length - 1);
  const pendingIdx = CASES.findIndex(function (c) { return c.id === state.pendingReveal; });
  if (pendingIdx >= 0) {
    state.currentCase = pendingIdx;
    saveState();
    renderGame();
    openSuccess(CASES[pendingIdx]);
    return;
  }
  saveState();
  const lastCase = CASES[CASES.length - 1];
  const lastSolved = state.solved[lastCase.id] || [];
  if (allCasesSolved() && lastCase.targets.every(function (t) { return lastSolved.includes(t.index); }) && !state.endings.true) {
    startEnding('true');
    return;
  }
  renderGame();
  openBrief(state.currentCase);
}

/* ───────────── 序幕影院 ───────────── */

function cinemaLines() { return [...INTRO.lines, INTRO.tianshi]; }
function startIntro() {
  clearTimeout(ui.cinemaTimer);
  audio.stopVoice();
  setScreen('cinema');
  const v = $('intro-video');
  v.muted = true;
  try { v.currentTime = 0; } catch (err) {}
  const p = v.play();
  if (p && typeof p.catch === 'function') p.catch(function () {});
  showCinemaLine(0);
}
function showCinemaLine(i) {
  const lines = cinemaLines();
  clearTimeout(ui.cinemaTimer);
  audio.stopVoice();
  if (i >= lines.length) { finishIntro(); return; }
  ui.cinemaIndex = i;
  const line = lines[i];
  const isTian = line.speaker === 'tian';
  $('screen-cinema').classList.toggle('is-tian', isTian);
  $('cinema-speaker').textContent = isTian ? '天机' : '老编';
  const textEl = $('cinema-text');
  textEl.textContent = line.text;
  retrigger(textEl);
  $('cinema-dots').innerHTML = lines.map(function (_, k) {
    return '<span class="c-dot ' + (k === i ? 'is-active' : (k < i ? 'is-done' : '')) + '"></span>';
  }).join('');
  $('cinema-next-label').textContent = i === lines.length - 1 ? INTRO.cta : '继续听';
  if (line.voice && audio.hasVoice(line.voice)) {
    audio.playVoice(line.voice);
  }
}
function cinemaNext() {
  audio.unlock();
  audio.sfx('tick');
  const lines = cinemaLines();
  if (ui.cinemaIndex < lines.length - 1) showCinemaLine(ui.cinemaIndex + 1);
  else finishIntro();
}
function cinemaSkip() {
  audio.unlock();
  finishIntro();
}
function finishIntro() {
  clearTimeout(ui.cinemaTimer);
  audio.stopVoice();
  audio.sfx('page');
  state.started = true;
  state.currentCase = 0;
  saveState();
  setScreen('game');
  renderGame();
  openBrief(0);
}

/* ───────────── 工单投递（简报） ───────────── */

function openBrief(caseIndex) {
  const c = CASES[caseIndex];
  if (!c) return;
  ui.working = false;
  ui.briefIndex = caseIndex;
  ui.briefStep = -1;
  $('brief-order').textContent = pad2(c.order);
  $('brief-meta').textContent = c.location + ' · ' + c.time;
  $('brief-title').textContent = c.title;
  $('brief-tagline').textContent = c.tagline;
  $('brief-witness').textContent = '“' + c.witness.text + '”';
  $('brief-witness-who').textContent = '—— ' + c.witness.who + ' · ' + c.witness.role;
  $('brief-log-label').textContent = '工单递送记录 · 共 ' + c.brief.length + ' 条';
  $('brief-lines').innerHTML = '';
  $('brief-dots').innerHTML = c.brief.map(function () { return '<span class="brief-dot"></span>'; }).join('');
  $('brief-next-label').textContent = '展开第一句';
  $('brief-modal').hidden = false;
  audio.sfx('page');
  revealBriefNext(true);
}
function revealBriefNext(initial) {
  const c = CASES[ui.briefIndex];
  if (!c) return;
  if (ui.briefStep >= c.brief.length - 1) { finishBrief(); return; }
  ui.briefStep++;
  const line = c.brief[ui.briefStep];
  const isTian = line.speaker === 'tian';
  const div = document.createElement('div');
  div.className = 'brief-line' + (isTian ? ' is-tian' : '');
  div.innerHTML = '<span class="brief-avatar">' + (isTian ? '机' : '编') + '</span><div class="brief-line-body"><span class="brief-line-speaker">' + (isTian ? '天机 · 第零号校对系统' : '老编 · 错字办掌灯人') + '</span><p class="brief-line-text">' + esc(line.text) + '</p></div>';
  $('brief-lines').appendChild(div);
  const dots = $('brief-dots').children;
  for (let k = 0; k < dots.length; k++) {
    dots[k].classList.toggle('is-done', k < ui.briefStep);
    dots[k].classList.toggle('is-active', k === ui.briefStep);
  }
  const last = ui.briefStep >= c.brief.length - 1;
  $('brief-next-label').textContent = last ? '收下工单 · 开始校对' : '展开下一句';
  audio.stopVoice();
  if (!initial) audio.sfx('tick');
  if (line.voice && audio.hasVoice(line.voice)) audio.playVoice(line.voice);
}
function finishBrief() {
  const c = CASES[ui.briefIndex];
  if (!c) return;
  audio.stopVoice();
  audio.sfx('page');
  $('brief-modal').hidden = true;
  ui.working = true;
  ui.busy = false;
  state.currentCase = ui.briefIndex;
  saveState();
  updateStats();
  if (solvedFor(c).length === 0) {
    if (c.id === '0404') say('终审台到了。……先看清楚这个『误』字，再决定把哪枚偏旁换上。', 'old');
    else say(c.idleLine, 'old');
  }
  renderHints();
  updateStageTip();
  toast(c.id === '0404' ? '终审台 · 最后一印由你落下' : (c.targets.length > 1 ? '工单已收下 · 这件有两处不对劲' : '工单已收下 · 找找哪个字在偷懒'), 2400);
}
/* ───────────── 当班桌：渲染 ───────────── */

function say(text, speaker) {
  speaker = speaker || 'old';
  const card = document.querySelector('.editor-card');
  if (card) card.classList.toggle('is-tian', speaker === 'tian');
  $('editor-speaker').textContent = speakerLabel(speaker);
  const bubble = $('editor-text');
  bubble.textContent = text;
  bubble.classList.remove('is-new');
  void bubble.offsetWidth;
  bubble.classList.add('is-new');
}

function currentNotTargetQuip() {
  const arr = GENERIC_QUIPS.notTarget;
  let q = pick(arr);
  let guard = 0;
  while (arr.length > 1 && q === ui.lastQuip && guard++ < 6) q = pick(arr);
  ui.lastQuip = q;
  return q;
}

function renderGame() {
  const c = curCase();
  ui.activeTarget = null;
  $('tray-slot').innerHTML = '';
  ui.working = false;
  ui.busy = false;
  updateStats();
  updateTopProgress();
  $('topbar-case-kicker').textContent = '第 ' + c.order + ' / ' + CASES.length + ' 件急件';
  $('topbar-case-title').textContent = c.title;
  $('docket-list').innerHTML = CASES.map(function (x, idx) {
    const done = isCaseSolved(x);
    let cls = 'docket-tab';
    let status = '封';
    let disabled = true;
    if (idx === state.currentCase) { cls += ' is-current'; status = '审'; disabled = false; }
    else if (done) { cls += ' is-done'; status = '毕'; }
    else { cls += ' is-locked'; status = '封'; }
    return '<button type="button" class="' + cls + '" data-case-index="' + idx + '" data-testid="docket-' + x.order + '"' + (disabled ? ' disabled' : '') + ' title="' + (idx === state.currentCase ? '正在审校' : (done ? '已校毕' : '尚未开启')) + '"><span class="d-no">' + pad2(x.order) + '</span><span class="d-body"><span class="d-title">' + esc(x.title) + '</span><span class="d-loc">' + esc(x.location) + '</span></span><span class="d-status" aria-label="' + (idx === state.currentCase ? '当前审校' : (done ? '已校毕' : '未开启')) + '">' + status + '</span></button>';
  }).join('');
  $('case-order').textContent = '第' + CN_NUM[c.order] + '件急件';
  $('case-location').textContent = c.location;
  $('case-time').textContent = c.time;
  $('case-title').textContent = c.title;
  $('case-tagline').textContent = c.tagline;
  $('case-docket-no').textContent = '天命底稿 · No. ' + c.id;
  $('manuscript-id').textContent = '卷宗 No. ' + c.id + ' · 夜班底稿';
  $('manuscript-pagination').textContent = '底稿第 ' + c.order + ' 页 · 共 ' + CASES.length + ' 页';
  renderSentence();
  const solved = solvedFor(c);
  let editorText = c.idleLine;
  if (solved.length > 0 && solved.length < c.targets.length) {
    const lastSolved = c.targets.find(function (t) { return t.index === solved[solved.length - 1]; });
    if (lastSolved && lastSolved.solvedBubble) editorText = lastSolved.solvedBubble;
  }
  say(editorText, 'old');
  updateSnapshot();
  renderHints();
  renderCaseProgress();
  updateStageTip();
}

function updateTopProgress() {
  const solvedCount = CASES.filter(isCaseSolved).length;
  $('progress-fill').style.width = (solvedCount / CASES.length * 100) + '%';
  $('rail-count').textContent = solvedCount + ' / ' + CASES.length + ' 校毕';
}

function renderSentence() {
  const c = curCase();
  if (!c) return;
  const solved = solvedFor(c);
  const chars = [...c.sentence];
  let html = '';
  chars.forEach(function (ch, i) {
    const t = c.targets.find(function (x) { return x.index === i; });
    if (t) {
      const done = solved.includes(i);
      const display = done ? correctCharOf(t) : initialCharOf(t);
      const selected = !done && ui.activeTarget === i;
      html += '<button type="button" class="char-tile' + (done ? ' is-solved' : '') + (selected ? ' is-selected' : '') + '" data-index="' + i + '" data-target="1" data-testid="char-' + i + '" aria-label="第 ' + (i + 1) + ' 字：' + esc(display) + (done ? '，已校正' : '，点按校对') + '">' + esc(display) + '</button>';
    } else if (isPunct(ch)) {
      html += '<span class="char-tile is-punct" data-index="' + i + '" data-testid="char-' + i + '" aria-hidden="true">' + esc(ch) + '</span>';
    } else {
      html += '<button type="button" class="char-tile" data-index="' + i + '" data-testid="char-' + i + '" aria-label="第 ' + (i + 1) + ' 字：' + esc(ch) + '，点按校对">' + esc(ch) + '</button>';
    }
  });
  $('sentence').innerHTML = html;
}

function updateSnapshot() {
  const c = curCase();
  if (!c) return;
  const solved = solvedFor(c);
  let img = c.before.image;
  let label = '现场留影 · 校准前';
  let caption = c.before.caption;
  let alt = c.before.alt;
  if (solved.length === c.targets.length) {
    img = c.after.image;
    label = '现场留影 · 校准后';
    caption = c.after.caption;
    alt = c.after.alt;
  } else if (solved.length > 0) {
    const lastSolved = c.targets.find(function (t) { return t.index === solved[solved.length - 1]; });
    label = '现场留影 · 校正中（' + solved.length + ' / ' + c.targets.length + '）';
    caption = (lastSolved && lastSolved.solvedCaption) || c.before.caption;
  }
  const el = $('snapshot-img');
  const src = 'assets/images/' + img + '.webp';
  if (el.getAttribute('src') !== src) el.src = src;
  el.alt = alt;
  $('snapshot-label').textContent = label;
  $('snapshot-caption').textContent = caption;
  const frame = document.querySelector('.scene-snapshot');
  if (frame) frame.classList.toggle('is-after', solved.length === c.targets.length);
}

function updateStageTip() {
  const c = curCase();
  const solved = solvedFor(c);
  let tip = '点一点不对劲的字，给它换枚偏旁。';
  if (c.targets.length > 1 && solved.length === 0) tip = '这件底稿有 ' + c.targets.length + ' 处错字，先挑一处下笔。';
  else if (solved.length > 0 && solved.length < c.targets.length) tip = '已校好 ' + solved.length + ' 处，再找找另一个不对劲的字。';
  else if (c.id === '0404') tip = '终审台：点一点『误』字，再决定把哪枚偏旁换上。';
  $('stage-tip-text').textContent = tip;
}

function renderCaseProgress() {
  const c = curCase();
  if (!c) return;
  const solved = solvedFor(c);
  $('case-progress-text').textContent = solved.length + ' / ' + c.targets.length;
  $('case-pips').innerHTML = c.targets.map(function (t) {
    return '<span class="pip' + (solved.includes(t.index) ? ' is-done' : '') + '"></span>';
  }).join('');
  let note = c.targets.length > 1 ? '这件底稿有 ' + c.targets.length + ' 处错字，先找一处不对劲的。' : '找到那个不对劲的字。';
  if (c.id === '0404') note = '终审台上，仔细看那枚『误』字。';
  if (solved.length > 0 && solved.length < c.targets.length) note = '已校毕 ' + solved.length + ' 处，还剩 ' + (c.targets.length - solved.length) + ' 处。';
  if (solved.length === c.targets.length) note = '本件已校毕，人间已回正。';
  $('case-progress-note').textContent = note;
}

/* ───────────── 点字与活字盘 ───────────── */

function onSentenceClick(e) {
  const tile = e.target.closest('.char-tile');
  if (!tile || tile.classList.contains('is-punct')) return;
  if (ui.screen !== 'game' || !ui.working || ui.busy || !$('spectacle').hidden) return;
  handleCharClick(Number(tile.dataset.index));
}
function handleCharClick(idx) {
  const c = curCase();
  if (!c) return;
  audio.unlock();
  const t = c.targets.find(function (x) { return x.index === idx; });
  if (!t) {
    if (c.otherCharQuips && c.otherCharQuips[idx]) {
      say(c.otherCharQuips[idx], 'old');
      audio.sfx('deselect');
    } else {
      say(currentNotTargetQuip(), 'old');
      audio.sfx('deselect');
    }
    return;
  }
  if (solvedFor(c).includes(idx)) {
    say(GENERIC_QUIPS.stillThere, 'old');
    audio.sfx('deselect');
    return;
  }
  if (ui.activeTarget === idx) { closeTray(); audio.sfx('deselect'); return; }
  openTray(idx);
}

function renderTray() {
  const c = curCase();
  const slot = $('tray-slot');
  if (!c || ui.activeTarget === null || solvedFor(c).includes(ui.activeTarget)) { slot.innerHTML = ''; return; }
  const t = c.targets.find(function (x) { return x.index === ui.activeTarget; });
  if (!t) { slot.innerHTML = ''; return; }
  const baseChar = initialCharOf(t);
  const opts = t.options.map(function (o, i) {
    const keep = o.role === 'current' || o.role === 'seal';
    const aria = keep ? esc(o.name) + '，保持原字「' + esc(o.char) + '」，' + esc(o.pinyin) : esc(o.name) + '，把「' + esc(baseChar) + '」换成「' + esc(o.char) + '」，' + esc(o.pinyin);
    return '<button type="button" class="radical-option" draggable="true" data-option-index="' + i + '" data-radical="' + esc(o.radical) + '" data-role="' + esc(o.role) + '" data-testid="option-' + i + '" aria-label="' + esc(o.name) + '，把「' + esc(baseChar) + '」换成「' + aria + '"><span class="opt-radical">' + esc(o.radical) + '</span><span class="opt-eq">＝</span><span class="opt-char">' + esc(o.char) + '</span><span class="opt-name">' + esc(o.name) + ' <b>' + esc(o.pinyin) + '</b></span></button>';
  }).join('');
  slot.innerHTML = '<div class="radical-tray dock" role="dialog" aria-label="偏旁活字盘" data-testid="radical-tray">' +
    '<div class="tray-head"><span class="tray-seal">活字<br>盘</span><div class="tray-title"><small>偏旁活字盘 · 为「' + esc(baseChar) + '」换偏旁' + (t.label ? ' · ' + esc(t.label) : '') + '</small><strong>换旁不换心，<b>想清楚再落手。</b></strong></div><button type="button" class="tray-close" data-testid="tray-close" aria-label="合上活字盘">×</button></div>' +
    '<div class="tray-options">' + opts + '</div>' +
    '<div class="tray-foot"><span>点击偏旁，或把它 <b>拖到字上</b> · 挑错了也不打紧，异象会自动收回</span><span>键盘 <b>1–4</b> 选活字 · <b>Esc</b> 收盘</span></div>' +
    '</div>';
}

function openTray(idx) {
  clearToast();
  const c = curCase();
  const t = c.targets.find(function (x) { return x.index === idx; });
  if (!t) return;
  ui.activeTarget = idx;
  renderSentence();
  renderTray();
  renderHints();
  audio.sfx('select');
}
function closeTray() {
  ui.activeTarget = null;
  $('tray-slot').innerHTML = '';
  renderSentence();
  renderHints();
}

function handleOption(targetIndex, optionIndex) {
  const c = curCase();
  const t = c.targets.find(function (x) { return x.index === targetIndex; });
  if (!t || !ui.working || ui.screen !== 'game' || ui.busy) return;
  if (solvedFor(c).includes(targetIndex)) return;
  const opt = t.options[optionIndex];
  if (!opt) return;
  audio.unlock();
  if (opt.role === 'current') {
    audio.sfx('deselect');
    say(opt.quip || GENERIC_QUIPS.stillThere, 'old');
    return;
  }
  if (opt.role === 'seal') { askSeal(t); return; }
  if (opt.role === 'wrong') { applyWrong(c, t, opt); return; }
  if (opt.role === 'correct') { applyCorrect(c, t, opt); }
}

/* ───────────── 歧笔异象 ───────────── */

function applyWrong(c, t, opt) {
  ui.busy = true;
  const variant = VARIANT_BY_KEY.get(c.id + ':' + t.index + ':' + opt.radical);
  if (variant && !state.variants.includes(variant.key)) state.variants.push(variant.key);
  state.wrong += 1;
  saveState();
  updateStats();
  const tile = document.querySelector('.char-tile[data-testid="char-' + t.index + '"]');
  if (tile) {
    tile.textContent = opt.char;
    tile.classList.remove('is-selected', 'drop-hover');
    tile.classList.add('is-variant');
    retrigger(tile);
  }
  audio.sfx('wrong');
  say(opt.quip, 'old');
  showSpectacle(opt, t, variant);
}

function showSpectacle(opt, t, variant) {
  const el = $('spectacle');
  el.className = 'spectacle fx-' + (opt.effect || 'eye');
  el.dataset.effect = opt.effect || '';
  $('fx-glyph').textContent = opt.char;
  retrigger($('fx-glyph'));
  $('fx-tag').textContent = '异象分支 · 已收入歧笔图鉴';
  $('fx-index').textContent = 'No. ' + pad2(variant ? variant.no : 0) + ' / ' + TOTAL_VARIANTS;
  $('fx-title').textContent = opt.title || '歧笔异象';
  $('fx-text').textContent = opt.text || '';
  $('fx-quip').textContent = '老编：' + (opt.quip || '');
  const glyphs = FX_GLYPHS[opt.effect] || [opt.char];
  let parts = '';
  for (let i = 0; i < 30; i++) {
    const g = glyphs[i % glyphs.length];
    const dx = Math.round((Math.random() - 0.5) * 760);
    const dy = Math.round((Math.random() - 0.5) * 560);
    const rot = Math.round((Math.random() - 0.5) * 160);
    const size = Math.round(22 + Math.random() * 46);
    const dur = (1.7 + Math.random() * 1.4).toFixed(2);
    const delay = (Math.random() * 0.55).toFixed(2);
    const lx = (30 + Math.random() * 40).toFixed(1);
    const ly = (34 + Math.random() * 30).toFixed(1);
    parts += '<span class="fx-particle" style="left:' + lx + '%;top:' + ly + '%;--dx:' + dx + 'px;--dy:' + dy + 'px;--rot:' + rot + 'deg;--size:' + size + 'px;--dur:' + dur + 's;--delay:' + delay + 's">' + esc(g) + '</span>';
  }
  $('fx-particles').innerHTML = parts;
  el.hidden = false;
  ui.spectacleOpen = true;
  ui.spectacleTarget = t.index;
  clearTimeout(ui.spectacleTimer);
  ui.spectacleTimer = setTimeout(function () { rollbackSpectacle(); }, ROLLBACK_MS);
}

function rollbackSpectacle(byUser) {
  if (!ui.spectacleOpen) return;
  clearTimeout(ui.spectacleTimer);
  ui.spectacleOpen = false;
  $('spectacle').hidden = true;
  audio.sfx('rollback');
  const c = curCase();
  const idx = ui.spectacleTarget;
  ui.spectacleTarget = null;
  ui.busy = false;
  if (c && ui.screen === 'game' && ui.working && ui.activeTarget === idx && !solvedFor(c).includes(idx)) {
    renderSentence();
    renderTray();
    toast(byUser ? '异象已收回 · 原字归位，再挑一枚偏旁' : '异象自动收回 · 原字归位，再想想', 1900);
  }
}

/* ───────────── 校毕与词条 ───────────── */

function applyCorrect(c, t, opt) {
  ui.busy = true;
  if (!state.solved[c.id]) state.solved[c.id] = [];
  if (!state.solved[c.id].includes(t.index)) state.solved[c.id].push(t.index);
  const allSolved = c.targets.every(function (x) { return state.solved[c.id].includes(x.index); });
  if (allSolved && !state.entries.includes(c.id)) state.entries.push(c.id);
  if (allSolved) state.pendingReveal = t.final ? null : c.id;
  state.entries.sort(function (a, b) {
    return CASES.findIndex(function (x) { return x.id === a; }) - CASES.findIndex(function (x) { return x.id === b; });
  });
  saveState();
  updateStats();
  const tile = document.querySelector('.char-tile[data-testid="char-' + t.index + '"]');
  if (tile) {
    tile.textContent = opt.char;
    tile.setAttribute('aria-label', '第 ' + (t.index + 1) + ' 字：' + opt.char + '，已校正');
    tile.classList.remove('is-selected', 'is-variant', 'drop-hover');
    tile.classList.add('is-solved', 'just-fixed');
  }
  audio.sfx('correct');
  ui.activeTarget = null;
  $('tray-slot').innerHTML = '';
  say(t.solvedBubble || opt.remark, 'old');
  updateSnapshot();
  renderCaseProgress();
  updateStageTip();
  updateTopProgress();
  renderHints();
  if (allSolved) {
    ui.working = false;
    clearTimeout(ui.successTimer);
    if (t.final) {
      ui.successTimer = setTimeout(function () { if (ui.screen === 'game') startEnding('true'); }, 780);
    } else {
      ui.successTimer = setTimeout(function () { if (ui.screen === 'game') openSuccess(c); }, 560);
    }
  } else {
    ui.busy = false;
    const left = c.targets.length - state.solved[c.id].length;
    toast('校毕一处 · 还有 ' + left + ' 处不对劲。', 1900);
    renderSentence();
    renderTray();
  }
}

function setCompare(v) {
  v = Math.min(100, Math.max(0, Number(v) || 0));
  $('compare-before-clip').style.clipPath = 'inset(0 ' + (100 - v) + '% 0 0)';
  $('compare-divider').style.left = v + '%';
  $('compare-range').value = String(v);
}

function clearTranscript() {
  ui.transcriptRun++;
  clearTimeout(ui.transcriptTimer);
  audio.stopVoice();
  const box = $('success-transcript');
  if (box) box.innerHTML = '';
}

function playSuccessTranscript(c) {
  const box = $('success-transcript');
  const lines = c.success.lines || [];
  const run = ++ui.transcriptRun;
  box.innerHTML = '<div class="transcript-wait">老编翻开校准记录，朱砂印还没干……</div>';
  if (!lines.length) {
    box.innerHTML = '<div class="transcript-line is-tian"><span class="transcript-tag">天机</span><span>校准完成。本件词条已收入《天界错字档案》。</span></div>';
    return;
  }
  let i = 0;
  function showLine() {
    if (run !== ui.transcriptRun) return;
    if (i >= lines.length) return;
    const line = lines[i];
    const isTian = line.speaker === 'tian';
    const row = document.createElement('div');
    row.className = 'transcript-line' + (isTian ? ' is-tian' : '');
    row.innerHTML = '<span class="transcript-tag">' + (isTian ? '天机' : '老编') + '</span><span>' + esc(line.text) + '</span>';
    const waitEl = box.querySelector('.transcript-wait');
    if (waitEl) waitEl.remove();
    box.appendChild(row);
    box.scrollTop = box.scrollHeight;
    const info = line.voice ? audio.voiceInfo(line.voice) : null;
    const fallbackVoice = Math.max(1800, ((info && info.duration) || 6) * 1000 + 1000);
    const fallbackPlain = Math.min(4200, Math.max(1700, line.text.length * 70 + 700));
    let played = false;
    if (line.voice && audio.hasVoice(line.voice)) {
      played = audio.playVoice(line.voice, function () {
        if (run !== ui.transcriptRun) return;
        clearTimeout(ui.transcriptTimer);
        ui.transcriptTimer = setTimeout(function () { i++; showLine(); }, 420);
      });
    }
    clearTimeout(ui.transcriptTimer);
    ui.transcriptTimer = setTimeout(function () {
      if (run !== ui.transcriptRun) return;
      audio.stopVoice();
      i++;
      showLine();
    }, played ? fallbackVoice : fallbackPlain);
  }
  showLine();
}

function openSuccess(c) {
  clearToast();
  closeArchive();
  closeHelp();
  ui.busy = true;
  clearTimeout(ui.transcriptTimer);
  audio.stopVoice();
  $('success-kicker').textContent = '第 ' + c.order + ' / ' + CASES.length + ' 号工单 · 校准完成';
  $('success-title').textContent = '底稿归位，人间回正';
  $('success-seal').textContent = c.sealWord;
  $('compare-after').src = 'assets/images/' + c.after.image + '.webp';
  $('compare-after').alt = c.after.alt;
  $('compare-before').src = 'assets/images/' + c.before.image + '.webp';
  $('compare-before').alt = c.before.alt;
  $('success-caption').textContent = c.after.caption;
  setCompare(52);
  const entry = c.success.entry;
  $('lexicon-no').textContent = String(Math.max(1, state.entries.indexOf(c.id) + 1));
  $('lexicon-old').textContent = entry.word;
  const multiWord = entry.correct.indexOf(' · ') >= 0;
  document.querySelector('.lexicon-words').classList.toggle('is-multi', multiWord);
  if (multiWord) $('lexicon-new').innerHTML = entry.correct.split(' · ').map(esc).join('<br>');
  else $('lexicon-new').textContent = entry.correct;
  $('lexicon-def').textContent = entry.def;
  $('lexicon-note').textContent = entry.note;
  const idx = CASES.indexOf(c);
  const nextCase = CASES[idx + 1];
  $('success-next-label').textContent = nextCase && nextCase.id === '0404' ? '收下词条 · 赴终审台' : '收下词条 · 下一件';
  $('success-modal').hidden = false;
  $('success-modal').scrollTop = 0;
  audio.sfx('success');
  playSuccessTranscript(c);
}

function finishSuccess() {
  if ($('success-modal').hidden) return;
  const c = curCase();
  const idx = CASES.indexOf(c);
  clearTranscript();
  $('success-modal').hidden = true;
  ui.busy = false;
  audio.sfx('page');
  if (idx < 0 || idx >= CASES.length - 1) return;
  state.pendingReveal = null;
  state.currentCase = idx + 1;
  saveState();
  renderGame();
  openBrief(state.currentCase);
}
/* ───────────── 三级提示 ───────────── */

function activeHintTarget() {
  const c = curCase();
  if (!c) return null;
  const solved = solvedFor(c);
  if (ui.activeTarget !== null) {
    const t = c.targets.find(function (x) { return x.index === ui.activeTarget; });
    if (t && !solved.includes(t.index)) return t;
  }
  return c.targets.find(function (x) { return !solved.includes(x.index); }) || null;
}
function renderHints() {
  const c = curCase();
  const btns = Array.prototype.slice.call(document.querySelectorAll('.hint-btn'));
  const t = c && !isCaseSolved(c) ? activeHintTarget() : null;
  const lvl = t ? Math.min(3, hintLevelOf(c.id, t.index)) : 0;
  btns.forEach(function (btn, i) {
    btn.classList.toggle('is-used', !!t && i < lvl);
    btn.disabled = !t || i !== lvl || lvl >= 3;
    btn.setAttribute('aria-disabled', String(btn.disabled));
    btn.title = !t ? '本件已校毕' : (i < lvl ? '已讨教' : (i === lvl ? '点此讨教' : '先听完上一条'));
  });
  $('hint-progress').textContent = t ? ('已讨教 ' + lvl + ' / 3 · 为「' + initialCharOf(t) + '」') : '本件已校毕';
  const box = $('hint-display');
  if (!t) {
    box.innerHTML = '<p>这页底稿已经校毕。老编难得没话讲。</p>';
    return;
  }
  if (lvl === 0) {
    box.innerHTML = '<p>卡住了？向老编讨一句提点。<br>谜语只管猜，答案只管改。</p>';
    return;
  }
  const tags = ['谜语：', '方位：', '答案：'];
  box.innerHTML = t.hints.slice(0, lvl).map(function (h, i) {
    return '<p>' + tags[i] + esc(h) + '</p>';
  }).join('');
}
function useHint(step) {
  if (ui.screen !== 'game' || !ui.working || ui.busy) return;
  clearToast();
  const c = curCase();
  if (!c || isCaseSolved(c)) return;
  const t = activeHintTarget();
  if (!t) return;
  const lvl = Math.min(3, hintLevelOf(c.id, t.index));
  if (step !== lvl || lvl >= 3) return;
  audio.unlock();
  if (!state.hintLevels[c.id]) state.hintLevels[c.id] = {};
  state.hintLevels[c.id][t.index] = lvl + 1;
  saveState();
  updateStats();
  audio.sfx('hint');
  renderHints();
  if (lvl + 1 >= 3) say('答案都递到你手边了。落哪一枚偏旁，这回总该想好了。', 'old');
  else if (lvl === 0) say('别急，先把谜语念三遍。念不通，再来问。', 'old');
  else say('方位已经指给你了。还拿不准，就再讨一句。', 'old');
  const box = $('hint-display');
  if (box && box.lastElementChild) box.lastElementChild.scrollIntoView({ block: 'nearest' });
}

/* ───────────── 确认弹层 ───────────── */

function openConfirm(opts) {
  clearToast();
  const modal = $('confirm-modal');
  document.body.appendChild(modal);
  ui.confirmOnOk = opts.onOk || null;
  ui.confirmOnCancel = opts.onCancel || null;
  $('confirm-title').textContent = opts.title || '';
  $('confirm-body').textContent = opts.body || '';
  $('confirm-ok').textContent = opts.okLabel || '确定';
  $('confirm-cancel').textContent = opts.cancelLabel || '再想想';
  modal.hidden = false;
  modal.scrollTop = 0;
  try { $('confirm-cancel').focus({ preventScroll: true }); } catch (err) {}
}
function resolveConfirm(ok) {
  const fn = ok ? ui.confirmOnOk : ui.confirmOnCancel;
  ui.confirmOnOk = null;
  ui.confirmOnCancel = null;
  $('confirm-modal').hidden = true;
  if (typeof fn === 'function') fn();
}
function askSeal(t) {
  const c = curCase();
  const sc = (c && c.sealConfirm) || { title: '按天机终稿盖印？', body: '', confirm: '落下终稿印', cancel: '再想想' };
  openConfirm({
    title: sc.title,
    body: sc.body,
    okLabel: sc.confirm,
    cancelLabel: sc.cancel,
    onOk: function () {
      audio.sfx('seal');
      startEnding('bad');
    },
    onCancel: function () {
      audio.sfx('deselect');
    say('对。这一印落下去，人间就定了稿。再想想。', 'old');
    }
  });
}

/* ───────────── 两种结局 ───────────── */

function endingLines(kind) {
  return (ENDINGS[kind] && ENDINGS[kind].lines) || [];
}
function startEnding(kind) {
  clearToast();
  closeArchive();
  closeHelp();
  ui.confirmOnOk = null;
  ui.confirmOnCancel = null;
  kind = kind === 'bad' ? 'bad' : 'true';
  clearTimeout(ui.successTimer);
  clearTimeout(ui.endingTimer);
  clearTimeout(ui.spectacleTimer);
  ui.spectacleOpen = false;
  $('spectacle').hidden = true;
  $('success-modal').hidden = true;
  $('brief-modal').hidden = true;
  $('confirm-modal').hidden = true;
  clearTranscript();
  audio.stopVoice();
  ui.endingKind = kind;
  ui.endingIndex = 0;
  ui.endingRun++;
  ui.busy = true;
  ui.working = false;
  state.endings[kind] = true;
  saveState();
  updateStats();
  updateTopProgress();
  setScreen('ending');
  const screen = $('screen-ending');
  screen.dataset.ending = kind;
  screen.scrollTop = 0;
  $('ending-kicker-top').textContent = ENDINGS[kind].kicker;
  $('ending-cinema').hidden = false;
  $('ending-summary').hidden = true;
  if (kind === 'true') audio.sfx('ending-true'); else audio.sfx('ending-bad');
  showEndingLine();
}
function showEndingLine() {
  const kind = ui.endingKind;
  const lines = endingLines(kind);
  const run = ui.endingRun;
  clearTimeout(ui.endingTimer);
  audio.stopVoice();
  if (ui.endingIndex >= lines.length) { finishEnding(); return; }
  const line = lines[ui.endingIndex];
  const isTian = line.speaker === 'tian';
  $('ending-speaker').textContent = line.speaker === 'narrator' ? '旁白' : (isTian ? '天机' : '老编');
  const textEl = $('ending-line');
  textEl.textContent = line.text;
  retrigger(textEl);
  $('ending-dots').innerHTML = lines.map(function (_, i) {
    return '<span class="e-dot ' + (i === ui.endingIndex ? 'is-active' : (i < ui.endingIndex ? 'is-done' : '')) + '"></span>';
  }).join('');
  const info = line.voice ? audio.voiceInfo(line.voice) : null;
  const fallbackVoice = Math.max(2600, ((info && info.duration) || 5.5) * 1000 + 1300);
  const fallbackPlain = Math.min(5200, Math.max(3000, line.text.length * 95 + 1400));
  let played = false;
  if (line.voice && audio.hasVoice(line.voice)) {
    played = audio.playVoice(line.voice, function () {
      if (run !== ui.endingRun) return;
      clearTimeout(ui.endingTimer);
      ui.endingTimer = setTimeout(nextEndingLine, 560);
    });
  }
  ui.endingTimer = setTimeout(function () {
    if (run !== ui.endingRun) return;
    nextEndingLine();
  }, played ? fallbackVoice : fallbackPlain);
}
function nextEndingLine() {
  if (ui.screen !== 'ending' || $('ending-summary').hidden === false) return;
  audio.stopVoice();
  ui.endingIndex++;
  showEndingLine();
}
function endingSkip() {
  if (ui.screen !== 'ending' || $('ending-cinema').hidden) return;
  audio.sfx('tick');
  finishEnding();
}
function finishEnding() {
  clearToast();
  clearTimeout(ui.endingTimer);
  audio.stopVoice();
  ui.endingRun++;
  const kind = ui.endingKind;
  const e = ENDINGS[kind];
  $('ending-cinema').hidden = true;
  $('ending-summary').hidden = false;
  const rank = getRank(state.wrong, totalHints());
  $('ending-kicker').textContent = kind === 'true' ? (e.kicker + ' · 夜班评定：' + rank.title) : e.kicker;
  $('ending-title').textContent = e.title;
  $('ending-seal').textContent = e.seal;
  $('ending-subtitle').textContent = e.subtitle;
  $('ending-text').textContent = e.summary;
  const solvedCount = CASES.filter(isCaseSolved).length;
  const stats = [
    [solvedCount + ' / ' + CASES.length, '底稿校毕'],
    [String(state.wrong), '离谱指数'],
    [String(totalHints()), '讨教老编'],
    [state.variants.length + ' / ' + TOTAL_VARIANTS, '歧笔图鉴']
  ];
  $('ending-stats').innerHTML = stats.map(function (p) {
    return '<div class="ending-stat"><strong>' + esc(p[0]) + '</strong><small>' + esc(p[1]) + '</small></div>';
  }).join('');
  renderEndingActions(kind);
  $('ending-footnote').textContent = kind === 'true' ? ('夜班评定 · ' + rank.title + ' —— ' + rank.desc) : '天机终稿已归档。若不服，可申请驳回重审。';
  audio.sfx(kind === 'true' ? 'seal' : 'page');
}
function renderEndingActions(kind) {
  const box = $('ending-actions');
  if (kind === 'bad') {
    box.innerHTML = '<button type="button" class="btn btn-primary" data-action="reconsider" data-testid="reconsider-btn">申请驳回重审 · 回到终审台</button><button type="button" class="btn btn-ghost-dark" data-action="open-archive" data-testid="ending-archive">翻看错字档案</button><button type="button" class="btn-text btn-text--light" data-action="to-title" data-testid="ending-title-btn">先下班 · 回到扉页</button>';
  } else {
    box.innerHTML = '<button type="button" class="btn btn-gold" data-action="report" data-testid="report-btn">生成我的夜班鉴定书</button><button type="button" class="btn btn-ghost-dark" data-action="open-archive" data-testid="ending-archive">翻看错字档案</button><button type="button" class="btn-text btn-text--light" data-action="to-title" data-testid="ending-title-btn">先下班 · 回到扉页</button>';
  }
}
function reconsider() {
  clearTimeout(ui.endingTimer);
  audio.stopVoice();
  ui.endingRun++;
  state.solved['0404'] = [];
  state.entries = state.entries.filter(function (id) { return id !== '0404'; });
  state.currentCase = CASES.length - 1;
  saveState();
  setScreen('game');
  renderGame();
  ui.working = true;
  ui.busy = false;
  renderHints();
  updateStageTip();
  say(curCase().idleLine || GENERIC_QUIPS.stillThere, 'old');
  toast('申请已受理 · 终审台重新亮灯', 2200);
  audio.sfx('page');
}
function toTitle() {
  clearTimeout(ui.endingTimer);
  clearTimeout(ui.successTimer);
  clearTimeout(ui.cinemaTimer);
  clearTimeout(ui.spectacleTimer);
  clearTranscript();
  audio.stopVoice();
  ui.endingRun++;
  ui.spectacleOpen = false;
  $('spectacle').hidden = true;
  $('success-modal').hidden = true;
  $('brief-modal').hidden = true;
  $('confirm-modal').hidden = true;
  closeArchive();
  closeHelp();
  setScreen('title');
  renderTitle();
  audio.sfx('page');
}

/* ───────────── 错字档案 ───────────── */

function openArchive(tab) {
  clearToast();
  if (tab && ['entries', 'variants', 'endings'].includes(tab)) ui.archiveTab = tab;
  if (!['entries', 'variants', 'endings'].includes(ui.archiveTab)) ui.archiveTab = 'entries';
  renderArchive();
  $('archive-modal').hidden = false;
  $('archive-modal').scrollTop = 0;
  audio.sfx('page');
}
function closeArchive() {
  $('archive-modal').hidden = true;
}
function renderArchive() {
  const tab = ui.archiveTab;
  document.querySelectorAll('.archive-tab').forEach(function (btn) {
    const active = btn.dataset.tab === tab;
    btn.classList.toggle('is-active', active);
    btn.setAttribute('aria-selected', String(active));
    btn.setAttribute('tabindex', active ? '0' : '-1');
  });
  $('tab-count-entries').textContent = state.entries.length + ' / ' + CASES.length;
  $('tab-count-variants').textContent = state.variants.length + ' / ' + TOTAL_VARIANTS;
  $('tab-count-endings').textContent = endingsCount() + ' / 2';
  const content = $('archive-content');
  let html = '';
  if (tab === 'entries') {
    html = '<div class="entries-grid" id="archive-panel-entries" role="tabpanel" aria-labelledby="archive-tab-entries" tabindex="0">' + CASES.map(function (c) {
      const unlocked = isCaseSolved(c) && state.entries.includes(c.id);
      if (!unlocked) {
        return '<div class="entry-card is-locked"><span class="lock-seal">封</span><span>第 ' + pad2(c.order) + ' 件 · 校毕后自动入档</span></div>';
      }
      const en = c.success.entry;
      return '<article class="entry-card"><span class="entry-no">' + pad2(c.order) + '</span><div class="entry-main"><div class="entry-case">' + esc(c.title) + ' · ' + esc(c.location) + '</div><div class="entry-flow"><span class="entry-word-old">' + esc(en.word) + '</span><span class="entry-arrow">→</span><span class="entry-word-new">' + esc(en.correct) + '</span></div><p class="entry-def">' + esc(en.def) + '</p><p class="entry-note">' + esc(en.note) + '</p></div></article>';
    }).join('') + '</div>';
  } else if (tab === 'variants') {
    html = '<div class="variants-grid" id="archive-panel-variants" role="tabpanel" aria-labelledby="archive-tab-variants" tabindex="0">' + VARIANT_LIST.map(function (v) {
      const full = VARIANT_BY_KEY.get(v.key);
      const no = full ? full.no : 0;
      const unlocked = state.variants.includes(v.key);
      if (!unlocked) {
        return '<article class="variant-card is-locked"><div class="variant-glyph">？</div><div class="variant-info"><div class="variant-title">未发现的歧笔</div><div class="variant-sub">换错一次偏旁，异象自会现身</div></div><div class="variant-index">No. ' + pad2(no) + '</div></article>';
      }
      return '<article class="variant-card"><div class="variant-glyph">' + esc(v.char) + '</div><div class="variant-info"><div class="variant-title">' + esc(v.title) + '</div><div class="variant-sub">' + esc(v.caseTitle) + ' · ' + esc(v.targetLabel) + '</div></div><div class="variant-index">No. ' + pad2(no) + '</div></article>';
    }).join('') + '</div>';
  } else {
    html = '<div class="endings-grid" id="archive-panel-endings" role="tabpanel" aria-labelledby="archive-tab-endings" tabindex="0">' + ['bad', 'true'].map(function (kind) {
      const e = ENDINGS[kind];
      const unlocked = !!state.endings[kind];
      const lock = unlocked ? '' : '<div class="ending-arc-lock"><span>尚未抵达</span><small>换一种校法，或换一枚偏旁</small></div>';
      return '<article class="ending-arc-card' + (unlocked ? '' : ' is-locked') + '"><div class="ending-arc-img"><img src="assets/images/ending-' + kind + '.webp" alt="' + (unlocked ? esc(e.title) : '尚未解锁的结局') + '">' + lock + '</div><div class="ending-arc-body"><div class="ending-arc-kicker">' + esc(unlocked ? e.kicker : '结局未解锁') + '</div><h3>' + esc(unlocked ? e.title : '？？？') + '</h3><p>' + esc(unlocked ? e.subtitle : '人间不止一种写法。') + '</p></div></article>';
    }).join('') + '</div>';
  }
  content.innerHTML = html;
  content.scrollTop = 0;
  $('archive-footer-note').textContent = '已校毕 ' + state.entries.length + ' / ' + CASES.length + ' · 离谱指数 ' + state.wrong + ' · 讨教 ' + totalHints() + ' 次 · 歧笔 ' + state.variants.length + ' / ' + TOTAL_VARIANTS;
}
function askReset() {
  openConfirm({
    title: '把这一夜重新过一遍？',
    body: '工单、词条、歧笔图鉴与结局记录都会清空，不可撤回。你的静音偏好会留下。',
    okLabel: '清空存档 · 重新当班',
    cancelLabel: '再想想',
    onOk: resetAllProgress,
    onCancel: function () { audio.sfx('deselect'); }
  });
}
function resetAllProgress() {
  const muted = state.muted;
  state = freshState();
  state.muted = muted;
  saveState();
  $('confirm-modal').hidden = true;
  closeArchive();
  closeHelp();
  clearTranscript();
  clearTimeout(ui.successTimer);
  clearTimeout(ui.endingTimer);
  clearTimeout(ui.cinemaTimer);
  clearTimeout(ui.spectacleTimer);
  audio.stopVoice();
  $('success-modal').hidden = true;
  $('brief-modal').hidden = true;
  $('spectacle').hidden = true;
  ui.spectacleOpen = false;
  ui.busy = false;
  ui.working = false;
  ui.activeTarget = null;
  $('tray-slot').innerHTML = '';
  setScreen('title');
  renderTitle();
  audio.sfx('reset');
  toast('档案已封存 · 这一夜可以重新过', 2200);
}

/* ───────────── 夜班鉴定书 ───────────── */

async function openReport() {
  closeArchive();
  clearToast();
  const token = Date.now() + '-' + Math.random().toString(36).slice(2);
  ui.reportFor = token;
  const wrong = state.wrong;
  const hints = totalHints();
  const variants = state.variants.length;
  const solved = CASES.filter(isCaseSolved).length;
  const now = new Date();
  const ymd = String(now.getFullYear()) + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0');
  const serial = String((wrong * 37 + hints * 11 + variants * 7 + 13) % 9000 + 1000);
  const data = {
    solved: solved,
    total: CASES.length,
    wrong: wrong,
    hints: hints,
    variants: variants,
    totalVariants: TOTAL_VARIANTS,
    ending: 'true',
    date: now,
    certNo: 'TY-0404-' + ymd + '-' + serial,
    rank: getRank(wrong, hints)
  };
  const img = $('report-preview');
  const wrap = img.parentElement;
  const dl = $('report-download');
  img.removeAttribute('src');
  img.alt = '夜班鉴定书正在用印……';
  wrap.classList.add('is-loading');
  dl.disabled = true;
  if (ui.reportUrl) {
    try { URL.revokeObjectURL(ui.reportUrl); } catch (err) {}
    ui.reportUrl = '';
  }
  $('report-modal').hidden = false;
  $('report-modal').scrollTop = 0;
  audio.sfx('page');
  try {
    const url = await generateReport(data);
    if (ui.reportFor !== token) return;
    ui.reportUrl = url;
    img.src = url;
    img.alt = '天界错字办夜班鉴定书：' + data.rank.title;
    dl.disabled = false;
  } catch (err) {
    if (ui.reportFor !== token) return;
    img.alt = '鉴定书用印失败，请再试一次。';
    toast('鉴定书用印失败，请稍后再试', 2600);
  } finally {
    if (ui.reportFor === token) wrap.classList.remove('is-loading');
  }
}
function closeReport() {
  ui.reportFor = '';
  $('report-modal').hidden = true;
}
function downloadReport() {
  if (!ui.reportUrl) return;
  audio.sfx('seal');
  const a = document.createElement('a');
  a.href = ui.reportUrl;
  a.download = '天界错字办-夜班鉴定书.png';
  document.body.appendChild(a);
  a.click();
  a.remove();
  toast('鉴定书已落印 · 正在下载 PNG', 2600);
}

/* ───────────── 拖拽活字 ───────────── */

function clearDropHover() {
  document.querySelectorAll('.char-tile.drop-hover').forEach(function (el) { el.classList.remove('drop-hover'); });
}
function onTrayDragStart(e) {
  const opt = e.target.closest ? e.target.closest('.radical-option') : null;
  if (!opt || ui.activeTarget === null) return;
  opt.classList.add('is-dragging');
  try {
    e.dataTransfer.setData('text/plain', JSON.stringify({ target: ui.activeTarget, option: Number(opt.dataset.optionIndex) }));
    e.dataTransfer.effectAllowed = 'copy';
  } catch (err) {}
  const tile = document.querySelector('.char-tile[data-testid="char-' + ui.activeTarget + '"]');
  if (tile) tile.classList.add('drop-hover');
}
function onTrayDragEnd() {
  document.querySelectorAll('.radical-option.is-dragging').forEach(function (el) { el.classList.remove('is-dragging'); });
  clearDropHover();
}
function onSentenceDragOver(e) {
  if (ui.screen !== 'game' || !ui.working || ui.busy || ui.activeTarget === null) return;
  e.preventDefault();
  try { e.dataTransfer.dropEffect = 'copy'; } catch (err) {}
  document.querySelectorAll('.char-tile.drop-hover').forEach(function (el) {
    if (Number(el.dataset.index) !== ui.activeTarget) el.classList.remove('drop-hover');
  });
  const tile = document.querySelector('.char-tile[data-testid="char-' + ui.activeTarget + '"]');
  if (tile) tile.classList.add('drop-hover');
}
function onSentenceDragLeave(e) {
  if (e.relatedTarget && $('sentence').contains(e.relatedTarget)) return;
  clearDropHover();
}
function onSentenceDrop(e) {
  e.preventDefault();
  let data = null;
  try { data = JSON.parse(e.dataTransfer.getData('text/plain')); } catch (err) {}
  onTrayDragEnd();
  if (!data || ui.activeTarget === null || Number(data.target) !== ui.activeTarget) return;
  handleOption(ui.activeTarget, Number(data.option));
}

/* ───────────── 帮助与键盘 ───────────── */

function openHelp() {
  clearToast();
  $('help-modal').hidden = false;
  $('help-modal').scrollTop = 0;
  audio.sfx('page');
}
function closeHelp() {
  $('help-modal').hidden = true;
}
function anyOverlayOpen() {
  return !$('brief-modal').hidden || !$('success-modal').hidden || !$('confirm-modal').hidden || !$('archive-modal').hidden || !$('help-modal').hidden || !$('report-modal').hidden;
}
function onKeyDown(e) {
  const key = e.key;
  if (key === 'Escape') {
    if (!$('confirm-modal').hidden) { e.preventDefault(); resolveConfirm(false); return; }
    if (!$('help-modal').hidden) { e.preventDefault(); closeHelp(); return; }
    if (!$('archive-modal').hidden) { e.preventDefault(); closeArchive(); return; }
    if (!$('report-modal').hidden) { e.preventDefault(); closeReport(); return; }
    if (ui.spectacleOpen) { e.preventDefault(); rollbackSpectacle(true); return; }
    if (ui.screen === 'game' && ui.activeTarget !== null && !ui.busy) { e.preventDefault(); closeTray(); audio.sfx('deselect'); }
    return;
  }
  if (/^[1-4]$/.test(key) && ui.screen === 'game' && ui.working && !ui.busy && ui.activeTarget !== null && $('spectacle').hidden && !anyOverlayOpen()) {
    if (e.target && /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    e.preventDefault();
    handleOption(ui.activeTarget, Number(key) - 1);
  }
  const tab = e.target && e.target.closest ? e.target.closest('.archive-tab') : null;
  if (tab && ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(key)) {
    const tabs = Array.from(document.querySelectorAll('.archive-tab'));
    const cur = tabs.indexOf(tab);
    let next = cur;
    if (key === 'ArrowRight' || key === 'ArrowDown') next = (cur + 1) % tabs.length;
    else if (key === 'ArrowLeft' || key === 'ArrowUp') next = (cur - 1 + tabs.length) % tabs.length;
    else if (key === 'Home') next = 0;
    else if (key === 'End') next = tabs.length - 1;
    e.preventDefault();
    ui.archiveTab = tabs[next].dataset.tab;
    renderArchive();
    audio.sfx('tick');
    const fresh = document.querySelector('.archive-tab[data-tab="' + ui.archiveTab + '"]');
    if (fresh) fresh.focus();
  }
}

/* ───────────── 事件绑定与启动 ───────────── */

function bindEvents() {
  $('btn-start').addEventListener('click', onStart);
  $('btn-title-archive').addEventListener('click', function () { audio.unlock(); openArchive('entries'); });
  $('cinema-next').addEventListener('click', cinemaNext);
  $('cinema-skip').addEventListener('click', cinemaSkip);
  $('sentence').addEventListener('click', onSentenceClick);
  $('sentence').addEventListener('dragover', onSentenceDragOver);
  $('sentence').addEventListener('dragleave', onSentenceDragLeave);
  $('sentence').addEventListener('drop', onSentenceDrop);
  $('tray-slot').addEventListener('click', function (e) {
    if (e.target.closest('.tray-close')) { closeTray(); audio.sfx('deselect'); return; }
    const opt = e.target.closest('.radical-option');
    if (opt && ui.activeTarget !== null) handleOption(ui.activeTarget, Number(opt.dataset.optionIndex));
  });
  $('tray-slot').addEventListener('dragstart', onTrayDragStart);
  $('tray-slot').addEventListener('dragend', onTrayDragEnd);
  $('btn-archive').addEventListener('click', function () { audio.unlock(); openArchive('entries'); });
  $('btn-help').addEventListener('click', openHelp);
  document.querySelectorAll('.hint-btn').forEach(function (btn) {
    btn.addEventListener('click', function () { useHint(Number(btn.dataset.hint)); });
  });
  $('brief-next').addEventListener('click', function () { audio.unlock(); revealBriefNext(false); });
  $('success-next').addEventListener('click', finishSuccess);
  $('compare-range').addEventListener('input', function (e) { setCompare(e.target.value); });
  $('confirm-cancel').addEventListener('click', function () { resolveConfirm(false); });
  $('confirm-ok').addEventListener('click', function () { resolveConfirm(true); });
  $('confirm-modal').addEventListener('click', function (e) { if (e.target === $('confirm-modal')) resolveConfirm(false); });
  $('archive-close').addEventListener('click', closeArchive);
  $('archive-modal').addEventListener('click', function (e) {
    if (e.target === $('archive-modal')) { closeArchive(); return; }
    const tab = e.target.closest ? e.target.closest('.archive-tab') : null;
    if (tab) { ui.archiveTab = tab.dataset.tab; renderArchive(); audio.sfx('tick'); }
  });
  $('btn-reset-progress').addEventListener('click', askReset);
  $('help-close').addEventListener('click', closeHelp);
  $('help-start').addEventListener('click', function () { closeHelp(); audio.sfx('tick'); });
  $('help-modal').addEventListener('click', function (e) { if (e.target === $('help-modal')) closeHelp(); });
  $('report-close').addEventListener('click', closeReport);
  $('report-close-btn').addEventListener('click', closeReport);
  $('report-download').addEventListener('click', downloadReport);
  $('report-modal').addEventListener('click', function (e) { if (e.target === $('report-modal')) closeReport(); });
  $('ending-skip').addEventListener('click', function () { audio.unlock(); endingSkip(); });
  $('ending-actions').addEventListener('click', function (e) {
    const btn = e.target.closest ? e.target.closest('[data-action]') : null;
    if (!btn) return;
    audio.unlock();
    const action = btn.dataset.action;
    if (action === 'reconsider') reconsider();
    else if (action === 'open-archive') openArchive('endings');
    else if (action === 'to-title') toTitle();
    else if (action === 'report') openReport();
  });
  $('fx-rollback').addEventListener('click', function () { rollbackSpectacle(true); });
  document.addEventListener('click', function (e) {
    const mute = e.target.closest ? e.target.closest('[data-testid="mute-btn"]') : null;
    if (mute) toggleMute();
  });
  document.addEventListener('keydown', onKeyDown);
  $('intro-video').addEventListener('error', function () {});
}

async function init() {
  bindEvents();
  audio.setMuted(state.muted);
  renderMuteButtons();
  renderTitle();
  setScreen('title');
  try { await audio.loadVoices(); } catch (err) { /* 配音缺席时，文字与程序化音效照常演出 */ }
  try { await document.fonts.ready; } catch (err) {}
  document.documentElement.classList.add('is-ready');
}
init();
