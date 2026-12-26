# Dwaarseva site setup

This file covers the one-time Firebase setup, the Firestore rules, and the list of files. For the full guide (daily use, roles,
testing, troubleshooting, and the weekly backup) see **README.md**.

## 1. Firebase (login, bookings, providers, locations, managers, listings, orders, availability, invoices)
1. Create a project at https://console.firebase.google.com and add a Web app.
2. **Authentication > Sign-in method:** enable **Email/Password**, **Google** and **Anonymous**.
   Anonymous lets guests book, order and send enquiries without an account, so managers can see their records.
3. **Authentication > Settings > Authorized domains:** add `dwaarseva.com`.
4. Copy the web app config values into `config.js` (`apiKey`, `authDomain`, `projectId`, `appId`).
   These keys are meant to be public. The rules below protect the data.
5. Create a **Firestore** database (Production mode), open the **Rules** tab, paste the rules below and **Publish**.
   The master admin email appears in the `isMaster()` function. If you change it, change `adminEmails` in `config.js` too.
6. **Stay on the free Spark plan.** There is no backend to deploy. Orders, invoices, delivery records and automatic cancelling
   run in the browser (`lite.js`). Do not upgrade to Blaze. The paid-plan backend in `c:\D_Drive\dwaarseva-backend` is kept for later
   (README.md, section 14) and is not used. The same rules are in that folder as `firestore.rules`.

