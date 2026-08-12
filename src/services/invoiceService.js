import jsPDF from "jspdf";
import { doc, runTransaction, serverTimestamp } from "firebase/firestore";
import { db } from "../firebase";
import { SCHOOL, getInvoiceSchoolName } from "../config/schoolConfig";

const COUNTER_REF = doc(db, "counters", "invoiceCounter");

async function getNextInvoiceNumber() {
  const result = await runTransaction(db, async (transaction) => {
    const snap = await transaction.get(COUNTER_REF);
    let next = 1;
    if (snap.exists()) {
      next = (snap.data().last || 0) + 1;
    }
    transaction.set(COUNTER_REF, { last: next, updatedAt: serverTimestamp() });
    return next;
  });
  return "INV-" + String(result).padStart(4, "0");
}

function fmtDate(dateStr) {
  if (!dateStr) return "___ / ___ / ______";
  const parts = dateStr.split("-");
  if (parts.length === 3) {
    return parts[2] + " / " + parts[1] + " / " + parts[0];
  }
  return dateStr;
}

function fmtMoney(n) {
  return "Rs. " + Number(n || 0).toLocaleString("en-IN");
}

export async function generateInvoicePDF(student, _teachers, branchName) {
  await getNextInvoiceNumber();
  const docPdf = new jsPDF({ unit: "mm", format: "a4" });
  const pw = 210, ph = 297, m = 15;

  const schoolAddress = (branchName && SCHOOL.branchAddresses[branchName]) || SCHOOL.address;
  const schoolPhone = (branchName && SCHOOL.branchPhones?.[branchName]) || SCHOOL.phone;
  const schoolEmail = (branchName && SCHOOL.branchEmails?.[branchName]) || SCHOOL.email;

  let dev = false;
  try {
    const resp = await fetch("/fonts/NotoSansDevanagari.ttf");
    const blob = await resp.blob();
    const reader = new FileReader();
    await new Promise((resolve, reject) => {
      reader.onload = () => {
        const b64 = reader.result.split(",")[1];
        docPdf.addFileToVFS("NotoSansDevanagari.ttf", b64);
        docPdf.addFont("NotoSansDevanagari.ttf", "NotoSansDevanagari", "normal");
        docPdf.addFont("NotoSansDevanagari.ttf", "NotoSansDevanagari", "bold");
        dev = true;
        resolve();
      };
      reader.onerror = resolve;
      reader.readAsDataURL(blob);
    });
  } catch { /* fallback to helvetica */ }

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(10);
  docPdf.setTextColor(0, 0, 0);

  try {
    const resp = await fetch("/logo.jpeg");
    const blob = await resp.blob();
    const reader = new FileReader();
    await new Promise((resolve) => {
      reader.onload = () => {
        docPdf.addImage(reader.result, "JPEG", m, 10, 28, 28);
        resolve();
      };
      reader.onerror = resolve;
      reader.readAsDataURL(blob);
    });
  } catch { /* skip */ }

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(18);
  const schoolName = getInvoiceSchoolName(branchName);
  docPdf.text(schoolName, pw / 2, 46, { align: "center" });

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(9);

  const addrLines = docPdf.splitTextToSize(schoolAddress, pw - 2 * m);
  docPdf.text(addrLines, pw / 2, 54, { align: "center" });
  const addrHeight = addrLines.length * 4;

  docPdf.setFontSize(9);
  docPdf.text("Ph: " + schoolPhone + "  |  Email: " + schoolEmail, pw / 2, 54 + addrHeight + 2, { align: "center" });

  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.6);
  docPdf.line(m, 54 + addrHeight + 8, pw - m, 54 + addrHeight + 8);

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(22);
  const form14Y = 54 + addrHeight + 20;
  docPdf.text("FORM 14", pw / 2, form14Y, { align: "center" });

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("(See Rule 27 a & c)", pw / 2, form14Y + 8, { align: "center" });
  docPdf.text("Register showing the enrolments of trainee(s) in the Driving School establishment", pw / 2, form14Y + 16, { align: "center" });

  docPdf.setLineWidth(0.6);
  docPdf.line(m, form14Y + 20, pw - m, form14Y + 20);

  const photoX = pw - m - 35;
  const photoY = form14Y + 24;
  const photoW = 35;
  const photoH = 45;

  docPdf.setLineWidth(0.3);
  docPdf.rect(photoX, photoY, photoW, photoH);
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(9);
  docPdf.text("Paste", photoX + photoW / 2, photoY + photoH / 2 - 6, { align: "center" });
  docPdf.text("Passport", photoX + photoW / 2, photoY + photoH / 2, { align: "center" });
  docPdf.text("Size Photo", photoX + photoW / 2, photoY + photoH / 2 + 6, { align: "center" });

  function ul(x, y, w) {
    docPdf.setDrawColor(0, 0, 0);
    docPdf.setLineWidth(0.3);
    docPdf.line(x, y + 1, x + w, y + 1);
  }

  function labelB(x, y, text) {
    docPdf.setFont("helvetica", "bold");
    docPdf.setFontSize(10);
    docPdf.text(text, x, y);
    return docPdf.getTextWidth(text);
  }

  function valueN(x, y, text) {
    docPdf.setFont("helvetica", "normal");
    docPdf.setFontSize(10);
    docPdf.text(text, x, y);
  }

  let y = photoY + photoH + 4;

  const dayTime = student.batch === "Morning" ? (student.batchTime || "").replace(/\s*AM\s*/g, "").trim() : "";
  const nightTime = student.batch === "Evening" ? (student.batchTime || "").replace(/\s*PM\s*/g, "").trim() : "";

  const vModel = student.vehicleType || (student.selectedVehicles && student.selectedVehicles[0] ? student.selectedVehicles[0].name : "");

  const maxLeft = photoX - 3;

  function drawField(x, y, lbl, val, valW) {
    const lw = labelB(x, y, lbl);
    const sx = x + lw + 2;
    valueN(sx, y, val || "");
    const uw = Math.max(valW || 25, docPdf.getTextWidth(val || "") + 2);
    ul(sx, y, uw);
    return sx + uw;
  }

  function drawDateField(x, y, lbl, val) {
    const lw = labelB(x, y, lbl);
    const sx = x + lw + 2;
    const display = val ? fmtDate(val) : "___ / ___ / ______";
    valueN(sx, y, display);
    const placeholderW = docPdf.getTextWidth("___ / ___ / ______") + 2;
    const actualW = val ? docPdf.getTextWidth(fmtDate(val)) + 2 : 0;
    const uw = Math.max(placeholderW, actualW, 28);
    ul(sx, y, uw);
    return sx + uw;
  }

  let cx = m;
  cx = drawField(cx, y, "Registration No.", student.studentId || "", 30);
  drawField(cx + 5, y, "Vehicle Model", vModel, 28);
  y += 14;
  cx = m;
  drawDateField(cx, y, "Date", student.joiningDate || "");

  y = 124;
  const nameLw = labelB(m, y, "Name");
  const nameSx = m + nameLw + 2;
  valueN(nameSx, y, student.name || "");
  ul(nameSx, y, maxLeft - nameSx);

  y = 144;
  cx = m;
  cx = drawDateField(cx, y, "Date of Birth", student.dob || "");
  cx = drawField(cx + 5, y, "Blood Group", student.bloodGroup || "", 35);

  y = 162;
  const addrLw = labelB(m, y, "Address");
  const addrSx = m + addrLw + 2;
  const addrText = student.permanentAddress || student.address || "";
  const addrW = pw - m - addrSx;
  valueN(addrSx, y, addrText);
  ul(addrSx, y, addrW);

  y = 180;
  labelB(m, y, "Address");
  ul(m + docPdf.getTextWidth("Address") + 2, y, pw - m - (m + docPdf.getTextWidth("Address") + 2));

  y = 198;
  cx = m;
  cx = drawField(cx, y, "Mobile No.", student.phone || "", 35);
  cx = drawField(cx + 5, y, "Advance", fmtMoney(student.feesPaid), 30);
  drawField(cx + 5, y, "Balance", fmtMoney(student.pendingFees), 30);

  y = 216;
  cx = m;
  cx = drawField(cx, y, "Class Of Training", student.course || "", 40);

  const dayLw = labelB(cx + 5, y, "Time (Day)");
  const daySx = cx + 5 + dayLw + 2;
  valueN(daySx, y, dayTime);
  ul(daySx, y, Math.max(20, docPdf.getTextWidth(dayTime) + 2));
  valueN(daySx + Math.max(20, docPdf.getTextWidth(dayTime) + 2) + 2, y, "AM");

  const nightLw = labelB(daySx + 35, y, "Time (Night)");
  const nightSx = daySx + 35 + nightLw + 2;
  valueN(nightSx, y, nightTime);
  ul(nightSx, y, Math.max(20, docPdf.getTextWidth(nightTime) + 2));
  valueN(nightSx + Math.max(20, docPdf.getTextWidth(nightTime) + 2) + 2, y, "PM");

  y = 234;
  cx = m;
  cx = drawField(cx, y, "Driving License No.", student.dlNumber || "", 35);
  drawDateField(cx + 5, y, "Validity Up To", student.dlValidTill || "");

  y = 252;
  cx = m;
  cx = drawField(cx, y, "Learning License No.", student.llNumber || "", 35);
  cx = drawDateField(cx + 5, y, "Issue Date", student.llValidFrom || "");
  drawDateField(cx + 5, y, "Valid Till", student.llValidTo || "");

  y = 270;
  cx = m;
  cx = drawDateField(cx, y, "Completion Of Course", student.courseCompletionDate || "");
  drawDateField(cx + 5, y, "Passing Date (DL Test)", "");

  docPdf.addPage();

  let p2y = 20;
  const payments = Array.isArray(student.payments) && student.payments.length
    ? student.payments
    : ((student.feesPaid || 0) > 0
        ? [{ id: "p1", amount: Number(student.feesPaid) || 0, method: "Cash", date: student.joiningDate || "", note: "First payment" }]
        : []);

  if (payments.length) {
    docPdf.setFont("helvetica", "bold");
    docPdf.setFontSize(13);
    docPdf.text("Installment / Payment Details", pw / 2, p2y, { align: "center" });
    p2y += 9;

    const colNo = m;
    const colDate = m + 12;
    const colAmt = m + 48;
    const colMethod = m + 78;
    const colBal = pw - m - 28;

    docPdf.setFont("helvetica", "bold");
    docPdf.setFontSize(9);
    docPdf.text("No.", colNo, p2y);
    docPdf.text("Date", colDate, p2y);
    docPdf.text("Amount", colAmt, p2y);
    docPdf.text("Payment Method", colMethod, p2y);
    docPdf.text("Paid To Date", colBal, p2y);
    p2y += 2;
    docPdf.setLineWidth(0.3);
    docPdf.line(m, p2y, pw - m, p2y);
    p2y += 5;

    let running = 0;
    payments.forEach((p, i) => {
      running += Number(p.amount) || 0;
      docPdf.setFont("helvetica", "normal");
      docPdf.text(String(i + 1), colNo, p2y);
      docPdf.text(p.date ? fmtDate(p.date) : "—", colDate, p2y);
      docPdf.text(fmtMoney(p.amount), colAmt, p2y);
      docPdf.text(p.method || "Cash", colMethod, p2y);
      docPdf.text(fmtMoney(running), colBal, p2y);
      p2y += 6;
    });
    docPdf.setLineWidth(0.3);
    docPdf.line(m, p2y, pw - m, p2y);
    p2y += 10;
  }

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(16);
  docPdf.text("Terms and Conditions", pw / 2, p2y, { align: "center" });

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);

  const rules = [
    "1) Once paid, the fee will not be refunded or transferred to another",
    "   person for any reason.",
    "2) If the 25-day training is not completed within 40 days,",
    "   the additional fee will have to be paid.",
    "3) The training will start after the learning license is issued.",
    "4) After paying the fee, the candidate will be responsible for",
    "   attending the training on time.",
    "5) After 30 days of issuing the learning license, come to the office",
    "   for a permanent license.",
    "6) It is necessary to study traffic rules and signs for the learning",
    "   license exam.",
    "7) After passing the driving test for a permanent license, the driving",
    "   license will be delivered to your home by post within a month.",
    "8) Since the permanent license is delivered to your home by post,",
    "   the proof of the address you have provided must be correct.",
    "9) If the license does not arrive at your home, all responsibility",
    "   will be on the student.",
  ];

  const rtoLines = [
    "",
    "* It is necessary to bring all the original papers with you while",
    "  coming to R.T.O.",
    "",
    "  For Learning License :",
    "  Sangambridge R.T.O. Near Juna Bazar, Mangalwar Peth, Pune.",
    "  Time : After arriving at 1 pm, leave time till 5 pm.",
    "",
    "  For Permanent License :",
    "  Only 2 wheelers : Phule Nagar, Vishrantwadi, R.T.O.,",
    "                     Alandi Road, Pune.",
    "  2 wheelers and 4 wheelers : Nashikphata, Vallabhnagar ST Stand,",
    "  in front of Hotel Kalasagar, IDTR R.T.O. Kasarwadi Pune.",
    "  Time : After arriving at 7 am, leave time till 5 pm.",
  ];

  let ry = p2y + 13;
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);

  for (const rule of rules) {
    docPdf.text(rule, m, ry);
    ry += 5.5;
  }

  for (const line of rtoLines) {
    docPdf.text(line, m, ry);
    ry += 5.5;
  }

  ry += 12;

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(10);

  docPdf.text("Candidate Signature", m, ry);
  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.3);
  docPdf.line(m, ry + 2, m + 55, ry + 2);

  docPdf.text("Owner Signature", pw - m - 55, ry);
  docPdf.line(pw - m - 55, ry + 2, pw - m, ry + 2);

  const filename = (student.name || "Student").replace(/\s+/g, "_") + "_Form14.pdf";
  docPdf.save(filename);
}

