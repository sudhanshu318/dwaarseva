# Dwaarseva website

Home services site for apartments and communities: https://dwaarseva.com

It is a static site (plain HTML, CSS and JavaScript) hosted on GitHub Pages. Login, bookings, providers, locations and
managers use Firebase (Authentication and Firestore). It can also be installed on a phone as an app (PWA).

> Keep `SETUP.md` open next to this file. `SETUP.md` has the Firestore rules to paste into Firebase.
> This README has the step-by-step guide for every task.

---

## 1. What is built so far

### Stage 1 (this release)
- The **Pricing and plans** section is removed (home page, menus, chatbot).
- **16 services**, defined once in `config.js`:
  Maid services, Cook, Home-made food, Driver, Delivery services, Buy and sell, Nursing, Labour for loading/unloading,
  Helper for party/kitchen, Plumber, Electrician, AC technician, Outstation cab, Airport cab, Land/Flat for Sale/Rent,
  Other home services.
- **Locations:** the master admin keeps a list of cities and areas. Customers choose a city and area on the home page and
  on the booking form. Providers tick every area they serve.
- **Managers:** a limited admin role, created by the master admin and limited to chosen cities or areas, for all services.
- **Guest bookings are now saved** (not only emailed), so managers can see and take them.
- **Provider ID and bank details moved** to a private record that managers can never read.

### Coming next
| Stage | Content |
|---|---|
| 2 | Provider listings (food, homemade and reused items, land and flat), manager approval, prices with commission (food 15%, homemade and reused 10%, land/flat 2%, GST included, rounded up), cart, orders, enquiries, delivery charge by distance |
| 3 | Availability (nurses, cabs and other services): date, time, area, count that drops when someone books and returns when a booking is cancelled |
| 4 | Online payment with Razorpay (Cloud Functions, needs the Firebase Blaze plan) and cash on delivery |

---

## 2. Who can do what

| Role | How they get it | Can do |
|---|---|---|
| **Master admin** | Email listed in `config.js` (`adminEmails`) and in the `isMaster()` rule | Everything: all bookings and providers, locations, managers, payments, private provider details |
| **Manager** | Master admin adds their Google email in `admin.html`, Managers tab | In their cities and areas only: see and edit bookings (status, date, time, price, customer details), take bookings, verify providers, mark providers active, set rating and services done. **Cannot** see PAN, Aadhaar, bank, UPI or payment records. Cannot create managers or locations |
| **Provider** | Signs up at `provider-login.html` | Own profile, areas, ID and bank details, active switch, own payments, attachments |
| **Customer or guest** | Signs up, or books as a guest | Own bookings: edit or cancel while open |

The master admin can also act as a manager. The master already sees everything, so no manager record is needed.

---

## 3. One-time setup (do this once)

### 3.1 Firebase project
1. Open https://console.firebase.google.com and open your project (`dwaarseva-3afef`).
2. **Authentication > Sign-in method.** Make sure these are **Enabled**:
   - Email/Password
   - Google
   - **Anonymous** (new in Stage 1, needed so guest bookings can be saved)
3. **Authentication > Settings > Authorized domains.** Make sure `dwaarseva.com` is listed.
4. **Firestore Database.** It must exist in Production mode.

### 3.2 Publish the Firestore rules (required for Stage 1)
1. Open `SETUP.md` and copy everything inside the large code block under step 5.
2. In Firebase go to **Firestore Database > Rules**.
3. Select all the text in the editor, paste the new rules, then click **Publish**.
4. If you ever change the master admin email, change it in two places: the `isMaster()` function in the rules, and
   `adminEmails` in `config.js`.

The old rules are replaced. The old rule path `users/{uid}/bookings` is no longer used.

### 3.3 Upload the files to GitHub
Upload these files (new or changed in Stage 1) to the **root** of the `dwaarseva` repository:

| File | Status |
|---|---|
| `config.js`, `auth.js`, `common.js`, `script.js`, `styles.css`, `chatbot.js`, `sw.js` | changed |
| `index.html`, `booking.html`, `booking.js`, `providers.html`, `provider.html`, `provider.js` | changed |
| `login.html`, `provider-login.html` | changed (Pricing link removed) |
| `admin.html`, `admin.js`, `admin-providers.js` | rewritten |
| `locations.js`, `admin-master.js` | **new** |
| `README.md`, `SETUP.md` | updated or new |

