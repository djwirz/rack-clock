# ADR-0005: Deploy to GitHub Pages from CI

- Status: accepted
- Date: 2026-12-22

## Context
The app is static files and must be free to host, public, and reachable by anyone with the link. Other projects of Dan's already deploy this way (parts-bin ADR 0010) and others use Render's free tier for servers, which sleeps; this app has no server.

## Options considered
1. **GitHub Pages**, deployed by a workflow: free for a public repository; no new account; the deploy uses the workflow's own token, so no stored secret; one site per repository; no per-PR preview URLs. The site is served under the repository name (`https://djwirz.github.io/rack-clock/`), so a rename changes the URL, and Vite's base path must match.
2. **Cloudflare Pages:** per-PR previews and a custom domain; needs an account and an API token stored as a secret.
3. **Netlify or Vercel:** similar to Cloudflare for this purpose.
4. **Render static site:** works, but adds a platform Dan already uses only because a server needed it.

## Decision
GitHub Pages, deployed by a workflow on every push to `main`, after the CI checks pass. The repository setting Pages > Source must be "GitHub Actions"; Dan sets it before the PR that adds the workflow is merged.

## Why
No account, no secret, no cost, and it matches parts-bin. Missing per-PR previews are acceptable: the review surface is the checks and, for look-and-feel, Dan's own phone on the deployed build.

## Consequences
- The URL carries the repo name. If "rack-clock" is renamed, rename before the first deploy, or the URL and Vite base change (open question, spec §10).
- A service worker (slice 4) must be scoped to the base path, and a new deploy must update it without trapping a phone on an old build.
- No server also means no server-side headers to tune; a content-security policy is set with a meta tag.
- Revisit if per-PR previews or a custom domain become worth an account and a token.
