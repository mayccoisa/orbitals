'use strict';

// [FORK] Decorate upstream UI labels without changing its code, identifiers or file names.
(() => {
  const brandPattern = /(?<![\w\\/.])(?:Boxshelf|BOXSHELF|Meu Hub)(?![\w.\\/])/g;
  const excluded = 'script, style, code, pre, kbd, textarea, [data-upstream-credit]';
  const attributes = ['title', 'aria-label'];

  function replace(value) { return value.replace(brandPattern, 'Orbitals Game'); }

  function text(node) {
    if (!node.parentElement || node.parentElement.closest(excluded)) return;
    const updated = replace(node.data);
    if (updated !== node.data) node.data = updated;
  }

  function labels(element) {
    if (element.closest(excluded)) return;
    for (const attribute of attributes) {
      const value = element.getAttribute(attribute);
      if (value == null) continue;
      const updated = replace(value);
      if (updated !== value) element.setAttribute(attribute, updated);
    }
  }

  function visit(root) {
    if (root.nodeType === Node.TEXT_NODE) { text(root); return; }
    if (root.nodeType !== Node.ELEMENT_NODE || root.closest(excluded)) return;
    labels(root);
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    while (walker.nextNode()) {
      const node = walker.currentNode;
      if (node.nodeType === Node.TEXT_NODE) text(node);
      else labels(node);
    }
  }

  const observer = new MutationObserver(records => {
    for (const record of records) {
      if (record.type === 'characterData') text(record.target);
      else if (record.type === 'attributes') labels(record.target);
      else for (const node of record.addedNodes) visit(node);
    }
  });
  visit(document.body);
  observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: attributes });
  window.addEventListener('pagehide', () => observer.disconnect(), { once: true });
})();
