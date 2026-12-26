# Dwaarseva website

Home services for apartments and communities: https://dwaarseva.com

The website is static (plain HTML, CSS and JavaScript) and is hosted on GitHub Pages. Login, bookings, providers,
locations, managers, listings, orders, enquiries and availability use Firebase (Authentication and Firestore). Everything runs on
the **free Firebase plan (Spark)**: no card, no paid plan and no backend. Orders are paid on delivery (cash or UPI).
The site can also be installed on a phone as an app (PWA).

> Keep `SETUP.md` open next to this file. `SETUP.md` has the Firestore rules to paste into Firebase.
> This README has the step-by-step guide for every task. The paid-plan backend code (not used now) is in a separate folder,
> `c:\D_Drive\dwaarseva-backend`. Section 14 explains it, for the day you decide to move to the Blaze plan.

---

## 1. What is built so far

### Stage 1 (done)
- Pricing and plans section removed. No public prices for ordinary services.
- 16 services, defined once in `config.js`.
- Locations: the master admin keeps a list of cities and areas.
- Managers: a limited admin role, limited to chosen cities or areas, for all services.
- Guest bookings are saved, so managers can see and take them.
- Provider ID and bank details live in a private record that managers can never read.

### Stage 2 (done): items, cart, orders, enquiries
- Item services have their own pages: Home-made food, Buy and sell (reused and home-made items), Land/Flat for Sale/Rent.
- Providers add listings (2 to 5 photos, price, area, a private pickup pin). A manager or the master approves each one.
- Customers see the provider's price plus the service charge (food 15%, items 10%, land and flat 2%), GST included,
  rounded up to the next rupee. The percentage is never shown.
- Customers see only items within 10 km of the delivery pin they set on a free OpenStreetMap map.
- Cart with several items (maximum 10 of each). One delivery charge per order from the farthest pickup: free up to 5 km,
  25 rupees from 5 to 10 km, not deliverable beyond 10 km.
- Providers see only what to prepare and set the pickup time and the expected delivery time. Dwaarseva delivers.
- Flats and land are enquiry only. Customers cancel while the order is Placed or Confirmed and before the cancellation time.
- Settings tab (master): service charges, delivery distances, delivery charge and default cancellation time.

### Stage 3 (done): availability
- Every non-item service shows who is available (date, time window, area, how many are left). No prices are shown.
- Providers, managers and the master add entries (repeat for up to 30 days). A provider's entry needs a manager's approval.
- A booking uses the whole window and lowers the count. A cancellation gives it back. Customers can book and cancel until
  8 hours before the start. The manager agrees the exact time and the price with the customer and the provider.
- Nursing entries carry care type and shift. Cab entries carry vehicle type and seats (airport cabs also the airport).

### Stage 4 (done, free-plan version): orders, invoices, delivery records
The project stays on the free Firebase plan. No card, no backend and no Cloud Functions are needed. What a paid backend would have
done is done in the browser instead (the file `lite.js`).
- **Cash or UPI on delivery.** Checkout places the order. The delivery person collects the payment, in cash or by UPI. There is no
  online payment window and nothing to refund through the system.
- **Order checks.** The customer's browser creates the order. The Firestore rules check its shape and that the total equals the
  items plus the delivery charge. The rules cannot re-check each price, so the order details show a **Check** list that compares every
  price with the current listing price. Staff can correct the delivery charge on any order.
- **When an order is marked Delivered**, the browser of the person who marked it records the delivery time, works out each provider's
  earnings (their own price times quantity) and creates the GST invoice, numbered `DW/2026-27/000001` (a new run for each financial
  year, no gaps). Customers see invoices under **My orders**, with a print or save-as-PDF button. The invoice shows taxable value and
  CGST plus SGST for Karnataka customers, or IGST for other states. Invoices are off until the master fills in the GST rate and HSN or
  SAC code for food, items and delivery (Settings, Invoices), and each city has a state (Locations tab).
- **Automatic cancellation:** when the master or a manager opens the **Bookings** tab, availability bookings still "Requested" after 4 hours
  are cancelled and their count returned.
- **No automatic emails.** Contact customers with the **Message customer on WhatsApp** button in the order details. The booking and
  enquiry forms still send their usual notification through Formspree.
- **Earnings tab (master):** per provider, delivered item orders, what they earned (their own price times quantity), what you have
  recorded as paid, and what is still to pay. Date range and CSV export.
- **Settings are split for safety:** delivery distances and the cancellation time are public, the service charge percentages
  are visible only to staff. Press **Save settings** once after upgrading so both are stored.
- **Availability repeats:** one request for several days is approved or rejected in one click.
- **The backend folder is kept but not used** (`c:\D_Drive\dwaarseva-backend`). Section 14 describes it for the day you move to the
  paid Blaze plan to get online payment, refunds and emails. Switching over needs website changes too, so ask first.

### Stage 5 (this release): reports, activity log, backups, Hindi and Kannada, monthly Cook and Maid
- **Cook and Maid are booked monthly only.** On the booking forms (home page, booking page and the availability list) these two
  services offer only the **Monthly** plan, starting from the date and time the customer picks. Nothing repeats automatically.
  The manager agrees the details offline. Every other service keeps Daily, Weekly, Monthly and One-time.
- **Reports tab.** Sales by day, by area, by provider and by service, refunds, a monthly GST summary, bookings by service and area,
  and orders by area. Choose a date range, then **Show**, **Export CSV** or **Print or save as PDF**. The master sees every report.
  A manager sees only the two count reports (bookings and orders by area) for their own cities and areas, with no money.
  Orders count on the day they were delivered, bookings on the day they were made, and the GST summary on each invoice's issue date.
  Cancelled and refunded orders are left out of sales.
- **Activity tab (master only).** A log of changes made in the dashboard by the master and by managers: who, when and what.
  Entries older than 12 months are deleted when you open the tab. You filter by date, person and kind of change, and export it.
- **Backup (free plan).** The **Download backup** button in the Settings tab saves the whole database as one file. Do it once a week
  and keep the last few files (section 15). Google's automatic daily backups need the paid plan, so they are not used.
- **Hindi and Kannada.** A language switcher (English, Hindi, Kannada) sits at the top right of every customer page and is remembered
  on the device. Customer pages, messages and the chat assistant are translated. Admin and provider pages, emails and text typed
  by providers stay as they are. The translations are drafts: please have a native speaker read them (section 17).
- **Android app: steps only** (section 16). Nothing is built. The steps use the free PWABuilder tool.

