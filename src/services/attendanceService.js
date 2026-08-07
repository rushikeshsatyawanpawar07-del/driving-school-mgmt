import { TRAINING_DAYS, VALIDITY_DAYS, getCourseTotalClasses } from "../config/schoolConfig";
import { checkCourseCompletion } from "./licenseReminderService";
import { completeStudent } from "./studentService";
import { db } from "../firebase";
import { doc, getDoc, getDocs, getDocsFromServer, updateDoc, addDoc, deleteDoc, collection, query, where, serverTimestamp, writeBatch } from "firebase/firestore";

const ATTENDANCE = "attendance";
const STUDENTS = "students";

export function isMonday(dateStr) {
  return new Date(dateStr + "T00:00:00").getDay() === 1;
}

function addDays(dateStr, days) {
  const d = new Date(dateStr + "T00:00:00");
  d.setDate(d.getDate() + days);
  return d.toISOString().split("T")[0];
}

export function computeStatus(student) {
  const progress = Number(student.trainingProgress) || 0;
  const maxDate = student.maximumValidDate;
  const today = new Date().toISOString().split("T")[0];
  const totalClasses = getCourseTotalClasses(student.course, student.totalClasses);

  if (!student.trainingStartDate) return "not_started";
  if (progress >= totalClasses) return "completed";
  if (today > maxDate) return "expired";
  return "active";
}

async function tryAutoComplete(studentId, newProgress, student) {
  const totalClasses = getCourseTotalClasses(student.course, student.totalClasses);
  if (newProgress >= totalClasses) {
    try {
      await completeStudent(studentId);
    } catch (e) {
      console.warn("Auto-complete failed for student:", studentId, e?.message || e);
    }
  }
}

export async function startTraining(studentId, startDate) {
  const maxDate = addDays(startDate, VALIDITY_DAYS);
  await updateDoc(doc(db, STUDENTS, studentId), {
    trainingStartDate: startDate,
    maximumValidDate: maxDate,
    trainingProgress: 0,
    trainingStatus: "active",
  });
}

async function recalcProgress(studentId, student) {
  const totalClasses = getCourseTotalClasses(student.course, student.totalClasses);
  const snap = await getDocs(query(collection(db, ATTENDANCE), where("studentId", "==", studentId)));
  const presentDays = snap.docs.reduce((sum, d) => {
    const data = d.data();
    if (data.present === true && (data.status === "confirmed" || !data.status)) {
      return sum + Math.round((Number(data.km) || 5) / 5);
    }
    return sum;
  }, 0);
  const newProgress = Math.min(presentDays, totalClasses);
  const newStatus = newProgress >= totalClasses ? "completed" : computeStatus({ ...student, trainingProgress: newProgress });
  await updateDoc(doc(db, STUDENTS, studentId), {
    trainingProgress: newProgress,
    trainingStatus: newStatus,
  });
  checkCourseCompletion(studentId).catch(() => {});
  tryAutoComplete(studentId, newProgress, student).catch(() => {});
}

export async function markAttendance(studentId, date, present, branchId, km = 5, kmNote = "") {
  if (isMonday(date)) throw new Error("Mondays are holidays. Cannot mark attendance.");

  const studentSnap = await getDoc(doc(db, STUDENTS, studentId));
  if (!studentSnap.exists()) throw new Error("Student not found");
  const student = studentSnap.data();

  if (!student.trainingStartDate) throw new Error("Training has not started yet.");

  const status = computeStatus(student);
  if (status === "completed") throw new Error("Course already completed.");
  if (status === "expired") throw new Error("Training validity expired. Penalty required.");

  const q = query(collection(db, ATTENDANCE), where("studentId", "==", studentId));
  const snap = await getDocs(q);
  const todaysRecord = snap.docs.find((d) => d.data().date === date);

  const kmData = { km: Number(km) || 5, kmNote: kmNote || "" };

  if (todaysRecord) {
    await updateDoc(doc(db, ATTENDANCE, todaysRecord.id), {
      present,
      status: "pending",
      markedAt: serverTimestamp(),
      branchId: branchId || null,
      ...kmData,
    });
  } else {
    await addDoc(collection(db, ATTENDANCE), {
      studentId, date, present, branchId: branchId || null,
      clientAuthUid: student.clientAuthUid || null,
      status: "pending",
      markedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      ...kmData,
    });
  }

  if (present) {
    const totalClasses = getCourseTotalClasses(student.course, student.totalClasses);
    const currentProgress = Number(student.trainingProgress) || 0;
    const kmDays = Math.round((Number(km) || 5) / 5);
    if (currentProgress + kmDays >= totalClasses) {
      tryAutoComplete(studentId, currentProgress + kmDays, student).catch(() => {});
    }
  }
}

export async function deleteAttendance(attendanceId) {
  const attSnap = await getDoc(doc(db, ATTENDANCE, attendanceId));
  if (!attSnap.exists()) return;
  const att = attSnap.data();
  await deleteDoc(doc(db, ATTENDANCE, attendanceId));

  const studentSnap = await getDoc(doc(db, STUDENTS, att.studentId));
  if (studentSnap.exists()) {
    await recalcProgress(att.studentId, studentSnap.data());
  }
}

