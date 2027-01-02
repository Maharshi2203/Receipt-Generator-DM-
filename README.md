# Receipt app

Issues receipts for one organisation, using one fixed layout.

## Run it on your computer

You need Node.js 24 or newer.

1. Install the packages: `npm install`
2. Create `.env` with random secrets: `npm run setup`
3. In `.env`, set `ADMIN_PHONE` to the admin's phone number. You can also change `ADMIN_NAME` and `ADMIN_USERNAME`.
4. Choose a database:
   - **MongoDB Atlas:** put its connection string in `MONGODB_URI`.
   - **This computer:** keep `MONGODB_URI` as it is, run `npm run dev:db` in a separate terminal and leave it open. Data is kept in `.data/db`.
5. Create the admin: `npm run seed`
6. Start the app: `npm run dev`
7. Open <http://localhost:5173> and sign in with `ADMIN_USERNAME` and `ADMIN_PASSWORD` from `.env`.

### If the server cannot reach Atlas

Atlas accepts only the internet addresses on its list, and a home connection's address can change. The server then says so and keeps trying. Add the new address under **Network Access** in Atlas, and it connects by itself.

To work without Atlas, run `npm run dev:local`. It keeps its data in `.data/db`, separate from Atlas, and signs in with the same `ADMIN_USERNAME` and `ADMIN_PASSWORD`. Use it for practice, not for real receipts.

## Accounts

| Role | Can do |
|---|---|
| Admin | Manage users and settings, and issue, cancel, reissue and link receipts |
| User | See and download the receipts linked to their own account |

Everyone signs in with a username and password. A username can be any text from 2 to 50 characters. Capitals do not matter.

There are two ways to add someone:

- **They sign up.** They give their title, name, city and WhatsApp number (and a relative's name if they like), choose a username and password, and are signed in at once. When an admin picks their account in **New receipt**, these details are filled in. They see no receipts until an admin links one to them. Check that it is really them before linking, because the app cannot tell who typed the phone number.
- **An admin adds them.** Under **Users**, choose **Add user** and send the link on WhatsApp. The person opens it and sets a password. The link works once, for 72 hours.

**Forgotten password:** an admin chooses **New link** under **Users**. If the only admin is locked out, set `ADMIN_PASSWORD` and `ADMIN_RESET=true` in `.env`, run `npm run seed`, then set `ADMIN_RESET=false` again.

## Receipts

1. In **Settings**, add the organisation name, purpose line, contact numbers, two emblems and signature. A name, purpose line and signature are required before the first receipt.
2. In **Receipts**, choose **New receipt**, fill in the form, check the preview, then issue it.

- Numbers start at `#0166`, then `#0167` and so on, and never repeat or skip.
- An issued receipt cannot be edited or deleted. Cancel it with a reason, then reissue it. The new one gets its own number.
- Each receipt keeps the organisation details, emblems and signature from the day it was issued.
- **Download PNG** and **Download PDF** are on the receipt's page, and match the preview.
- **Preview** opens the receipt as an image, full screen inside the app, with zoom. To print, use the PDF or the browser's own print command, which gives one A5 page with only the receipt on it.
- **Share image** and **Share PDF** open the phone's share menu, where you pick WhatsApp. Where a browser cannot share files, the file is downloaded and the WhatsApp chat opens, and you attach the file yourself. Browsers only allow the share menu on `https` addresses and on `localhost`.
- A one-time receipt can be linked to an account later, once.
- Amounts are stored as whole paise, and the server writes the amount in Hindi words.

### Member list

In **New receipt**, choosing a city shows its members in the name box. Picking one fills in the name and title. The city is also printed as the place on the receipt. Any other name can still be typed.

The list comes from `reference/members.csv`, with the columns `No,Name,City`. That folder is never put on GitHub. To change the list, edit the file in Excel, save it as **CSV UTF-8**, then run `npm.cmd run members`. Receipts already issued do not change.

## Install it on a phone

Once the app is on an `https` address, open it in the phone's browser and choose **Install app** or **Add to Home Screen**. It needs the internet: receipts and sign-in details are never stored for offline use.

The opening screen is in `client/index.html` and its picture is `client/public/splash.webp`. It stays for 5 seconds every time the app is opened or refreshed, and when the installed app is reopened after a minute away; change `SHOWN_FOR` and `AWAY` in `client/src/lib/splash.ts` to alter that. An installed Android app briefly draws its own first, from the icon, name and `background_color` in `client/public/manifest.webmanifest`.

### Android test APK

```
npm.cmd run apk -- https://your-app-address
```

This makes `Receipt-Generator.apk` in the main folder. It needs Android Studio with its first-time setup finished. The APK opens the app at that address, so updates to the website need no new APK. It is for testing: the Play Store needs a signed bundle instead.

Before the app is online, leave the address out and test over a USB cable. Start the app with `npm.cmd run dev:local`, turn on USB debugging on the phone, then run:

```
& "$env:LOCALAPPDATA\Android\Sdk\platform-tools\adb.exe" reverse tcp:5173 tcp:5173
```

In the APK, downloads are saved in the phone's Documents folder.

## Put it online

See [DEPLOY.md](DEPLOY.md) for hosting, updates, backups and restoring.

## Commands

| Command | What it does |
|---|---|
| `npm test` | Runs all tests against a temporary MongoDB |
| `npm run typecheck` | Checks the types in all three packages |
| `npm run build` | Builds the client and server for production |
| `npm run dev` | Starts the app with the database in `.env` |
| `npm run dev:local` | Starts the app with its own practice database on this computer, without Atlas |
| `npm run migrate` | Updates the database |
| `npm run seed` | Creates the admin, and fills in Settings from the `reference` folder the first time |
| `npm run past-receipts [database]` | Adds receipts from before the app, listed in `reference/past-receipts.csv`. Running it again adds nothing twice |
| `npm run members [database]` | Replaces the member list with `reference/members.csv` |
| `npm run backup [database]` | Saves a database to one file in `backups` |
| `npm run restore <file> <new database>` | Fills a new, empty database from a backup |
| `npm run check:live <address>` | Checks a running site from outside, without changing anything |

In development the server applies migrations when it starts. In production, Render runs them before each new version starts, and on Vercel the first request does.