The rules are long on purpose. Every action in the site is checked here, not only in the page.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{db}/documents {

    // ---------- Roles ----------
    // Master admin: full control.
    function isMaster() {
      return request.auth != null
        && request.auth.token.email in ['dwaarseva@gmail.com']
        && request.auth.token.email_verified == true;
    }
    // Manager: a document in /managers/{email} created by the master admin.
    function mgrPath() {
      return /databases/$(db)/documents/managers/$(request.auth.token.email.lower());
    }
    function isManager() {
      return request.auth != null
        && request.auth.token.email_verified == true
        && exists(mgrPath());
    }
    function mgr() { return get(mgrPath()).data; }
    // A record with scalar fields city and areaKey (bookings, listings, enquiries) inside the manager's scope.
    function inScope(d) {
      return d.get('city', '') in mgr().cities || d.get('areaKey', '') in mgr().areaKeys;
    }
    // A record with array fields cities and areaKeys (providers, orders) inside the manager's scope.
    function providerInScope(p) {
      return p.get('cities', []).hasAny(mgr().cities) || p.get('areaKeys', []).hasAny(mgr().areaKeys);
    }
    function orderInScope(o) {
      return o.get('cities', []).hasAny(mgr().cities) || o.get('areaKeys', []).hasAny(mgr().areaKeys);
    }
    // True when the provider is verified and active right now.
    function providerOkNow(uid) {
      let p = get(/databases/$(db)/documents/providers/$(uid)).data;
      return p.verified == true && p.active == true;
    }

    // ---------- Settings ----------
    // public: delivery distances and the cancellation time (customers need them).
    // app: the service charge percentages (staff only, customers never see them).
    // tax: GST invoice details (master only).
    match /settings/{sid} {
      allow read: if sid == 'public';
      allow read: if sid == 'app' && (isMaster() || isManager());
      allow read: if sid == 'tax' && (isMaster() || isManager());   // managers need it to issue an invoice when they mark an order Delivered
      allow write: if isMaster();
    }

    // ---------- Activity log (Stage 5) ----------
    // The master and managers write one record for each change they make in the dashboard. Only the master can read
    // them. Nobody can edit a record. The master's page deletes records older than 12 months (after their "expireAt" date).
    match /activity/{rid} {
      allow create: if request.auth != null
        && (isMaster() || isManager())
        && request.resource.data.keys().hasOnly(['at', 'by', 'role', 'action', 'summary', 'target', 'expireAt'])
        && request.resource.data.by == request.auth.token.email.lower()
        && ((isMaster() && request.resource.data.role == 'master') || (!isMaster() && request.resource.data.role == 'manager'))
        && request.resource.data.at == request.time
        && request.resource.data.expireAt is timestamp
        && request.resource.data.summary is string && request.resource.data.summary.size() <= 300
        && request.resource.data.action is string && request.resource.data.action.size() <= 40;
      allow read: if isMaster();
      allow update: if false;
      allow delete: if isMaster() && resource.data.expireAt < request.time;
    }

    // ---------- Locations: anyone can read, only the master edits ----------
    match /locations/{lid} {
      allow read: if true;
      allow write: if isMaster();
    }

    // ---------- Managers: only the master edits; a manager can read their own record ----------
    match /managers/{mid} {
      allow get: if request.auth != null
        && request.auth.token.email_verified == true
        && mid == request.auth.token.email.lower();
      allow read, write: if isMaster();
    }

    // ---------- Customer bookings ----------
    match /bookings/{id} {
      function claimOk() {
        return request.resource.data.get('claimedBy', '') == resource.data.get('claimedBy', '')
          || (resource.data.get('claimedBy', '') == ''
              && request.resource.data.get('claimedBy', '') == request.auth.token.email.lower())
          || (resource.data.get('claimedBy', '') == request.auth.token.email.lower()
              && request.resource.data.get('claimedBy', '') == '');
      }

      // A booking made from the availability list ("counted") must come with a matching drop in that entry's count,
      // in the same write. Ordinary bookings carry no availabilityId.
      allow create: if request.auth != null
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.status == 'requested'
        && (!('availabilityId' in request.resource.data)
            || (request.resource.data.get('counted', false) == true
                && request.resource.data.qty >= 1
                && getAfter(/databases/$(db)/documents/availability/$(request.resource.data.availabilityId)).data.lastBookingId == id
                && getAfter(/databases/$(db)/documents/availability/$(request.resource.data.availabilityId)).data.remaining
                     == get(/databases/$(db)/documents/availability/$(request.resource.data.availabilityId)).data.remaining - request.resource.data.qty));

      allow read: if request.auth != null && resource.data.uid == request.auth.uid;
      allow read: if isMaster();
      allow read: if isManager() && resource.data.get('city', '') in mgr().cities;
      allow read: if isManager() && resource.data.get('areaKey', '') in mgr().areaKeys;

      // Master: may change any booking field except the owner.
      allow update: if isMaster()
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly([
             'status', 'date', 'slot', 'price', 'name', 'phone', 'plan', 'community', 'flat', 'message',
             'city', 'area', 'areaKey', 'service', 'claimedBy', 'claimedByName', 'agreedAt', 'updatedAt']);
      // Manager: bookings inside their cities or areas. Cannot change the location or service.
      // A booking can be taken only when it is free, and only the taker can release it.
      allow update: if isManager() && inScope(resource.data)
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly([
             'status', 'date', 'slot', 'price', 'name', 'phone', 'plan', 'community', 'flat', 'message',
             'claimedBy', 'claimedByName', 'agreedAt', 'updatedAt'])
        && claimOk();
      // Customer: edit details or cancel while the booking is open.
      // A booking made from availability can be cancelled only until 8 hours before the entry starts.
      allow update: if request.auth != null
        && resource.data.uid == request.auth.uid
        && resource.data.status in ['requested', 'confirmed']
        && request.resource.data.diff(resource.data).affectedKeys()
             .hasOnly(['plan', 'date', 'slot', 'community', 'flat', 'message', 'status', 'updatedAt'])
        && (request.resource.data.status == resource.data.status
            || request.resource.data.status == 'cancelled')
        && (request.resource.data.status == resource.data.status
            || !resource.data.get('counted', false)
            || request.time < resource.data.entryStartAt - duration.value(8, 'h'));
      allow delete: if false;
    }

    // ---------- Coverage: which areas a provider serves (lets managers find their providers) ----------
    match /coverage/{cid} {
      allow create: if request.auth != null
        && request.resource.data.uid == request.auth.uid
        && cid.matches(request.auth.uid + '__.*')
        && request.resource.data.keys().hasOnly(['uid', 'city', 'areaKey']);
      allow delete: if request.auth != null && resource.data.uid == request.auth.uid;
      allow read: if request.auth != null && resource.data.uid == request.auth.uid;
      allow read: if isMaster();
      allow read: if isManager() && resource.data.city in mgr().cities;
      allow read: if isManager() && resource.data.areaKey in mgr().areaKeys;
    }

    // ---------- Service providers ----------
    match /providers/{uid} {
      // A provider creates their own profile, always unverified and inactive.
      allow create: if request.auth != null && request.auth.uid == uid
        && request.resource.data.uid == uid
        && request.resource.data.verified == false
        && request.resource.data.aadhaarVerified == false
        && request.resource.data.active == false
        && request.resource.data.rating == 0
        && request.resource.data.servicesCount == 0
        && !request.resource.data.keys().hasAny(['pan', 'aadhaarLast4', 'accountHolder', 'accountNumber', 'ifsc', 'bankName', 'upi'])
        && (!('photo' in request.resource.data) || request.resource.data.photo.size() < 200000);

      // Read one profile: the provider, the master, or a manager whose scope covers the provider.
      allow get: if request.auth != null && request.auth.uid == uid;
      allow get: if isMaster();
      allow get: if isManager() && providerInScope(resource.data);
      // Listing all providers: master only. Managers find providers through /coverage.
      allow list: if isMaster();

      allow update: if isMaster();
      // Manager: verify providers and mark them active. Active needs verified.
      allow update: if isManager() && providerInScope(resource.data)
        && request.resource.data.diff(resource.data).affectedKeys()
             .hasOnly(['verified', 'aadhaarVerified', 'active', 'rating', 'servicesCount', 'updatedAt'])
        && (request.resource.data.active == false || request.resource.data.verified == true);
      // Provider: own profile. May switch active only after being verified.
      // ID and bank fields may only be removed here (they live in the private record).
      allow update: if request.auth != null && request.auth.uid == uid
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly([
             'name', 'phone', 'address', 'service', 'details', 'photo', 'cities', 'areaKeys', 'active', 'updatedAt',
             'pan', 'aadhaarLast4', 'accountHolder', 'accountNumber', 'ifsc', 'bankName', 'upi'])
        && !request.resource.data.keys().hasAny(['pan', 'aadhaarLast4', 'accountHolder', 'accountNumber', 'ifsc', 'bankName', 'upi'])
        && (request.resource.data.active == resource.data.active || resource.data.verified == true)
        && (!('photo' in request.resource.data) || request.resource.data.photo.size() < 200000)
        && (!('details' in request.resource.data) || request.resource.data.details.size() <= 1000);
      allow delete: if false;

      // PAN, Aadhaar (last 4), bank and UPI. Provider and master only. Managers can never read this.
      match /private/{doc} {
        allow read: if request.auth != null && request.auth.uid == uid;
        allow read, write: if isMaster();
        allow create, update: if request.auth != null && request.auth.uid == uid && doc == 'info'
          && request.resource.data.keys().hasOnly(['pan', 'aadhaarLast4', 'accountHolder', 'accountNumber', 'ifsc', 'bankName', 'upi', 'updatedAt']);
      }

      // Payment records: written by the master, readable by that provider. Managers cannot read them.
      match /payments/{pid} {
        allow read: if request.auth != null && request.auth.uid == uid;
        allow read, create, update, delete: if isMaster();
      }

      // Attachments (quotations, price lists, images, PDFs stored as data URLs).
      match /attachments/{aid} {
        allow read: if request.auth != null && request.auth.uid == uid;
        allow read: if isMaster();
        allow read: if isManager() && providerInScope(get(/databases/$(db)/documents/providers/$(uid)).data);
        allow delete: if request.auth != null && request.auth.uid == uid;
        allow delete: if isMaster();
        allow create: if request.auth != null && request.auth.uid == uid
          && request.resource.data.keys().hasOnly(['name', 'type', 'size', 'data', 'createdAt'])
          && request.resource.data.type in ['image/jpeg', 'application/pdf']
          && request.resource.data.data.size() < 900000;
        allow update: if false;
      }
    }

    // ---------- Listings: food, items, flats and land (Stage 2) ----------
    // The public record never holds the provider's price or exact pickup spot. Those are in /private/data.
    match /listings/{lid} {
      // Customers (and guests) see only approved, available listings from a verified and active provider.
      allow read: if resource.data.status == 'approved'
        && resource.data.providerOk == true
        && resource.data.available == true;
      allow read: if request.auth != null && resource.data.ownerUid == request.auth.uid;
      allow read: if isMaster();
      allow read: if isManager() && resource.data.get('city', '') in mgr().cities;
      allow read: if isManager() && resource.data.get('areaKey', '') in mgr().areaKeys;

      // Provider creates a listing: pending, no customer price yet.
      allow create: if request.auth != null
        && request.resource.data.ownerUid == request.auth.uid
        && exists(/databases/$(db)/documents/providers/$(request.auth.uid))
        && request.resource.data.status == 'pending'
        && request.resource.data.finalPrice == 0
        && request.resource.data.available == true
        && request.resource.data.providerOk == providerOkNow(request.auth.uid)
        && request.resource.data.type in ['food', 'item', 'property']
        && request.resource.data.photos.size() >= 2 && request.resource.data.photos.size() <= 5
        && request.resource.data.keys().hasOnly([
             'ownerUid', 'type', 'service', 'name', 'description', 'photos', 'city', 'area', 'areaKey', 'lat2', 'lng2',
             'cancelHours', 'veg', 'portion', 'condition', 'mode', 'propertyType', 'bedrooms', 'size',
             'status', 'finalPrice', 'available', 'providerOk', 'rejectReason', 'createdAt', 'updatedAt']);
      // Provider edits content: goes back to pending and loses the customer price until approved again.
      allow update: if request.auth != null && resource.data.ownerUid == request.auth.uid
        && request.resource.data.status == 'pending'
        && request.resource.data.finalPrice == 0
        && request.resource.data.providerOk == providerOkNow(request.auth.uid)
        && request.resource.data.photos.size() >= 2 && request.resource.data.photos.size() <= 5
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly([
             'service', 'name', 'description', 'photos', 'city', 'area', 'areaKey', 'lat2', 'lng2',
             'cancelHours', 'veg', 'portion', 'condition', 'mode', 'propertyType', 'bedrooms', 'size',
             'status', 'finalPrice', 'providerOk', 'rejectReason', 'updatedAt']);
      // Provider marks an item sold or available again (no new approval needed).
      allow update: if request.auth != null && resource.data.ownerUid == request.auth.uid
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['available', 'updatedAt']);
      // Provider refreshes the verified-and-active flag. It must equal the true value.
      allow update: if request.auth != null && resource.data.ownerUid == request.auth.uid
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['providerOk', 'updatedAt'])
        && request.resource.data.providerOk == providerOkNow(resource.data.ownerUid);
      // Master and managers in scope: approve, reject, or refresh the flag.
      allow update: if (isMaster() || (isManager() && inScope(resource.data)))
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'finalPrice', 'providerOk', 'rejectReason', 'updatedAt'])
        && request.resource.data.providerOk == providerOkNow(resource.data.ownerUid)
        && (request.resource.data.status != 'approved' || request.resource.data.finalPrice > 0);
      allow delete: if request.auth != null && resource.data.ownerUid == request.auth.uid;
      allow delete: if isMaster();

      // Provider's price, exact pickup pin and address. Owner, master, and managers whose scope covers the listing.
      match /private/{pid} {
        allow read, delete: if request.auth != null
          && get(/databases/$(db)/documents/listings/$(lid)).data.ownerUid == request.auth.uid;
        allow read: if isMaster();
        allow read: if isManager() && inScope(get(/databases/$(db)/documents/listings/$(lid)).data);
        allow create, update: if request.auth != null
          && getAfter(/databases/$(db)/documents/listings/$(lid)).data.ownerUid == request.auth.uid
          && request.resource.data.keys().hasOnly(['providerPrice', 'lat', 'lng', 'address', 'providerName', 'updatedAt'])
          && request.resource.data.providerPrice > 0;
        allow write: if isMaster();
      }
    }

    // ---------- Orders (free plan, "Lite" mode) ----------
    // The customer's browser creates the order (cash or UPI on delivery). The rules cannot re-check every price, so they check
    // the shape and that the total equals items plus delivery. The master and managers see a price check in the order details.
    match /orders/{oid} {
      allow read: if request.auth != null && resource.data.uid == request.auth.uid;
      allow read: if isMaster();
      allow get: if isManager() && orderInScope(resource.data);

      allow create: if request.auth != null
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.payment == 'cod'
        && request.resource.data.status == 'placed'
        && request.resource.data.paymentStatus == 'cod'
        && request.resource.data.createdAt == request.time
        && request.resource.data.subtotal is number && request.resource.data.subtotal > 0 && request.resource.data.subtotal <= 200000
        && request.resource.data.deliveryFee is number && request.resource.data.deliveryFee >= 0 && request.resource.data.deliveryFee <= 500
        && request.resource.data.total == request.resource.data.subtotal + request.resource.data.deliveryFee
        && request.resource.data.lines is list && request.resource.data.lines.size() >= 1 && request.resource.data.lines.size() <= 20
        && request.resource.data.ownerUids is list && request.resource.data.ownerUids.size() >= 1 && request.resource.data.ownerUids.size() <= 20
        && request.resource.data.name is string && request.resource.data.name.size() <= 80
        && request.resource.data.address is string && request.resource.data.address.size() <= 300
        && request.resource.data.keys().hasOnly([
             'uid', 'name', 'phone', 'email', 'address', 'landmark', 'notes', 'lat', 'lng', 'pinAddress', 'city', 'area', 'areaKey',
             'cities', 'areaKeys', 'ownerUids', 'lines', 'subtotal', 'deliveryFee', 'deliveryKm', 'total', 'payment', 'cancelHours',
             'status', 'paymentStatus', 'cancelUntil', 'createdAt']);

      // Master and managers in scope: status, note, the final delivery charge, the delivery time and the invoice fields.
      // An online order waiting for payment (or expired) cannot be changed by hand, and the delivery charge of an
      // online order is locked because the customer has paid that exact amount.
      allow update: if (isMaster() || (isManager() && orderInScope(resource.data)))
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'deliveryFee', 'total', 'staffNote', 'updatedAt', 'deliveredAt', 'invoiceNo', 'invoiceState', 'invoiceHold'])
        && !(resource.data.status in ['payment_pending', 'expired'])
        && (resource.data.get('payment', 'cod') == 'cod'
            || !request.resource.data.diff(resource.data).affectedKeys().hasAny(['deliveryFee', 'total']));
      // Customer: cancel while placed or confirmed and before the cancellation time.
      allow update: if request.auth != null && resource.data.uid == request.auth.uid
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'updatedAt'])
        && request.resource.data.status == 'cancelled'
        && resource.data.status in ['placed', 'confirmed']
        && request.time < resource.data.cancelUntil;
      allow delete: if false;
    }

    // Which areas an order touches, so managers can find their orders by area.
    // Created together with the order, by the customer who places it.
    match /orderAreas/{aid} {
      allow create: if request.auth != null
        && getAfter(/databases/$(db)/documents/orders/$(request.resource.data.orderId)).data.uid == request.auth.uid
        && request.resource.data.areaKey in getAfter(/databases/$(db)/documents/orders/$(request.resource.data.orderId)).data.areaKeys
        && request.resource.data.keys().hasOnly(['orderId', 'city', 'areaKey']);
      allow read: if isMaster();
      allow read: if isManager() && resource.data.city in mgr().cities;
      allow read: if isManager() && resource.data.areaKey in mgr().areaKeys;
    }

    // What one provider sees of an order: their own lines only, never customer details.
    // Created together with the order, by the customer who places it. "payout" (the provider's own price times quantity)
    // starts at 0 and is filled in by the master or manager when the order is marked Delivered.
    match /providerOrders/{poid} {
      allow create: if request.auth != null
        && poid == request.resource.data.orderId + '__' + request.resource.data.ownerUid
        && request.resource.data.customerUid == request.auth.uid
        && request.resource.data.status == 'placed'
        && request.resource.data.payout == 0
        && getAfter(/databases/$(db)/documents/orders/$(request.resource.data.orderId)).data.uid == request.auth.uid
        && request.resource.data.ownerUid in getAfter(/databases/$(db)/documents/orders/$(request.resource.data.orderId)).data.ownerUids
        && request.resource.data.keys().hasOnly(['orderId', 'ownerUid', 'customerUid', 'lines', 'payout', 'status', 'pickupAt', 'deliveryAt', 'createdAt']);
      allow read: if request.auth != null && resource.data.ownerUid == request.auth.uid;
      allow read: if request.auth != null && resource.data.customerUid == request.auth.uid;
      allow read: if isMaster();
      allow get: if isManager() && orderInScope(get(/databases/$(db)/documents/orders/$(resource.data.orderId)).data);
      // Provider sets pickup and expected delivery times.
      allow update: if request.auth != null && resource.data.ownerUid == request.auth.uid
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['pickupAt', 'deliveryAt', 'updatedAt']);
      // Customer cancels.
      allow update: if request.auth != null && resource.data.customerUid == request.auth.uid
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'updatedAt'])
        && request.resource.data.status == 'cancelled';
      // Staff keep the status in step with the order, and fill in the payout and delivery time when it is delivered.
      allow update: if (isMaster() || (isManager() && orderInScope(get(/databases/$(db)/documents/orders/$(resource.data.orderId)).data)))
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'updatedAt', 'payout', 'deliveredAt']);
      allow delete: if false;
    }

    // ---------- Invoices: created by the master or a manager when an order is marked Delivered ----------
    match /invoices/{iid} {
      allow read: if request.auth != null && resource.data.customerUid == request.auth.uid;
      allow read: if isMaster();
      allow get: if isManager() && orderInScope(resource.data);
      allow create: if (isMaster() || (isManager() && orderInScope(request.resource.data)))
        && request.resource.data.orderId == iid
        && getAfter(/databases/$(db)/documents/orders/$(iid)).data.invoiceNo == request.resource.data.invoiceNo;
      allow update, delete: if false;
    }

    // Invoice number counter, one per financial year. It can only go up by one.
    match /counters/{cid} {
      allow read: if isMaster() || isManager();
      allow create: if (isMaster() || isManager()) && cid.matches('invoice-[0-9]{4}-[0-9]{2}')
        && request.resource.data.n == 1 && request.resource.data.keys().hasOnly(['n', 'fy']);
      allow update: if (isMaster() || isManager()) && cid.matches('invoice-[0-9]{4}-[0-9]{2}')
        && request.resource.data.n == resource.data.n + 1 && request.resource.data.keys().hasOnly(['n', 'fy']);
      allow delete: if false;
    }

    // ---------- Availability (Stage 3) ----------
    // One entry = one service, one area, one date, one time window and a count of people or cars.
    // "remaining" only changes together with a booking: down when a customer books, up when it is cancelled.
    match /availability/{aid} {
      // Customers (and guests) see approved entries from a verified and active provider, or a manager's general pool.
      allow read: if resource.data.status == 'approved' && resource.data.providerOk == true;
      allow read: if request.auth != null && resource.data.ownerUid == request.auth.uid;
      allow read: if isMaster();
      allow read: if isManager() && resource.data.get('city', '') in mgr().cities;
      allow read: if isManager() && resource.data.get('areaKey', '') in mgr().areaKeys;

      // A provider adds an entry. It waits for a manager's approval.
      allow create: if request.auth != null
        && request.resource.data.ownerUid == request.auth.uid
        && request.resource.data.createdBy == request.auth.uid
        && exists(/databases/$(db)/documents/providers/$(request.auth.uid))
        && request.resource.data.status == 'pending'
        && request.resource.data.providerOk == providerOkNow(request.auth.uid)
        && request.resource.data.total >= 1 && request.resource.data.total <= 100
        && request.resource.data.remaining == request.resource.data.total
        && request.resource.data.keys().hasOnly([
             'service', 'city', 'area', 'areaKey', 'date', 'startTime', 'endTime', 'startAt', 'endAt', 'total', 'remaining',
             'ownerUid', 'createdBy', 'status', 'providerOk', 'rejectReason', 'vehicleType', 'seats', 'airport', 'careType', 'shift',
             'batchId', 'batchSize', 'createdAt', 'updatedAt']);
      // The master, or a manager inside their scope, adds an entry that is live at once.
      // It belongs to a provider, or to nobody (a general pool, ownerUid empty).
      allow create: if (isMaster() || (isManager() && inScope(request.resource.data)))
        && request.resource.data.createdBy == request.auth.uid
        && request.resource.data.status == 'approved'
        && request.resource.data.total >= 1 && request.resource.data.total <= 100
        && request.resource.data.remaining == request.resource.data.total
        && request.resource.data.providerOk == (request.resource.data.ownerUid == '' || providerOkNow(request.resource.data.ownerUid))
        && request.resource.data.keys().hasOnly([
             'service', 'city', 'area', 'areaKey', 'date', 'startTime', 'endTime', 'startAt', 'endAt', 'total', 'remaining',
             'ownerUid', 'createdBy', 'status', 'providerOk', 'rejectReason', 'vehicleType', 'seats', 'airport', 'careType', 'shift',
             'batchId', 'batchSize', 'createdAt', 'updatedAt']);

      // The provider refreshes the verified-and-active flag. It must equal the true value.
      allow update: if request.auth != null && resource.data.ownerUid == request.auth.uid
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['providerOk', 'updatedAt'])
        && request.resource.data.providerOk == providerOkNow(resource.data.ownerUid);
      // Master and managers in scope: approve, reject, correct counts, keep the flag right.
      allow update: if (isMaster() || (isManager() && inScope(resource.data)))
        && request.resource.data.diff(resource.data).affectedKeys()
             .hasOnly(['status', 'rejectReason', 'providerOk', 'total', 'remaining', 'lastBookingId', 'updatedAt'])
        && request.resource.data.remaining >= 0
        && request.resource.data.remaining <= request.resource.data.total
        && request.resource.data.total <= 100
        && (request.resource.data.providerOk == resource.data.providerOk
            || request.resource.data.providerOk == (resource.data.ownerUid == '' || providerOkNow(resource.data.ownerUid)));
      // A customer books: the count drops by the booked quantity, in the same write as the booking,
      // and only until 8 hours before the start.
      allow update: if request.auth != null
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['remaining', 'lastBookingId', 'updatedAt'])
        && resource.data.status == 'approved' && resource.data.providerOk == true
        && request.time < resource.data.startAt - duration.value(8, 'h')
        && request.resource.data.remaining >= 0
        && request.resource.data.remaining < resource.data.remaining
        && !exists(/databases/$(db)/documents/bookings/$(request.resource.data.lastBookingId))
        && existsAfter(/databases/$(db)/documents/bookings/$(request.resource.data.lastBookingId))
        && getAfter(/databases/$(db)/documents/bookings/$(request.resource.data.lastBookingId)).data.availabilityId == aid
        && getAfter(/databases/$(db)/documents/bookings/$(request.resource.data.lastBookingId)).data.uid == request.auth.uid
        && getAfter(/databases/$(db)/documents/bookings/$(request.resource.data.lastBookingId)).data.counted == true
        && getAfter(/databases/$(db)/documents/bookings/$(request.resource.data.lastBookingId)).data.qty
             == resource.data.remaining - request.resource.data.remaining;
      // A customer cancels their own open booking: the count goes back up by exactly that booking's quantity,
      // in the same write, and only until 8 hours before the start.
      allow update: if request.auth != null
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['remaining', 'lastBookingId', 'updatedAt'])
        && request.resource.data.remaining > resource.data.remaining
        && request.resource.data.remaining <= resource.data.total
        && request.time < resource.data.startAt - duration.value(8, 'h')
        && get(/databases/$(db)/documents/bookings/$(request.resource.data.lastBookingId)).data.uid == request.auth.uid
        && get(/databases/$(db)/documents/bookings/$(request.resource.data.lastBookingId)).data.counted == true
        && get(/databases/$(db)/documents/bookings/$(request.resource.data.lastBookingId)).data.availabilityId == aid
        && get(/databases/$(db)/documents/bookings/$(request.resource.data.lastBookingId)).data.status in ['requested', 'confirmed']
        && getAfter(/databases/$(db)/documents/bookings/$(request.resource.data.lastBookingId)).data.status == 'cancelled'
        && request.resource.data.remaining
             == resource.data.remaining + get(/databases/$(db)/documents/bookings/$(request.resource.data.lastBookingId)).data.qty;
      // An entry with no bookings can be deleted by its provider, the master, or a manager in scope.
      allow delete: if request.auth != null && resource.data.ownerUid == request.auth.uid
        && resource.data.remaining == resource.data.total;
      allow delete: if (isMaster() || (isManager() && inScope(resource.data)))
        && resource.data.remaining == resource.data.total;

      // What the provider sees of each booking: the quantity, the status and the agreed time. Never customer details.
      match /seats/{sid} {
        allow create: if request.auth != null
          && request.resource.data.keys().hasOnly(['bookingId', 'qty', 'status', 'agreedAt', 'createdAt'])
          && sid == request.resource.data.bookingId
          && getAfter(/databases/$(db)/documents/bookings/$(sid)).data.uid == request.auth.uid
          && getAfter(/databases/$(db)/documents/bookings/$(sid)).data.availabilityId == aid;
        allow read: if request.auth != null
          && get(/databases/$(db)/documents/availability/$(aid)).data.ownerUid == request.auth.uid;
        allow read: if isMaster();
        allow read: if isManager() && inScope(get(/databases/$(db)/documents/availability/$(aid)).data);
        // Staff keep the status and the agreed time in step with the booking.
        allow update: if (isMaster() || (isManager() && inScope(get(/databases/$(db)/documents/availability/$(aid)).data)))
          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'agreedAt', 'updatedAt']);
        // The customer's cancellation marks the seat cancelled.
        allow update: if request.auth != null
          && getAfter(/databases/$(db)/documents/bookings/$(sid)).data.uid == request.auth.uid
          && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'updatedAt'])
          && request.resource.data.status == 'cancelled';
      }
    }

    // ---------- Enquiries about flats and land. Providers never see these. ----------
    match /enquiries/{eid} {
      function claimOk() {
        return request.resource.data.get('claimedBy', '') == resource.data.get('claimedBy', '')
          || (resource.data.get('claimedBy', '') == ''
              && request.resource.data.get('claimedBy', '') == request.auth.token.email.lower())
          || (resource.data.get('claimedBy', '') == request.auth.token.email.lower()
              && request.resource.data.get('claimedBy', '') == '');
      }
      allow create: if request.auth != null
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.status == 'new'
        && request.resource.data.keys().hasOnly(['uid', 'listingId', 'listingName', 'service', 'name', 'phone', 'message', 'city', 'area', 'areaKey', 'status', 'createdAt']);
      allow read: if request.auth != null && resource.data.uid == request.auth.uid;
      allow read: if isMaster();
      allow read: if isManager() && resource.data.get('city', '') in mgr().cities;
      allow read: if isManager() && resource.data.get('areaKey', '') in mgr().areaKeys;
      allow update: if isMaster()
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'note', 'claimedBy', 'claimedByName', 'updatedAt']);
      allow update: if isManager() && inScope(resource.data)
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly(['status', 'note', 'claimedBy', 'claimedByName', 'updatedAt'])
        && claimOk();
      allow delete: if false;
    }
  }
}
```

## 2. Replace placeholders
- `config.js`: social profile URLs, phone, email, `paymentLink`. Leave `razorpayKeyId` empty (online payment is not used on the free plan).
- `config.js`, `services`: the one list of services used on every page.
- `chatbot.js`: edit the `INTENTS` list to change bot answers.

## 3. After publishing the rules
1. Sign in at `https://dwaarseva.com/login.html` with the master Google account, then open `admin.html`.
2. **Locations tab:** add your cities (with their state) and areas.
3. **Managers tab:** add managers by their Google email and choose their cities or areas.
4. **Settings tab:** check the service charge percentages, the delivery distances and the default cancellation time, then press
   **Save settings** once so the public and staff-only values are stored.