export async function generateLicenseServiceInvoice(record, branchName, opts = {}) {
  const invNo = await getNextInvoiceNumber();
  const docPdf = new jsPDF({ unit: "mm", format: "a4" });
  const pw = 210, ph = 297, m = 15;

  const schoolAddress = (branchName && SCHOOL.branchAddresses[branchName]) || SCHOOL.address;
  const schoolPhone = (branchName && SCHOOL.branchPhones?.[branchName]) || SCHOOL.phone;
  const schoolEmail = (branchName && SCHOOL.branchEmails?.[branchName]) || SCHOOL.email;

  try {
    const resp = await fetch("/fonts/NotoSansDevanagari.ttf");
    const blob = await resp.blob();
    const reader = new FileReader();
    await new Promise((resolve, reject) => {
      reader.onload = () => {
        const b64 = reader.result.split(",")[1];
        docPdf.addFileToVFS("NotoSansDevanagari.ttf", b64);
        docPdf.addFont("NotoSansDevanagari.ttf", "NotoSansDevanagari", "normal");
        docPdf.addFont("NotoSansDevanagari.ttf", "NotoSansDevanagari", "bold");
        resolve();
      };
      reader.onerror = resolve;
      reader.readAsDataURL(blob);
    });
  } catch { /* fallback to helvetica */ }

  try {
    const resp = await fetch("/logo.jpeg");
    const blob = await resp.blob();
    const reader = new FileReader();
    await new Promise((resolve) => {
      reader.onload = () => {
        docPdf.addImage(reader.result, "JPEG", m, 10, 26, 26);
        resolve();
      };
      reader.onerror = resolve;
      reader.readAsDataURL(blob);
    });
  } catch { /* skip */ }

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(17);
  docPdf.setTextColor(0, 0, 0);
  docPdf.text(getInvoiceSchoolName(branchName), pw / 2, 33, { align: "center" });

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(9);
  const addrLines = docPdf.splitTextToSize(schoolAddress, pw - 2 * m);
  docPdf.text(addrLines, pw / 2, 40, { align: "center" });
  const addrHeight = addrLines.length * 4;
  docPdf.text("Ph: " + schoolPhone + "  |  Email: " + schoolEmail, pw / 2, 40 + addrHeight + 2, { align: "center" });

  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.6);
  docPdf.line(m, 40 + addrHeight + 8, pw - m, 40 + addrHeight + 8);

  const headY = 40 + addrHeight + 20;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(22);
  docPdf.text("INVOICE", pw / 2, headY, { align: "center" });

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Invoice No: " + invNo, m, headY + 8);
  docPdf.text("Date: " + new Date().toLocaleDateString("en-IN"), pw - m, headY + 8, { align: "right" });

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  docPdf.text("BILL TO", m, headY + 20);
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  let by = headY + 26;
  const billLines = [];
  if (record.name) billLines.push(record.name);
  if (record.phone) billLines.push("Phone: " + record.phone);
  if (record.email) billLines.push("Email: " + record.email);
  const billAddr = record.permanentAddress || record.temporaryAddress;
  if (billAddr) billLines.push("Address: " + billAddr);
  for (const line of billLines) {
    docPdf.text(line, m, by);
    by += 5;
  }

  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.3);
  docPdf.line(m, by + 4, pw - m, by + 4);

  let y = by + 12;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  docPdf.text("Service Details", m, y);
  y += 8;

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  const detailRows = [];
  if (record.work) detailRows.push(["Work / Service", record.work]);

  for (const [lbl, val] of detailRows) {
    docPdf.setFont("helvetica", "bold");
    docPdf.text(lbl + ":", m, y);
    docPdf.setFont("helvetica", "normal");
    const lw = docPdf.getTextWidth(lbl + ":");
    docPdf.text(String(val || ""), m + lw + 4, y);
    y += 6;
  }
  y += 6;

  const feeStart = y;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  docPdf.text("Fees Summary", m, feeStart);
  y = feeStart + 8;

  const totalFee = Number(record.totalFees) || 0;
  const originalFee = Number(record.fees) || 0;
  const paid = Number(record.feesPaid) || 0;
  const balance = Number(record.pendingFees) != null ? Number(record.pendingFees) : Math.max(0, totalFee - paid);
  const hasDiscount = originalFee > totalFee;

  const rows = [
    ["Service Amount", fmtMoney(originalFee)],
  ];
  if (hasDiscount) {
    rows.push(["Discount (" + (record.discountType === "percentage" ? record.discountValue + "%" : "Rs. " + (Number(record.discountValue) || 0)) + ")", "- " + fmtMoney(originalFee - totalFee)]);
  }
  rows.push(["Total Fees", fmtMoney(totalFee)]);
  rows.push(["Amount Paid", "- " + fmtMoney(paid)]);
  rows.push(["Balance Due", fmtMoney(balance)]);

  const col1 = m;
  const col2 = pw - m;
  for (const [lbl, val] of rows) {
    const isBold = lbl === "Total Fees" || lbl === "Balance Due";
    docPdf.setFont("helvetica", isBold ? "bold" : "normal");
    docPdf.setFontSize(10);
    docPdf.text(lbl, col1, y);
    docPdf.text(val, col2, y, { align: "right" });
    y += 6;
  }

  y += 2;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  const status = balance > 0 ? "PAYMENT STATUS: PARTIAL / PENDING" : "PAYMENT STATUS: PAID";
  docPdf.setTextColor(balance > 0 ? 200 : 0, balance > 0 ? 60 : 128, 0);
  docPdf.text(status, m, y);
  docPdf.setTextColor(0, 0, 0);

  y += 20;
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Thank you for choosing " + SCHOOL.name + ".", m, y);
  y += 8;
  docPdf.text("Note: This is a computer generated invoice.", m, y);

  y += 22;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(10);
  docPdf.text("Customer Signature", m, y);
  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.3);
  docPdf.line(m, y + 2, m + 55, y + 2);

  docPdf.text("Owner Signature", pw - m - 55, y);
  docPdf.line(pw - m - 55, y + 2, pw - m, y + 2);

  const filename = (record.name || "Customer").replace(/\s+/g, "_") + "_LicenseService_Invoice.pdf";
  if (opts.returnBlob) return docPdf.output("blob");
  docPdf.save(filename);
}

