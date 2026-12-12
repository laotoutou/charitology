// One key per page so tabs saving different projects cannot overwrite each other.
// Only known project IDs are ever read or written. This never loads tool records.
const prefix = 'charitology-project:v1:';
const controls = () => [...document.querySelectorAll<HTMLButtonElement>('[data-save-project]')];
let memoryOnly = false;
const saved = new Set<string>();

function announce(message: string) {
  for (const region of document.querySelectorAll<HTMLElement>('[data-save-message]')) region.textContent = message;
}

function unavailable() {
  memoryOnly = true;
  announce('Browser storage is unavailable. Changes will last only on this page.');
}

function redraw() {
  for (const button of controls()) {
    const active = saved.has(button.dataset.saveProject!);
    button.hidden = false;
    button.setAttribute('aria-pressed', String(active));
    button.setAttribute('aria-label', 'Save ' + button.dataset.title);
    button.title = active ? 'Remove from my list' : 'Save to my list in this browser';
    button.querySelector('span:last-child')!.textContent = active ? 'Saved' : 'Save';
  }
  document.dispatchEvent(new Event('projectlistchange'));
}

function read() {
  if (memoryOnly) return;
  try {
    for (const button of controls()) {
      const key = button.dataset.saveProject!;
      if (localStorage.getItem(prefix + key) === '1') saved.add(key);
      else saved.delete(key);
    }
  } catch { unavailable(); }
  redraw();
}

export function bindProjectList() {
  if (!controls().length) return;
  for (const button of controls()) {
    button.addEventListener('click', () => {
      const key = button.dataset.saveProject!;
      const add = !saved.has(key);
      if (!memoryOnly) {
        try {
          if (add) localStorage.setItem(prefix + key, '1');
          else localStorage.removeItem(prefix + key);
        } catch { unavailable(); }
      }
      if (add) saved.add(key);
      else saved.delete(key);
      announce((add ? 'Saved ' : 'Removed ') + button.dataset.title + (memoryOnly ? ' on this page only. Browser storage is unavailable.' : add ? ' in this browser.' : ' from your list.'));
      redraw();
    });
  }
  read();
  window.addEventListener('pageshow', read);
  window.addEventListener('storage', (event) => {
    if (event.key === null || event.key.startsWith(prefix)) read();
  });
}