5. **Settings tab, Invoices (GST):** check the seller details and enter the GST rate and the HSN or SAC code for food, items and delivery.
6. Existing service providers: open `provider.html`, tick the areas you serve and press **Save profile** once.

## Files of the website (upload to the root of the GitHub repository)
**Pages:** `index.html`, `booking.html`, `availability.html`, `items.html`, `cart.html`, `orders.html`, `invoice.html`,
`login.html`, `provider-login.html`, `provider.html`, `providers.html`, `admin.html`, `offline.html`,
`landing.html`, `thank-you.html`, `privacy.html`

**Scripts:** `config.js`, `states.js`, `auth.js`, `common.js`, `locations.js`, `attach.js`, `shop.js`, `map.js`, `script.js`,
`booking.js`, `availability.js`, `items.js`, `cart.js`, `orders.js`, `invoice.js`, `login.js`, `providers.js`, `provider.js`,
`listings.js`, `avail-shared.js`, `provider-avail.js`, `chatbot.js`, `admin.js`, `admin-providers.js`, `admin-master.js`,
`admin-shop.js`, `admin-orders.js`, `admin-avail.js`, `admin-earnings.js`, `admin-reports.js`, `admin-activity.js`, `lite.js`, `i18n.js`, `lang-hi.js`, `lang-kn.js`, `sw.js`