export async function generateTransferInvoice(record, branchName, opts = {}) {
  const invNo = await getNextInvoiceNumber();
  const docPdf = new jsPDF({ unit: "mm", format: "a4" });
  const pw = 210, ph = 297, m = 15;

  const schoolAddress = (branchName && SCHOOL.branchAddresses[branchName]) || SCHOOL.address;
  const schoolPhone = (branchName && SCHOOL.branchPhones?.[branchName]) || SCHOOL.phone;
  const schoolEmail = (branchName && SCHOOL.branchEmails?.[branchName]) || SCHOOL.email;

  try {
    const resp = await fetch("/fonts/NotoSansDevanagari.ttf");
    const blob = await resp.blob();
    const reader = new FileReader();
    await new Promise((resolve, reject) => {
      reader.onload = () => {
        const b64 = reader.result.split(",")[1];
        docPdf.addFileToVFS("NotoSansDevanagari.ttf", b64);
        docPdf.addFont("NotoSansDevanagari.ttf", "NotoSansDevanagari", "normal");
        docPdf.addFont("NotoSansDevanagari.ttf", "NotoSansDevanagari", "bold");
        resolve();
      };
      reader.onerror = resolve;
      reader.readAsDataURL(blob);
    });
  } catch { /* fallback to helvetica */ }

  try {
    const resp = await fetch("/logo.jpeg");
    const blob = await resp.blob();
    const reader = new FileReader();
    await new Promise((resolve) => {
      reader.onload = () => {
        docPdf.addImage(reader.result, "JPEG", m, 10, 26, 26);
        resolve();
      };
      reader.onerror = resolve;
      reader.readAsDataURL(blob);
    });
  } catch { /* skip */ }

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(17);
  docPdf.setTextColor(0, 0, 0);
  docPdf.text(getInvoiceSchoolName(branchName), pw / 2, 33, { align: "center" });

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(9);
  const addrLines = docPdf.splitTextToSize(schoolAddress, pw - 2 * m);
  docPdf.text(addrLines, pw / 2, 40, { align: "center" });
  const addrHeight = addrLines.length * 4;
  docPdf.text("Ph: " + schoolPhone + "  |  Email: " + schoolEmail, pw / 2, 40 + addrHeight + 2, { align: "center" });

  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.6);
  docPdf.line(m, 40 + addrHeight + 8, pw - m, 40 + addrHeight + 8);

  const headY = 40 + addrHeight + 20;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(22);
  docPdf.text("INVOICE", pw / 2, headY, { align: "center" });

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Invoice No: " + invNo, m, headY + 8);
  docPdf.text("Date: " + new Date().toLocaleDateString("en-IN"), pw - m, headY + 8, { align: "right" });

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  docPdf.text("TRANSFER OF OWNERSHIP", m, headY + 20);
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Vehicle Number: " + (record.vehicleNumber || "___"), pw - m, headY + 20, { align: "right" });

  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.3);
  docPdf.line(m, headY + 24, pw - m, headY + 24);

  let y = headY + 34;
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  const partyRows = [
    ["Buyer Name", record.buyerName],
    ["Buyer Phone", record.buyerPhone],
    ["Seller Name", record.sellerName],
    ["Seller Phone", record.sellerPhone],
  ];
  for (const [lbl, val] of partyRows) {
    docPdf.setFont("helvetica", "bold");
    docPdf.text(lbl + ":", m, y);
    docPdf.setFont("helvetica", "normal");
    const lw = docPdf.getTextWidth(lbl + ":");
    docPdf.text(String(val || ""), m + lw + 4, y);
    y += 7;
  }
  y += 6;

  const feeStart = y;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  docPdf.text("Fees Summary", m, feeStart);
  y = feeStart + 8;

  const totalFee = Number(record.totalFees) || 0;
  const originalFee = Number(record.fees) || 0;
  const paid = Number(record.feesPaid) || 0;
  const balance = Number(record.pendingFees) != null ? Number(record.pendingFees) : Math.max(0, totalFee - paid);
  const hasDiscount = originalFee > totalFee;

  const rows = [
    ["Service Amount", fmtMoney(originalFee)],
  ];
  if (hasDiscount) {
    rows.push(["Discount (" + (record.discountType === "percentage" ? record.discountValue + "%" : "Rs. " + (Number(record.discountValue) || 0)) + ")", "- " + fmtMoney(originalFee - totalFee)]);
  }
  rows.push(["Total Fees", fmtMoney(totalFee)]);
  rows.push(["Amount Paid", "- " + fmtMoney(paid)]);
  rows.push(["Balance Due", fmtMoney(balance)]);

  const col1 = m;
  const col2 = pw - m;
  for (const [lbl, val] of rows) {
    const isBold = lbl === "Total Fees" || lbl === "Balance Due";
    docPdf.setFont("helvetica", isBold ? "bold" : "normal");
    docPdf.setFontSize(10);
    docPdf.text(lbl, col1, y);
    docPdf.text(val, col2, y, { align: "right" });
    y += 6;
  }

  y += 2;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  const status = balance > 0 ? "PAYMENT STATUS: PARTIAL / PENDING" : "PAYMENT STATUS: PAID";
  docPdf.setTextColor(balance > 0 ? 200 : 0, balance > 0 ? 60 : 128, 0);
  docPdf.text(status, m, y);
  docPdf.setTextColor(0, 0, 0);

  y += 10;
  if (record.note) {
    docPdf.setFont("helvetica", "bold");
    docPdf.setFontSize(10);
    docPdf.text("Note:", m, y);
    docPdf.setFont("helvetica", "normal");
    const noteLines = docPdf.splitTextToSize(String(record.note), pw - 2 * m - 10);
    docPdf.text(noteLines, m + 10, y);
    y += noteLines.length * 5 + 6;
  }

  y += 10;
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Thank you for choosing " + SCHOOL.name + ".", m, y);
  y += 8;
  docPdf.text("Note: This is a computer generated invoice.", m, y);

  y += 22;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(10);
  docPdf.text("Buyer Signature", m, y);
  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.3);
  docPdf.line(m, y + 2, m + 55, y + 2);

  docPdf.text("Owner Signature", pw - m - 55, y);
  docPdf.line(pw - m - 55, y + 2, pw - m, y + 2);

  const filename = (record.buyerName || "Customer").replace(/\s+/g, "_") + "_TransferOfOwnership_Invoice.pdf";
  if (opts.returnBlob) return docPdf.output("blob");
  docPdf.save(filename);
}

