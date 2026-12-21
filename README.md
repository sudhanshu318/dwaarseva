# Dwaarseva website

Home services for apartments and communities: https://dwaarseva.com

It is a static site (plain HTML, CSS and JavaScript) hosted on GitHub Pages. Login, bookings, providers, locations,
managers, listings, orders and enquiries use Firebase (Authentication and Firestore). It can also be installed on a
phone as an app (PWA).

> Keep `SETUP.md` open next to this file. `SETUP.md` has the Firestore rules to paste into Firebase.
> This README has the step-by-step guide for every task.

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
- **Item services** now have their own pages instead of the booking form:
  Home-made food, Buy and sell (reused and home-made items), Land/Flat for Sale/Rent.
- **Providers add listings** from their dashboard: name, description, price, 2 to 5 photos, area, a private pickup pin,
  and for food, veg or non-veg and portion; for items, new or used; for property, sale or rent, type, bedrooms and size.
- **A manager or the master approves every listing.** Any edit sends it back for approval.
- **Customers see one price**: the provider's price plus the service charge (food 15%, items 10%, land and flat 2%),
  GST included, rounded up to the next whole rupee. The percentage is never shown. Providers see their own price and
  the price customers see.
- **Customers only see listings that can be delivered**: within 10 km of the delivery location they set on the map.
- **Cart and checkout**: several items in one cart, maximum 10 of each item, cash on delivery. One delivery charge per
  order, from the farthest pickup: free up to 5 km, 25 rupees from 5 to 10 km, not deliverable beyond 10 km.
- **Providers see only what to prepare** (item, quantity, portion) and never any customer detail. They set the pickup
  time and the expected delivery time. The customer sees the expected delivery time under **My orders**.
- **Customers cannot see provider details.** Dwaarseva delivers.
- **Flats and land are enquiry only.** The customer leaves a name and phone. Managers in the property's area and the
  master see it and reach out. Providers never see the enquiry.
- **Cancellation**: the customer can cancel while the order is Placed or Confirmed and before the cancellation time
  (default 24 hours, each listing can set its own). Refunds do not apply yet because payment is cash on delivery.
- **Maps are free**: Leaflet and OpenStreetMap, no account or card. Distance is straight-line from latitude and longitude.
- **Settings tab (master)**: edit the service charges, delivery distances, delivery charge and default cancellation time.
- **Order statuses**: Placed, Confirmed, Out for delivery, Delivered, Cancelled. Managers and the master change them.

### Stage 3 (this release): availability
- **Every non-item service now shows who is available**: nurses, cabs (outstation and airport), maids, cooks, drivers,
  delivery, labour, party and kitchen helpers, plumbers, electricians, AC technicians and other home services.
  Clicking a service card on the home page opens `availability.html`.
- **An entry** is one service, one area, one date, one time window (start and end time) and a count of people or cars.
  Entries can repeat for the next 1 to 30 days. Nursing entries carry the type of care (General, Elderly care,
  Post-surgery, Baby care, ICU) and shift (Day, Night, Few hours, 24 hours). Cab entries carry vehicle type and seats,
  and airport cab entries also carry the airport name.
- **Who adds entries**: a provider, for any service. A manager or the master can also add entries, either for a
  particular provider or as a general pool ("5 plumbers in Whitefield") with nobody named.
- **Approval**: a provider's entry needs a manager's approval. A manager's or master's entry is live at once. An entry is
  shown to customers only when it is approved and its provider is verified and active (a general pool has no provider).
- **Customers** see entries for their whole city, with their own area first: date, time window, area and how many are
  left. **No prices and no provider details are shown.** They choose a quantity (never more than what is left) and press
  **Book now**, or press **Send a request instead** to use the booking form without using up any count.
- **A booking uses the whole window.** It is "Requested" until a manager confirms it. The count drops at once. The manager
  talks to the customer and the provider, agrees the exact time, and enters it as the **agreed date and time** in the
  booking. The customer sees that time on the site. The price and anything else are sent by the manager on WhatsApp
  or by message. They are not shown on the site.
- **Cancelling**: the count goes back up. Customers can book and cancel until 8 hours before the entry starts. After that
  only a manager can cancel (the count still goes back).
