// Cloudflare Pages Function.
// Deployed automatically when this "functions" folder is included in your
// GitHub repo and the repo is connected to Cloudflare Pages — no extra
// setup needed. Lives at: https://yourdomain.com/api/link-preview?url=...
//
// WHAT IT DOES:
// Browsers can't fetch another site's HTML directly (CORS blocks it), so
// this function does it on the server side instead: it downloads the
// product page, looks for the page's own "og:image" / "og:title" / price
// tags (the same tags WhatsApp/Facebook use to show a preview when you
// paste a link), and returns them as JSON for admin.html to use.
//
// This only reads publicly visible page metadata — it doesn't log in,
// scrape prices at scale, or store anything. Some sites (Amazon
// especially) occasionally block automated requests or change their
// markup, so this won't work 100% of the time. When it fails, just
// fill in the title/image/price manually in admin.html — the affiliate
// link still works fine either way.

const ALLOWED_HOST_FRAGMENTS = [
  'amazon.',       // amazon.in, amazon.com, amzn.to, amzn.in etc.
  'amzn.',
  'meesho.com',
  'flipkart.com',
  'myntra.com',
];

function isAllowedUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
    return ALLOWED_HOST_FRAGMENTS.some(frag => u.hostname.includes(frag));
  } catch {
    return false;
  }
}

function extractMeta(html, property) {
  const patterns = [
    new RegExp(`<meta[^>]+property=["']${property}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+property=["']${property}["']`, 'i'),
    new RegExp(`<meta[^>]+name=["']${property}["'][^>]+content=["']([^"']+)["']`, 'i'),
    new RegExp(`<meta[^>]+content=["']([^"']+)["'][^>]+name=["']${property}["']`, 'i'),
  ];
  for (const re of patterns) {
    const match = html.match(re);
    if (match) return match[1].trim();
  }
  return null;
}

export async function onRequestGet(context) {
  const cors = {
    'Access-Control-Allow-Origin': '*',
    'Content-Type': 'application/json',
  };

  const { searchParams } = new URL(context.request.url);
  const targetUrl = searchParams.get('url');

  if (!targetUrl) {
    return new Response(JSON.stringify({ error: 'Missing "url" parameter.' }), { status: 400, headers: cors });
  }
  if (!isAllowedUrl(targetUrl)) {
    return new Response(JSON.stringify({ error: 'That link\'s domain isn\'t supported yet. Fill in details manually.' }), { status: 400, headers: cors });
  }

  try {
    const res = await fetch(targetUrl, {
      redirect: 'follow',
      headers: {
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
        'Accept-Language': 'en-IN,en;q=0.9',
      },
    });

    if (!res.ok) {
      return new Response(JSON.stringify({ error: `Page returned ${res.status}. Fill in details manually.` }), { status: 200, headers: cors });
    }

    const html = await res.text();

    const title =
      extractMeta(html, 'og:title') ||
      extractMeta(html, 'twitter:title') ||
      (html.match(/<title>([^<]+)<\/title>/i) || [])[1] ||
      null;

    const image =
      extractMeta(html, 'og:image') ||
      extractMeta(html, 'twitter:image') ||
      null;

    const price =
      extractMeta(html, 'product:price:amount') ||
      extractMeta(html, 'og:price:amount') ||
      null;

    return new Response(JSON.stringify({
      title: title ? title.trim() : null,
      image,
      price,
      finalUrl: res.url,
    }), { status: 200, headers: cors });

  } catch (err) {
    return new Response(JSON.stringify({ error: 'Could not reach that link right now. Fill in details manually.' }), { status: 200, headers: cors });
  }
}

export async function onRequestOptions() {
  return new Response(null, {
    headers: {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, OPTIONS',
    },
  });
}