How to upload in the browser:
1. Open the repository on github.com.
2. **Add file > Upload files**.
3. Drag the files in (select files, not a folder). Files with the same name replace the old ones.
4. Write a commit message, choose **Commit directly to the main branch**, and click **Commit changes**.
5. Wait 1 to 2 minutes, then hard refresh the site with **Ctrl+F5**.

Do not upload or change `landing.html`, `privacy.html`, `thank-you.html`, `robots.txt` or `sitemap.xml` unless you have
edited them yourself. They are not part of Stage 1.

---

## 4. Master admin: first-time tasks

Sign in at https://dwaarseva.com/login.html with the master Google account (`dwaarseva@gmail.com`), then click **Admin** in
the menu (or open `admin.html`).

### 4.1 Add cities and areas
1. Open the **Locations** tab.
2. Type a city (for example `Bengaluru`) and click **Add city**.
3. In the city card, type an area (for example `Whitefield`) and click **Add area**. Repeat for every area.
4. Remove an area with the **x** on its chip. **Delete city** removes the city and all its areas.

Names cannot contain `|` or `/`. Removing an area does not change existing bookings or provider records.

Until at least one city exists, the location selectors stay hidden and location is not asked.

### 4.2 Add a manager
1. Open the **Managers** tab.
2. Enter the manager's **Google email** and name.
3. Tick **All of <city>** to give a whole city, and or tick individual areas. A manager can hold several cities.
4. Click **Save manager**.
5. Tell the manager to sign in at `login.html` with **Continue with Google** using that same email, then open **Manager**
   in the menu.

To change a manager, click **Edit**, change the ticks and save again. **Remove** takes access away immediately.

### 4.3 Look after providers
1. Open the **Providers** tab. Filter by service or status (**Waiting for verification**, **Available now**, and so on).
2. Check the provider's documents in person, then tick **Verified** (and **Aadhaar checked**).
3. Tick **Active** if the provider should be listed as available. Active needs Verified.
4. Set **Rating** (0 to 5) and **Services done**, then click **Save**.
5. **Details** shows the profile, areas, attachments, and (master only) PAN, Aadhaar last 4, bank, UPI and the payments list.
6. To add a payment: in **Details**, enter amount, date, time and service type, then click **Add payment**. The provider sees it on their dashboard.

### 4.4 Look after bookings
1. Open the **Bookings** tab. Filter by service, status, or **Taken by me** and **Not taken yet**.
2. **Take** claims a booking for yourself. Only that person (or the master) can release it.
3. **Edit** changes date, time, price, plan, customer name, phone, address and notes. The **Price** is internal and the
   customer does not see it.
4. The **Status** drop-down moves a booking through requested, confirmed, completed or cancelled.
5. **Export CSV** downloads the current filtered list.

---

## 5. Manager: daily tasks

1. Sign in at `login.html` with Google (the email the master added), then click **Manager** in the menu.
2. The line under the title shows your cities and areas. You see only bookings and providers there.
3. **Bookings:** use **Take** on a new booking, call the customer, then **Edit** (date, time, price, details) and set the status.
4. **Providers:** verify providers in your area, mark them active when available, and set rating and services done.
5. If a page says the account has no access, the email you used is not the one the master added, or it is not a Google account.

---

## 6. Providers: how to join and work

1. Open `https://dwaarseva.com/provider-login.html`, choose **Sign up** (or Google).
2. On the dashboard, fill in name, phone, address and service.
3. **Tick every area where you work.** At least one is required once locations exist.
4. Add details, pricing or a quotation, a photo, PAN, Aadhaar last 4 digits only, bank and UPI. Click **Save profile**.
5. Attach quotations or price lists under **Attachments** (images or PDF, up to 5 files).
6. Wait for verification. Then switch **Active** on when you are available.

