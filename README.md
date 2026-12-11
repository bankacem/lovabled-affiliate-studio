# Lovabled Affiliate Studio (AIPrintVerse)

Monorepo for the AIPrintVerse affiliate storefront, Markdown-driven blog, and API server.

## Repository Structure

- `artifacts/app` — Main React + Vite web application (static SEO fallbacks + meta tag injection).
- `artifacts/api-server` — Express API server (bundled for Vercel serverless via `vercel-api-handler.mjs`).
- `artifacts/app-mobile` — Expo / React Native mobile app.
- `content/blog` — Markdown blog articles compiled into static JSON at build time by `artifacts/app/scripts/build-content.mjs`.
- `lib/` — Shared workspace packages (`@workspace/db`, `@workspace/api-zod`, `@workspace/api-client-react`, `@workspace/api-spec`).
- `scripts/` — SEO and repository utility scripts.

## Prerequisites

- Node.js 20+
- `pnpm` 9+ (enforced via `preinstall`)

## Local Development

1. Install dependencies:
   ```bash
   pnpm install
   ```
2. Copy `.env.example` to `.env` and fill in the values you need:
   ```bash
   cp .env.example .env
   ```
3. Start the web app:
   ```bash
   pnpm run dev
   ```

## Build & Typecheck

- Typecheck the workspace:
  ```bash
  pnpm run typecheck
  ```
- Production build (compiles API serverless bundle, Markdown blog content, Vite frontend, static fallbacks, and SEO meta tags into `dist/`):
  ```bash
  pnpm run build
  ```

## Publishing Blog Articles

Articles live as Markdown files in `content/blog/`. Running `pnpm run build` (or deploying to Vercel) automatically compiles them via `artifacts/app/scripts/build-content.mjs`, updates the sitemap/routes, and injects SEO meta tags.