**Other:** `styles.css`, `logo.svg`, `manifest.webmanifest`, `CNAME`, `robots.txt`, `sitemap.xml`, `README.md`, `SETUP.md`,
the `icons` folder (4 PNG files) and the `vendor` folder (`vendor/leaflet`, 6 files).

The backend (`c:\D_Drive\dwaarseva-backend`) is **not** uploaded to GitHub Pages.

## Pages
- `index.html` home, services, quick request form, location selector
- `booking.html` 3-step booking with city and area (guests allowed; signed-in users get history, edit and cancel)
- `availability.html` who is available for each service (date, time window, area, how many are left), with "Book now" and "Send a request"
- `items.html` browse home-made food, reused and home-made items (delivery within 10 km), and flats and land (enquiry)
- `cart.html` cart and checkout (cash or UPI on delivery)
- `orders.html` my orders: status, expected delivery time, cancel, invoice
- `invoice.html` one GST tax invoice, printable
- `login.html` customer, manager and master login (email, Google, password reset)
- `providers.html` information for people who want to work with Dwaarseva, plus an application form
- `provider-login.html` provider login and sign up
- `provider.html` provider dashboard: profile, areas, ID and bank details, active switch, rating, services done, listings, availability, orders for my items, payments, attachments
- `admin.html` master dashboard (Bookings, Providers, Locations, Managers, Listings, Orders, Enquiries, Availability, Earnings, Reports, Activity, Settings) and manager dashboard (Bookings, Providers, Listings, Orders, Enquiries, Availability, Reports with counts only)

