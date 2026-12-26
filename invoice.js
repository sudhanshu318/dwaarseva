// Shows one tax invoice (invoices/{orderId}). The customer who placed the order, the master and managers in scope can open it.
(function () {
  const A = window.dwAuth;
  const $ = (id) => document.getElementById(id);
  const msg = $("iv-msg");
  const id = new URLSearchParams(location.search).get("order") || "";

  // Amounts are stored in paise. Show rupees with two decimals.
  const rs = (paise) => (Number(paise || 0) / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const td = (tr, text, cls) => { const c = document.createElement("td"); c.textContent = text; if (cls) c.className = cls; tr.appendChild(c); return c; };

  function render(inv) {
    $("iv-seller-name").textContent = inv.seller.name;
    $("iv-seller-addr").textContent = inv.seller.address;
    $("iv-seller-gstin").textContent = inv.seller.gstin;
    $("iv-seller-phone").textContent = inv.seller.phone ? "Phone: " + inv.seller.phone : "";
    $("iv-no").textContent = inv.invoiceNo;
    $("iv-date").textContent = inv.issuedDate;
    $("iv-order").textContent = String(inv.orderId).slice(0, 8).toUpperCase();
    $("iv-buyer-name").textContent = inv.buyer.name;
    $("iv-buyer-addr").textContent = inv.buyer.address + (inv.buyer.city ? ", " + inv.buyer.city : "");
    $("iv-buyer-phone").textContent = "Phone: " + inv.buyer.phone + (inv.buyer.email ? " | " + inv.buyer.email : "");
    $("iv-pos").textContent = inv.placeOfSupply.state + " (" + inv.placeOfSupply.code + ")";
    $("iv-pay").textContent = inv.payment === "online" ? "Paid online" : "Cash on delivery";

    const body = $("iv-lines");
    body.textContent = "";
    inv.lines.forEach((l, i) => {
      const tr = document.createElement("tr");
      td(tr, String(i + 1));
      td(tr, l.description);
      td(tr, l.code);
      td(tr, String(l.qty), "num");
      td(tr, rs(l.unit), "num");
      td(tr, rs(l.taxable), "num");
      const tax = inv.intra
        ? "CGST " + (l.rate / 2) + "%: " + rs(l.cgst) + "\nSGST " + (l.rate / 2) + "%: " + rs(l.sgst)
        : "IGST " + l.rate + "%: " + rs(l.igst);
      const t = td(tr, tax, "num pre");
      td(tr, rs(l.total), "num");
      body.appendChild(tr);
    });

    const foot = $("iv-foot");
    foot.textContent = "";
    const row = (label, value, strong) => {
      const tr = document.createElement("tr");
      const th = document.createElement("th");
      th.colSpan = 7; th.scope = "row"; th.className = "num"; th.textContent = label;
      tr.appendChild(th);
      td(tr, value, "num" + (strong ? " strong" : ""));
      foot.appendChild(tr);
    };
    row("Total taxable value", rs(inv.totals.taxable));
    if (inv.intra) { row("CGST", rs(inv.totals.cgst)); row("SGST", rs(inv.totals.sgst)); }
    else row("IGST", rs(inv.totals.igst));
    row("Invoice total (incl. GST)", "Rs " + rs(inv.totals.total), true);

    document.title = "Invoice " + inv.invoiceNo + " | Dwaarseva";
    $("iv-doc").hidden = false;
    $("iv-actions").hidden = false;
    msg.hidden = true;
  }

  $("iv-print").addEventListener("click", () => window.print());

  async function init() {
    if (!A.configured || !id) { msg.textContent = "Invoice not found."; msg.className = "form-status error"; return; }
    await A.ready;
    if (!A.user) { msg.textContent = "Please open this page from the device you ordered on, or log in."; msg.className = "form-status error"; return; }
    try {
      const d = await A.db.collection("invoices").doc(id).get();
      if (!d.exists) { msg.textContent = "This invoice is not available. It is created when the order is delivered."; msg.className = "form-status error"; return; }
      render(d.data());
    } catch (_) {
      msg.textContent = "You cannot open this invoice with this account.";
      msg.className = "form-status error";
    }
  }
  init();
})();
