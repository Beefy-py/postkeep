importScripts('db.js');

let queue = Promise.resolve(); // one write at a time, so saves never overwrite each other

async function savePost(post) {
  const old = await DB.get('posts', post.id);
  const union = (a = [], b = []) => [...new Set([...a, ...b])];
  await DB.put('posts', {
    ...old,
    ...post,
    text: post.text || old?.text || '',
    quoted: post.quoted || old?.quoted || '',
    reasons: union(old?.reasons, post.reasons),
    images: union(old?.images, post.images),
    videos: post.videos.length ? post.videos : old?.videos || [],
    savedAt: old?.savedAt || new Date().toISOString()
  });
}

const downloading = new Set();

// Keeps the actual files, because the links die when a post is removed.
async function saveMedia(url) {
  if (downloading.has(url)) return;
  downloading.add(url);
  try {
    if (await DB.get('media', url)) return;
    const target = new URL(url);
    if (!['pbs.twimg.com', 'video.twimg.com'].includes(target.hostname)) return;
    if (target.hostname === 'pbs.twimg.com') target.searchParams.set('name', 'orig');
    const response = await fetch(target);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await DB.put('media', { url, blob: await response.blob() });
  } catch (err) {
    console.warn('PostKeep media download failed', url, err);
  } finally {
    downloading.delete(url);
  }
}

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  if (message.type !== 'save') return;
  const write = queue.then(async () => {
    const { saving } = await chrome.storage.local.get('saving');
    if (!saving) throw new Error('Saving is turned off');
    await savePost(message.post);
  });
  queue = write.catch(() => {});
  write
    .then(async () => {
      reply({ ok: true });
      for (const url of [...message.post.images, ...message.post.videos]) await saveMedia(url);
    })
    .catch((err) => reply({ ok: false, error: String(err) }));
  return true;
});

// Nothing is saved until you agree on the archive page, so show it straight away.
chrome.runtime.onInstalled.addListener(async () => {
  const { saving } = await chrome.storage.local.get('saving');
  if (saving === undefined) chrome.tabs.create({ url: 'archive.html' });
});

chrome.action.onClicked.addListener(() => chrome.tabs.create({ url: 'archive.html' }));
