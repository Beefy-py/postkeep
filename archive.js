const $ = (id) => document.getElementById(id);
let posts = [];
let limit = 50;
let reason = '';

// textContent only: saved posts are untrusted and must never be run as HTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

function icon(name) {
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
  svg.setAttribute('class', 'icon');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', `#i-${name}`);
  svg.append(use);
  return svg;
}

const day = (iso) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

async function mediaElement(url, tag, handle) {
  const saved = await DB.get('media', url);
  if (!saved) return el('p', { className: 'meta', textContent: 'Media not downloaded (yet)' });
  const src = URL.createObjectURL(saved.blob);
  if (tag === 'video') return el('video', { src, controls: true });
  return el('a', { href: src, target: '_blank', title: 'Open full image' },
    el('img', { src, alt: `Image posted by @${handle}` }));
}

async function card(post) {
  const node = el('article', {},
    el('div', { className: 'author' },
      el('span', { className: 'avatar', ariaHidden: 'true', textContent: post.handle[0].toUpperCase() }),
      el('div', {},
        el('strong', { textContent: post.name }),
        el('span', { className: 'meta' }, `@${post.handle} · `,
          el('time', { dateTime: post.postedAt, title: new Date(post.postedAt).toLocaleString(), textContent: day(post.postedAt) })))),
    el('div', { className: 'text', textContent: post.text }));
  if (post.quoted) node.append(el('blockquote', { textContent: post.quoted }));

  const media = [];
  for (const url of post.images) media.push(await mediaElement(url, 'img', post.handle));
  for (const url of post.videos) media.push(await mediaElement(url, 'video', post.handle));
  if (media.length) node.append(el('div', { className: media.length > 1 ? 'media many' : 'media' }, ...media));

  const remove = el('button', { textContent: 'Delete' });
  remove.onclick = async () => {
    if (!confirm('Delete this saved copy? This cannot be undone.')) return;
    await DB.remove('posts', post.id);
    for (const url of [...post.images, ...post.videos]) await DB.remove('media', url);
    load();
  };
  node.append(el('div', { className: 'foot meta' },
    ...post.reasons.map((r) => {
      const pill = el('span', { className: 'reason' }, icon(r), r[0].toUpperCase() + r.slice(1));
      pill.dataset.reason = r;
      return pill;
    }),
    el('span', { className: 'saved', textContent: `Saved ${day(post.savedAt)}` }),
    el('div', { className: 'actions' },
      remove, el('a', { className: 'button', href: post.url, target: '_blank', textContent: 'View on X ↗' }))));
  return node;
}

function emptyState() {
  if (!posts.length) return ''; // the headline already says it
  return el('div', { className: 'empty' },
    el('h2', { textContent: 'No matches' }),
    el('p', { textContent: 'Try another word or a different filter.' }));
}

let renderRun = 0;
async function render() {
  const run = ++renderRun;
  const q = $('search').value.toLowerCase();
  const found = posts.filter((p) =>
    (!reason || p.reasons.includes(reason)) &&
    `${p.name} ${p.handle} ${p.text} ${p.quoted}`.toLowerCase().includes(q));
  const cards = await Promise.all(found.slice(0, limit).map(card));
  if (run !== renderRun) return;
  $('list').replaceChildren(...(cards.length ? cards : [emptyState()]));
  // The headline shows the total, so this line is only for a search or filter.
  $('count').textContent = found.length && (q || reason) ? `${found.length.toLocaleString()} ${found.length === 1 ? 'match' : 'matches'}` : '';
  $('more').hidden = found.length <= limit;
}

const filterButtons = [...document.querySelectorAll('#filters button')];

async function load() {
  posts = (await DB.all('posts')).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
  $('headline').textContent = posts.length
    ? `You kept ${posts.length.toLocaleString()} ${posts.length === 1 ? 'post' : 'posts'}`
    : 'Nothing kept yet';
  $('subline').textContent = posts.length
    ? 'They live only in this browser, so export a backup now and then.'
    : 'Like, bookmark or open a post on X and a copy will show up here.';
  for (const button of filterButtons) {
    const { reason: r } = button.dataset;
    button.querySelector('span').textContent = posts.filter((p) => !r || p.reasons.includes(r)).length.toLocaleString();
  }
  render();
}

const toDataUrl = (blob) => new Promise((resolve) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.readAsDataURL(blob);
});

// Built in pieces so a large archive does not become one giant string.
$('export').onclick = async () => {
  const parts = ['{"posts":', JSON.stringify(await DB.all('posts')), ',"media":['];
  const media = await DB.all('media');
  for (const [i, m] of media.entries()) {
    parts.push((i ? ',' : '') + JSON.stringify({ url: m.url, data: await toDataUrl(m.blob) }));
  }
  parts.push(']}');
  const link = el('a', {
    href: URL.createObjectURL(new Blob(parts, { type: 'application/json' })),
    download: `postkeep-backup-${new Date().toISOString().slice(0, 10)}.json`
  });
  link.click();
};

$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  try {
    const backup = JSON.parse(await $('file').files[0].text());
    for (const post of backup.posts) await DB.put('posts', post);
    for (const m of backup.media) {
      if (!m.data.startsWith('data:')) continue;
      await DB.put('media', { url: m.url, blob: await (await fetch(m.data)).blob() });
    }
    load();
  } catch (err) {
    alert(`Import failed: ${err.message}`);
  }
};

$('search').oninput = () => { limit = 50; render(); };
for (const button of filterButtons) {
  button.onclick = () => {
    reason = button.dataset.reason;
    for (const b of filterButtons) b.setAttribute('aria-pressed', String(b === button));
    limit = 50;
    render();
  };
}
// "/" jumps to search, unless you are already typing there.
document.addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.altKey || e.target === $('search')) return;
  e.preventDefault();
  $('search').focus();
});
$('more').onclick = () => { limit += 50; render(); };
load();

// Saving stays off until you agree, and can be turned off again at any time.
function showSaving(saving) {
  $('consent').hidden = saving !== undefined;
  $('saving-state').textContent = saving ? 'Saving is on.' : 'Saving is off.';
  $('saving-toggle').textContent = saving ? 'Turn off' : 'Turn on';
  $('saving-toggle').onclick = () => {
    if (saving) chrome.storage.local.set({ saving: false });
    else {
      $('consent').hidden = false; // turning it on always goes through the explanation
      $('consent').scrollIntoView({ block: 'center' });
      $('agree').focus();
    }
  };
}
$('agree').onclick = () => chrome.storage.local.set({ saving: true });
$('decline').onclick = async () => {
  await chrome.storage.local.set({ saving: false });
  $('consent').hidden = true; // no change event fires if it was already off
};
chrome.storage.onChanged.addListener((changes) => {
  if (changes.saving) showSaving(changes.saving.newValue);
});
chrome.storage.local.get('saving').then((stored) => showSaving(stored.saving));
