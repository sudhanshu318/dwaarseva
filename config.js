// Central settings for the Dwaarseva site. Edit the values below.
window.DWAARSEVA = {
  // Create a free project at https://console.firebase.google.com, add a Web app,
  // enable Authentication (Email/Password + Google) and Firestore, then paste the config here.
  firebase: {
    apiKey: "AIzaSyDsl_uRtbGAktQGHNPY4dHmo7g1NWXpEFQ",
    authDomain: "dwaarseva-3afef.firebaseapp.com",
    projectId: "dwaarseva-3afef",
    appId: "1:63764010622:web:a3277753fdaeb938a26a2f",
  },

  // PLACEHOLDER social profiles: replace with your real URLs.
  social: {
    instagram: "https://instagram.com/dwaarseva",
    facebook: "https://facebook.com/dwaarseva",
    x: "https://x.com/dwaarseva",
    linkedin: "https://linkedin.com/company/dwaarseva",
    youtube: "https://youtube.com/@dwaarseva",
  },

  // MASTER admin accounts (full control). Must match the isMaster() rule in the Firestore rules (SETUP.md).
  // To add another master admin later, add it here AND in that rule.
  // Managers (limited by city and area) are NOT listed here: the master admin adds them in admin.html.
  adminEmails: ["dwaarseva@gmail.com"],

  // Online payment (Razorpay) is NOT used on the free plan. Leave razorpayKeyId empty. (A Key ID starts with rzp_test_ or rzp_live_.)
  // The Key ID is public. NEVER put the Key Secret here: it goes only into Firebase (see README.md, Stage 4).
  // Leave it empty to hide the "Pay online" choice and take cash on delivery only.
  razorpayKeyId: "",

  // Region of the Firebase Cloud Functions. Must match REGION in the backend's functions/config.js.
  functionsRegion: "asia-south1",

  whatsapp: "919148702403",
  phone: "+91 91487 02403",
  email: "dwaarseva@gmail.com",
  formspree: "https://formspree.io/f/xdegagbk",

  // Single list of services used by the home page, booking form, provider forms, admin filters.
  // kind: "item" = listed items with prices (Stage 2), "service" = booked through the booking form.
  services: [
    { name: "Maid services", icon: "🧹", kind: "service", plans: ["Monthly"], desc: "Cleaning, utensils, laundry and daily housekeeping." },
    { name: "Cook", icon: "🍳", kind: "service", plans: ["Monthly"], desc: "Daily, part-time or party cooking, matched to your kitchen and taste." },
    { name: "Home-made food", icon: "🍲", kind: "item", itemType: "food", desc: "Fresh, hygienic meals prepared at home and delivered to you." },
    { name: "Driver", icon: "🚗", kind: "service", desc: "Daily and on-demand drivers you can rely on." },
    { name: "Delivery services", icon: "📦", kind: "service", desc: "Groceries, parcels and errands within the community." },
    { name: "Buy and sell", icon: "🛒", kind: "item", itemType: "item", desc: "Reused and home-made items from your neighbourhood." },
    { name: "Nursing", icon: "🩺", kind: "service", availType: "nursing", desc: "Trained nurses for home care, elderly care and post-surgery support." },
    { name: "Labour for loading/unloading", icon: "💪", kind: "service", desc: "Helpers for shifting, loading and unloading." },
    { name: "Helper for party/kitchen", icon: "🎉", kind: "service", desc: "Extra hands for parties, events and kitchen work." },
    { name: "Plumber", icon: "🚰", kind: "service", desc: "Leaks, fittings, bathroom and kitchen plumbing repairs." },
    { name: "Electrician", icon: "⚡", kind: "service", desc: "Wiring, switches, fans, lights and appliance fitting." },
    { name: "AC technician", icon: "❄️", kind: "service", desc: "AC service, repair and installation." },
    { name: "Outstation cab", icon: "🚕", kind: "service", availType: "cab", desc: "Comfortable cabs for trips out of town." },
    { name: "Airport cab", icon: "✈️", kind: "service", availType: "airport", desc: "On-time pickups and drops to the airport." },
    { name: "Land/Flat for Sale/Rent", icon: "🏠", kind: "item", itemType: "property", desc: "Flats and land listed for sale or rent. Our team will help you." },
    { name: "Other home services", icon: "🛠️", kind: "service", desc: "Need something else? Tell us and we will arrange it on request." },
  ],

  // Availability (Stage 3): extra details for nursing and cabs, and the rules for booking and cancelling.
  availability: {
    vehicleTypes: ["Hatchback", "Sedan", "SUV", "Tempo traveller"],
    careTypes: ["General", "Elderly care", "Post-surgery", "Baby care", "ICU"],
    shifts: ["Day", "Night", "Few hours", "24 hours"],
    maxCount: 100,         // most people or cars in one entry
    maxRepeatDays: 30,     // "repeat for the next N days"
    cutoffHours: 8,        // customers cannot book or cancel within this many hours of the start
    autoCancelHours: 4,    // a booking still "requested" after this many hours is cancelled when staff open the Bookings tab
  },

  // Time slots used when admins or managers edit a booking.
  slots: ["Morning (6am to 10am)", "Late morning (10am to 1pm)", "Afternoon (1pm to 5pm)", "Evening (5pm to 9pm)"],
  plans: ["Daily", "Weekly", "Monthly", "One-time"],
  // A service entry with its own "plans" list (Cook and Maid: Monthly only) offers only those plans on the booking forms.

  // PLACEHOLDER: paste your hosted payment link (Razorpay / Stripe / PayPal). Used by landing.html.
  // In the provider dashboard, set the "after payment" redirect to https://dwaarseva.com/thank-you.html
  paymentLink: "",
};