export async function generatePucInvoice(record, branchName, opts = {}) {
  const invNo = await getNextInvoiceNumber();
  const docPdf = new jsPDF({ unit: "mm", format: "a4" });
  const pw = 210, ph = 297, m = 15;

  const schoolAddress = (branchName && SCHOOL.branchAddresses[branchName]) || SCHOOL.address;
  const schoolPhone = (branchName && SCHOOL.branchPhones?.[branchName]) || SCHOOL.phone;
  const schoolEmail = (branchName && SCHOOL.branchEmails?.[branchName]) || SCHOOL.email;

  try {
    const resp = await fetch("/fonts/NotoSansDevanagari.ttf");
    const blob = await resp.blob();
    const reader = new FileReader();
    await new Promise((resolve, reject) => {
      reader.onload = () => {
        const b64 = reader.result.split(",")[1];
        docPdf.addFileToVFS("NotoSansDevanagari.ttf", b64);
        docPdf.addFont("NotoSansDevanagari.ttf", "NotoSansDevanagari", "normal");
        docPdf.addFont("NotoSansDevanagari.ttf", "NotoSansDevanagari", "bold");
        resolve();
      };
      reader.onerror = resolve;
      reader.readAsDataURL(blob);
    });
  } catch { /* fallback to helvetica */ }

  try {
    const resp = await fetch("/logo.jpeg");
    const blob = await resp.blob();
    const reader = new FileReader();
    await new Promise((resolve) => {
      reader.onload = () => {
        docPdf.addImage(reader.result, "JPEG", m, 10, 26, 26);
        resolve();
      };
      reader.onerror = resolve;
      reader.readAsDataURL(blob);
    });
  } catch { /* skip */ }

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(17);
  docPdf.setTextColor(0, 0, 0);
  docPdf.text(getInvoiceSchoolName(branchName), pw / 2, 33, { align: "center" });

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(9);
  const addrLines = docPdf.splitTextToSize(schoolAddress, pw - 2 * m);
  docPdf.text(addrLines, pw / 2, 40, { align: "center" });
  const addrHeight = addrLines.length * 4;
  docPdf.text("Ph: " + schoolPhone + "  |  Email: " + schoolEmail, pw / 2, 40 + addrHeight + 2, { align: "center" });

  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.6);
  docPdf.line(m, 40 + addrHeight + 8, pw - m, 40 + addrHeight + 8);

  const headY = 40 + addrHeight + 20;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(22);
  docPdf.text("INVOICE", pw / 2, headY, { align: "center" });

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Invoice No: " + invNo, m, headY + 8);
  docPdf.text("Date: " + new Date().toLocaleDateString("en-IN"), pw - m, headY + 8, { align: "right" });

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  docPdf.text("PUC (POLLUTION UNDER CONTROL)", m, headY + 20);
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Vehicle Number: " + (record.vehicleNumber || "___"), pw - m, headY + 20, { align: "right" });

  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.3);
  docPdf.line(m, headY + 24, pw - m, headY + 24);

  let y = headY + 34;
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  const detailRows = [
    ["Name", record.name],
    ["Phone", record.phone],
    ["Address", record.address],
    ["PUC Issue Date", fmtDate(record.pucIssueDate)],
    ["PUC Expiry Date", fmtDate(record.pucExpiryDate)],
  ];
  for (const [lbl, val] of detailRows) {
    docPdf.setFont("helvetica", "bold");
    docPdf.text(lbl + ":", m, y);
    docPdf.setFont("helvetica", "normal");
    const lw = docPdf.getTextWidth(lbl + ":");
    const valStr = String(val || "");
    if (lbl === "Address") {
      const addrSplit = docPdf.splitTextToSize(valStr, pw - 2 * m - 20);
      docPdf.text(addrSplit, m + lw + 4, y);
      y += addrSplit.length * 5;
    } else {
      docPdf.text(valStr, m + lw + 4, y);
      y += 7;
    }
  }
  y += 6;

  const feeStart = y;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  docPdf.text("Fees Summary", m, feeStart);
  y = feeStart + 8;

  const totalFee = Number(record.totalFees) || 0;
  const originalFee = Number(record.fees) || 0;
  const paid = Number(record.feesPaid) || 0;
  const balance = Number(record.pendingFees) != null ? Number(record.pendingFees) : Math.max(0, totalFee - paid);
  const hasDiscount = originalFee > totalFee;

  const rows = [
    ["Service Amount", fmtMoney(originalFee)],
  ];
  if (hasDiscount) {
    rows.push(["Discount (" + (record.discountType === "percentage" ? record.discountValue + "%" : "Rs. " + (Number(record.discountValue) || 0)) + ")", "- " + fmtMoney(originalFee - totalFee)]);
  }
  rows.push(["Total Fees", fmtMoney(totalFee)]);
  rows.push(["Amount Paid", "- " + fmtMoney(paid)]);
  rows.push(["Balance Due", fmtMoney(balance)]);

  const col1 = m;
  const col2 = pw - m;
  for (const [lbl, val] of rows) {
    const isBold = lbl === "Total Fees" || lbl === "Balance Due";
    docPdf.setFont("helvetica", isBold ? "bold" : "normal");
    docPdf.setFontSize(10);
    docPdf.text(lbl, col1, y);
    docPdf.text(val, col2, y, { align: "right" });
    y += 6;
  }

  y += 2;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  const status = balance > 0 ? "PAYMENT STATUS: PARTIAL / PENDING" : "PAYMENT STATUS: PAID";
  docPdf.setTextColor(balance > 0 ? 200 : 0, balance > 0 ? 60 : 128, 0);
  docPdf.text(status, m, y);
  docPdf.setTextColor(0, 0, 0);

  y += 10;
  if (record.note) {
    docPdf.setFont("helvetica", "bold");
    docPdf.setFontSize(10);
    docPdf.text("Note:", m, y);
    docPdf.setFont("helvetica", "normal");
    const noteLines = docPdf.splitTextToSize(String(record.note), pw - 2 * m - 10);
    docPdf.text(noteLines, m + 10, y);
    y += noteLines.length * 5 + 6;
  }

  y += 10;
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Thank you for choosing " + SCHOOL.name + ".", m, y);
  y += 8;
  docPdf.text("Note: This is a computer generated invoice.", m, y);

  y += 22;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(10);
  docPdf.text("Customer Signature", m, y);
  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.3);
  docPdf.line(m, y + 2, m + 55, y + 2);

  docPdf.text("Owner Signature", pw - m - 55, y);
  docPdf.line(pw - m - 55, y + 2, pw - m, y + 2);

  const filename = (record.name || "Customer").replace(/\s+/g, "_") + "_PUC_Invoice.pdf";
  if (opts.returnBlob) return docPdf.output("blob");
  docPdf.save(filename);
}

