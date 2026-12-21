# Dwaarseva site setup

This file covers the one-time Firebase setup and the Firestore rules. For the full guide (daily use, roles, testing,
troubleshooting and the roadmap) see **README.md**.

## 1. Firebase (login, bookings, providers, locations, managers)
1. Create a project at https://console.firebase.google.com and add a Web app.
2. **Authentication > Sign-in method:** enable **Email/Password**, **Google** and **Anonymous**.
   Anonymous lets guests place a booking without an account, so managers can see it.
3. **Authentication > Settings > Authorized domains:** add `dwaarseva.com`.
4. Copy the web app config values into `config.js` (`apiKey`, `authDomain`, `projectId`, `appId`).
   These keys are meant to be public. The rules below protect the data.
5. Create a **Firestore** database (Production mode), open the **Rules** tab, paste the rules below and **Publish**.
   The master admin email appears in the `isMaster()` function. If you change it, change `adminEmails` in `config.js` too.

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
    function inScope(d) {
      return d.get('city', '') in mgr().cities || d.get('areaKey', '') in mgr().areaKeys;
    }
    function providerInScope(p) {
      return p.get('cities', []).hasAny(mgr().cities) || p.get('areaKeys', []).hasAny(mgr().areaKeys);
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

      allow create: if request.auth != null
        && request.resource.data.uid == request.auth.uid
        && request.resource.data.status == 'requested';

      allow read: if request.auth != null && resource.data.uid == request.auth.uid;
      allow read: if isMaster();
      allow read: if isManager() && resource.data.get('city', '') in mgr().cities;
      allow read: if isManager() && resource.data.get('areaKey', '') in mgr().areaKeys;

      // Master: may change any booking field except the owner.
      allow update: if isMaster()
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly([
             'status', 'date', 'slot', 'price', 'name', 'phone', 'plan', 'community', 'flat', 'message',
             'city', 'area', 'areaKey', 'service', 'claimedBy', 'claimedByName', 'updatedAt']);
      // Manager: bookings inside their cities or areas. Cannot change the location or service.
      // A booking can be taken only when it is free, and only the taker can release it.
      allow update: if isManager() && inScope(resource.data)
        && request.resource.data.diff(resource.data).affectedKeys().hasOnly([
             'status', 'date', 'slot', 'price', 'name', 'phone', 'plan', 'community', 'flat', 'message',
             'claimedBy', 'claimedByName', 'updatedAt'])
        && claimOk();
      // Customer: edit details or cancel while the booking is open.
      allow update: if request.auth != null
        && resource.data.uid == request.auth.uid
        && resource.data.status in ['requested', 'confirmed']
        && request.resource.data.diff(resource.data).affectedKeys()
             .hasOnly(['plan', 'date', 'slot', 'community', 'flat', 'message', 'status', 'updatedAt'])
        && (request.resource.data.status == resource.data.status
            || request.resource.data.status == 'cancelled');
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
  }
}
```

## 2. Replace placeholders
- `config.js`: social profile URLs, phone, email, `paymentLink`.
- `config.js`, `services`: the one list of services used on every page.
- `chatbot.js`: edit the `INTENTS` list to change bot answers.

## 3. After publishing the rules
1. Sign in at `https://dwaarseva.com/login.html` with the master Google account, then open `admin.html`.
2. **Locations tab:** add your cities and areas.
3. **Managers tab:** add managers by their Google email and choose their cities or areas.
4. Existing service providers: open `provider.html`, tick the areas you serve and press **Save profile** once.
   This moves PAN, Aadhaar, bank and UPI into the private record and registers the areas.

## Pages
- `index.html` home, services, quick request form, location selector
- `booking.html` 3-step booking with city and area (guests allowed; signed-in users get history, edit and cancel)
- `login.html` customer, manager and master login (email, Google, password reset)
- `providers.html` information for people who want to work with Dwaarseva, plus an application form
- `provider-login.html` provider login and sign up
- `provider.html` provider dashboard: profile, areas, ID and bank details, active switch, rating, services done, payments, attachments
- `admin.html` master dashboard (Bookings, Providers, Locations, Managers) and manager dashboard (Bookings, Providers)

## Roles in one table
| Role | How they get it | Sees and can change |
|---|---|---|
| Master admin | Email listed in `config.js` `adminEmails` and in the `isMaster()` rule | Everything |
| Manager | Master adds their Google email, cities and areas in the Managers tab | Bookings and providers in their cities and areas: edit bookings, take bookings, verify providers, mark active. Cannot see PAN, Aadhaar, bank, UPI or payments |
| Provider | Signs up at `provider-login.html` | Own profile, own payments, own attachments |
| Customer / guest | Signs up or books as a guest | Own bookings |
