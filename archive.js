const $ = (id) => document.getElementById(id);
let posts = [];
let limit = 50;

// textContent only: saved posts are untrusted and must never be run as HTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}

async function mediaElement(url, tag) {
  const saved = await DB.get('media', url);
  if (!saved) return el('p', { className: 'meta', textContent: 'Media not downloaded (yet)' });
  return el(tag, { src: URL.createObjectURL(saved.blob), controls: tag === 'video' });
}

async function card(post) {
  const node = el('article', {},
    el('strong', { textContent: post.name }),
    el('span', { className: 'meta', textContent: ` @${post.handle} · ${new Date(post.postedAt).toLocaleString()}` }),
    el('div', { className: 'text', textContent: post.text }));
  if (post.quoted) node.append(el('blockquote', { textContent: post.quoted }));
  for (const url of post.images) node.append(await mediaElement(url, 'img'));
  for (const url of post.videos) node.append(await mediaElement(url, 'video'));

  const remove = el('button', { textContent: 'Delete' });
  remove.onclick = async () => {
    if (!confirm('Delete this saved copy? This cannot be undone.')) return;
    await DB.remove('posts', post.id);
    for (const url of [...post.images, ...post.videos]) await DB.remove('media', url);
    load();
  };
  node.append(el('div', { className: 'meta' },
    `${post.reasons.join(', ')} · saved ${new Date(post.savedAt).toLocaleDateString()} · `,
    el('a', { href: post.url, target: '_blank', textContent: 'original' }), ' ', remove));
  return node;
}

let renderRun = 0;
async function render() {
  const run = ++renderRun;
  const q = $('search').value.toLowerCase();
  const reason = $('filter').value;
  const found = posts.filter((p) =>
    (!reason || p.reasons.includes(reason)) &&
    `${p.name} ${p.handle} ${p.text} ${p.quoted}`.toLowerCase().includes(q));
  const cards = await Promise.all(found.slice(0, limit).map(card));
  if (run !== renderRun) return;
  $('list').replaceChildren(...cards);
  $('count').textContent = `${found.length} saved post(s)`;
  $('more').hidden = found.length <= limit;
}

async function load() {
  posts = (await DB.all('posts')).sort((a, b) => b.savedAt.localeCompare(a.savedAt));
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

$('search').oninput = $('filter').onchange = () => { limit = 50; render(); };
$('more').onclick = () => { limit += 50; render(); };
load();
