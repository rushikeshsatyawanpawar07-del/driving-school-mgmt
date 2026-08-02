import {
  collection, addDoc, updateDoc, deleteDoc, doc,
  getDoc, getDocs, query, orderBy, where, serverTimestamp, onSnapshot,
} from "firebase/firestore";
import { db } from "../firebase";

const COL = "licenseServices";

export function subscribeLicenseServices(branchId, callback) {
  const q = query(collection(db, COL), where("branchId", "==", branchId), orderBy("createdAt", "desc"));
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
}

export async function getLicenseService(id) {
  const snap = await getDoc(doc(db, COL, id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function addLicenseService(data) {
  const docRef = await addDoc(collection(db, COL), {
    ...data,
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function updateLicenseService(id, data) {
  await updateDoc(doc(db, COL, id), { ...data });
}

export async function deleteLicenseService(id) {
  await deleteDoc(doc(db, COL, id));
}

export async function searchLicenseServices(branchId, queryStr) {
  if (!queryStr) return [];
  const q = query(collection(db, COL), where("branchId", "==", branchId));
  const snap = await getDocs(q);
  const s = queryStr.toLowerCase().trim();
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((r) => (r.name && r.name.toLowerCase().includes(s)) || (r.phone && r.phone.includes(s)));
}
