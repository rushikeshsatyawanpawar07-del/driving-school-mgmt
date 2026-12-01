const SCHOOL = {
  name: "NEW BHARATIS MOTOR DRIVING SCHOOL",
  shortName: "Bhartis",
  address: "Near Phule Nagar Corner, Vadgaon BK, Pune - 411041",
  phone: "+91 86007 81044",
  email: "newbharatisdrivingschool@gmail.com",
  ownerPhone: "9762222203",

  // ================= LOCK SWITCH =================
  // enabled: true  -> app is locked, maintenance screen shows everywhere
  // enabled: false -> app works normally
  // Change this value and rebuild/deploy to toggle.
  maintenance: {
    enabled: false,
    title: "Under Maintenance",
    message:
      "We are carrying out scheduled maintenance on our system. The application will be back online shortly. Thank you for your patience.",
    // ⬇⬇ REPLACE BOTH OF THESE WITH YOUR OWN DETAILS ⬇⬇
    supportPhone: "+91 9579252561",
    supportEmail: "freelanceprojects.code@gmail.com",
  },
  studentIdPrefix: "DS",
  branchPrefixes: {
    branch_dhayari: "DH",
    branch_kirkatwadi: "KW",
    branch_vadgaon: "VG",
  },
  branchAddresses: {
    Dhayari: "Shop No. 01, Galaxy Corner, Survey No. 12/2A/1/16, Near Kailash Jeevan, Sterling Nisargad, Dhayari, Maharashtra Pune 411041",
    Kirkatwadi: "Shop No. 02 Amrita Vihar B Wing Gulabrao Nagar Kolhewadi - Kirkitwadi Sinhagad Road Pune 411024",
    Vadgaon: "Shop No. 02 S No. 55, Sadhana Arcade, 56/1/1, Near NSG Crown Building, Kudale Bagh, Vadgaon Budruk, Pune, Maharashtra 411041",
  },
  branchPhones: {
    Dhayari: "9762222203",
    Kirkatwadi: "9762222203",
    Vadgaon: "9762222203",
  },
  branchEmails: {
    Dhayari: "bharatismotordrivingschool@gmail.com",
    Kirkatwadi: "bharatismotordrivingschool@gmail.com",
    Vadgaon: "bharatismotordrivingschool@gmail.com",
  },
  branchSchoolNames: {
    Kirkatwadi: "BHARATIS DRIVING SCHOOL",
  },
  invoiceBranchSchoolNames: {
    Kirkatwadi: "BHARATIS DRIVING SCHOOL",
  },
  currency: "Rs. ",
  locale: "en-IN",
  whatsappMessage: (name) =>
    `Hello ${name}, you visited NEW BHARATIS MOTOR DRIVING SCHOOL a few days ago. Are you still interested in joining our driving course?`,
  studentWelcomeMessage: (student, schoolName) => {
    const name = schoolName || SCHOOL.name;
    return [
      `Hello ${student.name} 👋,`,
      ``,
      `Thank you for joining ${name}! 🎉 We are excited to have you as a part of our family.`,
      ``,
      `Here are your login details:`,
      `Student ID: ${student.studentId}`,
      `Password: ${student.phone}`,
      ``,
      `👉 Login to our website: https://driving-school-mgmt.vercel.app/login`,
      ``,
      `📲 Steps to Install Our App on Your Mobile:`,
      ``,
      `Step 1 – Open the above login link in your mobile browser (Chrome).`,
      ``,
      `Step 2 – After the page opens, look at the top right corner and click on the 3-dot menu (⋮).`,
      ``,
      `Step 3 – Scroll down the list that appears when you click on the 3 dots.`,
      ``,
      `Step 4 – Tap on the "Install App" or "Add to Home Screen" option.`,
      ``,
      `Step 5 – Click on the Install button.`,
      ``,
      `Step 6 – Wait for a couple of minutes, and you will see our app logo on your home screen. Now you can easily access all your details anytime! 🚗✅`,
      ``,
      `Thank you once again and happy driving! 😊`,
      `— ${name}`,
    ].join("\n");
  },
  courses: [
    { id: "Two Wheeler Training Only", label: "Two Wheeler Training Only", duration: "15 Days", totalClasses: "15", classDuration: "30 Minutes", price: 3000 },
    { id: "Two Wheeler Training + License", label: "Two Wheeler Training + License", duration: "15 Days", totalClasses: "15", classDuration: "30 Minutes", price: 5000 },
    { id: "Four Wheeler Training Only", label: "Four Wheeler Training Only", duration: "30 Days", totalClasses: "30", classDuration: "30 Minutes", price: 5000 },
    { id: "Four Wheeler Training + License", label: "Four Wheeler Training + License", duration: "30 Days", totalClasses: "30", classDuration: "30 Minutes", price: 7000 },
  ],
};

const COURSE_TOTAL_CLASSES = {};
SCHOOL.courses.forEach((c) => { COURSE_TOTAL_CLASSES[c.id] = parseInt(c.totalClasses); });

const TRAINING_DAYS = 25;

export function getCourseTotalClasses(courseId, override) {
  if (override) return Number(override);
  return COURSE_TOTAL_CLASSES[courseId] || TRAINING_DAYS;
}

export function getInvoiceSchoolName(branchName) {
  return (branchName && SCHOOL.invoiceBranchSchoolNames?.[branchName]) || "NEW BHARATIS DRIVING SCHOOL";
}

export { SCHOOL, COURSE_TOTAL_CLASSES, TRAINING_DAYS };