- **Providers** see each of their entries with how many are booked and left, and the agreed time. They never see customer
  details. The manager passes on what they need.
- **Extra details** collected at booking: cabs ask for pickup address, drop or destination and number of passengers.
  Nursing asks for patient name and age, care needed and number of days.

### Coming next
| Stage | Content |
|---|---|
| 4 | Online payment with Razorpay (Cloud Functions, Firebase Blaze plan), automatic messages to customers and managers, server-side price checks, automatic expiry of unconfirmed bookings, refunds. Questions first. |

---

## 2. Who can do what

| Role | How they get it | Can do |
|---|---|---|
| **Master admin** | Email listed in `config.js` (`adminEmails`) and in the `isMaster()` rule | Everything: all bookings, providers, listings, orders, enquiries, locations, managers, settings, payments, private provider details |
| **Manager** | Master admin adds their Google email in `admin.html`, Managers tab | In their cities and areas only: bookings (edit, take, set the agreed time), providers (verify, mark active, rating), listings (approve, reject), orders (status, delivery charge, note), enquiries (take, status, note), availability (approve, add, correct counts). **Cannot** see PAN, Aadhaar, bank, UPI or payment records. Cannot change settings, locations or managers |
| **Provider** | Signs up at `provider-login.html` | Own profile, areas, ID and bank details, active switch, own listings, own availability entries (counts and agreed times, no customer details), orders for own items (no customer details), own payments, attachments |
| **Customer or guest** | Signs up, or uses the site as a guest | Own bookings, orders and enquiries |

The master admin can also act as a manager. The master already sees everything, so no manager record is needed.

---

## 3. One-time setup (do this once)

### 3.1 Firebase project
1. Open https://console.firebase.google.com and open your project (`dwaarseva-3afef`). Use the Google account that owns it.
2. **Authentication > Sign-in method.** Make sure these are **Enabled**:
   - Email/Password
   - Google
   - **Anonymous** (needed so guests can book, order and send enquiries)
3. **Authentication > Settings > Authorized domains.** Make sure `dwaarseva.com` is listed.
4. **Firestore Database.** It must exist in Production mode.

### 3.2 Publish the Firestore rules (required for Stage 3)
1. Open `SETUP.md` and copy everything inside the large code block under step 5.
2. In Firebase go to **Firestore Database > Rules**.
3. Select all the text in the editor, paste the new rules, then click **Publish**.
4. If you ever change the master admin email, change it in two places: the `isMaster()` function in the rules, and
   `adminEmails` in `config.js`.

The rules now also cover availability entries, the seat records providers see, and bookings made from availability
(Stage 3). They replace the old rules. Publish them before using the new pages, or booking from availability will fail.

### 3.3 Upload the files to GitHub
Upload these to the **root** of the `dwaarseva` repository. Files with the same name replace the old ones.

**Stage 3 files, new (5):**
`availability.html`, `availability.js`, `avail-shared.js`, `provider-avail.js`, `admin-avail.js`

**Stage 3 files, changed (15):**
`config.js`, `shop.js`, `auth.js`, `common.js`, `chatbot.js`, `booking.html`, `booking.js`, `provider.html`, `provider.js`,
`admin.html`, `admin.js`, `styles.css`, `sw.js`, `README.md`, `SETUP.md`

**Only if you have not uploaded Stage 2 yet**, upload these too:
- New files (10): `items.html`, `items.js`, `cart.html`, `cart.js`, `orders.html`, `orders.js`, `map.js`, `listings.js`,
  `admin-shop.js`, `admin-orders.js`
- New folder: `vendor` (the free map library in `vendor/leaflet/`, 6 files, about 165 KB)
- Changed files (3): `index.html`, `admin-providers.js`, `privacy.html`

How to upload files in the browser:
1. Open the repository on github.com, then **Add file > Upload files**.
2. Select the files (not a folder) and drag them in. Write a commit message and **Commit changes** to the main branch.

