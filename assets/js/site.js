(() => {
  'use strict';

  const one = selector => document.querySelector(selector);
  const menu = one('.menu-toggle');
  const nav = one('#main-nav');
  const qq = one('#qq-dialog');
  const search = one('#search-dialog');
  const toTop = one('.back-top');

  function setMenu(open) {
    menu.setAttribute('aria-expanded', String(open));
    menu.setAttribute('aria-label', open ? '关闭导航' : '展开导航');
    nav.classList.toggle('expanded', open);
  }

  menu.addEventListener('click', event => {
    const open = !nav.classList.contains('expanded');
    setMenu(open);
    if (open && event.detail === 0) nav.querySelector('a')?.focus();
  });
  document.addEventListener('click', event => {
    if (!menu.contains(event.target)) setMenu(false);
  });
  document.addEventListener('focusin', event => {
    if (!event.target.closest('.site-header')) setMenu(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape' && nav.classList.contains('expanded')) {
      setMenu(false);
      menu.focus();
    }
  });

  // Do not send search queries, copied values, or invite URLs to analytics.
  function track(name, area, client) {
    const data = { area, page: document.body.dataset.page };
    if (client) data.client = client;
    try { window.umami?.track(name, data); } catch { /* Navigation works without analytics. */ }
  }

  function show(dialog) {
    if (dialog.open) return;
    dialog.showModal();
    document.documentElement.classList.add('dialog-open');
  }

  for (const dialog of document.querySelectorAll('dialog')) {
    dialog.addEventListener('close', () => document.documentElement.classList.remove('dialog-open'));
    dialog.addEventListener('click', event => {
      if (event.target !== dialog) return;
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right ||
          event.clientY < bounds.top || event.clientY > bounds.bottom) dialog.close();
    });
  }

  document.addEventListener('click', event => {
    const el = event.target.closest('a, button');
    if (!el) return;
    const area = el.closest('[data-area]')?.dataset.area || 'navigation';
    if (el.hasAttribute('data-qq-open')) {
      if (!qq.showModal || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) {
        track('qq_join_click', area);
        return;
      }
      event.preventDefault();
      qq.dataset.area = area;
      const image = qq.querySelector('img');
      if (!image.hasAttribute('src')) image.src = image.dataset.src;
      show(qq);
      track('qq_open', area);
    } else if (el.dataset.event) {
      track(el.dataset.event, area, el.dataset.client);
    }
  });

  const copy = one('[data-qq-copy]');
  copy.addEventListener('click', async () => {
    const label = copy.querySelector('span');
    try {
      await navigator.clipboard.writeText(copy.dataset.qqCopy);
      label.textContent = '已复制';
      track('qq_copy', qq.dataset.area);
    } catch {
      const selection = window.getSelection();
      selection.selectAllChildren(one('.qq-number strong'));
      label.textContent = '请手动复制';
    }
    setTimeout(() => { label.textContent = '复制'; }, 2200);
  });

  const updateTop = () => { toTop.hidden = window.scrollY < 650; };
  window.addEventListener('scroll', updateTop, { passive: true });
  updateTop();

  if (!search) return;
  const field = one('#search-input');
  const results = one('#search-results');
  const status = one('#search-status');
  const suggestions = one('#search-suggestions');
  let index;
  let loading = false;
  const normalize = text => (text || '').normalize('NFKC').toLowerCase();

  function openSearch() {
    if (qq.open || search.open) return;
    setMenu(false);
    show(search);
    field.focus();
  }

  async function ensureIndex() {
    if (loading || index) return;
    loading = true;
    status.textContent = '正在读取文章…';
    try {
      const response = await fetch(search.dataset.index);
      if (!response.ok) throw new Error('Invalid search response');
      const pages = await response.json();
      index = pages.map(page => ({
        ...page,
        fields: [page.title, (page.tags || []).join(' '), page.description, page.content]
          .map(text => normalize(text).replace(/\s+/gu, ''))
      }));
      render();
    } catch {
      if (field.value.trim()) status.textContent = '暂时无法加载文章，请检查网络后重试。';
    } finally {
      loading = false;
    }
  }

  function render() {
    const query = normalize(field.value.trim());
    results.replaceChildren();
    suggestions.hidden = Boolean(query);
    if (!query) {
      status.textContent = '';
      return;
    }
    if (!index) {
      ensureIndex();
      return;
    }
    const words = query.split(/\s+/u);
    const phrase = words.join('');
    const ranked = index.map(page => {
      let score = 0;
      for (const word of words) {
        const match = page.fields.findIndex(str => str.includes(word));
        if (match === -1) return null;
        score += [12, 7, 3, 1][match];
      }
      if (page.fields[0].startsWith(phrase)) score += 20;
      else if (page.fields[0].includes(phrase)) score += 10;
      return { page, score };
    }).filter(Boolean).sort((a, b) => b.score - a.score);

    status.textContent = ranked.length ? '找到 ' + ranked.length + ' 篇文章' : '没有匹配的文章，试试更短的关键词。';
    for (const { page } of ranked) {
      const link = document.createElement('a');
      link.href = page.permalink;
      link.textContent = page.title;
      results.append(link);
    }
    one('.search-body').scrollTop = 0;
  }

  document.querySelectorAll('[data-search-open]').forEach(el => el.addEventListener('click', openSearch));
  one('[data-search-close]').addEventListener('click', () => search.close());
  // Search inputs otherwise consume the first Escape just to clear the query.
  search.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.isComposing) {
      event.preventDefault();
      search.close();
    }
  });
  search.addEventListener('close', () => {
    field.value = '';
    render();
  });
  field.addEventListener('input', render);
  search.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    const first = search.querySelector('.search-body a:not([hidden] *)');
    if (first) first.click();
    else if (!index && field.value.trim()) ensureIndex();
  });
  document.addEventListener('keydown', event => {
    if (event.isComposing || event.defaultPrevented) return;
    const editing = event.target.matches('input, textarea, select, [contenteditable]');
    if ((event.key === '/' && !editing) || (event.key.toLowerCase() === 'k' && (event.ctrlKey || event.metaKey))) {
      event.preventDefault();
      openSearch();
    } else if (search.open && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
      const links = [field, ...search.querySelectorAll('.search-body a:not([hidden] *)')];
      const next = links.indexOf(document.activeElement) + (event.key === 'ArrowDown' ? 1 : -1);
      event.preventDefault();
      links[Math.min(Math.max(0, next), links.length - 1)].focus();
    }
  });
})();
