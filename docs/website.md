# Download website

The static site uses the same page structure as the other PCBStudios Mac utilities: an app preview, a versioned download, installation steps, and compatibility information.

Build and preview it from the repository root:

```sh
bun install --frozen-lockfile
bun run site:build
bun run site:serve
```

The preview is available at `http://127.0.0.1:4320/profile-switcher/` and the root path. Unknown paths return a real 404 response. The static output is written to `site/dist/`; it contains no client-side JavaScript or personal application data.

## Release metadata

`site/release.json` records the installer version, filename, size, SHA-256 digest, and repository visibility. The download URL is generated from that version and filename. Keep the metadata aligned with GitHub Releases.

The repository and its releases are currently private. The page states that downloads require GitHub repository access. A public website does not make a private GitHub installer public. Do not put an access token in the page or its links.

## Hosting

The intended URL is `https://software.pcb-studios.com/profile-switcher/`. Set `PROFILE_SWITCHER_SITE_URL` to build for a different HTTPS origin or path. Assets are relative so the same output can run at the origin root or behind a prefix-stripping gateway.

Serve `/profile-switcher` as a redirect to `/profile-switcher/`, preserve the 404 status for missing paths, and apply the generated `_headers` on hosts that support them. Publish the complete `site/dist/` directory. Adding this page must preserve existing software routes and redirects.

The published site is [Profile Switcher](https://software.pcb-studios.com/profile-switcher/). Its static files are served through the software gateway, which preserves this route prefix. The [original Worker URL](https://pcbstudios-profile-switcher.carsondaniel16.workers.dev/profile-switcher/) remains available. The canonical URL is the software-domain route. The gateway does not forward credentials or cookies; the private GitHub release still requires repository access.

The Vite configuration prepares the static files automatically before deployment. Cloudflare configuration contains no credentials. Use the authorized deployment tooling for the hosting account.
