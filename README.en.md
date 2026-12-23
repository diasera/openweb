<div align="center">

<h1>
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./docs/brand/header-dark.svg">
    <img src="./docs/brand/header-light.svg" alt="Ruang Bersama" width="700">
  </picture>
</h1>

**A community website you own.**<br>
Gallery, blog, events, and member profiles in one place, run from an admin panel without writing code.

[![CI](https://github.com/diasera/openweb/actions/workflows/ci.yml/badge.svg)](https://github.com/diasera/openweb/actions/workflows/ci.yml)
[![Version](https://img.shields.io/github/package-json/v/diasera/openweb?label=version&color=d9362a)](./CHANGELOG.md)
[![MIT license](https://img.shields.io/github/license/diasera/openweb?label=license&color=1f5c6b)](./LICENSE)

[**See the demo**](https://mbsc.my.id) ·
[**Try it locally**](#try-it-locally) ·
[**Put it online**](#put-it-online) ·
[**Contribute**](#contribute) ·
[Bahasa Indonesia](./README.md)

<br>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/screenshots/overview-dark.webp">
  <img src="./docs/screenshots/overview-light.webp" alt="The Ruang Bersama home page on a laptop, and a Pin page on a phone" width="100%">
</picture>

</div>

## Who it is for

Event photos end up scattered across group chats and disappear with an old phone. Ruang Bersama ("shared space" in Indonesian) gives classes, schools, student unions, and hobby groups a place that stays: their own address, their own data, and a look they can change.

A real community already runs on it: [mbsc.my.id](https://mbsc.my.id), the site of a university class.

> The interface and most of the documentation are in Indonesian for now. Issues and pull requests in English are welcome.

## What is inside

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/gallery.webp" alt="The gallery with nine Pins, filtered by category and shape">
      <p><strong>Gallery</strong><br>Up to 10 photos and videos per Pin, with music and member tags. Visitor uploads appear only after approval.</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/pin.webp" alt="A Pin page in the dark theme, lit by the colours of its picture">
      <p><strong>Pin page</strong><br>The background takes its light from the open picture. Swipe to move to the next Pin.</p>
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/settings.webp" alt="The settings panel with theme and colour choices">
      <p><strong>Admin panel</strong><br>Name, logo, colours, menu, and all content are managed here. Five ready-made looks are included.</p>
    </td>
    <td width="50%" valign="top">
      <img src="./docs/screenshots/phones.webp" alt="The home page, gallery, and anonymous messages on phones">
      <p><strong>On phones</strong><br>Installs to the home screen, accepts photos from the Share menu, and sends notifications.</p>
    </td>
  </tr>
</table>

<details>
<summary><strong>The full list</strong></summary>

**For visitors**

- Quick search across photos, articles, events, and members with `Ctrl K` or `/`.
- A blog with automatic contents, callouts, reactions, and member mentions.
- Events with a countdown, a map link, and calendar export.
- Member profiles, 3D member cards with a QR code, and a yearbook view.
- Anonymous messages, a 3D gallery, a music player, and a yearly recap.
- 9:16 story cards for sharing Pins, articles, events, and messages.

**For the people who run it**

- Moderation for photos, comments, and messages, with sender blocking.
- An in-browser photo editor: crop, rotate, colour correction, and automatic HEIC conversion.
- Several admins with different permissions.
- Announcements to visitor devices, visit logs, and SEO settings.
- Database backup and restore, photos included.

**For developers**

- One line of settings prepares the database, its permissions, and its secrets.
- Public pages use a database account that can only read published content.
- Tests run on PostgreSQL 17 and 19, plus a WCAG 2.2 AA audit in both themes.

</details>

## Try it locally

You only need [Node.js](https://nodejs.org) 24 LTS (22.18 or newer works). No accounts required.

```bash
git clone https://github.com/diasera/openweb.git
cd openweb
npm install
npm run dev
```

Open <http://localhost:3000>. The site starts with sample content, so every public page can be explored right away.

### Use your own database

It takes one line.

1. Create a free [Supabase](https://supabase.com/dashboard) project and keep its database password.
2. Copy `.env.example` to `.env`. Set `DATABASE_URL` to the pooler address from the **Connect** button in the dashboard, then replace `[YOUR-DATABASE-PASSWORD]`, brackets included, with that password.

   ```dotenv
   DATABASE_URL=postgresql://postgres.abcdefgh:your-password@aws-0-ap-southeast-1.pooler.supabase.com:5432/postgres
   ```

3. Run `npm run dev`. An empty database is prepared on the spot: tables, permissions, file storage, and secrets.
4. Open **Profil** and create the **Owner** account. The dashboard walks you through the rest, including turning on photo uploads.

Everything else is optional and described in [`docs/CONFIGURATION.md`](./docs/CONFIGURATION.md).

## Put it online

[![Deploy with Vercel](https://vercel.com/button)](https://vercel.com/new/clone?repository-url=https%3A%2F%2Fgithub.com%2Fdiasera%2Fopenweb&project-name=ruang-bersama&repository-name=ruang-bersama&stores=%5B%7B%22type%22%3A%22integration%22%2C%22integrationSlug%22%3A%22supabase%22%2C%22productSlug%22%3A%22supabase%22%2C%22protocol%22%3A%22storage%22%7D%5D)

This button copies the repository to your account, creates a Supabase database, and connects the two.

Already have a database, or want to follow updates from this repository?

1. **Fork** this repository, then import it at [vercel.com/new](https://vercel.com/new).
2. Set one **Environment Variable**: `DATABASE_URL`, with the same value as on [your computer](#use-your-own-database).
3. Click **Deploy**. The build also prepares the database if it is still empty.

Once the site is live:

1. Open the **Profil** tab and create the Owner account. Do this right away: the first person to sign up owns the site.
2. Set the site address under **Pengaturan → SEO**, so the sitemap, feeds, and link previews use your domain.
3. Tick **Enable access to System Environment Variables** on the **Environment Variables** page, so future updates apply their own database changes.
4. Move the server next to the database: under **Settings → Functions → Function Regions**, pick the region of your Supabase project, then redeploy. The default is Washington, D.C.

**Your own server:** set `DATABASE_URL`, then run `npm run build && npm run start`. Behind a reverse proxy, read about [`TRUSTED_PROXY`](./docs/CONFIGURATION.md#nilai-opsional) first.

Updating, backing up, and moving from an older version are covered in [`docs/MAINTENANCE.md`](./docs/MAINTENANCE.md).

## How it works

```mermaid
flowchart LR
  V([Visitor]) --> N[Next.js]
  A([Admin]) --> N
  N -- "published content only" --> D[(PostgreSQL)]
  N -- "permit for one file" --> V
  V -- "photos and videos" --> S[(Storage)]
```

The browser never holds a database or storage key. Each upload gets a permit for a single file, then waits in a private inbox until it is approved.

| Part | Built with |
| :--- | :--- |
| Framework | Next.js 16, React 19, TypeScript 6 |
| Interface | Tailwind CSS 4, Motion, Three.js |
| Data | PostgreSQL through Kysely, files in Supabase Storage |
| Articles | TipTap 3 |
| Tests | Vitest, Playwright, axe-core, PGlite |

The module map, upload flow, and design decisions are in [`docs/ARCHITECTURE.md`](./docs/ARCHITECTURE.md).

## Contribute

A first contribution does not have to be code. What helps most right now:

- **Testing on your devices.** Automated tests only run in Chrome. Reports from Safari, Firefox, and older phones are very useful.
- **Guides for hosting outside Vercel.** The site also runs on a plain Node.js server, but the steps are not written per provider yet.
- **English documentation.** Only this page has been translated.
- **A multilingual interface.** All text is still Indonesian. Please open an issue first, since it touches many files.

Demo mode is enough to work on almost any screen. Start with the [contributing guide](./.github/CONTRIBUTING.md), or [open an issue](https://github.com/diasera/openweb/issues/new/choose) to ask.

## Support the project

Ruang Bersama is free and MIT licensed. You can help by:

- starring this repository, so other communities can find it;
- [telling us about your site](https://github.com/diasera/openweb/issues/new?template=showcase.yml) built with Ruang Bersama;
- [becoming a sponsor or partner](https://github.com/diasera/openweb/issues/new?template=partnership.yml), as a person or an organisation.

## License

[MIT](./LICENSE). The sample illustrations and the logo were drawn for this project. Third-party libraries, fonts, and assets are credited with their licenses in [`THIRD_PARTY_NOTICES.md`](./.github/THIRD_PARTY_NOTICES.md).

Service names mentioned here belong to their respective owners. This project is independent and not affiliated with any of them.