How to upload the `vendor` folder (GitHub's file picker cannot choose folders):
1. **Add file > Upload files**, then drag the whole `vendor` folder from File Explorer onto the page.
   GitHub lists the files as `vendor/leaflet/leaflet.js` and so on. Commit.
2. If dragging a folder does not work: **Add file > Create new file**, type `vendor/leaflet/readme.txt` as the name
   (the slashes create the folders), type any text, commit. Then open `vendor/leaflet`, **Add file > Upload files**,
   and choose `leaflet.js` and `leaflet.css`. Repeat inside a new `vendor/leaflet/images` folder for the 4 PNG files.
3. Check `https://dwaarseva.com/vendor/leaflet/leaflet.js` loads in the browser after 1 to 2 minutes.

Then wait 1 to 2 minutes and hard refresh the site with **Ctrl+F5**.

Do not change `landing.html`, `thank-you.html`, `robots.txt` or `sitemap.xml`. They are not part of Stage 2.

---

## 4. Master admin: first-time tasks

Sign in at https://dwaarseva.com/login.html with the master Google account (`dwaarseva@gmail.com`), then click **Admin**
in the menu (or open `admin.html`).

### 4.1 Add cities and areas
1. Open the **Locations** tab. Type a city (for example `Bengaluru`) and click **Add city**.
2. In the city card, type an area (for example `Whitefield`) and click **Add area**. Repeat for every area.
3. Remove an area with the **x** on its chip. **Delete city** removes the city and all its areas.

Names cannot contain `|` or `/`. Until at least one city exists, the location selectors stay hidden.

### 4.2 Add a manager
1. Open the **Managers** tab. Enter the manager's **Google email** and name.
2. Tick **All of <city>** for a whole city, and or tick individual areas. A manager can hold several cities.
3. Click **Save manager**. Tell the manager to sign in at `login.html` with **Continue with Google** using that email,
   then open **Manager** in the menu.

**Edit** changes a manager. **Remove** takes access away immediately.

### 4.3 Check the settings
1. Open the **Settings** tab. Check the service charge (food 15, items 10, land and flat 2), the free distance (5 km),
   the maximum distance (10 km), the charge in between (25 rupees) and the default cancellation time (24 hours).
2. Click **Save settings** once, even if you keep the defaults, so the values are stored.

Changes apply to new approvals and new orders. Listings approved earlier keep the price they were approved with.
To apply a new percentage to an old listing, open it in the **Listings** tab and press **Approve again with current price**.

### 4.4 Look after providers
1. **Providers** tab. Filter by service or status.
2. Check documents in person, then tick **Verified** (and **Aadhaar checked**), then **Active** if they should be available.
   Active needs Verified. Set **Rating** and **Services done**, then **Save**.
3. **Details** shows the profile, areas, attachments, and (master only) PAN, Aadhaar last 4, bank, UPI and payments.
4. To add a payment (master only): in **Details**, enter amount, date, time and service type, then **Add payment**.

Customers only see a provider's listings while the provider is verified and active. Saving a provider here refreshes that
automatically. If a provider serves several areas, a manager can refresh only the listings in their own areas. To refresh
the rest, the provider opens their dashboard, or another manager presses **Save** on that provider.

### 4.5 Approve listings
1. **Listings** tab. Filter **Waiting for approval**.
2. Click **Review**. You see the photos, details, the provider's price, the private pickup address and a map link.
3. The page shows the customer price it will use (provider price plus the service charge, rounded up).
4. **Approve** publishes it (if the provider is verified and active). **Reject** asks for a reason, which the provider sees.

### 4.6 Handle orders
1. **Orders** tab. Search, or filter by status.
2. Use the status drop-down: Placed, Confirmed, Out for delivery, Delivered, Cancelled. Providers see the same status.
3. **Details** shows the customer, address, the delivery pin on OpenStreetMap, the items, the pickup and delivery times
   the providers set, and a **Check** list that flags prices or totals that do not match.
4. Set the **final delivery charge** (the customer sees an estimate from approximate pickup areas) and an internal note.
5. **Message customer on WhatsApp** opens a prefilled message with the status and expected delivery time. Send it yourself.
   Automatic messages come in Stage 4.

### 4.7 Handle enquiries (flats and land)
1. **Enquiries** tab. **Take** an enquiry, call the customer, add a **Note**, then set the status (New, Contacted, Closed).

### 4.8 Look after bookings
**Bookings** tab: **Take**, **Edit**, status, **Export CSV**. The **Price** is internal.

Bookings made from the availability list show **Quantity** and the details the customer gave (patient or passenger
details). To finish one:
1. **Take** it, then talk to the customer and the provider.
2. Click **Edit**, fill in **Agreed date and time**, and **Save changes**. The customer sees this time on the site, and the
   provider sees it next to their entry. Send the price and other details yourself on WhatsApp or by message.
3. Set the status to **confirmed**, later **completed**.
4. To cancel, choose **cancelled** in the status drop-down. The count goes back to the entry automatically. If a
   customer booked and never turned up, cancelling is how you free the places.

### 4.9 Availability
1. Open the **Availability** tab. Filter by service or by **Waiting for approval**.
2. **Approve** or **Reject** (with a reason) entries from providers. Approved entries show to customers once the provider
   is verified and active.
3. **Add availability** to create your own entries, which are live at once:
   - Choose the service, the area, the date, **available from** and **available until**, and **how many are available**.
     If the end time is earlier than the start time, the entry ends the next morning (for night shifts).
   - **For which provider**: pick a verified, active provider, or **General pool** to list "5 plumbers in Whitefield"
     without naming anyone.
   - **Repeat for the next how many days**: 1 means one date only. Up to 30 creates one entry per day.
   - Cabs ask for vehicle type and seats (airport cabs also the airport name). Nursing asks for care type and shift.
4. **Details** shows the bookings against an entry with their agreed times. **Change counts** corrects a mistake. Use it
   rarely, because bookings and cancellations keep the count right themselves.
5. **Delete** works only for an entry with no bookings.

---

## 5. Manager: daily tasks

1. Sign in at `login.html` with Google (the email the master added), then click **Manager** in the menu.
2. The line under the title shows your cities and areas. You see only records there.
3. **Bookings, Providers, Listings, Orders, Enquiries, Availability** work as in section 4.4 to 4.9. Settings, Locations
   and Managers are for the master only.
4. If a page says the account has no access, the email is not the one the master added, or it is not a Google account.

---

## 6. Providers

1. Sign up at `https://dwaarseva.com/provider-login.html` and fill in the profile. Tick every area you work in.
   Save. Wait for verification, then switch **Active** on.
2. **My listings > Add a listing.**
   - Choose what you are listing. Add a name, description, **your price in whole rupees** and 2 to 5 photos.
   - Food: Veg or Non-veg and portion. Items: New or Used. Flats and land: sale or rent, type, bedrooms, size.
   - Choose the area, and mark the **exact pickup spot** on the map (search or tap the map). It stays private.
   - Food and items: set how many hours customers can cancel after ordering.
3. A manager approves it. You see **Waiting for approval**, **Approved** or **Rejected** with a reason.
4. You see your price and the price customers see. Use **Mark sold / unavailable** when it is gone.
5. Editing a listing sends it back for approval.
6. **My availability** (any service): **Add availability**.
   - Choose the service, your area, the date, **available from** and **until**, and **how many are available**
     (for example 3 nurses, or 2 cabs).
   - **Repeat for the next how many days** creates one entry per day, up to 30.
   - Cabs ask for vehicle type and seats (airport cabs also the airport name). Nursing asks for care type and shift.
   - A manager approves each entry. Customers see it once it is approved and you are verified and active.
   - Each entry shows how many are left. **Bookings** shows how many were booked and the agreed time. You never see the
     customer. The manager contacts you and passes on what you need.
   - **Delete** works only while nobody has booked it.
7. **Orders for my items**: you see items, quantity and portion only. Set the **pickup time** and **expected delivery time**
   and press **Save times**. The customer sees the delivery time. Dwaarseva handles delivery.

---

## 7. Customers

1. **Food, items, flats and land:** click the service card on the home page.
   - Food and items: press **Set my location**, search your address or tap the map to drop the pin, then **Save location**.
     You see only items within 10 km. Pick a quantity (up to 10) and **Add to cart**.
   - Flats and land: filter by city, sale or rent and type, then **Enquire**. Our team will call you.
2. **Cart:** check items and the delivery charge, fill in name, phone, full address, city and area, place the pin, and
   **Place order**. Payment is cash on delivery.
3. **My orders** shows the status, the expected delivery date and time once the provider sets it, and **Cancel order**
   while it is allowed. Guests see orders placed on the same device.
4. **Every other service** (nursing, cabs, plumber, electrician, AC technician, maid, cook, driver, labour, helpers and so on):
   click the service card to see **who is available**.
   - Choose your city and, if you like, a date. Your own area is listed first. Each entry shows the date, time window,
     area and how many are left. No prices are shown.
   - Pick a quantity (never more than what is left) and **Book now**. Fill in your name, phone and address. Cabs also ask
     for the drop place and passengers. Nursing asks for the patient's name and age, care needed and days.
   - The booking is "Requested". Our team calls you to agree the exact time and the price. The agreed time appears under
     **Your recent bookings** on the booking page.
   - You can cancel from **Your recent bookings** until 8 hours before the start. After that please call us.
   - **Send a request instead** opens the normal 3-step booking form, which does not use up any count.

---

## 8. Changing the website

### Add, rename or remove a service
Edit the `services` list in `config.js`. One entry updates the home cards, booking form, provider forms and admin filters.
An item service needs `kind: "item"` and an `itemType` (`food`, `item` or `property`). A service that asks for extra
details in availability needs `availType` (`nursing`, `cab` or `airport`). Vehicle types, care types, shifts and the
8-hour limit are in `config.js` under `availability`. Keep names unchanged once records exist.

### Add another master admin
1. Add the email to `adminEmails` in `config.js`.
2. Add it to the list in the `isMaster()` function in the Firestore rules, then **Publish**.
3. Upload `config.js`.

### Change prices and delivery rules
Use the **Settings** tab. No code change is needed.

---

## 9. Test checklist (after uploading and publishing the rules)

1. Open https://dwaarseva.com with **Ctrl+F5**. 16 service cards show. Food, Buy and sell and Land/Flat cards open `items.html`.
2. As master: add a city with two areas in **Locations**, and save **Settings** once.
3. As a provider (second Google account): sign up, tick an area, save. As master or manager: verify and mark the provider active.
4. As the provider: **Add a listing** (food), 2 photos, price 100, mark the pickup pin, save. It shows **Waiting for approval**.
5. As master or manager: **Listings** tab, Review. It should show a customer price of 115 (100 plus 15%). Approve.
6. In a private window as a guest: open Home-made food, set a location within 10 km of the pin. The item shows 115.
   Add 2 to the cart, check the delivery charge, fill the form, **Place order**.
7. Provider: **Orders for my items** shows 2 x the item and no customer details. Set pickup and delivery times.
8. Master or manager: **Orders** shows the order and the provider times. Set **Confirmed**, then **Out for delivery**.
9. Guest: **My orders** shows the expected delivery time and the status. Place another order and **Cancel order**.
10. Land/Flat: provider lists a flat, a manager approves, the guest presses **Enquire**. **Enquiries** shows it. The provider cannot see it.
11. As a manager (third account) assigned to a different area: confirm they do not see records from other areas.

**Stage 3 (availability)**

12. As master or manager: **Availability** tab, **Add availability**: service Nursing, an area, tomorrow, 8:00 to 20:00,
    3 available, care type General, shift Day, **General pool**, repeat 1. Save. It shows as Approved with "3 of 3".
13. As a guest (private window): open the home page, click the **Nursing** card. The entry shows "3 available", the date, time
    and area, and no price. Choose 2, press **Book now**, fill the form and send. It says "Booked".
14. The entry now shows 1 left. As admin, **Bookings** shows the booking with Quantity 2 and the patient details.
    Try booking 2 again as another guest: the page should offer at most 1.
15. Admin: **Take** the booking, **Edit**, set **Agreed date and time**, **Save changes**. As the guest, open the booking page
    and check **Your recent bookings** shows the agreed time.
16. As the guest: **Cancel booking** (it works when the start is more than 8 hours away). The entry returns to 3 available.
    Book again, then as admin set the status to **cancelled**: the count returns again.
17. As a provider: **My availability**, **Add availability** for any service. It shows **Waiting for approval**. A manager
    approves it. Verify and activate the provider, and the entry appears to customers. The provider's **Bookings** button
    shows the quantity and agreed time and no customer details.
18. An entry that starts in less than 8 hours shows "Booking closed" for customers.

---

## 10. Troubleshooting

| Problem | Likely cause and fix |
|---|---|
| "Could not load listings" or "Missing or insufficient permissions" | New rules not published (3.2), or no listing is approved yet |
| Item list says set your location | Press **Set my location** on the page, then **Save location** |
| Nothing is shown near me | No approved listing within 10 km, or the provider is not verified and active, or the item is marked sold |
| Provider cannot save a listing | Profile not saved, fewer than 2 photos, no pickup pin (food and items), or the rules are not published |
| A listing stays hidden after approval | The provider is not verified and active. Check the **Hidden** note in the Listings tab |
| Map does not appear | `vendor/leaflet/leaflet.js` was not uploaded (see 3.3). Open it in the browser to check |
| Address search finds nothing | Try a nearby landmark, or tap the map to place the pin |
| Guest order or enquiry fails | **Anonymous** sign-in is not enabled (3.1) |
| Manager sees an empty Orders tab | No order touches their areas yet |
| Order **Check** shows a mismatch | The price changed after the order, or the browser sent a wrong total. Call the customer before confirming |
| "Could not book" on the availability page | Rules not published (3.2), the entry has started within 8 hours, or someone booked the last places first. Refresh and try again |
| Nobody is listed for a service | No approved entry yet, the provider is not verified and active, or the date or city filter hides it |
| An entry stays "Hidden: provider not verified and active" | Verify and activate the provider in the Providers tab, then press Refresh |
| The count did not go back after a cancellation | The booking was cancelled outside the site. Open the entry in Availability, Details, and correct the counts |
| A manager cannot add availability | The chosen area is outside their scope, or no cities and areas exist yet |
| Old page still shows after upload | Press Ctrl+F5. On phones clear the site data in Chrome settings |
| Garbled characters (for example `â‚¹`) | A file was saved with the wrong encoding. Save it as UTF-8 |

---

## 11. Limits to know about (Stage 2)
- **Prices and totals are calculated in the customer's browser.** There is no server code yet, so the **Check** list in
  the order details flags anything that does not add up. Server-side checks arrive with Stage 4.
- **Cancellation time and the maximum of 10 per item are enforced by the page**, and partly by the rules. A determined
  customer could bypass them, so managers confirm orders before delivery.
- **Distance is straight-line and approximate.** Customers see a rounded pickup area (about 1 km accuracy), so the delivery
  charge shown is an estimate. Staff set the final charge in the order details.
- **No automatic messages yet.** The customer sees the expected delivery time under My orders. Staff can send a WhatsApp
  message with one click. Email and SMS alerts come in Stage 4.
- **No online payment yet.** Orders are cash on delivery.
- **Availability counts**: unconfirmed bookings do not expire on their own, so a no-show keeps the places taken until a
  manager cancels the booking. Automatic expiry comes with Stage 4.
- **Availability times** use the time zone of the browser that creates the entry. Create entries from a device set to
  Indian time.
- **Count rules are checked by Firestore**, not only by the page. They are the most delicate rules in the site, so test
  them (section 9, steps 12 to 18) after publishing.
- **The 8-hour limit** is set in `config.js` (`cutoffHours`) and also written in the Firestore rules. Change both together.
- **Free map services are for light use.** OpenStreetMap limits heavy traffic. Move to a hosted map service if traffic grows.
- **Photos are stored inside Firestore** (each about 100 KB), so there is no paid storage. A listing holds up to 5.
- Managers read data with one query per city or area in their scope, so very large scopes use more reads.

---

## 12. Costs (approximate, check current prices)
- GitHub Pages: free. Domain: yearly fee to your registrar. Maps: free.
- Firebase free (Spark) plan covers this site at small scale. Stage 4 needs the Blaze plan and a card on file.

---

## 13. Security notes
- Rules, not the page, protect the data. Hiding a button is never enough. Every action is checked in `SETUP.md`.
- Never put secret keys (Razorpay secret, webhook secret) in any file here. They go into Firebase's secret store in Stage 4.
- Do not collect full Aadhaar numbers. The provider form asks for the last 4 digits only.
- Provider details never appear to customers, and customer details never appear to providers.
- Keep two-step verification on for the master Google account and every manager account.
- `privacy.html` now mentions OpenStreetMap and delivery locations. Review it before launch.
