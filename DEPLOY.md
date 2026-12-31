# Put the app online

The app can run on Vercel or on Render, and its data stays in MongoDB Atlas. `vercel.json` and `render.yaml` hold the two setups. Use one of them at a time.

# On Vercel

Create the live admin first (step 2 under Render below).

1. Import the GitHub repository at <https://vercel.com/new>. Leave **Root Directory** empty. `vercel.json` sets everything else.
2. Under **Settings**, then **Environment Variables**, add these for **Production** only:

   | Key | Value |
   |---|---|
   | `MONGODB_URI` | the connection string from your `.env` |
   | `DB_NAME` | `receipts_live` |
   | `JWT_SECRET` | a long random text, at least 32 characters |
   | `CSRF_SECRET` | a different long random text |

   Do not import your `.env`: its `APP_ORIGIN` and `NODE_ENV` are for your own computer and stop the app from starting.
3. Vercel's free plan has no fixed address, so Atlas needs `0.0.0.0/0` under **Network Access**. Any computer can then try to sign in to the database, so use a long random database password.
4. Redeploy, then run `npm.cmd run check:live https://your-app.vercel.app`.

The first request after a quiet time connects to the database and applies any updates. Images in Settings can be up to 4 MB, because Vercel refuses larger uploads. With your own web address, also set `APP_ORIGIN` to it.

# On Render

**Cost:** `render.yaml` uses Render's free plan, which has 512 MB of memory and a tenth of a processor. The app sleeps after 15 quiet minutes, then takes about a minute to wake. It used 467 MB while making PDFs in a test, so it could run out of memory: the **Free plan test** under **Actions** on GitHub tries it with these limits. If it is too slow or stops, change `plan` to `1c-2g` (2 GB, always on, $25 a month in December 2026).

The live app uses its own database, `receipts_live`, so test receipts never mix with real ones and numbering starts at `#0166`. If you have already issued real receipts in another database, put that name in `render.yaml` instead and skip step 2.

## 1. Push the code

Commit and push to the `main` branch on GitHub, and keep the repository **private**. Open its **Actions** tab and wait for **Checks** to turn green.

## 2. Create the live admin and settings

On your computer, in `.env`:

1. Change `DB_NAME` to `receipts_live`.
2. Set a new `ADMIN_PASSWORD`: long, and not used anywhere else. Keep `ADMIN_RESET=false`.
3. Run `npm.cmd run seed`. This also copies your emblems, signature and receipt details from the `reference` folder.
4. Change `DB_NAME` back to `receipts`, so your own computer keeps using the test database.

## 3. Create the service on Render

1. Sign in at <https://dashboard.render.com>. The free plan needs no payment.
2. Choose **New**, then **Blueprint**, and connect the GitHub repository.
3. When asked for `MONGODB_URI`, paste the connection string from your `.env`. Render creates the other secrets itself.
4. Choose to apply the Blueprint. The first deploy may fail, because Atlas does not know Render yet.

## 4. Let Render reach Atlas

1. In Render, open the **receipts** service, then **Connect**, then **Outbound**, and copy the address ranges.
2. In Atlas, open **Network Access** and add each range.
3. If the list has `0.0.0.0/0`, remove it: it lets any computer try to sign in to your database. First add your own computer's address, so the app and backups still work there.
4. In Render, choose **Manual Deploy**, then **Deploy latest commit**.

## 5. Check it

Render shows the address, such as `https://receipts-abcd.onrender.com`. On your computer, run:

```
npm.cmd run check:live https://receipts-abcd.onrender.com
```

Then sign in as the admin on your phone, look at **Settings**, issue the first real receipt, download it and share it on WhatsApp.

## Build the Android app

1. On GitHub, open **Actions**, then **Build APK**, then **Run workflow**.
2. Enter the app's address, starting with `https://`, and choose **Run workflow**.
3. When it finishes, open the run and download **Receipt-Generator** under **Artifacts**. Unzip it to get the APK.

Each APK built this way has a new test signature, so remove the old app from the phone before installing the next one.

## Your own web address (optional)

In Render, open **Settings**, then **Custom Domains**, and follow the steps there. Then open **Environment**, add `APP_ORIGIN` with the new address, such as `https://receipts.example.org`, and save. Sign-in works only at that address afterwards.

## Updates

Push to `main`. Render waits for the checks to pass, updates the database, then switches to the new version. If something goes wrong, open the service's **Events** and roll back to an earlier deploy.

## Backups

```
npm.cmd run backup receipts_live
```

This saves one file in the `backups` folder with every account, setting, image and receipt. Do it at least weekly and before every update. The files hold names, phone numbers and password hashes, so keep a copy somewhere private, such as an encrypted drive. Never put them on GitHub.

**To do it automatically on Windows:** open **Task Scheduler**, choose **Create Basic Task**, pick **Daily**, then **Start a program** with:

- Program: `npm.cmd`
- Arguments: `run backup receipts_live`
- Start in: this project's folder

It runs only while the computer is on. Look in `backups` now and then to make sure new files appear.

**To restore:** a backup always goes into a new, empty database, so it can never overwrite anything.

```
npm.cmd run restore backups\<file name> receipts_restored
```

Then set `DB_NAME` to `receipts_restored`, in `.env` to try it on your computer or under **Environment** in Render to go live with it. Everyone signs in again. Practise this once before you need it.
