;(() => {
  const focus = document.querySelector('.focus-mode');
  focus?.addEventListener('click', () => {
    const active = document.body.classList.toggle('focused');
    focus.setAttribute('aria-pressed', String(active));
    focus.querySelector('span').textContent = active ? '退出专注' : '专注阅读';
  });

  const toc = document.querySelector('.post-toc');
  if (toc) {
    const narrow = matchMedia('(max-width: 960px)');
    const onResize = () => { toc.open = !narrow.matches; };
    onResize();
    narrow.addEventListener?.('change', onResize);
    const links = [...toc.querySelectorAll('a')];
    const sections = links.map(link => document.getElementById(decodeURIComponent(link.hash.slice(1))));
    let current;
    function setCurrent() {
      let active = 0;
      sections.forEach((section, i) => {
        if (section && section.getBoundingClientRect().top < 150) active = i;
      });
      if (current === links[active]) return;
      current?.removeAttribute('aria-current');
      current = links[active];
      current?.setAttribute('aria-current', 'location');
      if (current && toc.open && !narrow.matches) {
        const list = current.closest('nav');
        const top = current.getBoundingClientRect().top - list.getBoundingClientRect().top;
        if (top < 0 || top > list.clientHeight - 42) list.scrollTop += top - 42;
      }
    }
    window.addEventListener('scroll', setCurrent, { passive: true });
    setCurrent();
  }

  window.mediumZoom?.('.article-content figure img:not(.nozoom)', {
    margin: 22, background: 'rgba(9, 17, 34, 0.86)'
  });

  // Make only tables that actually overflow a keyboard scroll target.
  const tables = document.querySelectorAll('.article-content > table, .article-content li > table');
  if (tables.length) {
    const setTabStop = table => {
      if (table.scrollWidth > table.clientWidth) table.tabIndex = 0;
      else table.removeAttribute('tabindex');
    };
    const watcher = window.ResizeObserver && new ResizeObserver(entries => {
      for (const entry of entries) setTabStop(entry.target);
    });
    for (const table of tables) {
      setTabStop(table);
      watcher?.observe(table);
    }
  }

  for (const box of document.querySelectorAll('[data-code-copy] .highlight-wrapper')) {
    const code = box.querySelector('pre code');
    if (!code) continue;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'copy-button';
    button.textContent = '复制';
    button.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(code.textContent);
        button.textContent = '已复制';
      } catch {
        window.getSelection().selectAllChildren(code);
        button.textContent = '请手动复制';
      }
      setTimeout(() => { button.textContent = '复制'; }, 2000);
    });
    box.append(button);
  }
})();
