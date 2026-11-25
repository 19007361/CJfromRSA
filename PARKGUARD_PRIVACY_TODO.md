# Add the ParkGuard privacy policy to this site

## Why

ParkGuard (Android app, package `com.parkguard`) is going to a closed test on Google Play. Play requires a **public privacy policy URL** because the app uses background location. This site (https://cjfromrsa.web.app) will host it.

## Target URL

`https://cjfromrsa.web.app/privacy/parkguard/`

This URL goes into Play Console → App content → Privacy policy, and in the store listing.

## How (recommended)

Use a **plain static HTML file**, not a React route.

1. Create `public/privacy/parkguard/index.html`.
   - Vite copies `public/` into `dist/` unchanged.
   - Firebase serves real files before applying the `** → /index.html` SPA rewrite, so this file wins over the rewrite.
   - The page works without JavaScript. Google's review and crawlers read it reliably.
2. Style it to match the site: white page, Newsreader headings, Inter body, max width about 720px. Inline the CSS or link the Google Fonts directly. Don't import `src/styles.css`, because Vite won't process files in `public/`.
3. Add `<meta name="robots" content="index">` and a `<title>ParkGuard Privacy Policy</title>`.
4. Optional: link to it from the footer. Don't add it to `content.js`; it's not portfolio content.

### Branch workflow (from PROJECT_MEMORY.md)

- This is a new file, not `content.js`, so commit it on `dev` and cherry-pick it to `main`.
- Deploy from `main`: `npm run deploy`.
- Then check that `https://cjfromrsa.web.app/privacy/parkguard/` loads, with and without the trailing slash, and with JavaScript off.

## Before publishing

- **Contact email:** the policy needs a real support email. It's still a placeholder (`[your support email]`). CJ must choose one; it will be public.
- The date at the top should be the publish date.

## Policy text (source: `ParkGuard/PRIVACY.md`, keep both in sync)

> # ParkGuard Privacy Policy
>
> _Last updated: 25 November 2026_
>
> ParkGuard does not collect, store on a server, sell or share any personal data. There is no account, no analytics and no advertising.
>
> **Location.** ParkGuard uses your device's location, including in the background, only to detect when you arrive at or leave places you have saved in the app. Location is compared with your saved places on your device and is never sent to the developer or any third party.
>
> **Physical activity.** Used on device to tell when you stop driving. Not stored or sent anywhere.
>
> **Saved places, reminders and actions** are stored only on your device. Android backup is disabled for this app.
>
> **HTTP actions.** If you create an action, ParkGuard sends the request you configured (URL, headers, body) to the server you chose, only when you tap it. That server's own privacy policy applies to what it receives.
>
> **Deleting data.** Delete a place in the app, or uninstall ParkGuard to remove everything.
>
> **Contact.** [your support email]

## Play's requirements for the URL

- Public, no login, not a PDF, not geo-blocked.
- Names the app and the developer, and gives a contact.
- Matches the Data safety answers in Play Console. The answer there is "no data collected; location processed on device only".

## Later

If more apps need policies (for example NagAlarm), use the same pattern: `public/privacy/<app>/index.html`.
