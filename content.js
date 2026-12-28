// Watches the page. A post is saved when its like/bookmark button is "on",
// however you turned it on (mouse, keyboard shortcut, photo viewer), or when
// you open the post on its own page.
const apiData = new Map();   // post id -> { text, videos }
const sent = new Map();      // post id -> signature of what was last saved

window.addEventListener('message', (e) => {
  if (e.source !== window || e.data?.source !== 'postkeep') return;
  for (const [id, data] of Object.entries(e.data.tweets)) apiData.set(id, data);
  schedule();
});

// Elements that belong to the post itself, not to a post quoted inside it.
function own(article, selector) {
  return [...article.querySelectorAll(selector)]
    .filter((el) => !el.parentElement.closest('div[role="link"]'));
}

function extract(article) {
  const time = own(article, 'a[href*="/status/"] time')[0];
  const link = time?.closest('a');
  const match = link?.getAttribute('href').match(/^\/([^/]+)\/status\/(\d+)/);
  if (!match) return null; // ads have no timestamp link

  const [, handle, id] = match;
  const api = apiData.get(id);
  const quote = [...article.querySelectorAll('div[role="link"]')]
    .find((el) => el.querySelector('[data-testid="User-Name"]'));

  return {
    id,
    handle,
    url: `https://x.com/${handle}/status/${id}`,
    name: own(article, '[data-testid="User-Name"] span')[0]?.textContent || handle,
    postedAt: time.getAttribute('datetime'),
    text: api?.text || own(article, '[data-testid="tweetText"]')[0]?.innerText || '',
    quoted: quote?.innerText || '',
    images: [...article.querySelectorAll('[data-testid="tweetPhoto"] img')]
      .map((img) => img.src)
      .filter((src) => src.startsWith('https://pbs.twimg.com/media/')),
    videos: api?.videos || []
  };
}

function reasonsFor(article, id) {
  const reasons = [];
  if (article.querySelector('[data-testid="unlike"]')) reasons.push('liked');
  if (article.querySelector('[data-testid="removeBookmark"]')) reasons.push('bookmarked');
  if (location.pathname.match(/\/status\/(\d+)/)?.[1] === id) reasons.push('opened');
  return reasons;
}

function scan() {
  for (const article of document.querySelectorAll('article[data-testid="tweet"]')) {
    const post = extract(article);
    if (!post) continue;
    const reasons = reasonsFor(article, post.id);
    if (!reasons.length) continue;

    // Save again if something new appeared (another reason, late image, video link).
    const signature = JSON.stringify([reasons, post.images, post.videos, post.text]);
    if (sent.get(post.id) === signature) continue;
    sent.set(post.id, signature);

    chrome.runtime.sendMessage({ type: 'save', post: { ...post, reasons } })
      .then((reply) => {
        if (!reply?.ok) throw new Error(reply?.error);
        toast('Saved to PostKeep');
      })
      .catch((err) => {
        sent.delete(post.id);
        console.warn('PostKeep could not save', post.url, err);
        toast('PostKeep could not save this. Refresh the page.');
      });
  }
}

let timer;
function schedule() {
  if (!timer) timer = setTimeout(() => { timer = null; scan(); }, 250);
}

function toast(message) {
  document.getElementById('postkeep-toast')?.remove();
  const el = document.createElement('div');
  el.id = 'postkeep-toast';
  el.textContent = message;
  el.style.cssText = 'position:fixed;left:16px;bottom:16px;z-index:2147483647;padding:8px 14px;border-radius:8px;background:#111;color:#fff;font:14px sans-serif';
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2000);
}

new MutationObserver(schedule).observe(document, {
  subtree: true, childList: true, attributes: true, attributeFilter: ['data-testid', 'src']
});
