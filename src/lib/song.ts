// Spotify / YouTube link checks. The server checks again (is_valid_song_url).

export type Song = { platform: "spotify" | "youtube"; embedUrl: string };

const SPOTIFY = /^https:\/\/open\.spotify\.com\/(?:intl-[a-z]{2}(?:-[a-z]{2})?\/)?(track|album|playlist|episode|show)\/([A-Za-z0-9]{22})(?:\?\S*)?$/;
const YT_WATCH = /^https:\/\/(?:(?:www|m|music)\.)?youtube\.com\/watch\?(?:\S*&)?v=([A-Za-z0-9_-]{11})(?:[&#]\S*)?$/;
const YT_SHORTS = /^https:\/\/(?:(?:www|m)\.)?youtube\.com\/shorts\/([A-Za-z0-9_-]{11})(?:[?#]\S*)?$/;
const YT_SHORT = /^https:\/\/youtu\.be\/([A-Za-z0-9_-]{11})(?:[?#]\S*)?$/;

export function parseSong(raw: string): Song | null {
  const url = raw.trim();
  if (url.length > 300) return null;
  const s = url.match(SPOTIFY);
  if (s) return { platform: "spotify", embedUrl: `https://open.spotify.com/embed/${s[1]}/${s[2]}` };
  const y = url.match(YT_WATCH) ?? url.match(YT_SHORTS) ?? url.match(YT_SHORT);
  if (y) return { platform: "youtube", embedUrl: `https://www.youtube-nocookie.com/embed/${y[1]}` };
  return null;
}

/** Short hint for links we can't use. */
export function songHint(raw: string): string {
  const url = raw.trim();
  if (!url) return "";
  if (/spotify\.link|spotify\.app\.link/.test(url))
    return "Open the song in Spotify, tap Share → Copy link, then paste it here.";
  return "Paste a Spotify or YouTube link to a song.";
}
