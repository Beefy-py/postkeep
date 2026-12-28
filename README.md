# PostKeep

A Chrome/Edge/Brave extension that keeps a local copy of X posts you like,
bookmark or open, so you still have them if they are removed.

## Install
1. Open `chrome://extensions` (or `edge://extensions`, `brave://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and pick this folder.
4. Refresh any open X tabs.

Click the PostKeep toolbar icon to open the archive.

## What gets saved
Author, text, date, link, quoted post text, images and videos.

- Saved when a post shows as liked or bookmarked, or is open on its own page.
- Scrolling your Bookmarks or Likes page saves the older ones that still exist.
- Unliking does not delete the saved copy.

## Limits
- Desktop browser only. Likes made in the phone app are saved only when that
  post later shows up in your desktop browser.
- Quoted posts are saved as text only.
- Already removed posts cannot be recovered.
- If X changes its page layout, `content.js` is the file to fix.

## Backups
Data lives only in this browser profile. Removing the extension deletes it, so
use **Export backup** regularly. Do not commit backups to GitHub.
# postkeep
