const ALLOWED_TAGS = new Set(['P','BR','STRONG','B','EM','I','U','H2','H3','UL','OL','LI']);

export function sanitizeLuminaRichHtml(input='') {
  const doc = new DOMParser().parseFromString(`<div>${String(input)}</div>`, 'text/html');
  const root = doc.body.firstElementChild;
  const cleanNode = node => {
    if (node.nodeType === Node.TEXT_NODE) return document.createTextNode(node.nodeValue || '');
    if (node.nodeType !== Node.ELEMENT_NODE) return document.createDocumentFragment();
    const tag = node.tagName;
    const children = [...node.childNodes].map(cleanNode);
    if (!ALLOWED_TAGS.has(tag)) {
      const fragment = document.createDocumentFragment();
      children.forEach(child => fragment.append(child));
      return fragment;
    }
    const el = document.createElement(tag === 'B' ? 'strong' : tag === 'I' ? 'em' : tag.toLowerCase());
    children.forEach(child => el.append(child));
    return el;
  };
  const output = document.createElement('div');
  [...root.childNodes].map(cleanNode).forEach(node => output.append(node));
  return output.innerHTML;
}

export function luminaRichHtmlToText(input='') {
  const doc = new DOMParser().parseFromString(`<div>${sanitizeLuminaRichHtml(input)}</div>`, 'text/html');
  return (doc.body.textContent || '').replace(/\u00a0/g, ' ').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

export function mountLuminaRichEditor(host, { value='', onChange=()=>{} }={}) {
  if (!host) throw new Error('No se encontró el espacio del editor.');
  host.innerHTML = `
    <div class="lumina-rich-toolbar" role="toolbar" aria-label="Formato de descripción">
      <button type="button" data-cmd="bold" aria-label="Negrita" title="Negrita"><strong>B</strong></button>
      <button type="button" data-cmd="italic" aria-label="Cursiva" title="Cursiva"><em>I</em></button>
      <button type="button" data-cmd="underline" aria-label="Subrayado" title="Subrayado"><u>U</u></button>
      <span class="lumina-rich-separator"></span>
      <button type="button" data-block="h2" aria-label="Título" title="Título">H2</button>
      <button type="button" data-block="h3" aria-label="Subtítulo" title="Subtítulo">H3</button>
      <span class="lumina-rich-separator"></span>
      <button type="button" data-cmd="insertUnorderedList" aria-label="Lista con viñetas" title="Lista con viñetas">• Lista</button>
      <button type="button" data-cmd="insertOrderedList" aria-label="Lista numerada" title="Lista numerada">1. Lista</button>
      <button type="button" data-cmd="removeFormat" aria-label="Quitar formato" title="Quitar formato">Tx</button>
    </div>
    <div class="lumina-rich-editable" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Descripción de la comunidad"></div>
    <div class="lumina-rich-preview-wrap"><div class="lumina-rich-preview-label">VISTA PREVIA</div><div class="lumina-rich-preview"></div></div>`;
  const editable = host.querySelector('.lumina-rich-editable');
  const preview = host.querySelector('.lumina-rich-preview');
  const toolbar = host.querySelector('.lumina-rich-toolbar');
  editable.innerHTML = sanitizeLuminaRichHtml(value);
  if (!editable.innerHTML.trim()) editable.innerHTML = '<p></p>';
  const update = () => {
    const html = sanitizeLuminaRichHtml(editable.innerHTML);
    preview.innerHTML = html || '<p class="lumina-rich-empty">Tu descripción aparecerá aquí.</p>';
    onChange({ html, text: luminaRichHtmlToText(html) });
  };
  toolbar.addEventListener('mousedown', event => { if (event.target.closest('button')) event.preventDefault(); });
  toolbar.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button) return;
    editable.focus();
    if (button.dataset.cmd === 'removeFormat') {
      // Limpia TODO el formato del contenido, no solo el formato inline de la selección.
      // Conserva los saltos de párrafo para que la vista previa y el valor guardado coincidan.
      const plain = editable.innerText.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
      editable.replaceChildren();
      const paragraphs = plain ? plain.split(/\n{2,}/) : [''];
      paragraphs.forEach((paragraph, index) => {
        const p = document.createElement('p');
        paragraph.split('\n').forEach((line, lineIndex) => {
          if (lineIndex) p.append(document.createElement('br'));
          p.append(document.createTextNode(line));
        });
        editable.append(p);
      });
      const range = document.createRange();
      range.selectNodeContents(editable);
      range.collapse(false);
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
    } else {
      if (button.dataset.cmd) document.execCommand(button.dataset.cmd, false, null);
      if (button.dataset.block) document.execCommand('formatBlock', false, button.dataset.block);
    }
    update();
  });
  editable.addEventListener('input', update);
  editable.addEventListener('paste', event => {
    event.preventDefault();
      const plain = editable.innerText.replace(/\r/g, '').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    document.execCommand('insertText', false, plain);
    update();
  });
  update();
  return {
    getHtml: () => sanitizeLuminaRichHtml(editable.innerHTML),
    getText: () => luminaRichHtmlToText(editable.innerHTML),
    setValue: html => { editable.innerHTML = sanitizeLuminaRichHtml(html) || '<p></p>'; update(); },
    focus: () => editable.focus()
  };
}
