const strip = document.getElementById('tab-strip');
const newTabBtn = document.getElementById('new-tab-btn');

function render(state) {
  strip.innerHTML = '';
  for (const tab of state.tabs || []) {
    const item = document.createElement('div');
    item.className = 'tab-item' + (tab.id === state.activeTabId ? ' active' : '');
    item.role = 'tab';
    item.ariaSelected = String(tab.id === state.activeTabId);

    const label = document.createElement('button');
    label.type = 'button';
    label.className = 'tab-label';
    label.textContent = tab.title;
    label.addEventListener('click', () => window.craftPadDesktopTabs.activateTab(tab.id));

    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'tab-close';
    close.textContent = '×';
    close.setAttribute('aria-label', 'Close ' + tab.title);
    close.addEventListener('click', (e) => {
      e.stopPropagation();
      window.craftPadDesktopTabs.closeTab(tab.id);
    });

    item.append(label, close);
    strip.append(item);
  }
}

newTabBtn.addEventListener('click', () => window.craftPadDesktopTabs.newTab());
window.craftPadDesktopTabs.getTabs().then(render);
window.craftPadDesktopTabs.onTabsUpdated(render);
