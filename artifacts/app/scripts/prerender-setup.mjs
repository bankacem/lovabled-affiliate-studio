// Fetches all published blog slugs + design IDs from the backend,
// then updates package.json reactSnap.include and writes public/sitemap.xml.
// Runs before react-snap so every article/design page gets pre-rendered
// HTML with its own meta title/description for Google.
// Published markdown articles are included in sitemap and prerender regardless of an internal score.
// Search engines assess page quality; a private heuristic must not silently hide live URLs.

import { readFileSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { calculateQualityScore, cleanHtmlText } from "../../../supabase/functions/_shared/quality-score.mjs";
import { loadPosts } from "./content.mjs";

const __dirname = dirname(fileURLToPath(import.meta.url));
const appRoot = resolve(__dirname, "..");

const BASE_URL = process.env.PUBLIC_BASE_URL || "https://aiprintverse.com";
const CONTENT_API_BASE_URL = (process.env.CONTENT_API_BASE_URL || process.env.API_BASE_URL || "").replace(/\/$/, "");

function readDotEnv(filePath) {
  const vars = {};
  try {
    const content = readFileSync(filePath, "utf8");
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim();
      if (!trimmed || trimmed.startsWith("#")) continue;
      const eq = trimmed.indexOf("=");
      if (eq === -1) continue;
      const key = trimmed.slice(0, eq).trim();
      const val = trimmed.slice(eq + 1).trim().replace(/^["']|["']$/g, "");
      vars[key] = val;
    }
  } catch {}
  return vars;
}

async function fetchAll(table) {
  if (table !== "designs") return [];

  if (CONTENT_API_BASE_URL) {
    try {
      const url = `${CONTENT_API_BASE_URL}/api/designs?limit=500&offset=0`;
      const response = await fetch(url, {
        headers: { Accept: "application/json" },
        signal: AbortSignal.timeout(10000),
      });
      if (response.ok) {
        const payload = await response.json();
        return Array.isArray(payload) ? payload : payload.designs || [];
      }
      console.warn(`[prerender-setup] ${table} API -> ${response.status}`);
    } catch (error) {
      console.warn(`[prerender-setup] ${table} API failed:`, error.message);
    }
  }

  const dotEnv = readDotEnv(resolve(appRoot, ".env"));
  const supabaseUrl = (
    process.env.SUPABASE_URL ||
    process.env.VITE_SUPABASE_URL ||
    dotEnv.VITE_SUPABASE_URL ||
    ""
  ).replace(/\/$/, "");
  const supabaseKey =
    process.env.SUPABASE_ANON_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    dotEnv.VITE_SUPABASE_PUBLISHABLE_KEY ||
    "";

  if (!supabaseUrl || !supabaseKey) {
    console.warn(`[prerender-setup] no API or Supabase credentials; skipping ${table} prerender data`);
    return [];
  }

  try {
    const url = `${supabaseUrl}/rest/v1/designs?select=*&order=created_at.desc&limit=500`;
    const response = await fetch(url, {
      headers: {
        apikey: supabaseKey,
        Authorization: `Bearer ${supabaseKey}`,
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) {
      console.warn(`[prerender-setup] Supabase ${table} -> ${response.status}`);
      return [];
    }
    const payload = await response.json();
    return Array.isArray(payload) ? payload : [];
  } catch (error) {
    console.warn(`[prerender-setup] Supabase ${table} failed:`, error.message);
    return [];
  }
}

const staticRoutes = ["/", "/about", "/blog", "/designs", "/tools/etsy-pod-profit-calculator", "/privacy-policy", "/contact"];

// Blog posts come from the GitHub-committed markdown in /content/blog — never
// from the database — so a backend outage can never empty the sitemap again.
const rawPosts = loadPosts();
const posts = rawPosts.filter((p) =>
  p &&
  typeof p.slug === "string" &&
  p.slug.trim() !== "" &&
  p.slug !== "null" &&
  p.slug !== "undefined"
);

function loadLocalDesigns() {
  try {
    const raw = readFileSync(resolve(appRoot, "src/data/localDesigns.ts"), "utf8");
    const start = raw.indexOf("export const LOCAL_DESIGNS");
    if (start === -1) return [];
    const eqPos = raw.indexOf("=", start);
    if (eqPos === -1) return [];
    const arrStart = raw.indexOf("[", eqPos);
    const arrEnd = raw.lastIndexOf("]");
    if (arrStart === -1 || arrEnd === -1 || arrEnd <= arrStart) return [];
    const arrayLiteral = raw.slice(arrStart, arrEnd + 1);
    const parsed = new Function(`return (${arrayLiteral});`)();
    return Array.isArray(parsed) ? parsed : [];
  } catch (error) {
    console.warn("[prerender-setup] failed to load localDesigns.ts:", error.message);
    return [];
  }
}

const remoteDesigns = await fetchAll("designs");
const localDesigns = loadLocalDesigns();
const seenDesignIds = new Set();
const rawDesigns = [...localDesigns, ...remoteDesigns].filter((d) => {
  if (!d || typeof d.id !== "string" || !d.id.trim() || seenDesignIds.has(d.id)) return false;
  seenDesignIds.add(d.id);
  return true;
});
const localDesignIds = new Set(localDesigns.map((d) => d?.id).filter(Boolean));
// Filter out low quality remote designs; curated Git localDesigns are always included when valid.
const designs = rawDesigns.filter((d) => {
  if (!d || !d.id || !d.name || d.name.trim() === "" || !d.image_url || d.image_url.trim() === "") return false;
  if (localDesignIds.has(d.id)) return true;
  const score = calculateQualityScore(d, "design");
  return score >= 60;
});

const blogRoutes = posts.map((p) => `/blog/${p.slug}`);
const designRoutes = designs.map((d) => `/designs/${d.id}`);

const include = Array.from(
  new Set([...staticRoutes, ...blogRoutes, ...designRoutes])
);

// 1) Update package.json reactSnap.include
const pkgPath = resolve(appRoot, "package.json");
const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
pkg.reactSnap = { ...(pkg.reactSnap || {}), include };
writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + "\n");

// 2) Write static sitemaps from Git content. These files must not depend on
// Supabase or a runtime API: Google fetches them independently of the app.
function escapeXml(value) {
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/\"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function buildUrlset(paths, rowsByPath = new Map()) {
  const urls = paths.map((path) => {
    const row = rowsByPath.get(path);
    const parsedLastmod = row?.updated_at ? new Date(row.updated_at) : null;
    const lastmod = parsedLastmod && !Number.isNaN(parsedLastmod.getTime())
      ? `    <lastmod>${parsedLastmod.toISOString()}</lastmod>\n`
      : "";
    const priority = path === "/" ? "1.0" : path.startsWith("/blog/") || path.startsWith("/designs/") ? "0.7" : "0.8";
    return `  <url>\n    <loc>${escapeXml(`${BASE_URL}${path}`)}</loc>\n${lastmod}    <changefreq>weekly</changefreq>\n    <priority>${priority}</priority>\n  </url>`;
  }).join("\n");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`;
}

function writePublicFile(filename, content) {
  writeFileSync(resolve(appRoot, "public", filename), content);
  try {
    writeFileSync(resolve(appRoot, "dist/public", filename), content);
  } catch {}
}

const postsByPath = new Map(blogRoutes.map((path) => [path, posts.find((p) => `/blog/${p.slug}` === path)]));
const designsByPath = new Map(designRoutes.map((path) => [path, designs.find((d) => `/designs/${d.id}` === path)]));
const pagesSitemap = buildUrlset(staticRoutes);
const postsSitemap = buildUrlset(blogRoutes, postsByPath);
const designsSitemap = buildUrlset(designRoutes, designsByPath);
const sitemapEntries = [
  `  <sitemap><loc>${escapeXml(`${BASE_URL}/sitemap-pages.xml`)}</loc></sitemap>`,
  `  <sitemap><loc>${escapeXml(`${BASE_URL}/sitemap-posts.xml`)}</loc></sitemap>`,
];
if (designRoutes.length > 0) {
  sitemapEntries.push(
    `  <sitemap><loc>${escapeXml(`${BASE_URL}/sitemap-designs.xml`)}</loc></sitemap>`,
  );
}
const sitemapIndex = `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${sitemapEntries.join("\n")}\n</sitemapindex>\n`;
writePublicFile("sitemap.xml", sitemapIndex);
writePublicFile("sitemap-pages.xml", pagesSitemap);
writePublicFile("sitemap-posts.xml", postsSitemap);
writePublicFile("sitemap-designs.xml", designsSitemap);

// 3) Write a lightweight route -> {title, description, image} map for the
// browser-free meta-tag injector that runs after `vite build`. We already
// have this data in memory from the content and design fetch above, so this
// costs nothing extra and needs no headless browser at all.
const BLOG_TITLE_SUFFIX = " | AIPrintVerse Blog";
const DESIGN_TITLE_SUFFIX = " | AIPrintVerse";

// Builds the same Article JSON-LD shape BlogPost.tsx renders client-side via
// react-helmet-async, so crawlers that only read the static HTML (i.e. never
// wait for/execute the client bundle) still see valid structured data.
// Returns null (skip) if a required field for a valid Article is missing,
// rather than emit JSON-LD Google would flag as incomplete.
function buildArticleJsonLd(p, description) {
  const datePublished = p.published_at || p.created_at;
  if (!p.title || !datePublished || !p.author_name) return null;
  const absoluteImage = p.featured_image
    ? (p.featured_image.startsWith("/") ? `${BASE_URL}${p.featured_image}` : p.featured_image)
    : null;
  const article = {
    "@context": "https://schema.org",
    "@type": "Article",
    "headline": p.title,
    ...(absoluteImage ? { "image": absoluteImage } : {}),
    "datePublished": datePublished,
    "dateModified": p.updated_at || datePublished,
    "author": { "@type": "Person", "name": p.author_name },
    "publisher": {
      "@type": "Organization",
      "name": "AIPrintVerse",
      "url": BASE_URL,
    },
    "description": description,
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": `${BASE_URL}/blog/${p.slug}`,
    },
  };
  if (p.slug === "cheap-custom-t-shirts-no-minimum-a-comprehensive-guide") {
    return {
      "@context": "https://schema.org",
      "@graph": [
        article,
        {
          "@type": "FAQPage",
          "mainEntity": [
            {
              "@type": "Question",
              "name": "Can I order just one cheap custom t-shirt?",
              "acceptedAnswer": { "@type": "Answer", "text": "Yes, when the provider marks the selected product, color, and print method as no minimum. Compare the delivered cart total rather than assuming the lowest advertised unit price applies to one shirt." },
            },
            {
              "@type": "Question",
              "name": "What is usually cheapest for one custom shirt?",
              "acceptedAnswer": { "@type": "Answer", "text": "A basic blank with one digital print location is a useful baseline. The final answer depends on the destination, shipping, artwork fees, shirt color, and the provider’s current quote." },
            },
            {
              "@type": "Question",
              "name": "Is screen printing suitable for a small order?",
              "acceptedAnswer": { "@type": "Answer", "text": "It can be, but setup and color costs may make digital printing better for one or a few shirts. Request a quote at the exact quantity instead of relying on a general rule." },
            },
            {
              "@type": "Question",
              "name": "Can personalized t-shirts be returned?",
              "acceptedAnswer": { "@type": "Answer", "text": "Personalized products may be excluded from change-of-mind returns. Read the provider’s policy and confirm the process for defects, wrong artwork, damage, or a printing error before ordering." },
            },
          ],
        },
      ],
    };
  }
  return article;
}

// Formats a date the same way BlogPost.tsx does client-side
// (date-fns `format(date, "MMMM d, yyyy")`), without adding a date-fns
// dependency to this build script.
function formatDisplayDate(iso) {
  if (!iso) return null;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return null;
  return new Intl.DateTimeFormat("en-US", { month: "long", day: "numeric", year: "numeric" }).format(d);
}

// Data needed to bake a real, readable snapshot of the article body into
// <div id="root"> at build time (see inject-meta-tags.mjs -> injectBody),
// instead of shipping an empty div that only fills in after the client JS
// bundle runs. main.tsx already hydrates instead of client-rendering
// whenever #root has content, so no client-side changes are needed for
// this to take effect. Returns null if there's no real content to show
// (mirrors BlogPost.tsx's own "excerpt only, no content" fallback).
function buildArticleBody(p, relatedPosts = []) {
  if (!p.title || (!p.content && !p.excerpt)) return null;
  return {
    title: p.title,
    category: p.category || null,
    authorName: p.author_name || null,
    dateDisplay: formatDisplayDate(p.published_at || p.created_at),
    readTime: p.read_time || null,
    tags: Array.isArray(p.tags) ? p.tags.filter(Boolean) : [],
    featuredImage: p.featured_image || null,
    // Trusted HTML from our own CMS - already rendered the same way
    // client-side today via dangerouslySetInnerHTML in BlogPost.tsx, so
    // baking it into the static HTML introduces no new trust boundary.
    contentHtml: p.content || null,
    excerpt: p.excerpt || null,
    relatedPosts: relatedPosts.map((related) => ({
      href: `/blog/${related.slug}`,
      title: related.title,
    })),
  };
}

// Same purpose as buildArticleBody, for design detail pages. Design pages
// have much shorter body text than articles (a short description + tags,
// no long-form content field) - still worth baking in since the page is
// otherwise just as empty (<div id="root"></div>) as blog posts were.
function buildDesignBody(d) {
  if (!d.name) return null;
  return {
    name: d.name,
    category: d.category || null,
    description: d.description || null,
    tags: Array.isArray(d.tags) ? d.tags.filter(Boolean) : [],
    imageUrl: d.image_url || null,
  };
}

const metaMap = {
  "/": {
    title: "AIPrintVerse | AI-Powered Print-on-Demand Designs",
    description: "Discover practical print-on-demand design ideas, apparel guides, and AI-curated artwork for t-shirts, mugs, stickers, and more.",
    body: {
      kind: "landing",
      title: "AI-powered print-on-demand designs and practical guides",
      intro: "Explore original design inspiration and useful guides for creating, choosing, and selling print-on-demand products.",
      links: posts.slice(0, 8).map((p) => ({ href: `/blog/${p.slug}`, title: p.title, excerpt: p.excerpt })),
    },
  },
  "/blog": {
    title: "Print-on-Demand Design Guides | AIPrintVerse Blog",
    description: "Read practical guides about t-shirt designs, print-on-demand products, custom apparel, gifts, and AI-assisted creative workflows.",
    body: {
      kind: "landing",
      title: "Print-on-demand design guides",
      intro: "Browse practical, focused articles about custom apparel, product design, print methods, gifts, and building a print-on-demand brand.",
      links: posts.slice(0, 12).map((p) => ({ href: `/blog/${p.slug}`, title: p.title, excerpt: p.excerpt })),
    },
  },
  "/about": {
    title: "About AIPrintVerse | Print-on-Demand Design Inspiration",
    description: "Learn how AIPrintVerse helps creators, small businesses, and print-on-demand sellers discover better design ideas and practical product guides.",
    body: {
      kind: "landing",
      title: "About AIPrintVerse",
      intro: "AIPrintVerse helps creators and small businesses turn ideas into better print-on-demand products through practical guides, design inspiration, and useful creative resources.",
      links: posts.slice(0, 6).map((p) => ({ href: `/blog/${p.slug}`, title: p.title, excerpt: p.excerpt })),
    },
  },
  "/designs": {
    title: "Print-on-Demand Design Ideas | AIPrintVerse",
    description: "Explore print-on-demand design inspiration for t-shirts, gifts, stickers, mugs, and custom products created for modern sellers and creators.",
    body: {
      kind: "landing",
      title: "Print-on-demand design ideas",
      intro: "Explore design inspiration for custom apparel, gifts, stickers, mugs, and other products you can create or sell through print-on-demand.",
      links: posts.slice(0, 8).map((p) => ({ href: `/blog/${p.slug}`, title: p.title, excerpt: p.excerpt })),
    },
  },
  "/privacy-policy": {
    title: "Privacy Policy | AIPrintVerse",
    description: "How AIPrintVerse collects, uses, and protects your information — including cookies, advertising, and affiliate links.",
    body: {
      kind: "landing",
      title: "Privacy Policy",
      intro: "Plain-language summary of how AIPrintVerse handles your information, including cookies, advertising, and affiliate links.",
      links: [],
    },
  },
  "/contact": {
    title: "Contact Us | AIPrintVerse",
    description: "Get in touch with the AIPrintVerse team — questions, design requests, and corrections.",
    body: {
      kind: "landing",
      title: "Contact Us",
      intro: "We read every message and usually reply within a couple of days.",
      links: [],
    },
  },
};
for (const p of posts) {
  const description = p.meta_description || cleanHtmlText(p.content).slice(0, 160);
  const relatedPosts = posts
    .filter((candidate) => candidate.slug !== p.slug && candidate.category && candidate.category === p.category)
    .slice(0, 3);
  metaMap[`/blog/${p.slug}`] = {
    title: `${p.title}${BLOG_TITLE_SUFFIX}`,
    description,
    image: p.featured_image || undefined,
    jsonLd: buildArticleJsonLd(p, description),
    body: buildArticleBody(p, relatedPosts),
  };
}
for (const d of designs) {
  metaMap[`/designs/${d.id}`] = {
    title: `${d.name}${DESIGN_TITLE_SUFFIX}`,
    description: cleanHtmlText(d.description).slice(0, 160) || undefined,
    image: d.image_url || undefined,
    designBody: buildDesignBody(d),
  };
}
writeFileSync(resolve(appRoot, "public/prerender-meta.json"), JSON.stringify(metaMap));
try {
  writeFileSync(resolve(appRoot, "dist/public/prerender-meta.json"), JSON.stringify(metaMap));
} catch {}

console.log(
  `[prerender-setup] include=${include.length} (blog=${blogRoutes.length}, designs=${designRoutes.length})`
);