### Coming next
Nothing is planned. Ideas for later: online payment and refunds, automatic emails and automatic daily backups (all need the paid Blaze plan), ratings and reviews, recurring bookings, delivery staff logins, coupons and referrals, official WhatsApp messages, a native Android app.

---

## 2. Who can do what

| Role | How they get it | Can do |
|---|---|---|
| **Master admin** | Email listed in `config.js` (`adminEmails`) and in the `isMaster()` rule | Everything: all bookings, providers, listings, orders, enquiries, availability, locations, managers, settings, invoices, earnings, payments, private provider details, all reports, the activity log |
| **Manager** | Master admin adds their Google email in `admin.html`, Managers tab | In their cities and areas only: bookings (edit, take, set the agreed time), providers (verify, mark active, rating), listings (approve, reject), orders (status, delivery charge, note, invoice), enquiries, availability. **Cannot** see PAN, Aadhaar, bank, UPI or payment records. Cannot change settings, locations or managers Reports: counts for their own areas only (no money) |
| **Provider** | Signs up at `provider-login.html` | Own profile, areas, ID and bank details, active switch, own listings, own availability, orders for own items (no customer details), own payments, attachments |
| **Customer or guest** | Signs up, or uses the site as a guest | Own bookings, orders (cancel), enquiries, invoices |

The master admin can also act as a manager. The master already sees everything, so no manager record is needed.

---

## 3. One-time setup (do this once)

### 3.1 Firebase project
1. Open https://console.firebase.google.com and open your project (`dwaarseva-3afef`). Use the Google account that owns it.
2. **Authentication > Sign-in method.** Make sure these are **Enabled**: Email/Password, Google, and **Anonymous**
   (guests need it to book, order and send enquiries).
3. **Authentication > Settings > Authorized domains.** Make sure `dwaarseva.com` is listed.
4. **Firestore Database.** It must exist in Production mode.

### 3.2 Publish the Firestore rules (required for Stages 4 and 5)
1. Open `SETUP.md` and copy everything inside the large code block under step 5.
2. In Firebase go to **Firestore Database > Rules**.
3. Select all the text in the editor, paste the new rules, then click **Publish**.
4. If Firebase shows a red error, copy the message and send it to me.
5. If you ever change the master admin email, change it in two places: the `isMaster()` function in the rules and
   `adminEmails` in the website's `config.js`.
6. Publish the rules and upload the website files on the same day. The new website needs the new rules, and the new rules need the new website.

