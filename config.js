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

  // These accounts can open admin.html. Must match the Firestore rules in SETUP.md.
  // To add another admin later, add it to this list AND to the isAdmin() rule in Firestore.
  adminEmails: ["dwaarseva@gmail.com"],

  whatsapp: "919148702403",
  phone: "+91 91487 02403",
  email: "dwaarseva@gmail.com",
  formspree: "https://formspree.io/f/xdegagbk",

  // PLACEHOLDER: paste your hosted payment link (Razorpay / Stripe / PayPal). Used by landing.html.
  // In the provider dashboard, set the "after payment" redirect to https://dwaarseva.com/thank-you.html
  paymentLink: "",
};
