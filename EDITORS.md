# Editing places on the website

Sales, Gordon, and Candice change the finder here. Nobody edits the Google Sheet for this, and nobody has to redeploy the website after the one-time setup below.

The Google Sheet stays where it is. Do not delete it. The live map keeps using the copy already on the site until Candice turns the new list on.

## Why this, and not a GitHub login

A Git-based editor (Decap, Pages CMS, editing the file in GitHub) would give every salesperson a GitHub account. That means invites, two-factor setup, and a code website they do not need. It would also put clinics that are not approved yet, including notes and contact addresses, into the public code repository.

This editor is a normal web form. Each person signs in with their own email and a one-time code. Unpublished places stay in the private database. The public map only receives places that pass the same rules as today: qualified, public facing, demo consent, walk-in or by appointment, and real coordinates.

## How someone signs in

1. Open the editor address Candice sends (it looks like `https://shiftwave-locations.<account>.workers.dev`).
2. Enter your email.
3. Open the code Cloudflare emails you and paste it in.
4. You land on the place list. The page says "Signed in as" your email.

There is no shared password. If your email is not on the People list, you get a short refusal and you do not see the clinics.

## How to add or remove an editor

Gordon or Candice, while signed in:

1. Open **People**.
2. Type the person's email and choose **Add this person**.
3. Send them the editor address. They use the steps above.

To remove someone, choose **Remove** next to their email. They can no longer open the list. Keep at least one editor.

## How to add, edit, hide, or approve a place

1. **Add a place** or **Edit** on a row.
2. Fill the name, address, phone, hours, and how people visit.
3. If latitude and longitude are empty, choose **Look up coordinates**. Check the result, then **Save**. If the lookup fails, paste coordinates. The form will not invent them.
4. **Approve for the map** turns on qualified, public facing, and demo consent. It refuses if the visit type or coordinates are still missing.
5. **Hide from the map** takes a place off the public map without deleting it.

Internal notes stay in the editor. They are not copied to the public map.

## How an edit reaches the live site, and how fast

The map and Candice's embed both load one public list. After the switch below, that list is read from this editor every time someone opens the page. A save shows up on the next load. That is usually a few seconds. Nobody rebuilds the website, and nobody touches Shopify.

Until Candice pastes the editor address into `public/feed-source.json` and that file is on `main`, the live map keeps the current snapshot from the sheet. If the editor is unreachable after the switch, the map shows an empty notice instead of bringing back an old snapshot. That is on purpose, so a removed place cannot reappear from the old file.

## Cost

Cloudflare's free plan covers this. A small team signing in (the free Access plan is sized for about 50 people), the database, and the page requests are inside the free limits. There is no monthly bill unless the Cloudflare account is later moved to a paid plan. The finder on GitHub Pages stays as it is.

## One-time setup for Candice

Gordon does not do these steps. Candice does them once.

1. Create a free Cloudflare account if the team does not have one, and install Node.js 22.
2. In this repo, run `npm ci`.
3. Create the database and paste the id Wrangler prints into `editor/wrangler.jsonc` as `database_id` on the D1 binding:

   ```bash
   npx wrangler login
   npx wrangler d1 create shiftwave-locations --config editor/wrangler.jsonc
   ```

4. Apply the tables to the live database:

   ```bash
   npx wrangler d1 migrations apply shiftwave-locations --remote --config editor/wrangler.jsonc --force
   ```

5. Export two tabs from the Google Sheet `Shiftwave Clinic & Commercial List` as CSV, without editing the sheet: **Clinics - USA** and **Clinics - Intl.** Save them outside the repo (they contain contact addresses). Then import them once. This also keeps coordinates for places already on the map, and keeps any published place that is not on those tabs. Add Gordon's email so he can sign in and add everyone else:

   ```bash
   node scripts/import-sheet-locations.mjs \
     --usa /path/clinics-usa.csv \
     --intl /path/clinics-intl.csv \
     --editor gordon@shiftwave.co \
     --out editor/.seed.sql
   npx wrangler d1 execute shiftwave-locations --remote --config editor/wrangler.jsonc --file editor/.seed.sql
   ```

   Do not commit the CSV or `editor/.seed.sql`.

6. Deploy the editor:

   ```bash
   npx wrangler deploy --config editor/wrangler.jsonc
   ```

7. Turn on sign-in for the editor only. In the Cloudflare dashboard, open **Workers & Pages**, select **shiftwave-locations**, then **Access**. Protect the hostname paths `/` and `/api`, not `/locations.json`. Use the one-time PIN login. Leave `/locations.json` public so the map can read it with no login. The People list is who may edit. Someone who is not on that list gets a code if Access lets them ask, then a refusal, and they never see clinic records.

8. Turn the live map onto the editor. Set `url` in `public/feed-source.json` to `https://<the-worker-host>/locations.json`, commit, and merge to `main`. GitHub Pages rebuilds once. After that, edits do not need another merge. Candice's embed does not change. It loads the same finder.

9. Open the editor, sign in, and confirm a known place is on the list. Open the public finder and confirm the same places are still on the map.

To try the form on a laptop before deploy:

```bash
cp editor/.dev.vars.example editor/.dev.vars
npx wrangler d1 migrations apply shiftwave-locations --local --config editor/wrangler.jsonc --persist-to editor/.wrangler/state --force
node scripts/import-sheet-locations.mjs --usa ... --intl ... --editor you@example.com --apply
npm run editor:dev
```

Open `http://127.0.0.1:8787`. The local email in `.dev.vars` must match `--editor`.