export async function generateInsuranceInvoice(record, branchName, opts = {}) {
  const invNo = await getNextInvoiceNumber();
  const docPdf = new jsPDF({ unit: "mm", format: "a4" });
  const pw = 210, ph = 297, m = 15;

  const schoolAddress = (branchName && SCHOOL.branchAddresses[branchName]) || SCHOOL.address;
  const schoolPhone = (branchName && SCHOOL.branchPhones?.[branchName]) || SCHOOL.phone;
  const schoolEmail = (branchName && SCHOOL.branchEmails?.[branchName]) || SCHOOL.email;

  try {
    const resp = await fetch("/fonts/NotoSansDevanagari.ttf");
    const blob = await resp.blob();
    const reader = new FileReader();
    await new Promise((resolve, reject) => {
      reader.onload = () => {
        const b64 = reader.result.split(",")[1];
        docPdf.addFileToVFS("NotoSansDevanagari.ttf", b64);
        docPdf.addFont("NotoSansDevanagari.ttf", "NotoSansDevanagari", "normal");
        docPdf.addFont("NotoSansDevanagari.ttf", "NotoSansDevanagari", "bold");
        resolve();
      };
      reader.onerror = resolve;
      reader.readAsDataURL(blob);
    });
  } catch { /* fallback to helvetica */ }

  try {
    const resp = await fetch("/logo.jpeg");
    const blob = await resp.blob();
    const reader = new FileReader();
    await new Promise((resolve) => {
      reader.onload = () => {
        docPdf.addImage(reader.result, "JPEG", m, 10, 26, 26);
        resolve();
      };
      reader.onerror = resolve;
      reader.readAsDataURL(blob);
    });
  } catch { /* skip */ }

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(17);
  docPdf.setTextColor(0, 0, 0);
  docPdf.text(getInvoiceSchoolName(branchName), pw / 2, 33, { align: "center" });

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(9);
  const addrLines = docPdf.splitTextToSize(schoolAddress, pw - 2 * m);
  docPdf.text(addrLines, pw / 2, 40, { align: "center" });
  const addrHeight = addrLines.length * 4;
  docPdf.text("Ph: " + schoolPhone + "  |  Email: " + schoolEmail, pw / 2, 40 + addrHeight + 2, { align: "center" });

  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.6);
  docPdf.line(m, 40 + addrHeight + 8, pw - m, 40 + addrHeight + 8);

  const headY = 40 + addrHeight + 20;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(22);
  docPdf.text("INVOICE", pw / 2, headY, { align: "center" });

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Invoice No: " + invNo, m, headY + 8);
  docPdf.text("Date: " + new Date().toLocaleDateString("en-IN"), pw - m, headY + 8, { align: "right" });

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  docPdf.text("VEHICLE INSURANCE", m, headY + 20);
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Vehicle Number: " + (record.vehicleNumber || "___"), pw - m, headY + 20, { align: "right" });

  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.3);
  docPdf.line(m, headY + 24, pw - m, headY + 24);

  let y = headY + 34;
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  const detailRows = [
    ["Name", record.name],
    ["Phone", record.phone],
    ["Insurance Issue Date", fmtDate(record.insuranceIssueDate)],
    ["Insurance Expiry Date", fmtDate(record.insuranceExpiryDate)],
  ];
  for (const [lbl, val] of detailRows) {
    docPdf.setFont("helvetica", "bold");
    docPdf.text(lbl + ":", m, y);
    docPdf.setFont("helvetica", "normal");
    const lw = docPdf.getTextWidth(lbl + ":");
    docPdf.text(String(val || ""), m + lw + 4, y);
    y += 7;
  }
  y += 6;

  const feeStart = y;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  docPdf.text("Fees Summary", m, feeStart);
  y = feeStart + 8;

  const totalFee = Number(record.totalFees) || 0;
  const originalFee = Number(record.fees) || 0;
  const paid = Number(record.feesPaid) || 0;
  const balance = Number(record.pendingFees) != null ? Number(record.pendingFees) : Math.max(0, totalFee - paid);
  const hasDiscount = originalFee > totalFee;

  const rows = [
    ["Service Amount", fmtMoney(originalFee)],
  ];
  if (hasDiscount) {
    rows.push(["Discount (" + (record.discountType === "percentage" ? record.discountValue + "%" : "Rs. " + (Number(record.discountValue) || 0)) + ")", "- " + fmtMoney(originalFee - totalFee)]);
  }
  rows.push(["Total Fees", fmtMoney(totalFee)]);
  rows.push(["Amount Paid", "- " + fmtMoney(paid)]);
  rows.push(["Balance Due", fmtMoney(balance)]);

  const col1 = m;
  const col2 = pw - m;
  for (const [lbl, val] of rows) {
    const isBold = lbl === "Total Fees" || lbl === "Balance Due";
    docPdf.setFont("helvetica", isBold ? "bold" : "normal");
    docPdf.setFontSize(10);
    docPdf.text(lbl, col1, y);
    docPdf.text(val, col2, y, { align: "right" });
    y += 6;
  }

  y += 2;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  const status = balance > 0 ? "PAYMENT STATUS: PARTIAL / PENDING" : "PAYMENT STATUS: PAID";
  docPdf.setTextColor(balance > 0 ? 200 : 0, balance > 0 ? 60 : 128, 0);
  docPdf.text(status, m, y);
  docPdf.setTextColor(0, 0, 0);

  y += 10;
  if (record.note) {
    docPdf.setFont("helvetica", "bold");
    docPdf.setFontSize(10);
    docPdf.text("Note:", m, y);
    docPdf.setFont("helvetica", "normal");
    const noteLines = docPdf.splitTextToSize(String(record.note), pw - 2 * m - 10);
    docPdf.text(noteLines, m + 10, y);
    y += noteLines.length * 5 + 6;
  }

  y += 10;
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Thank you for choosing " + SCHOOL.name + ".", m, y);
  y += 8;
  docPdf.text("Note: This is a computer generated invoice.", m, y);

  y += 22;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(10);
  docPdf.text("Customer Signature", m, y);
  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.3);
  docPdf.line(m, y + 2, m + 55, y + 2);

  docPdf.text("Owner Signature", pw - m - 55, y);
  docPdf.line(pw - m - 55, y + 2, pw - m, y + 2);

  const filename = (record.name || "Customer").replace(/\s+/g, "_") + "_Insurance_Invoice.pdf";
  if (opts.returnBlob) return docPdf.output("blob");
  docPdf.save(filename);
}

