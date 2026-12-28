// Runs inside the X page. Reads the data X already downloads, to get video
// links and the full text of long posts (the page itself only shows blob: URLs).
(() => {
  const isApi = (url) => String(url).includes('/graphql/');

  function collect(node, out) {
    if (!node || typeof node !== 'object') return;
    const legacy = node.legacy;
    if (node.rest_id && legacy && typeof legacy.full_text === 'string') {
      const media = legacy.extended_entities?.media || [];
      const videos = media.map((m) => {
        const best = (m.video_info?.variants || [])
          .filter((v) => v.content_type === 'video/mp4')
          .sort((a, b) => (b.bitrate || 0) - (a.bitrate || 0))[0];
        return best?.url;
      }).filter(Boolean);
      out[node.rest_id] = {
        text: node.note_tweet?.note_tweet_results?.result?.text || legacy.full_text,
        videos
      };
    }
    for (const value of Object.values(node)) collect(value, out);
  }

  function handle(body) {
    try {
      const tweets = {};
      collect(typeof body === 'string' ? JSON.parse(body) : body, tweets);
      if (Object.keys(tweets).length) {
        window.postMessage({ source: 'postkeep', tweets }, location.origin);
      }
    } catch { /* not JSON we understand: ignore */ }
  }

  const open = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function (method, url, ...rest) {
    if (isApi(url)) {
      this.addEventListener('load', () => {
        if (this.responseType === '' || this.responseType === 'text') handle(this.responseText);
        else if (this.responseType === 'json') handle(this.response);
      });
    }
    return open.call(this, method, url, ...rest);
  };

  const originalFetch = window.fetch;
  window.fetch = async function (input, init) {
    const response = await originalFetch.call(this, input, init);
    if (isApi(input?.url || input)) response.clone().text().then(handle).catch(() => {});
    return response;
  };
})();