export async function confirmAttendance(attendanceId) {
  const attSnap = await getDoc(doc(db, ATTENDANCE, attendanceId));
  if (!attSnap.exists()) throw new Error("Attendance record not found");
  const att = attSnap.data();

  await updateDoc(doc(db, ATTENDANCE, attendanceId), {
    status: "confirmed",
    confirmedAt: serverTimestamp(),
  });

  const studentSnap = await getDoc(doc(db, STUDENTS, att.studentId));
  if (!studentSnap.exists()) return;
  const student = studentSnap.data();
  const totalClasses = getCourseTotalClasses(student.course, student.totalClasses);
  const currentProgress = Number(student.trainingProgress) || 0;
  const kmDays = Math.round((Number(att.km) || 5) / 5);

  let newProgress;
  if (att.present) {
    newProgress = Math.min(currentProgress + kmDays, totalClasses);
  } else {
    newProgress = Math.max(currentProgress - kmDays, 0);
  }

  const newStatus = newProgress >= totalClasses ? "completed" : computeStatus({ ...student, trainingProgress: newProgress });
  await updateDoc(doc(db, STUDENTS, att.studentId), {
    trainingProgress: newProgress,
    trainingStatus: newStatus,
  });

  tryAutoComplete(att.studentId, newProgress, student).catch(() => {});
}

export async function autoConfirmPending() {
  const now = new Date();
  const cutoff = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const cutoffStr = cutoff.toISOString().split("T")[0];

  const q = query(
    collection(db, ATTENDANCE),
    where("status", "==", "pending")
  );
  const snap = await getDocs(q);

  const batch = writeBatch(db);
  const affectedStudents = new Set();

  for (const d of snap.docs) {
    const data = d.data();
    if (data.date <= cutoffStr) {
      batch.update(doc(db, ATTENDANCE, d.id), {
        status: "confirmed",
        confirmedAt: serverTimestamp(),
        autoConfirmed: true,
      });
      affectedStudents.add(data.studentId);
    }
  }

  if (affectedStudents.size > 0) {
    await batch.commit();
    for (const studentId of affectedStudents) {
      const sSnap = await getDoc(doc(db, STUDENTS, studentId));
      if (sSnap.exists()) await recalcProgress(studentId, sSnap.data());
    }
  }
}

export async function getPendingConfirmations(clientAuthUid) {
  const q = query(
    collection(db, ATTENDANCE),
    where("clientAuthUid", "==", clientAuthUid),
    where("status", "==", "pending")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getAttendance(studentId, branchId) {
  const q = query(
    collection(db, ATTENDANCE),
    where("studentId", "==", studentId),
    where("branchId", "==", branchId)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function getAttendanceForDate(studentId, date, branchId) {
  const q = query(
    collection(db, ATTENDANCE),
    where("studentId", "==", studentId),
    where("date", "==", date),
    where("branchId", "==", branchId)
  );
  const snap = await getDocs(q);
  return snap.empty ? null : { id: snap.docs[0].id, ...snap.docs[0].data() };
}

export async function migrateAttendanceClientAuth() {
  const snap = await getDocs(collection(db, ATTENDANCE));
  const batch = [];
  for (const docSnap of snap.docs) {
    const data = docSnap.data();
    if (data.clientAuthUid) continue;
    if (!data.studentId) continue;
    try {
      const studentSnap = await getDoc(doc(db, STUDENTS, data.studentId));
      if (studentSnap.exists() && studentSnap.data().clientAuthUid) {
        batch.push(
          updateDoc(doc(db, ATTENDANCE, docSnap.id), { clientAuthUid: studentSnap.data().clientAuthUid })
        );
      }
    } catch { /* skip */ }
  }
  await Promise.all(batch);
}

export async function syncProgress(studentId) {
  const studentSnap = await getDoc(doc(db, STUDENTS, studentId));
  if (!studentSnap.exists()) return;
  const student = studentSnap.data();
  const totalClasses = getCourseTotalClasses(student.course, student.totalClasses);

  const snap = await getDocsFromServer(query(collection(db, ATTENDANCE), where("studentId", "==", studentId)));
  const presentDays = snap.docs.reduce((sum, d) => {
    const data = d.data();
    if (data.present === true && (data.status === "confirmed" || !data.status)) {
      return sum + Math.round((Number(data.km) || 5) / 5);
    }
    return sum;
  }, 0);

  const newProgress = Math.min(presentDays, totalClasses);
  if (newProgress !== (Number(student.trainingProgress) || 0)) {
    const newStatus = newProgress >= totalClasses ? "completed" : computeStatus({ ...student, trainingProgress: newProgress });
    await updateDoc(doc(db, STUDENTS, studentId), {
      trainingProgress: newProgress,
      trainingStatus: newStatus,
    });
    tryAutoComplete(studentId, newProgress, student).catch(() => {});
  }
}