export async function generateHypothicationInvoice(record, branchName, opts = {}) {
  const invNo = await getNextInvoiceNumber();
  const docPdf = new jsPDF({ unit: "mm", format: "a4" });
  const pw = 210, ph = 297, m = 15;

  const schoolAddress = (branchName && SCHOOL.branchAddresses[branchName]) || SCHOOL.address;
  const schoolPhone = (branchName && SCHOOL.branchPhones?.[branchName]) || SCHOOL.phone;
  const schoolEmail = (branchName && SCHOOL.branchEmails?.[branchName]) || SCHOOL.email;

  try {
    const resp = await fetch("/fonts/NotoSansDevanagari.ttf");
    const blob = await resp.blob();
    const reader = new FileReader();
    await new Promise((resolve, reject) => {
      reader.onload = () => {
        const b64 = reader.result.split(",")[1];
        docPdf.addFileToVFS("NotoSansDevanagari.ttf", b64);
        docPdf.addFont("NotoSansDevanagari.ttf", "NotoSansDevanagari", "normal");
        docPdf.addFont("NotoSansDevanagari.ttf", "NotoSansDevanagari", "bold");
        resolve();
      };
      reader.onerror = resolve;
      reader.readAsDataURL(blob);
    });
  } catch { /* fallback to helvetica */ }

  try {
    const resp = await fetch("/logo.jpeg");
    const blob = await resp.blob();
    const reader = new FileReader();
    await new Promise((resolve) => {
      reader.onload = () => {
        docPdf.addImage(reader.result, "JPEG", m, 10, 26, 26);
        resolve();
      };
      reader.onerror = resolve;
      reader.readAsDataURL(blob);
    });
  } catch { /* skip */ }

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(17);
  docPdf.setTextColor(0, 0, 0);
  docPdf.text(getInvoiceSchoolName(branchName), pw / 2, 33, { align: "center" });

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(9);
  const addrLines = docPdf.splitTextToSize(schoolAddress, pw - 2 * m);
  docPdf.text(addrLines, pw / 2, 40, { align: "center" });
  const addrHeight = addrLines.length * 4;
  docPdf.text("Ph: " + schoolPhone + "  |  Email: " + schoolEmail, pw / 2, 40 + addrHeight + 2, { align: "center" });

  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.6);
  docPdf.line(m, 40 + addrHeight + 8, pw - m, 40 + addrHeight + 8);

  const headY = 40 + addrHeight + 20;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(22);
  docPdf.text("INVOICE", pw / 2, headY, { align: "center" });

  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Invoice No: " + invNo, m, headY + 8);
  docPdf.text("Date: " + new Date().toLocaleDateString("en-IN"), pw - m, headY + 8, { align: "right" });

  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  docPdf.text("VEHICLE HYPOTHICATION", m, headY + 20);
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Vehicle Number: " + (record.vehicleNumber || "___"), pw - m, headY + 20, { align: "right" });

  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.3);
  docPdf.line(m, headY + 24, pw - m, headY + 24);

  let y = headY + 34;
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  const detailRows = [
    ["Name", record.name],
    ["Phone", record.phone],
  ];
  for (const [lbl, val] of detailRows) {
    docPdf.setFont("helvetica", "bold");
    docPdf.text(lbl + ":", m, y);
    docPdf.setFont("helvetica", "normal");
    const lw = docPdf.getTextWidth(lbl + ":");
    docPdf.text(String(val || ""), m + lw + 4, y);
    y += 7;
  }
  y += 6;

  const feeStart = y;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  docPdf.text("Fees Summary", m, feeStart);
  y = feeStart + 8;

  const totalFee = Number(record.totalFees) || 0;
  const originalFee = Number(record.fees) || 0;
  const paid = Number(record.feesPaid) || 0;
  const balance = Number(record.pendingFees) != null ? Number(record.pendingFees) : Math.max(0, totalFee - paid);
  const hasDiscount = originalFee > totalFee;

  const rows = [
    ["Service Amount", fmtMoney(originalFee)],
  ];
  if (hasDiscount) {
    rows.push(["Discount (" + (record.discountType === "percentage" ? record.discountValue + "%" : "Rs. " + (Number(record.discountValue) || 0)) + ")", "- " + fmtMoney(originalFee - totalFee)]);
  }
  rows.push(["Total Fees", fmtMoney(totalFee)]);
  rows.push(["Amount Paid", "- " + fmtMoney(paid)]);
  rows.push(["Balance Due", fmtMoney(balance)]);

  const col1 = m;
  const col2 = pw - m;
  for (const [lbl, val] of rows) {
    const isBold = lbl === "Total Fees" || lbl === "Balance Due";
    docPdf.setFont("helvetica", isBold ? "bold" : "normal");
    docPdf.setFontSize(10);
    docPdf.text(lbl, col1, y);
    docPdf.text(val, col2, y, { align: "right" });
    y += 6;
  }

  y += 2;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(11);
  const status = balance > 0 ? "PAYMENT STATUS: PARTIAL / PENDING" : "PAYMENT STATUS: PAID";
  docPdf.setTextColor(balance > 0 ? 200 : 0, balance > 0 ? 60 : 128, 0);
  docPdf.text(status, m, y);
  docPdf.setTextColor(0, 0, 0);

  y += 10;
  if (record.note) {
    docPdf.setFont("helvetica", "bold");
    docPdf.setFontSize(10);
    docPdf.text("Note:", m, y);
    docPdf.setFont("helvetica", "normal");
    const noteLines = docPdf.splitTextToSize(String(record.note), pw - 2 * m - 10);
    docPdf.text(noteLines, m + 10, y);
    y += noteLines.length * 5 + 6;
  }

  y += 10;
  docPdf.setFont("helvetica", "normal");
  docPdf.setFontSize(10);
  docPdf.text("Thank you for choosing " + SCHOOL.name + ".", m, y);
  y += 8;
  docPdf.text("Note: This is a computer generated invoice.", m, y);

  y += 22;
  docPdf.setFont("helvetica", "bold");
  docPdf.setFontSize(10);
  docPdf.text("Customer Signature", m, y);
  docPdf.setDrawColor(0, 0, 0);
  docPdf.setLineWidth(0.3);
  docPdf.line(m, y + 2, m + 55, y + 2);

  docPdf.text("Owner Signature", pw - m - 55, y);
  docPdf.line(pw - m - 55, y + 2, pw - m, y + 2);

  const filename = (record.name || "Customer").replace(/\s+/g, "_") + "_Hypothication_Invoice.pdf";
  if (opts.returnBlob) return docPdf.output("blob");
  docPdf.save(filename);
}

export async function shareInvoiceWhatsApp(generateFn, payload, branchName, caption) {
  const blob = await generateFn(payload, branchName, { returnBlob: true });
  const personName = payload.buyerName || payload.name || "Invoice";
  const fileName = personName.replace(/\s+/g, "_") + "_Invoice.pdf";
  const file = new File([blob], fileName, { type: "application/pdf" });
  if (typeof navigator !== "undefined" && navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], text: caption });
    return "shared";
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 3000);
  return "downloaded";
}
