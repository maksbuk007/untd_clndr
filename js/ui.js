// Общие помощники панели управления
import { api } from './api.js';
import { showDialog } from './modal.js';

const $ = id => document.getElementById(id);

// h('div', { class: 'x', onclick: fn }, ...дети) — безопасное создание DOM без innerHTML
export function h(tag, props = {}, ...kids) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k.startsWith('on')) n.addEventListener(k.slice(2), v);
    else if (k === 'class') n.className = v;
    else if (k === 'vars') for (const [name, val] of Object.entries(v)) n.style.setProperty(name, val);
    else if (v === true) n.setAttribute(k, '');
    else if (v !== false && v != null) n.setAttribute(k, v);
  }
  n.append(...kids.flat().filter(x => x != null && x !== false));
  return n;
}
export const field = (label, input) => h('label', { class: 'field' }, h('span', {}, label), input);
export const loader = (text = 'Загрузка…') => h('div', { class: 'loader' }, h('div', { class: 'spinner' }), h('span', {}, text));
export const skeletons = (n = 5) => Array.from({ length: n }, () => h('div', { class: 'row skeleton' }));

// Запрос к серверу с тонкой полоской прогресса сверху
let pending = 0;
export async function call(path, opts) {
  pending++;
  $('progress').classList.add('on');
  try { return await api(path, opts); }
  finally { if (--pending === 0) $('progress').classList.remove('on'); }
}

// Блок, который показывает индикатор загрузки, пока готовится содержимое
export function lazy(build) {
  const box = h('div');
  async function load() {
    box.replaceChildren(loader());
    box.setAttribute('aria-busy', 'true');
    try {
      const node = await build();
      if (box.isConnected) box.replaceChildren(node);
    } catch (e) {
      if (!box.isConnected) return;
      if (e.status === 401) return fail(e);
      box.replaceChildren(h('div', { class: 'status', role: 'status' }, h('span', {}, e.message),
        h('button', { class: 'btn small', type: 'button', onclick: load }, 'Повторить')));
    } finally { box.setAttribute('aria-busy', 'false'); }
  }
  load();
  return box;
}

let toastTimer;
export function toast(msg, bad = false) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.toggle('bad', bad);
  if (t.showPopover) {
    if (!t.matches(':popover-open')) t.showPopover();
  } else {
    t.classList.add('toast-fallback');
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.hidePopover?.();
    t.classList.remove('toast-fallback');
  }, 3500);
}
export function fail(e) {
  if (e?.status === 401) return location.reload(); // сессия закончилась — покажем вход
  console.error(e);
  toast(e?.message || 'Ошибка', true);
}

/* ---- Окно ---- */
export const closeDlg = () => $('dlg').close();
let releaseEditorViewport;

function trackEditorViewport(dlg) {
  const viewport = window.visualViewport;
  if (!viewport) return;
  function update() {
    dlg.style.setProperty('--event-viewport-height', `${viewport.height}px`);
    dlg.style.setProperty('--event-viewport-top', `${viewport.offsetTop}px`);
    dlg.style.setProperty('--event-viewport-bottom', `${Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop)}px`);
  }
  function onClose() {
    if (!dlg.open) releaseEditorViewport?.();
  }
  releaseEditorViewport = () => {
    viewport.removeEventListener('resize', update);
    viewport.removeEventListener('scroll', update);
    dlg.removeEventListener('close', onClose);
    for (const side of ['height', 'top', 'bottom']) dlg.style.removeProperty(`--event-viewport-${side}`);
    releaseEditorViewport = undefined;
  };
  viewport.addEventListener('resize', update);
  viewport.addEventListener('scroll', update);
  dlg.addEventListener('close', onClose);
  update();
}

function presentDlg(title, body, eventEditor = false) {
  const dlg = $('dlg');
  releaseEditorViewport?.();
  dlg.classList.toggle('event-editor', eventEditor);
  const x = h('button', { class: 'close', type: 'button', 'aria-label': 'Закрыть', onclick: closeDlg });
  x.innerHTML = '<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>'; // статичная иконка
  const heading = h('h2', { id: 'dlg-title' }, title);
  const header = eventEditor ? [h('header', { class: 'event-editor-header' }, heading, x)] : [x, heading];
  dlg.replaceChildren(...header, ...body);
  dlg.setAttribute('aria-labelledby', 'dlg-title');
  if (eventEditor) trackEditorViewport(dlg);
  showDialog(dlg);
}

export function openDlg(title, ...body) { presentDlg(title, body); }
export function openEventEditor(title, form) { presentDlg(title, [form], true); }

export const confirmDlg = (text, okLabel = 'Удалить', extra = null) => new Promise(resolve => {
  const done = v => { resolve(v); closeDlg(); };
  $('dlg').addEventListener('close', () => resolve(false), { once: true });
  openDlg('Подтвердите действие', h('p', { class: 'muted' }, text), extra,
    h('div', { class: 'dlg-actions' },
      h('button', { class: 'btn', type: 'button', onclick: () => done(false) }, 'Отмена'),
      h('button', { class: 'btn danger-solid', type: 'button', onclick: () => done(true) }, okLabel)));
});

export const avatar = u => (u.photo
  ? h('img', { class: 'avatar', src: u.photo, alt: '', referrerpolicy: 'no-referrer' })
  : h('span', { class: 'avatar' }, (u.name || '?').charAt(0).toUpperCase()));
