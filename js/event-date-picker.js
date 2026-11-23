import { addDays, addMonths, calendarToday, isRealDate, parseDate, toKey } from './dates.js';
import { h } from './ui.js';

const FIRST_DATE = '0000-01-01';
const LAST_DATE = '9999-12-31';
const WEEKDAYS = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const DAY_STEPS = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
const monthFormat = new Intl.DateTimeFormat('ru-RU', { month: 'long', year: 'numeric' });
const dateFormat = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
const fullDateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'full' });

export function eventDatePicker(label, name, initialValue, onChange) {
  let value = isRealDate(initialValue) ? initialValue : '';
  let minimum = FIRST_DATE;
  let maximum = LAST_DATE;
  let activeDate;
  let month;
  let clickScope;
  let tabbing = false;

  const id = `event-picker-${name}`;
  const control = h('button', { class: 'input event-date-control', name, type: 'button',
    'aria-expanded': 'false', 'aria-controls': id, onclick: toggle });
  const heading = h('span', { class: 'event-date-month', id: `${id}-month`, 'aria-live': 'polite' });
  const previous = h('button', { class: 'event-date-nav', type: 'button', 'aria-label': 'Предыдущий месяц', onclick: () => navigate(-1, previous) }, '‹');
  const next = h('button', { class: 'event-date-nav', type: 'button', 'aria-label': 'Следующий месяц', onclick: () => navigate(1, next) }, '›');
  const days = h('div', { class: 'event-date-days', onkeydown: onDayKeydown });
  const panel = h('div', { class: 'event-date-picker', id, hidden: true, role: 'group', 'aria-labelledby': `${id}-month` },
    h('div', { class: 'event-date-header' }, previous, heading, next),
    h('div', { class: 'event-date-weekdays', 'aria-hidden': 'true' }, WEEKDAYS.map(day => h('span', {}, day))),
    days);
  const field = h('div', { class: 'field event-date-field', onkeydown: onFieldKeydown, onfocusout: onFieldFocusout },
    h('span', { class: 'event-date-label' }, label), control, panel);

  function updateControl() {
    const text = value ? dateFormat.format(parseDate(value)) : 'Выбрать дату';
    control.textContent = text;
    control.setAttribute('aria-label', `${label}, ${text}`);
  }

  function clamp(date) {
    if (date < minimum) return minimum;
    if (date > maximum) return maximum;
    return date;
  }

  function showDate(date, focusDay = false) {
    activeDate = clamp(date);
    month = activeDate.slice(0, 7);
    render(focusDay);
  }

  function focusActive() {
    days.querySelector('[tabindex="0"]')?.focus();
  }

  function render(focusDay = false) {
    const first = `${month}-01`;
    const firstDate = parseDate(first);
    const lastDate = new Date(firstDate);
    lastDate.setMonth(lastDate.getMonth() + 1, 0);
    const offset = (firstDate.getDay() + 6) % 7;
    const count = Math.ceil((offset + lastDate.getDate()) / 7) * 7;
    const today = toKey(calendarToday());
    const monthLabel = monthFormat.format(firstDate);
    if (heading.textContent !== monthLabel) heading.textContent = monthLabel;
    previous.disabled = month <= minimum.slice(0, 7);
    next.disabled = month >= maximum.slice(0, 7);
    days.replaceChildren(...Array.from({ length: count }, (_, index) => {
      const key = addDays(first, index - offset);
      if (!isRealDate(key)) return h('span', { 'aria-hidden': 'true' });
      const disabled = key < minimum || key > maximum;
      return h('button', { class: `event-date-day${key.startsWith(month) ? '' : ' is-adjacent'}`,
        type: 'button', 'data-date': key, 'aria-label': fullDateFormat.format(parseDate(key)),
        'aria-current': key === today ? 'date' : null, 'aria-pressed': String(key === value),
        disabled, tabindex: !disabled && key === activeDate ? 0 : -1, onclick: () => choose(key) }, Number(key.slice(-2)));
    }));
    if (focusDay) focusActive();
  }

  function navigate(step, button) {
    const destination = addMonths(activeDate, step);
    if (!isRealDate(destination)) return;
    showDate(destination);
    if (button.disabled) focusActive();
  }

  function choose(key) {
    if (key < minimum || key > maximum) return;
    value = key;
    updateControl();
    close(true);
    onChange?.(value);
  }

  function toggle() {
    if (!panel.hidden) return close(true);
    panel.hidden = false;
    control.setAttribute('aria-expanded', 'true');
    clickScope = field.closest('form') ?? field.parentElement;
    clickScope?.addEventListener('click', onOutsideClick);
    showDate(value || toKey(calendarToday()), true);
  }

  function close(restoreFocus = false) {
    if (panel.hidden) return;
    panel.hidden = true;
    control.setAttribute('aria-expanded', 'false');
    clickScope?.removeEventListener('click', onOutsideClick);
    clickScope = undefined;
    if (restoreFocus) control.focus();
  }

  function onOutsideClick(event) {
    if (!field.contains(event.target)) close();
  }

  function onFieldFocusout(event) {
    // A pointer click must finish before collapsing the calendar can move its target.
    if (tabbing && event.relatedTarget && !field.contains(event.relatedTarget)) close();
    tabbing = false;
  }

  function onFieldKeydown(event) {
    if (event.target === control && event.key === 'ArrowDown') {
      event.preventDefault();
      if (panel.hidden) toggle();
      else focusActive();
      return;
    }
    if (panel.hidden) return;
    if (event.key === 'Tab') {
      tabbing = true;
      setTimeout(() => { tabbing = false; }, 0);
    }
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    close(true);
  }

  function onDayKeydown(event) {
    const key = event.target.dataset.date;
    if (!key || event.ctrlKey || event.altKey || event.metaKey) return;
    let destination;
    if (Object.hasOwn(DAY_STEPS, event.key)) {
      destination = addDays(key, DAY_STEPS[event.key]);
    } else if (event.key === 'Home' || event.key === 'End') {
      const weekday = (parseDate(key).getDay() + 6) % 7;
      destination = addDays(key, (event.key === 'End' ? 6 : 0) - weekday);
    } else if (event.key === 'PageUp' || event.key === 'PageDown') {
      const step = event.shiftKey ? 12 : 1;
      destination = addMonths(key, event.key === 'PageUp' ? -step : step);
    } else {
      return;
    }
    event.preventDefault();
    if (isRealDate(destination)) showDate(destination, true);
  }

  function refreshOpenDate(date) {
    if (!panel.hidden) showDate(date, days.contains(document.activeElement));
  }

  updateControl();
  return {
    field, control,
    get value() { return value; },
    set value(date) {
      value = isRealDate(date) ? date : '';
      updateControl();
      refreshOpenDate(value || toKey(calendarToday()));
    },
    set min(date) {
      const bound = isRealDate(date) ? date : FIRST_DATE;
      if (bound === minimum) return;
      minimum = bound;
      refreshOpenDate(activeDate);
    },
    set max(date) {
      const bound = isRealDate(date) ? date : LAST_DATE;
      if (bound === maximum) return;
      maximum = bound;
      refreshOpenDate(activeDate);
    },
  };
}
