# Caleb Ozovehe — Portfolio

How the pieces fit together:

```
 Netlify (website: React + Vite)  ──►  Render (server/ folder: the API)  ──►  MongoDB Atlas (content, password)
                                                                       └──►  Cloudinary (all pictures)
```

- **Website:** React 19 + Vite, Framer Motion animations, React Icons, and a mobile-friendly layout. The admin page is at `/admin`.
- **Server** (the `server/` folder): a small Node.js API. It handles the login, saving content and uploading pictures.
- **MongoDB:** stores all the text, the CV, the list of works, the admin password and backups.
- **Cloudinary:** stores every picture. Pictures are served automatically in a fast format (WebP/AVIF).

All four services have **free plans**.

---

## 1. Create the free accounts (about 10 minutes)

**MongoDB Atlas** (https://www.mongodb.com/cloud/atlas)
1. Create a free **M0** cluster.
2. Go to **Database Access** and add a user with a password.
3. Go to **Network Access** and add `0.0.0.0/0` ("allow from anywhere"). Render needs this.
4. Go to **Database → Connect → Drivers** and copy the connection string. It starts with `mongodb+srv://…`. Put your password into it.

**Cloudinary** (https://cloudinary.com)
- Sign up. On the dashboard, copy your **Cloud name**, **API Key** and **API Secret**.

---

## 2. Fill in the settings

Copy `server/.env.example` to `server/.env` and fill it in:

```
MONGODB_URI=mongodb+srv://...
CLOUDINARY_CLOUD_NAME=...
CLOUDINARY_API_KEY=...
CLOUDINARY_API_SECRET=...
ADMIN_PASSWORD=your-admin-password
SESSION_SECRET=any-long-random-text
CLIENT_ORIGIN=http://localhost:5173
```

> Never upload `.env` to GitHub. It's already listed in `.gitignore`.

---

## 3. Upload all the pictures and content (one command)

From the `caleb-port` folder, run:

```bash
npm run setup     # installs packages for the website and the server
npm run seed      # uploads all pictures in uploads/ to Cloudinary + saves the content to MongoDB
```

You'll see `43/43 uploaded` and then `✓ Saved the portfolio content to MongoDB`.

Running `npm run seed` again is safe:
- It never overwrites edits you made in the admin page.
- To start over from `data/content.json`, run `npm run seed -- --force`.

---

## 4. Run it on your computer

**Windows:** double-click `START-WEBSITE.bat`. It opens the server and the website.

Or, in two terminals:

```bash
npm run server    # API on http://localhost:4000
npm run dev       # website on http://localhost:5173
```

The admin page is at http://localhost:5173/admin.

---

## 5. Put the server on Render

1. Push the `caleb-port` folder to GitHub.
2. In Render, click **New → Web Service**, then pick the repo.
   - **Root Directory:** `server`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance type:** Free
3. Under **Environment**, add the same values as in `server/.env`. Set `CLIENT_ORIGIN` to your Netlify address:
   ```
   CLIENT_ORIGIN=https://your-site.netlify.app,http://localhost:5173
   ```
4. Click **Deploy**. Your API address looks like `https://caleb-port-api.onrender.com`.
5. To check it's working, open that address in a browser. You should see `{"ok":true}`.

> On the free plan, Render sleeps after 15 minutes without visitors. The next visit takes up to about a minute to wake it, and the site shows "Waking up the portfolio…" while it waits. Your data is never lost, because it lives in MongoDB and Cloudinary, not on Render.

---

## 6. Put the website on Netlify

1. In Netlify, click **Add new site → Import an existing project**, then pick the same GitHub repo.
   - **Base directory:** leave it empty
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`

   Netlify reads these from `netlify.toml` automatically.
2. Go to **Site configuration → Environment variables** and add:
   ```
   VITE_API_URL=https://caleb-port-api.onrender.com
   ```
   Use your own Render address, with no slash at the end.
3. Go to **Deploys** and click **Trigger deploy → Clear cache and deploy site**.
4. Open `https://your-site.netlify.app`. The admin page is at `/admin`.

> If you change `VITE_API_URL`, you must redeploy on Netlify, because it's built into the site.

---

## Admin page

| Tab | What you can do |
|---|---|
| Dashboard | See an overview and shortcuts |
| Profile & About | Change the name, title, location, typing-animation titles, photos, about text, email, phones and social links |
| CV | Edit skills (with level sliders), jobs, education, awards and the reference |
| Work & Sections | Add, rename, colour, reorder, hide or delete sections. Choose a layout for each: grid, carousel, logo tiles or wide. Upload many pictures at once, edit titles, replace or remove pictures, and use ☆ Feature to put work in the Featured slider |
| Image Library | See every picture on Cloudinary, upload new ones, and delete unused ones |
| Settings | Change the password, or restore an earlier saved version |

**Forgot the password?** In MongoDB Atlas, go to **Browse Collections → `site`** and delete the document with `_id: "admin"`. The password then goes back to the `ADMIN_PASSWORD` value set on Render.

## Folder guide

```
caleb-port/
├── src/            React website + admin page
├── static/         favicon, WhatsApp preview image, font
├── data/           content.json  (starting content, used by "npm run seed")
├── uploads/        the original pictures (used by "npm run seed")
├── server/         ← deploy to Render
│   ├── src/        index.js (API), db.js (MongoDB), cloudinary.js, env.js
│   ├── scripts/    seed.js
│   └── .env.example
└── netlify.toml    ← Netlify settings
```