## Free plan (Lite mode) in short
There is no backend. `lite.js` does in the browser what the paid backend did:
- Places item orders (the customer's browser), cash or UPI on delivery. The rules check the order's shape and that total = items + delivery.
- When the master or a manager marks an order **Delivered**: records the delivery time, the providers' earnings and the GST invoice.
- Cancels availability bookings still "requested" after 4 hours when staff open the Bookings tab (`autoCancelHours` in `config.js`).
- **Download backup** in Settings saves the database as one file (weekly, by hand). Old activity-log entries are deleted when the master opens the Activity tab.
- Not available on the free plan: online payment, refunds, automatic emails, automatic daily backups. They need the Blaze plan and the backend (README.md, section 14).

## Availability (Stage 3) in short
- The counts, the 8-hour cut-off, the repeat limit (30 days) and the option lists (vehicle types, care types, shifts) are
  in `config.js` under `availability`. If you change the 8 hours there, also change the two `duration.value(8, 'h')`
  places in the Firestore rules, so the page and the rules agree.
- A booking made from the availability list is marked `counted`. It drops the entry's count when created and gives it back
  when cancelled. Cancel it through the site (or the Bookings tab) so the count returns.

## Free map and address search
`map.js` uses Leaflet (copied into `vendor/leaflet/`, so the site hosts it itself) and the free OpenStreetMap map tiles and
address search. There is no account, key or fee. OpenStreetMap asks for light use, and the site searches only when a
button is pressed. If traffic grows a lot, move to a hosted tile service.

## Roles in one table
| Role | How they get it | Sees and can change |
|---|---|---|
| Master admin | Email listed in `config.js` `adminEmails` and in the `isMaster()` rule | Everything |
| Manager | Master adds their Google email, cities and areas in the Managers tab | Bookings, providers, listings, orders, enquiries and availability in their cities and areas. Can issue invoices for orders in their areas. Cannot see PAN, Aadhaar, bank, UPI or payments |
| Provider | Signs up at `provider-login.html` | Own profile, own listings and their private details, own availability entries with booked counts and agreed times (no customer details), orders for own items (no customer details), own payments |
| Customer / guest | Signs up or uses the site as a guest | Own bookings, orders (cancel), enquiries and invoices |

## Stage 5 in short
- **Hindi and Kannada:** `i18n.js` with `lang-hi.js` and `lang-kn.js` (customer pages only). Switcher at the top right. See README.md, section 17.
- **Cook and Maid:** monthly plan only (`plans` in `config.js`).
- **Reports** and **Activity** tabs in the admin page. The activity log collection `activity` is in the rules above (master read only).
- **Backup:** the Download backup button in Settings (README.md, section 15). No console steps are needed.
- **Android app:** steps only, README.md section 16. It needs an empty `.nojekyll` file and `.well-known/assetlinks.json` at the repository root.