The rules let a customer's browser create a cash order together with its provider copies (and check the order's shape and total), let the
master and managers record delivery and issue invoices, keep the service charge percentages staff-only, and add the activity log
(only the master can read it, nobody can edit an entry, and the master's page deletes entries older than 12 months).

### 3.3 Upload the website files to GitHub
Upload these to the **root** of the `dwaarseva` repository. Files with the same name replace the old ones.

**New website files (10)**
`invoice.html`, `invoice.js`, `states.js`, `admin-earnings.js`, `lite.js` (Stage 4) and
`i18n.js`, `lang-hi.js`, `lang-kn.js`, `admin-reports.js`, `admin-activity.js` (Stage 5)

**Changed website files (29)**
`config.js`, `auth.js`, `shop.js`, `styles.css`, `sw.js`, `privacy.html`, `README.md`, `SETUP.md`,
`index.html`, `script.js`, `chatbot.js`, `login.html`, `providers.html`,
`booking.html`, `booking.js`, `availability.html`, `availability.js`,
`items.html`, `items.js`, `cart.html`, `cart.js`, `orders.html`, `orders.js`,
`admin.html`, `admin.js`, `admin-master.js`, `admin-shop.js`, `admin-orders.js`, `admin-avail.js`

That is 39 files in all. Upload them in one go. If a file is not in these lists, you do not need to upload it again.

**Do not upload the backend folder** (`c:\D_Drive\dwaarseva-backend`) to GitHub Pages. It is not used on the free plan.

If you have not uploaded the Stage 2 and Stage 3 files yet, upload those too (the lists are in `SETUP.md`, Pages section, and
in the Stage 2 and 3 upload notes: `items.*`, `cart.*`, `orders.*`, `map.js`, `listings.js`, `admin-shop.js`, `admin-orders.js`,
the `vendor` folder, and `availability.*`, `avail-shared.js`, `provider-avail.js`, `admin-avail.js`).

How to upload in the browser:
1. Open the repository on github.com, then **Add file > Upload files**.
2. Select the files (not a folder) and drag them in. Write a commit message and **Commit changes** to the main branch.
3. Wait 1 to 2 minutes and hard refresh the site with **Ctrl+F5**.

Do not change `landing.html`, `thank-you.html`, `robots.txt` or `sitemap.xml`.

### 3.4 No backend to deploy
The free-plan version has no backend, so there is nothing to deploy and nothing to install. Do not upgrade the project to the Blaze plan.
The Firebase console should keep showing **Spark** at the bottom of the left menu. Skip section 14.

---

## 4. Master admin: first-time tasks

Sign in at https://dwaarseva.com/login.html with the master Google account (`dwaarseva@gmail.com`), then click **Admin**
in the menu (or open `admin.html`).

### 4.1 Add cities and areas
1. **Locations** tab. Type a city, choose its **state**, and click **Add city**. The state is needed for the GST on invoices.
2. In the city card, type an area and click **Add area**. Repeat for every area.
3. To fix a missing state on an old city, choose the state in its card and click **Save state**.
4. Remove an area with the **x** on its chip. **Delete city** removes the city and all its areas.

Names cannot contain `|` or `/`. Until at least one city exists, the location selectors stay hidden.

### 4.2 Add a manager
1. **Managers** tab. Enter the manager's **Google email** and name.
2. Tick **All of <city>** for a whole city, and or tick individual areas. A manager can hold several cities.
3. **Save manager**. Tell the manager to sign in at `login.html` with **Continue with Google** using that email,
   then open **Manager** in the menu.

### 4.3 Check the settings
1. **Settings** tab. Check the service charge (food 15, items 10, land and flat 2), the free distance (5 km),
   the maximum distance (10 km), the charge in between (25 rupees) and the default cancellation time (24 hours).
2. Click **Save settings**, even if you keep the defaults. Stage 4 stores them in two places (public and staff-only).

Changes apply to new approvals and new orders. Listings approved earlier keep the price they were approved with.
To apply a new percentage to an old listing, open it in the **Listings** tab and press **Approve again with current price**.

### 4.4 Set up invoices (needed before the first delivered order)
1. **Settings** tab, **Invoices (GST)** form. The seller details are filled in with DWAARSEVA, your GSTIN and address.
   Check them.
2. Enter the **GST rate (percent)** and the **HSN or SAC code** for home-made food, for reused and home-made items, and for the
   delivery charge. Ask your CA for these. Prices already include GST, so the rate is used to split the tax out of the price.
3. **Save invoice settings.** The note above the form changes to "Invoices are ON".
4. If delivered orders were waiting, press **Issue pending invoices**.

Each invoice uses the customer's city to find the state. A customer in Karnataka gets CGST and SGST. Anyone else gets IGST.
If a city has no state, that order's invoice waits, and the order details say why.

### 4.5 Look after providers
1. **Providers** tab. Filter by service or status.
2. Check documents in person, then tick **Verified** (and **Aadhaar checked**), then **Active**. Active needs Verified.
   Set **Rating** and **Services done**, then **Save**.
3. **Details** shows the profile, areas, attachments, and (master only) PAN, Aadhaar last 4, bank, UPI and payments.
4. To add a payment (master only): **Details**, enter amount, date, time and service type, then **Add payment**.

### 4.6 Approve listings
1. **Listings** tab. Filter **Waiting for approval**. Check this tab every day, because there are no automatic emails.
2. **Review** shows the photos, details, the provider's price, the private pickup address and a map link, and the customer price it will use.
3. **Approve** publishes it (once the provider is verified and active). **Reject** asks for a reason, which the provider sees on the dashboard.

### 4.7 Handle orders
1. **Orders** tab. Search, or filter by status.
2. Use the status drop-down: Placed, Confirmed, Out for delivery, Delivered, Cancelled. Tell the customer on WhatsApp (item 7). There are no automatic emails.
3. **Details** shows the customer, address, delivery pin, items, payment, the pickup and delivery times the providers set, and a **Check** list.
4. You can change the **final delivery charge** and add an internal note, then **Save**. The total updates.
5. **Money:** the delivery person collects the payment (cash or UPI). Nothing is held by the system, so there are no refunds in it.
   If you give money back yourself, add an internal note.
6. **Invoice:** when an order is marked **Delivered**, your browser creates the invoice and records the provider's earnings. Wait for
   the message "Delivered. Invoice ... issued." before you close the page. If the invoice could not be created (invoice settings
   missing, or the city has no state), the order details say why. Fix it, then press **Issue invoice** (or **Issue pending invoices**
   in Settings). **View invoice** opens it.
7. **Message customer on WhatsApp** opens a prefilled message with the status and expected delivery time.

### 4.8 Handle enquiries (flats and land)
**Enquiries** tab. **Take** an enquiry, call the customer, add a **Note**, then set the status (New, Contacted, Closed).

### 4.9 Look after bookings
**Bookings** tab: **Take**, **Edit**, status, **Export CSV**. The **Price** is internal.

Bookings made from the availability list show **Quantity** and the details the customer gave. To finish one:
1. **Take** it, then talk to the customer and the provider.
2. **Edit**, fill in **Agreed date and time**, **Save changes**. The customer sees this time on the site. Send the price and other details yourself on WhatsApp or by message.
3. Set the status to **confirmed**, later **completed**. A booking still **requested** after 4 hours is cancelled automatically the next time you or a manager open this tab.
4. To cancel, choose **cancelled**. The count goes back to the entry automatically.

### 4.10 Availability
1. **Availability** tab. **Approve** or **Reject** entries from providers. A request that repeats for several days is approved or
   rejected in one click.
2. **Add availability** to create your own entries (live at once), for a provider or as a **General pool**, with an optional repeat.
3. **Details** shows the bookings against an entry. **Change counts** corrects a mistake. **Delete** works only with no bookings.

### 4.11 Earnings (payouts)
1. **Earnings** tab. Optionally pick a **From** and **To** date and press **Show**.
2. For each provider you see delivered item orders, what they **earned** (their own price times quantity, never the service charge),
   what you recorded as **paid** in the range, and what is **still to pay**. **Export CSV** saves it.
3. Pay the provider yourself, then record it under Providers, **Details**, **Add payment**.

Only orders marked Delivered after this version was uploaded are counted. Older orders have no earnings record.

### 4.12 Reports
1. **Reports** tab. Choose a report, set **From** and **To** (the first of this month to today is filled in), and press **Show**.
2. **Export CSV** saves the table for a spreadsheet. **Print or save as PDF** opens the browser's print window. Choose "Save as PDF" as the printer.
3. The reports:
   - **Sales by day, by area, by provider, by service:** delivered orders, with items, delivery, total, paid online, cash on delivery,
     what the providers earned and the service charge (the item amount minus the providers' earnings, GST included).
   - **Refunds:** orders that were cancelled after payment, with their refund status.
   - **GST summary by month:** from the invoices, by month and GST rate: taxable value, CGST, SGST, IGST and invoice total.
   - **Bookings by service and area, Orders by area:** counts only. Managers see these two for their own areas.
4. Each report reads at most the newest 2000 records. If a note under the table says so, choose a shorter date range.
5. Orders delivered before this version was uploaded have no provider earnings recorded, so their service charge shows as the
   whole item amount. A note under the table says this when it applies.

### 4.13 Activity log
1. **Activity** tab (master only). Dates default to the last 7 days. Press **Show**.
2. Filter by person or kind of change, or search the details. **Export CSV** saves the list.
3. What is recorded: booking edits and cancellations, provider verification, active switch, rating and payments, listing and availability
   approvals, rejections and changes, order status and delivery charge changes, refunds and invoices, enquiry updates, settings and
   GST settings, locations and managers.
4. Details such as names, phone numbers and notes are not copied into the log. It says which field changed.
5. Entries are written by the dashboard pages. A change made directly in the Firebase console is not recorded, and the automatic cancellation of old booking requests is recorded under the person who opened the Bookings tab.
6. Entries older than 12 months are deleted when you open this tab.

### 4.14 Backups
Press **Download backup** in the Settings tab once a week and keep the file safe. See section 15.

---

## 5. Manager: daily tasks

1. Sign in at `login.html` with Google (the email the master added), then click **Manager** in the menu.
2. The line under the title shows your cities and areas. You see only records there.
3. **Bookings, Providers, Listings, Orders, Enquiries, Availability** work as in section 4.5 to 4.10. You can also press **Issue invoice** on orders in your areas. Settings, Locations, Managers and Earnings are for the master only.
5. **Reports** shows two reports for your cities and areas: bookings by service and area, and orders by area (counts only).
6. If a page says the account has no access, the email is not the one the master added, or it is not a Google account.

---

## 6. Providers

1. Sign up at `https://dwaarseva.com/provider-login.html` and fill in the profile. Tick every area you work in.
   Save. Wait for verification, then switch **Active** on.
2. **My listings > Add a listing.** Name, description, **your price in whole rupees**, 2 to 5 photos, the area, and the exact pickup
   spot on the map (private). Food: Veg or Non-veg and portion. Items: New or Used. Flats and land: sale or rent, type, bedrooms, size.
   Food and items: how many hours customers can cancel after ordering.
3. A manager approves it. You see on your dashboard when it is approved or rejected. You see your price and the price customers see.
4. **My availability** (any service): add the date, time window, area, how many are available, with an optional repeat for up
   to 30 days. A manager approves or rejects the whole repeat in one click.
5. **Orders for my items**: check this list for new orders (there are no emails). You see items, quantity and portion only. Set the **pickup time** and the
   **expected delivery time** and press **Save times**. The customer sees the delivery time. Dwaarseva handles delivery.
6. You never see customer details, and customers never see yours.

---

## 7. Customers

1. **Food, items, flats and land:** click the service card on the home page.
   - Food and items: **Set my location** (search your address or tap the map to drop the pin), **Save location**. You see only
     items within 10 km. Pick a quantity (up to 10) and **Add to cart**.
   - Flats and land: filter, then **Enquire**. Our team will call you.
2. **Cart:** fill in name, phone, an optional email (kept with the order), full address, city and area, and place the pin.
   Choose **Cash on delivery** (you pay the delivery person in cash or by UPI), then **Place order**.
   - The delivery charge is worked out exactly when you place the order, and you see the final total before you pay.
3. **My orders** shows the status, the payment, the expected delivery date and time once the provider sets it, **Cancel order** while it is
   allowed, and **View invoice** after delivery.
4. **Every other service** (nursing, cabs, plumber, electrician and so on): click the service card to see **who is available**.
   Choose your city and a date, pick a quantity, **Book now**. Our team calls you to agree the time and the price. You can cancel from
   **Your recent bookings** until 8 hours before the start. **Send a request instead** opens the normal booking form.

5. **Language:** use the box at the top right (English, हिन्दी, ಕನ್ನಡ). The page reloads in that language and remembers your choice.
   Text typed by providers (item names and descriptions) stays as they typed it.
6. **Cook and maid** are booked **monthly**. The plan box shows only Monthly. Choose the date and time you want it to start, and our team will
   agree the details with you.

---

## 8. Changing the website

### Add, rename or remove a service
Edit the `services` list in `config.js`. One entry updates the home cards, booking form, provider forms and admin filters.
An item service needs `kind: "item"` and an `itemType` (`food`, `item` or `property`). A service that asks for extra details in
availability needs `availType` (`nursing`, `cab` or `airport`). Keep names unchanged once records exist.

### Add another master admin
1. Add the email to `adminEmails` in `config.js`.
2. Add it to the `isMaster()` function in the Firestore rules and publish.

### Change prices and delivery rules
Use the **Settings** tab. No code change is needed.

### Change a translation or add a language
1. Open `lang-hi.js` (Hindi) or `lang-kn.js` (Kannada). Each line is `"English text": "translation",`.
2. Change the part after the colon. Keep the English text exactly as it appears on the page, and keep `{0}`, `{1}` in the translation.
3. Upload the file to GitHub. Text with no line in the file simply shows in English.
4. To add a sentence that is new on a page, add a new line with the English text exactly as shown.
5. The longer source list is `c:\D_Drive\dwaarseva-tools\i18n\phrases.txt`. It is not uploaded. Running `python build_lang.py` in that folder
   rebuilds both files from it. You do not need it if you edit the two files directly.

### Plans for a service
In `config.js`, a service with `plans: ["Monthly"]` offers only those plans on the booking forms (Cook and Maid have it). Remove it to offer all plans.

---

## 9. Test checklist (after publishing the rules and uploading the files)

**Stages 1 to 3**
1. Open https://dwaarseva.com with **Ctrl+F5**. 16 service cards show. Food, Buy and sell and Land/Flat open `items.html`; the others open `availability.html`.
2. As master: add a city (with its state) and two areas in **Locations**. Save **Settings** once.
3. As a provider (second Google account): sign up, tick an area, save. As master: verify and mark the provider active.
4. Provider: **Add a listing** (food), 2 photos, price 100, mark the pickup pin. It shows **Waiting for approval**. It appears in the master's Listings tab.
5. Master: **Listings**, Review. The customer price is 115. Approve. The provider sees it as approved.
6. Guest (private window): open Home-made food, set a location within 10 km of the pin. The item shows 115. Add 2 to the cart.
7. As master: **Availability**, **Add availability** (Nursing, tomorrow, 8:00 to 20:00, 3 available, General pool). As a guest book 2: the entry shows 1 left. Cancel it: back to 3.
8. As a manager (third account) assigned to a different area: confirm they do not see records from other areas.

**Stage 4 (free plan)**
9. Firebase console: the plan at the bottom of the left menu says **Spark**. There is nothing under **Functions**, and that is correct.
10. **Cash order:** as a guest, add the item, choose **Cash on delivery**, fill in the details and place the order. It says placed.
    **My orders** shows it. As master, the **Orders** tab shows it as Placed. As the provider, the order shows the items only, with no customer details.
11. **Price check:** in the order's **Details**, the Check list says "Prices and totals look correct".
12. **Cancel:** cancel the order from **My orders**. Its status is Cancelled in the Orders tab and in the provider's list.
13. **Invoice waiting:** place another order. As master, mark it **Out for delivery**, then **Delivered** before filling in Settings, Invoices.
    The page says the invoice is waiting and why. Fill in the rates, codes and the seller state, and set the city's state in **Locations**.
    Press **Issue pending invoices**: it issues `DW/2026-27/000001`.
14. **Invoice on delivery:** place a third order and mark it Delivered. The page says "Delivered. Invoice DW/2026-27/000002 issued."
    **My orders** shows **View invoice**. Open it and print it. Check the total matches the order, and that CGST and SGST show for a Karnataka city.
15. **Earnings:** the **Earnings** tab shows the provider with the delivered orders and the provider's own price times quantity.
    If an order's details say "Provider earnings: Not recorded yet", press **Calculate earnings** as master.
16. **Delivery charge:** change the delivery charge in an order's details and save. The total changes. Mark it Delivered: the invoice total matches the new total.
17. **Auto-cancel:** make an availability booking and leave it **requested**. Open the **Bookings** tab after 4 hours: it is cancelled and the count returns.
    To test sooner, set `autoCancelHours` in `config.js` to `0.02` (about a minute), upload it, wait, then open the Bookings tab. Set it back to 4.
18. **Backup:** as master, **Settings**, **Download backup**. A file `dwaarseva-backup-<date>.json` downloads and the message lists no problems.

**Stage 5**

19. **Language:** open the home page and use the box at the top right. Choose हिन्दी: the page reloads in Hindi, including the menu, service cards and footer.
    Open Booking, Cart, My orders and a Nursing availability page: all show Hindi. Choose ಕನ್ನಡ and repeat. Choose English to go back. Reload: the choice is remembered.
    Type नर्स in the chat window: it replies about nursing.
20. **Monthly only:** open the booking page and choose Cook. The Plan box shows only Monthly, and a note appears. Choose Plumber: all four plans are back.
    On the home page quick form do the same. Book a Cook from the availability list: the booking shows plan Monthly in the admin Bookings tab.
21. **Reports:** as master, open **Reports**, choose Sales by day and the month, and press **Show**. After a few delivered orders the numbers should match
    the orders: Items plus Delivery equals Total, and Paid online plus Cash equals Total. Check the GST summary total against your invoices.
    Press **Export CSV** and **Print or save as PDF**. As a manager, open Reports: only the two count reports are listed.
22. **Activity log:** as master, change a booking's status, approve a listing and save the settings. Open **Activity**, press Show: you see each change with your
    email and the time. Sign in as a manager, make one change, and check it appears under their email. Check no phone numbers appear.

---

## 10. Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| "Could not place the order" | The new rules are not published (3.2), **Anonymous** sign-in is off (3.1), or `lite.js` was not uploaded |
| "Missing or insufficient permissions" when marking an order Delivered | The new rules are not published, or the order is outside your areas |
| Invoice does not appear after Delivered | Invoices are off or the city has no state. Open the order's details: it says why. Fix it, then **Issue invoice** |
| Provider earnings show 0 for a delivered order | The person who marked it could not read the provider's price (the listing is in another manager's area). As master, open the order details and press **Calculate earnings** |
| A booking request was not cancelled after 4 hours | The cancelling happens when the master or a manager opens the Bookings tab. Open it |
| "Could not load listings" or "Missing or insufficient permissions" | New rules not published (3.2) |
| Item list says set your location | Press **Set my location**, then **Save location** |
| A listing stays hidden after approval | The provider is not verified and active |
| Map does not appear | `vendor/leaflet/leaflet.js` was not uploaded |
| Guest order or enquiry fails | **Anonymous** sign-in is not enabled (3.1) |
| The language box does nothing or the page stays English | `i18n.js`, `lang-hi.js` or `lang-kn.js` was not uploaded, or the old page is cached. Upload all three and press Ctrl+F5 |
| Part of a page stays in English | That text has no line in `lang-hi.js` or `lang-kn.js` yet (section 8). Add one |
| Hindi or Kannada letters look like boxes | The device has no font for that script. Most phones and Windows computers do. Update the device |
| Cook or Maid still shows all plans | `config.js` was not uploaded (it holds the `plans` setting), or the page is cached |
| The Reports or Activity tab is empty or shows an error | The new rules are not published (3.2). The Activity tab is also empty until someone makes a change |
| Reports show far fewer orders than expected | Orders delivered before this version was uploaded are counted by their last update date. Also check the 2000-record note |
| Service charge in a report looks too high | Some delivered orders have no provider earnings recorded. A note under the report says this. Use **Calculate earnings** in the order details |
| The activity log is missing a change | It was made in the Firebase console or by a customer. Only dashboard changes by the master and managers are logged |
| Old page still shows after upload | Press Ctrl+F5. On phones clear the site data in Chrome settings |
| Garbled characters (for example `â‚¹`) | A file was saved with the wrong encoding. Save it as UTF-8 |

---

## 11. Limits to know about
- **There is no backend.** Everything runs in the browser, on the free plan. Orders, invoices, delivery records and automatic cancelling
  happen in the browser of the customer or of the person using the admin page.
- **Prices are not enforced by a server.** The rules check an order's shape and total, but a technical user could place an order with a
  wrong item price. The **Check** list in the order details flags it. Look at it before you deliver.
- **The delivery charge is an estimate** from approximate pickup areas. Staff can correct it in the order details.
- **No online payment, no refunds, no automatic emails.** They need the paid Blaze plan (section 14).
- **Invoices:** one invoice per delivered item order, issued in the name of DWAARSEVA for the full amount, with delivery on its own
  line. Please confirm the GST treatment with your CA. Service bookings (plumber, nursing and so on) are paid offline and get no invoice.
- **Earnings** count only orders marked Delivered after this version was uploaded. "Paid" counts every payment record for that provider in the date range.
- **Availability bookings** are not paid online. Payment is arranged by the manager.
- **Auto-cancel** runs when staff open the Bookings tab, so a request can stay open past 4 hours if nobody opens it.
- **Times** in availability use the time zone of the device that creates them. Use a device on Indian time.
- **Count rules, order rules and the 8-hour limit** are checked by Firestore, and the rules cannot be tested from here. Test them (section 9).
- **The 8-hour limit** is in `config.js` (`cutoffHours`) and in the Firestore rules. Change both together.
- **Free map services are for light use.** OpenStreetMap limits heavy traffic.
- **Photos are stored inside Firestore** (each about 100 KB). A listing holds up to 5.
- **Translations are drafts.** They were written by a person who is not a native speaker and have not been checked by one. Please have them read.
  Dates, times and amounts stay in English numerals and letters. The admin and provider pages stay in English.
- **Reports read the newest 2000 records** of each kind and count orders by delivery date. Large months need a shorter date range.
- **The activity log is written by the dashboard pages.** It does not record changes made in the Firebase console.
- **Backups are manual.** Nothing is saved between two downloads. A backup file holds personal details, so keep it private. Restoring is a technical job (section 15.4).

---

## 12. Costs (approximate, check current prices)
- GitHub Pages: free. Domain: yearly fee to your registrar. Maps: free. Firebase (Spark plan): free, no card.
- The free Firestore allowance is about 50,000 reads, 20,000 writes and 20,000 deletes a day and 1 GiB of storage (check Google's current numbers).
  On the free plan, when a limit is passed Firestore stops working until the next day. It never sends a bill. Photos are stored inside Firestore,
  so storage is the number to watch as providers add listings.
- **The activity log and the earnings and reports pages** read from Firestore, which has a free daily allowance. A very busy month of reports
  can use a few thousand reads.

---

## 13. Security notes
- Rules, not the page, protect the data. Hiding a button is never enough. Every action is checked in `SETUP.md`.
- **Never put a password or a secret key in any file or in a chat.** The free-plan version needs none. The Firebase web keys in `config.js` are public by design.
- Provider details never appear to customers, and customer details never appear to providers.
- Do not collect full Aadhaar numbers. The provider form asks for the last 4 digits only.
- The service charge percentages are visible only to staff.
- Keep two-step verification on for the master Google account, every manager account and the Gmail sender account.
- `privacy.html` mentions OpenStreetMap, Gmail, Razorpay and invoices. Review it before launch and remove what you do not use (Razorpay and Gmail emails are not used on the free plan).

---

<!-- BACKEND-GUIDE-START -->
## 14. Paid-plan backend (NOT used now): how to deploy it later

> **You do not need this section.** The website runs on the free plan without it, and deploying it needs the paid **Blaze** plan and a card.
> It is kept for the day you want online payment (Razorpay), refunds and automatic emails. Before you do that, ask for the website changes
> that switch the cart and the admin page back to the backend, because the website now does these jobs in the browser (`lite.js`).

There are two ways to deploy. Pick one:

| | Option A: Cloud Shell in your browser | Option B: another Windows computer |
|---|---|---|
| Installs anything? | **No.** Everything runs in a browser tab | Yes: Node.js and the Firebase tool, on that computer |
| Best for | You do not want to install anything | You will change the backend often |
| Steps | Section **14.A**, then 14.8 to 14.12 | Sections 14.0 to 14.12 |

Either way you also do the browser-only parts: Blaze plan (14.3), Razorpay keys (14.4), Gmail app password (14.5), the webhook
(14.9) and the website switch-on (14.10). You deploy once, and again only when the backend code changes.

### Razorpay keys: where each one goes (please keep this note)
| Value | What it is | Where it goes |
|---|---|---|
| **Key ID** (starts `rzp_test_` or `rzp_live_`) | Public identifier | The website's `config.js` (`razorpayKeyId`) **and** the backend file `functions\.env` |
| **Key Secret** | Private password for your Razorpay account | **Only** Firebase's secret store: `firebase functions:secrets:set RAZORPAY_KEY_SECRET`. Never in a file, never in chat |
| **Webhook secret** | A long random text you invent. Razorpay uses it to sign its messages | **Only** Firebase's secret store: `RAZORPAY_WEBHOOK_SECRET`, and the same text pasted into Razorpay's webhook form |
| **Gmail app password** | 16-character password for sending email | **Only** Firebase's secret store: `GMAIL_APP_PASSWORD` |

**Going live later:** swap the Key ID in both places, set the live Key Secret again, set the live webhook secret again, add the live
webhook in Razorpay's Live mode, and redeploy (section 14.11). Start in test mode.

### 14.A Option A: deploy with Google Cloud Shell (nothing to install)
Cloud Shell is a command window that runs inside your browser. According to Google's documentation it comes with the Firebase tool
and Node.js already installed, and when you open it from the Firebase console it is already signed in with your Google account.
Do 14.3, 14.4 and 14.5 first (Blaze plan, Razorpay test keys, Gmail app password). They are browser steps and do not need any tool.

**A1. Get the zip file.** On the computer that has the website files, the backend is packed as `c:\D_Drive\dwaarseva-backend.zip` (about 32 KB, no
secrets inside). If you ever need to make it again, open PowerShell in `c:\D_Drive` and run:
```powershell
tar -a -cf dwaarseva-backend.zip -C c:\D_Drive\dwaarseva-backend .
```
`tar` is built into Windows 10 and 11, so nothing is installed.

**A2. Open Cloud Shell.**
1. Go to https://console.firebase.google.com and open the project `dwaarseva-3afef`.
2. In the left menu click the **Cloud Shell** (terminal) icon. A terminal opens at the bottom of the page.
3. Click the **open in new window** icon at the top right of that panel. You get the full Cloud Shell, which has a menu for uploading files.
4. Test it:
   ```bash
   firebase projects:list
   ```
   You should see `dwaarseva-3afef`. If it says you are not signed in, run `firebase login --no-localhost`, open the link it prints,
   sign in, copy the code back into the terminal, and try again.

**A3. Upload and unpack the zip.**
1. In the Cloud Shell window click the three-dot **More** menu, then **Upload**, choose `dwaarseva-backend.zip`, and wait for it to finish.
2. In the terminal:
   ```bash
   unzip -o dwaarseva-backend.zip -d dwaarseva-backend
   cd dwaarseva-backend
   firebase use dwaarseva-3afef
   ```

**A4. Your settings and secrets.**
1. Check the region (14.2). The default `asia-south1` is correct for a Mumbai database. If yours is different, edit it with
   `nano functions/config.js` (change `REGION`, save with Ctrl+O then Enter, leave with Ctrl+X) and change `functionsRegion` in the website's `config.js` to match.
2. Put your Razorpay **Key ID** (not the secret) in the settings file. Replace the example text with your own `rzp_test_...` Key ID:
   ```bash
   printf 'RAZORPAY_KEY_ID=rzp_test_yourKeyIdHere\n' > functions/.env
   ```
3. Make the webhook secret. This prints a random text. **Copy it and keep it**, because you need the same text again in Razorpay (14.9):
   ```bash
   openssl rand -hex 16
   ```
4. Store the three secrets. Each command asks you to paste a value. Nothing is shown while you paste, and Ctrl+Shift+V pastes. Press Enter after each:
   ```bash
   firebase functions:secrets:set RAZORPAY_KEY_SECRET
   firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET
   firebase functions:secrets:set GMAIL_APP_PASSWORD
   ```
   `RAZORPAY_KEY_SECRET` is the Key Secret from Razorpay. `RAZORPAY_WEBHOOK_SECRET` is the random text from step 3.
   `GMAIL_APP_PASSWORD` is the 16-character password from 14.5. If it asks to enable the Secret Manager API, answer **Y**.
   Never paste the Key Secret into a chat or a file.

**A5. Deploy.**
```bash
cd functions
npm install
cd ..
firebase deploy --only functions
```
- The first deploy takes several minutes. Answer **Y** if it asks to enable APIs. If it asks how many days to keep old container images, type `1`.
- "Permission denied" about the Eventarc service agent on the first deploy is normal. Wait 3 to 5 minutes and run `firebase deploy --only functions` again.
- A warning that the Node version differs from 22 can be ignored.
- At the end it lists every function with a web address. **Copy the address of `razorpaywebhook`.**

**A6. Carry on** with 14.8 (publish the Firestore rules), 14.9 (webhook in Razorpay), 14.10 (switch the website on) and 14.11 and 14.12.

**Later changes with Cloud Shell:** your uploaded files stay in Cloud Shell's storage, but the session closes when idle. To change the
backend, make a new zip (A1), upload it again (A3, unzip with `-o` to overwrite), run `firebase use dwaarseva-3afef`, and
`cd functions` then `npm install` then `cd ..` then `firebase deploy --only functions`. The secrets and `functions/.env` are kept only if you
did not delete the folder. If you did, repeat A4 steps 2 and 4 (secrets stay stored in Firebase, so you can skip step 4 unless you want to change them).

### 14.0 What you need (Option B)
- The folder `c:\D_Drive\dwaarseva-backend` copied to the other computer (zip it, then copy by USB drive or a cloud drive).
  It contains `functions`, `firebase.json`, `.firebaserc`, `firestore.rules` and `DEPLOY.md`.
- The Google account that owns the Firebase project `dwaarseva-3afef`.
- A Razorpay account (test mode is enough to start).
- A credit or debit card for the Firebase Blaze plan.
- The Gmail account `dwaarseva@gmail.com` (to make an app password).

### 14.1 Install the tools (once, Option B only)
1. Go to https://nodejs.org and install the **LTS** version of Node.js (version 22 or newer). Accept the defaults.
2. Open **PowerShell** (Start menu, type PowerShell). Check:
   ```powershell
   node --version
   npm --version
   ```
   Both should print version numbers.
3. Install the Firebase tool:
   ```powershell
   npm install -g firebase-tools
   firebase --version
   ```
   If PowerShell says "running scripts is disabled on this system", run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`, press Y, and try again.
4. Sign in:
   ```powershell
   firebase login
   ```
   A browser opens. Sign in with the Google account that owns the Firebase project and allow access.

### 14.2 Check the region
Cloud Functions must be in the same region as your Firestore database.
1. Firebase console, **Firestore Database**, **Data** tab. The location is shown at the top (for example `asia-south1 (Mumbai)`).
   You can also see it in **Project settings > General > Default GCP resource location**.
2. If it is **asia-south1**, change nothing. Otherwise open `functions\config.js`, change `REGION` to a matching region
   (for a US multi-region database use `us-central1`, for the European one use `europe-west1`), and change `functionsRegion` in the
   website's `config.js` to the same value.

### 14.3 Switch the project to the Blaze plan
1. Firebase console, bottom of the left menu, **Spark** (the plan name), **Upgrade**.
2. Choose **Blaze**, add your card, confirm. The free allowance stays. You pay only for use above it.
3. **Set a budget alert** so a surprise bill cannot grow: in the Firebase console go to **Usage and billing > Details and settings**,
   open the link to Google Cloud billing, choose **Budgets and alerts**, create a budget (for example 500 rupees a month) and
   tick email alerts.

### 14.4 Razorpay (test mode)
1. Open https://dashboard.razorpay.com and switch the toggle at the top to **Test Mode**.
2. **Account and Settings > API Keys > Generate Test Key.** Copy the **Key Id** (`rzp_test_...`). The **Key Secret** is shown only
   once: copy it into a safe place (a password manager). Do not paste it into any file or chat.
3. In the settings, make sure **payment capture** is **Automatic** (the code also captures a payment that is only authorized).
4. The webhook comes later (14.9), after the functions have a web address.
(Menu names in Razorpay can change a little. Search the dashboard for "API keys" and "Webhooks" if you cannot find them.)

### 14.5 Gmail app password
1. Sign in to the `dwaarseva@gmail.com` Google account, then **Manage your Google Account > Security**.
2. Turn on **2-Step Verification** if it is off.
3. Search the page for **App passwords**, create one named `Dwaarseva functions`, and copy the 16-character password (spaces do not matter).
   If App passwords is not offered, 2-Step Verification is not on, or the account is under a policy that blocks it.

### 14.6 Prepare the folder and the secrets (Option B; Option A does this in A4)
1. In PowerShell go to the backend folder you copied, for example:
   ```powershell
   cd C:\path\to\dwaarseva-backend
   firebase use dwaarseva-3afef
   ```
2. Create the settings file and put your Key ID in it:
   ```powershell
   Copy-Item functions\.env.example functions\.env
   notepad functions\.env
   ```
   Change the line to `RAZORPAY_KEY_ID=rzp_test_yourKeyIdHere`, save, and close Notepad.
3. Make a webhook secret. This prints a random 32-character text. Copy it:
   ```powershell
   -join ((48..57)+(65..90)+(97..122) | Get-Random -Count 32 | ForEach-Object {[char]$_})
   ```
4. Store the three secrets. Each command asks you to paste a value (nothing is shown as you paste). Press Enter after each.
   ```powershell
   firebase functions:secrets:set RAZORPAY_KEY_SECRET
   firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET
   firebase functions:secrets:set GMAIL_APP_PASSWORD
   ```
   - `RAZORPAY_KEY_SECRET`: the Key Secret from 14.4.
   - `RAZORPAY_WEBHOOK_SECRET`: the random text from step 3 (keep a copy, you need it again in 14.9).
   - `GMAIL_APP_PASSWORD`: the 16-character password from 14.5.
   If it asks to enable the Secret Manager API, answer **Y**.

### 14.7 Install and deploy the functions (Option B; Option A does this in A5)
```powershell
cd functions
npm install
cd ..
firebase deploy --only functions
```
- The first deploy takes several minutes. If it asks to enable APIs, answer **Y**.
- If it asks how many days to keep old container images, type `1` and press Enter.
- If it says "Permission denied" about the Eventarc service agent, wait 3 to 5 minutes and run the deploy again. That is normal on the first deploy.
- If it complains about the region, redo 14.2.
- At the end it lists every function and a web address for each. **Copy the address of `razorpaywebhook`.**

### 14.8 Publish the Firestore rules
Use the same way as before: paste the rules from `SETUP.md` into **Firestore Database > Rules** and press **Publish**.
(The file `firestore.rules` in the backend folder is identical.) Do **not** run `firebase deploy --only firestore`. If you prefer the
command line, use only `firebase deploy --only firestore:rules`.

### 14.9 Tell Razorpay about the webhook
1. Razorpay dashboard (still in Test Mode), **Account and Settings > Webhooks > Add New Webhook**.
2. **Webhook URL:** the `razorpaywebhook` address you copied in 14.7.
3. **Secret:** the same random text you stored as `RAZORPAY_WEBHOOK_SECRET`.
4. Tick the events **payment.captured**, **order.paid** and **payment.failed**. Save.

### 14.10 Switch the website on
1. In the website's `config.js` set `razorpayKeyId: "rzp_test_yourKeyIdHere"` (the Key ID, never the secret) and check `functionsRegion`.
2. Upload `config.js` and the other Stage 4 website files to GitHub (section 3.3).
3. In the admin Settings tab, press **Save settings**, and fill in **Invoices (GST)** (section 4.4).
4. Follow the Stage 4 tests in section 9.

### 14.11 Going live
1. Finish Razorpay's account activation (KYC), then switch the dashboard to **Live Mode** and generate a **Live Key**.
2. Change `RAZORPAY_KEY_ID` in `functions\.env` to the live Key ID (`rzp_live_...`).
3. Set the secrets again with the live values: `firebase functions:secrets:set RAZORPAY_KEY_SECRET` (live secret) and create a new webhook in
   **Live Mode** (14.9) with its own secret, then `firebase functions:secrets:set RAZORPAY_WEBHOOK_SECRET`.
4. `firebase deploy --only functions`.
5. Change `razorpayKeyId` in the website's `config.js` to the live Key ID and upload it.
6. Make one small real payment, then refund it from the Orders tab to check everything.

### 14.12 Later changes
- After changing anything in `functions\`, run `firebase deploy --only functions` again.
- To see what the backend did, or why something failed: Firebase console, **Functions**, **Logs**, or `firebase functions:log`.
- To change the master admin email, the 15-minute payment limit, the 4-hour auto-cancel time or the region, edit `functions\config.js` and redeploy.
- The backend writes small records named `_events` (to avoid sending an email twice). They are harmless. You can add a Firestore TTL policy on the
  `expireAt` field of `_events` to clear them automatically.

<!-- BACKEND-GUIDE-END -->

---

## 15. Backups (free plan)

### 15.1 What a backup is
Google's automatic daily backups need the paid plan, so the website has a button instead. **Download backup** saves one file with
everything in the database: bookings, orders, invoices, listings, providers (with their private details and payment records),
locations, managers, settings, availability and the activity log. It does not hold sign-in accounts.

### 15.2 Take a backup (once a week)
1. Sign in as master and open `admin.html`, then the **Settings** tab.
2. Scroll to the **Backup** box and press **Download backup**. Wait for the message "Backup downloaded".
3. The file is named `dwaarseva-backup-YYYY-MM-DD.json`. It is saved in your Downloads folder.
4. If the message lists parts that could not be read, send it to me.

### 15.3 Keep the files safely
1. Move the file out of Downloads to a folder only you can open, for example a private Google Drive folder.
2. Keep the last 10 files and delete older ones, as you said you want 10 days of history. With weekly files that is about 10 weeks.
3. The file contains personal details (names, phones, addresses, ID and bank details). Never email it or share the folder.

### 15.4 Restoring
There is no restore button. If data is ever lost, send me the newest backup file and ask for help. A short script can read the file
back into Firestore. Nothing between two downloads is saved anywhere else, so download before any big change (for example before
you upload new rules or website files).

### 15.5 Clean-up of old records
The activity log deletes its own entries older than 12 months whenever the master opens the **Activity** tab. Nothing else needs cleaning up on the free plan.

---

## 16. Android app: the steps (nothing is built yet)
You have an installable web app already. These steps wrap it as a real Android app with **PWABuilder**, which is free to use. Google Play
charges a one-time developer fee (about 25 US dollars when this was written, check Google's current fee). Sharing the finished file
directly with people costs nothing.
Before you start: the site must be live on `https://dwaarseva.com`, open the home page on your phone and check that the install option shows.

1. **Check the site.** Open https://www.pwabuilder.com, paste `https://dwaarseva.com` and press **Start**. It scores the manifest, the service worker
   and the icons. Fix anything it marks in red (tell me, and I will fix it in the files).
2. **Package for Android.** Click **Package for stores**, choose **Android**, and fill in:
   - **Package ID:** `com.dwaarseva.app` (this can never change after you publish)
   - **App name:** Dwaarseva, **Short name:** Dwaarseva
   - **Signing key:** choose **New** and let PWABuilder make it
   Then press **Generate**.
3. **Download the zip.** It holds the app file for testing (an `.apk`), the file for the Play Store (an `.aab`), the **signing key**, a
   file with the key's details, and a file called `assetlinks.json`.
4. **Keep the signing key and its password safe**, in two places (a password manager and an offline copy). You need the same key to
   publish every future update. If you lose it, you cannot update the app.
5. **Publish `assetlinks.json` on the website.** Without it the app shows a browser address bar. Upload it to the repository at
   `.well-known/assetlinks.json`. GitHub Pages hides folders that start with a dot unless the repository also has an empty file named
   `.nojekyll` at its root: create that file too (Add file, Create new file, name it `.nojekyll`). After 1 to 2 minutes
   `https://dwaarseva.com/.well-known/assetlinks.json` must open in a browser.
6. **Test.** Copy the `.apk` to an Android phone, open it, allow installing from this source, and install. The app should open full screen
   with no address bar. If a bar shows, the `assetlinks.json` step is not right.
7. **Publish on Google Play (optional).** Create a Google Play developer account (one-time fee), create the app, and upload the `.aab`.
   Play asks for a privacy policy link (`https://dwaarseva.com/privacy.html`), screenshots and a short description.
   If Play re-signs the app with its own key, add the fingerprint it shows (App integrity, App signing) to `assetlinks.json` as well.
8. **Updates:** website changes appear in the app by themselves. Only a change to the app shell (icon, name, package) needs a new package.
PWABuilder's screens change from time to time, so a button may have a different name. The steps stay the same.

---

## 17. Translations: how they work and how to review them
- `i18n.js` adds the language box and swaps text on the customer pages. `lang-hi.js` and `lang-kn.js` hold the translations.
- Each line is `"English text": "translation",`. Lines near the end that contain `{0}` are sentences with a changing part,
  for example `"Cart ({0})": "कार्ट ({0})"`.
- To review: open the page in each language and read it. Fix wrong or awkward lines in the two files and upload them.
- Text with no line in the file stays in English. That is by design: nothing breaks.
- Not translated on purpose: admin and provider pages, invoices (a legal document), emails, privacy policy, text typed by providers,
  the brand name, social media names, and dates and times.
