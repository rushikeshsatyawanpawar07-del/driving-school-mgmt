import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore } from "firebase-admin/firestore";
import { readFileSync } from "node:fs";

const sa = JSON.parse(readFileSync("./serviceAccountKey.json", "utf8"));
initializeApp({ credential: cert(sa) });
const db = getFirestore();

async function run() {
  const teachersSnap = await db.collection("teachers").get();
  let teacherUpdates = 0;
  let userUpdates = 0;

  for (const doc of teachersSnap.docs) {
    const t = doc.data();
    const branchIds = Array.isArray(t.branchIds) && t.branchIds.length
      ? t.branchIds
      : (t.branchId ? [t.branchId] : []);

    if (!Array.isArray(t.branchIds)) {
      await doc.ref.update({ branchIds });
      teacherUpdates++;
    }

    const userRef = db.collection("user").doc(doc.id);
    const userSnap = await userRef.get();
    if (userSnap.exists && branchIds.length) {
      await userRef.update({
        branchId: branchIds[0] || null,
        accessibleBranchIds: branchIds,
      });
      userUpdates++;
    }

    if ((t.branchId || null) !== (branchIds[0] || null)) {
      await doc.ref.update({ branchId: branchIds[0] || null });
    }
  }

  console.log(`Teachers scanned: ${teachersSnap.size}`);
  console.log(`teacher docs updated with branchIds: ${teacherUpdates}`);
  console.log(`user docs synced (accessibleBranchIds): ${userUpdates}`);
  process.exit(0);
}

run().catch((e) => { console.error("ERROR:", e); process.exit(1); });
