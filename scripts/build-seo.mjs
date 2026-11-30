// Regenerates everything search engines and link previews read, from the real game list:
//   - the <head> block in index.html (title, description, canonical, Open Graph, Twitter, JSON-LD)
//   - the "About Yellfie" section in index.html (visible text: every game, how to play, questions)
//   - sitemap.xml and robots.txt
// Run it after adding or renaming a game, or after moving to a new address:  npm run seo
import { readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

// ---- settings: change SITE if you move to a custom domain ----
const SITE = "https://yellfie.vercel.app/";
const REPO = "https://github.com/khjabir/yellfie";
const AUTHOR = { name: "khjabir", url: "https://github.com/khjabir" };
// Google Search Console → Add property → "HTML tag" gives a code like "abc123…". Paste it here, run `npm run seo`, deploy, then press Verify.
const GOOGLE_VERIFY =
  '<meta name="google-site-verification" content="HPJ7itXcg2Kw-vqUs13Nj3Keu3S2X9qC56kFzonbB_0" />';
const TITLE = "Yellfie – Free Voice & Camera Party Games to Play Online";
const TAGLINE =
  "Party games you play with your voice, your face and your whole body.";
const describe = (n) =>
  `Play ${n} free party games in your browser using your voice, face and body. Shout to fly, pull faces, strike poses, jog and jump. No download, no sign-up.`;

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
// the game modules expect a browser; give them just enough to load
Object.assign(globalThis, {
  window: globalThis,
  document: {
    addEventListener() {},
    createElement: () => ({ getContext: () => ({}) }),
  },
  localStorage: { getItem: () => null, setItem() {} },
  addEventListener() {},
  matchMedia: () => ({ matches: false }),
});
if (!("navigator" in globalThis)) globalThis.navigator = {};
const { GAMES } = await import("../js/games/index.js");

const esc = (s) =>
  String(s).replace(
    /[&<>"]/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
  );
const n = GAMES.length,
  voice = GAMES.filter((g) => g.kind === "voice"),
  camera = GAMES.filter((g) => g.kind === "camera");
const DESC = describe(n),
  IMG = `${SITE}assets/og-image.png`,
  today = new Date().toISOString().slice(0, 10);

const FAQ = [
  [
    "Is Yellfie free?",
    "Yes. Yellfie is free to play and open source. There is nothing to download and no account to create: open the page, add the players and start.",
  ],
  [
    "What do I need to play?",
    "A laptop, tablet or phone with a camera and a microphone, and a recent browser. Chrome and Edge work best. A bigger screen, or a laptop connected to a TV, is best for a group.",
  ],
  [
    "How many people can play?",
    "From 1 to 12 players. Everyone shares one screen and takes turns, so it works for birthday parties, family game nights, sleepovers, classrooms and team icebreakers.",
  ],
  [
    "How are the games controlled?",
    `With you. ${voice.length} games listen to your voice: you shout, hum, sing, whisper or clap. ${camera.length} games watch you through the webcam: you pull faces, strike poses, pinch and point with your hands, or jog and jump on the spot.`,
  ],
  [
    "Is my camera or microphone recorded?",
    "No. Video and sound are analysed on your own device and are never uploaded. The two speech games (Tongue Twister Turbo and Blurt It!) use your browser's built-in speech recognition, which in Chrome sends audio to Google to be transcribed.",
  ],
  [
    "Does it work offline or as an app?",
    "Yes. Yellfie can be installed to your home screen or desktop like an app, and it keeps working without an internet connection after the first visit.",
  ],
];

const ld = [
  {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Yellfie",
    alternateName: ["Yellfie party games", "Yellfie games"],
    url: SITE,
    description: DESC,
    inLanguage: "en",
  },
  {
    "@context": "https://schema.org",
    "@type": ["VideoGame", "WebApplication"],
    name: "Yellfie",
    url: SITE,
    description: DESC,
    image: IMG,
    screenshot: ["lobby", "quest", "facejumble", "jigsaw", "flappy"].map(
      (s) => `${SITE}docs/screenshots/${s}.jpg`,
    ),
    applicationCategory: "GameApplication",
    applicationSubCategory: "Party game",
    genre: [
      "Party game",
      "Motion game",
      "Voice-controlled game",
      "Webcam game",
    ],
    gamePlatform: ["Web browser", "Progressive web app"],
    operatingSystem: "Any",
    browserRequirements:
      "Requires JavaScript, a camera and a microphone. Chrome or Edge recommended.",
    playMode: ["SinglePlayer", "MultiPlayer"],
    numberOfPlayers: {
      "@type": "QuantitativeValue",
      minValue: 1,
      maxValue: 12,
    },
    isAccessibleForFree: true,
    offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
    inLanguage: "en",
    author: { "@type": "Person", ...AUTHOR },
    license: "https://opensource.org/licenses/MIT",
    sameAs: [REPO],
  },
  {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Yellfie party games",
    numberOfItems: n,
    itemListElement: GAMES.map((g, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: g.name,
      description: g.tagline,
    })),
  },
  {
    "@context": "https://schema.org",
    "@type": "FAQPage",
    mainEntity: FAQ.map(([q, a]) => ({
      "@type": "Question",
      name: q,
      acceptedAnswer: { "@type": "Answer", text: a },
    })),
  },
];

const head = `
  <title>${esc(TITLE)}</title>
  <meta name="description" content="${esc(DESC)}">
  <meta name="keywords" content="yellfie, party games, online party games, voice controlled games, camera games, webcam games, motion games, games to play with friends, family game night, browser games, free party game">
  <meta name="author" content="${esc(AUTHOR.name)}">
  <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1">
  <link rel="canonical" href="${SITE}">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Yellfie">
  <meta property="og:title" content="${esc(TITLE)}">
  <meta property="og:description" content="${esc(DESC)}">
  <meta property="og:url" content="${SITE}">
  <meta property="og:image" content="${IMG}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Yellfie: party games you play with your voice, your face and your whole body">
  <meta property="og:locale" content="en_US">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${esc(TITLE)}">
  <meta name="twitter:description" content="${esc(DESC)}">
  <meta name="twitter:image" content="${IMG}">
${GOOGLE_VERIFY ? `  <meta name="google-site-verification" content="${esc(GOOGLE_VERIFY)}">\n` : ""}${ld.map((o) => `  <script type="application/ld+json">${JSON.stringify(o).replace(/</g, "\\u003c")}</script>`).join("\n")}
  `;

const list = (games) =>
  `<ul class="about-games">\n${games.map((g) => `          <li><span class="emoji" aria-hidden="true">${g.emoji}</span><span><b>${esc(g.name)}</b> ${esc(g.tagline)}</span></li>`).join("\n")}\n        </ul>`;
const about = `
      <section class="about" aria-labelledby="aboutTitle">
        <h2 id="aboutTitle">${n} party games, and you are the controller</h2>
        <p>Yellfie is a free online party game for friends and family. There is nothing to install and no controller to pass around: your voice, your face, your hands and your whole body run the games through the microphone and webcam. Add everyone's names, take turns in front of the screen, and fight for the top of the leaderboard.</p>
        <h3>${voice.length} voice games: shout, hum, sing, whisper, clap</h3>
        ${list(voice)}
        <h3>${camera.length} camera games: faces, poses, hands, jumping</h3>
        ${list(camera)}
        <h3>How to play</h3>
        <ol class="about-steps">
          <li>Type each player's name above and press <b>Start the party</b>.</li>
          <li>Allow the camera and microphone when your browser asks.</li>
          <li>Pick a game, or let <b>Party mode</b> choose five in a row.</li>
          <li>Take turns. The podium and the party leaderboard keep score.</li>
        </ol>
        <h3>Questions</h3>
${FAQ.map(([q, a]) => `        <details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join("\n")}
        <p class="about-foot">Yellfie is open source. <a href="${REPO}" rel="noopener">See the code on GitHub</a>.</p>
      </section>
      `;

function between(html, tag, body) {
  const a = html.indexOf(`<!-- ${tag}:start`),
    b = html.indexOf(`<!-- ${tag}:end -->`);
  if (a < 0 || b < 0)
    throw new Error(`index.html is missing the ${tag} markers`);
  return html.slice(0, html.indexOf("-->", a) + 3) + body + html.slice(b);
}
const file = join(root, "index.html");
let html = await readFile(file, "utf8");
html = between(between(html, "seo", head), "about", about).replace(
  /<p class="tagline">[^<]*<\/p>/,
  `<p class="tagline">${esc(TAGLINE)}</p>`,
);
await writeFile(file, html);
await writeFile(
  join(root, "sitemap.xml"),
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1">\n  <url>\n    <loc>${SITE}</loc>\n    <lastmod>${today}</lastmod>\n    <changefreq>weekly</changefreq>\n    <priority>1.0</priority>\n    <image:image><image:loc>${IMG}</image:loc></image:image>\n  </url>\n</urlset>\n`,
);
await writeFile(
  join(root, "robots.txt"),
  `User-agent: *\nAllow: /\n\nSitemap: ${SITE}sitemap.xml\n`,
);
console.log(
  `SEO files updated for ${n} games (${voice.length} voice, ${camera.length} camera) at ${SITE}`,
);
process.exit(0);
