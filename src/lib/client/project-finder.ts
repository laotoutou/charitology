import { $, $$ } from './dom';
import { download } from './files';

const normalize = (s: string) => s.normalize('NFKD').replace(/\p{Mark}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

export function startFinder() {
  const form = $<HTMLFormElement>('#roadmap-filters');
  const search = $<HTMLInputElement>('#roadmap-search');
  const section = $<HTMLSelectElement>('#roadmap-section');
  const condition = $<HTMLSelectElement>('#roadmap-condition');
  const tasks = $$<HTMLButtonElement>('[data-task]');
  const mine = $<HTMLButtonElement>('#my-projects');
  const count = $('#roadmap-count');
  const empty = $('#roadmap-empty');
  const save = $<HTMLButtonElement>('#download-list');
  const items = $$('.roadmap-item').map(card => ({
    card, title: $<HTMLAnchorElement>('h2 a', card), step: $('.step span', card),
    bookmark: $('button[data-save-project]', card),
    tasks: card.dataset.tasks!.split(' '), refs: card.dataset.conditions!.split(' '),
    // Never search interface text, hidden script content or the state of Save.
    text: normalize($$('.eyebrow, h2, p:not(.step), .step span, .links a', card)
      .map(node => node.textContent).join(' ')),
  }));
  const selected = () => items.filter(item => item.bookmark.getAttribute('aria-pressed') === 'true');
  let task = '';
  let onlySaved = false;

  function render() {
    const saved = selected();
    const words = normalize(search.value).split(' ').filter(Boolean);
    for (const button of tasks) button.setAttribute('aria-pressed', String(button.dataset.task === task));
    mine.setAttribute('aria-pressed', String(onlySaved));
    $('#saved-count').textContent = String(saved.length);
    save.disabled = !saved.length;
    let visible = 0;
    for (const item of items) {
      item.card.hidden = (onlySaved && !saved.includes(item))
        || Boolean(section.value && section.value !== item.card.dataset.section)
        || Boolean(task && !item.tasks.includes(task))
        || Boolean(condition.value && !item.refs.includes(condition.value))
        || !words.every(word => item.text.includes(word));
      if (!item.card.hidden) visible++;
    }
    count.textContent = onlySaved
      ? 'Showing ' + visible + ' of ' + saved.length + ' saved projects'
      : 'Showing ' + visible + ' of ' + items.length + ' projects';
    empty.hidden = visible !== 0;
    empty.textContent = onlySaved && !saved.length
      ? 'Your list is empty. Choose My list again to see every project, then use Save on a project you want to revisit.'
      : 'No projects match this combination. Reset filters or try fewer words.';
  }

  function restore() {
    const params = new URLSearchParams(location.search);
    task = tasks.find(t => t.dataset.task === params.get('task'))?.dataset.task ?? '';
    onlySaved = params.get('saved') === '1';
    for (const [key, select] of [['section', section], ['condition', condition]] as const)
      select.value = [...select.options].find(opt => opt.value === params.get(key))?.value ?? '';
    search.value = (params.get('q') ?? '').slice(0, 160);
    render();
  }

  function apply() {
    const params = new URLSearchParams(location.search);
    const filters = { task, section: section.value, condition: condition.value, q: search.value.trim(), saved: onlySaved ? '1' : '' };
    for (const [key, value] of Object.entries(filters)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    const next = new URL(location.href);
    next.search = params.toString();
    if (next.hash.startsWith('#item-')) next.hash = '';
    history.replaceState(null, '', next);
    render();
  }

  function reset() {
    task = '';
    search.value = section.value = condition.value = '';
  }
  form.hidden = false;
  form.addEventListener('submit', event => { event.preventDefault(); apply(); count.focus(); });
  search.addEventListener('input', apply);
  section.addEventListener('change', apply);
  condition.addEventListener('change', apply);
  for (const button of tasks) button.addEventListener('click', () => {
    task = task === button.dataset.task ? '' : button.dataset.task!;
    apply();
  });
  mine.addEventListener('click', () => { onlySaved = !onlySaved; reset(); apply(); });
  $('#reset-projects').addEventListener('click', () => { onlySaved = false; reset(); apply(); search.focus(); });
  save.addEventListener('click', () => {
    const lines = selected().map(({ title, step }) => '- [ ] ' + title.textContent + '\n  ' + title.href + '\n  ' + step.textContent);
    if (lines.length) download('charitology-projects.md', '# My Charitology projects\n\n' + lines.join('\n\n') + '\n', 'text/markdown;charset=utf-8');
  });
  document.addEventListener('projectlistchange', () => {
    const focused = document.activeElement;
    const active = items.findIndex(item => item.bookmark === focused);
    render();
    if (active >= 0 && items[active].card.hidden) {
      const remaining = items.filter(item => !item.card.hidden);
      const next = items.slice(active + 1).find(item => !item.card.hidden) ?? remaining.at(-1);
      (next?.bookmark ?? mine).focus();
    }
  });
  window.addEventListener('popstate', restore);
  window.addEventListener('pageshow', restore);
  restore();
}