**Existing providers (made before Stage 1):** open the dashboard, tick your areas and click **Save profile** once. This moves
PAN, Aadhaar, bank and UPI to the private record and registers your areas, so a manager can find and verify you.

---

## 7. Customers

1. On the home page, choose **Your location** (city and area). It is remembered for next time.
2. Click a service card, or **Book a service**.
3. Step 1: service and plan. Step 2: city, area, date and time. Step 3: name, phone, address.
4. After confirming, the booking is emailed to the team (Formspree) and saved for managers. A WhatsApp confirm link appears.
5. Signed-in customers can edit or cancel open bookings from **Your recent bookings** on the booking page.

---

## 8. Changing the website

### Add, rename or remove a service
Edit the `services` list in `config.js`. One entry updates the home cards, booking form, provider forms, admin filters and
the providers page. Also add a line to `INTENTS` in `chatbot.js` if you want the chatbot to answer about it.

Keep service names unchanged once bookings exist. Old bookings keep the old name.

### Add another master admin
1. Add the email to `adminEmails` in `config.js`.
2. Add it to the list in the `isMaster()` function in the Firestore rules, then **Publish**.
3. Upload `config.js`.

### Placeholders to replace
- `config.js`: social links, `paymentLink`.
- `index.html`: the testimonials and text you want to change.

---

## 9. Test checklist (do this after uploading)

1. Open https://dwaarseva.com with **Ctrl+F5**. The Pricing section and menu link are gone, and 16 service cards show.
2. Log in as master. Admin appears in the menu. Add one city with two areas.
3. Reload the home page. The **Your location** bar appears. Choose the city and an area.
4. Make a booking as a guest (not logged in). It should confirm. In Admin > Bookings it appears with the location.
   If it appears only in the email and not in Admin, **Anonymous** sign-in is not enabled (see 3.1).
5. Add a manager with a second Google account, assigned to one area. Sign in with that account:
   - It sees only bookings in its area.
   - **Take** works, and **Edit** saves a new price.
   - Providers tab shows only providers who serve that area.
   - Provider details show no PAN, Aadhaar or bank rows and no Payments section.
6. Sign in as a provider. Tick two areas, save. Check the master and the manager both see the provider.
7. As manager, tick **Verified** and **Active** for that provider and save. The provider's switch becomes usable.

---

## 10. Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| "Could not load bookings" or "Missing or insufficient permissions" | The new rules are not published. Redo 3.2 |
| Manager sees "does not have admin or manager access" | The email differs from the one in the Managers tab, or the account is not Google. Sign in with Google and use the exact email |
| Manager sees an empty list | Nothing booked yet in their area, or old bookings (made before Stage 1) have no location. Only the master sees those |
| Guest booking is only in the email | Anonymous sign-in is not enabled in Firebase |
| Location bar does not show | No cities added yet, or `locations.js` was not uploaded |
| Service dropdowns are empty | `config.js` is missing the `services` list, or an old `common.js` is cached. Hard refresh |
| Provider cannot switch Active on | They are not verified yet |
| Provider "Save profile" fails | Rules not published, or the photo is over 200 KB. Choose a smaller photo |
| Old page still shows after upload | Press Ctrl+F5. On phones clear the site data in Chrome settings |
| Garbled characters (for example `â‚¹`) | A file was saved with the wrong encoding. Save it as UTF-8 |

---

## 11. Costs and limits (approximate, check current prices)
- GitHub Pages: free. Domain: yearly fee to your registrar.
- Firebase free (Spark) plan covers this site at small scale. Stage 4 (online payments) needs the Blaze plan and a card on file.
- Provider photos and attachments are stored in Firestore as small images, so there is no paid storage. Each is limited in size.
- Managers read data through one query per city or area in their scope, so very large scopes use more reads.

---

## 12. Security notes
- Rules, not the page, protect the data. Hiding a button is never enough, and every action above is checked in `SETUP.md`.
- Never put secret keys (Razorpay secret, webhook secret) in any file here. They go into Firebase's secret store in Stage 4.
- Do not collect full Aadhaar numbers. The provider form asks for the last 4 digits only.
- Keep two-step verification on for the master Google account and every manager account.
