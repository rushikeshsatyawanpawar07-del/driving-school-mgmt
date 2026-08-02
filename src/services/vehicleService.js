import {
  collection, addDoc, updateDoc, deleteDoc, doc,
  getDoc, getDocs, query, orderBy, where, serverTimestamp, onSnapshot,
} from "firebase/firestore";
import { db } from "../firebase";

const COL = "vehicleServices";

export function subscribeVehicleServices(branchId, serviceType, callback) {
  const q = query(
    collection(db, COL),
    where("branchId", "==", branchId),
    where("serviceType", "==", serviceType),
    orderBy("createdAt", "desc")
  );
  return onSnapshot(q, (snap) => {
    callback(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
  });
}

export function subscribeAllVehicleServices(branchId, callback) {
  const q = query(
    collection(db, COL),
    where("branchId", "==", branchId)
  );
  return onSnapshot(
    q,
    (snap) => {
      const list = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      list.sort((a, b) => (b.createdAt?.toMillis?.() || 0) - (a.createdAt?.toMillis?.() || 0));
      callback(list);
    },
    (err) => {
      console.error("Vehicle services listen failed:", err?.message || err);
    }
  );
}

export async function getVehicleService(id) {
  const snap = await getDoc(doc(db, COL, id));
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
}

export async function addVehicleService(data) {
  const docRef = await addDoc(collection(db, COL), {
    ...data,
    createdAt: serverTimestamp(),
  });
  return docRef.id;
}

export async function updateVehicleService(id, data) {
  await updateDoc(doc(db, COL, id), { ...data });
}

export async function deleteVehicleService(id) {
  await deleteDoc(doc(db, COL, id));
}

export async function getVehicleServicesByType(branchId, serviceType) {
  const q = query(
    collection(db, COL),
    where("branchId", "==", branchId),
    where("serviceType", "==", serviceType),
    orderBy("createdAt", "desc")
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
