import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, addDoc, collection,
  query, orderBy, onSnapshot, serverTimestamp, updateDoc, deleteDoc, getDocs
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyD4M-o7M8zPnoN2Ix8pYHA4PxUNgJw9AV0",
  authDomain: "yukimal-id.firebaseapp.com",
  projectId: "yukimal-id",
  storageBucket: "yukimal-id.firebasestorage.app",
  messagingSenderId: "900105392815",
  appId: "1:900105392815:web:70b424c3f67487b7f23a5a"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const statusEl = document.getElementById("status");
let currentUser = null;
let ticketId = null;
let stopMessages = null;

function statusLabel(status) {
  if (status === "human") return "人間の担当者を呼んでいます";
  if (status === "closed") return "完了";
  return "対応中";
}

function openTicket(id, data) {
  ticketId = id;
  document.getElementById("ticketTitle").textContent =
    "問い合わせ（" + statusLabel(data.status) + "）";
  if (stopMessages) stopMessages();
  const q = query(collection(db, "tickets", id, "messages"), orderBy("createdAt"));
  stopMessages = onSnapshot(q, (snap) => {
    const box = document.getElementById("messages");
    box.innerHTML = "";
    snap.forEach((d) => {
      const m = d.data();
      const p = document.createElement("p");
      if (m.senderPhotoURL) {
        const img = document.createElement("img");
        img.src = m.senderPhotoURL; img.width = 24; img.height = 24;
        img.style.borderRadius = "50%"; img.style.verticalAlign = "middle";
        p.appendChild(img); p.appendChild(document.createTextNode(" "));
      }
      const nameEl = document.createElement("strong");
      nameEl.textContent = (m.senderName || "不明") + ":";
      const textEl = document.createElement("span");
      textEl.className = "msg-text";
      textEl.textContent = m.text;
      p.appendChild(nameEl);
      p.appendChild(document.createElement("br"));
      p.appendChild(textEl);
      box.appendChild(p);
    });
  });
}

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  document.getElementById("needLogin").hidden = !!user;
  document.getElementById("main").hidden = !user;
  if (!user) { statusEl.textContent = "未ログインです。"; return; }

  const snap = await getDoc(doc(db, "users", user.uid));
  const role = snap.exists() ? (snap.data().role || "user") : "user";
  if (role !== "admin") {
    document.getElementById("main").hidden = true;
    statusEl.textContent =
      "このアカウントはadminではありません。Firestoreの users/" + user.uid +
      " の role を admin に変更してください。";
    return;
  }

  currentUser.iconData = snap.data().iconData || "";
  const profileSnap = await getDoc(doc(db, "profiles", user.uid)).catch(() => null);
  const profile = profileSnap && profileSnap.exists() ? profileSnap.data() : {};
  currentUser.profileDisplayName = profile.displayName || user.displayName || "";
  if (!currentUser.iconData && profile.iconData) currentUser.iconData = profile.iconData;
  statusEl.textContent = "adminとしてログイン中です。人間を呼んでいる問い合わせが上に来ます。";
  const q = query(collection(db, "tickets"), orderBy("createdAt", "desc"));
  onSnapshot(q, (snap) => {
    const box = document.getElementById("tickets");
    box.innerHTML = "";
    const docs = [];
    snap.forEach((d) => docs.push(d));
    docs.sort((a, b) =>
      (a.data().status === "human" ? 0 : 1) - (b.data().status === "human" ? 0 : 1));
    if (!docs.length) {
      box.textContent = "問い合わせはまだありません。";
      return;
    }
    docs.forEach((d) => {
      const data = d.data();
      const p = document.createElement("p");
      const btn = document.createElement("button");
      const when = data.createdAt && data.createdAt.toDate
        ? data.createdAt.toDate().toLocaleString("ja-JP") : "";
      btn.textContent = statusLabel(data.status) + " / " + when;
      btn.onclick = () => openTicket(d.id, data);
      p.appendChild(btn);
      box.appendChild(p);
    });
  });
});

document.getElementById("sendBtn").onclick = async () => {
  const input = document.getElementById("text");
  const text = input.value.trim();
  if (!text || !ticketId || !currentUser) return;
  input.value = "";
  await addDoc(collection(db, "tickets", ticketId, "messages"), {
    text,
    senderUid: currentUser.uid,
    senderName: (currentUser.profileDisplayName || currentUser.displayName || "Yukimal") + "（担当者）",
    senderPhotoURL: currentUser.iconData || currentUser.photoURL || "",
    createdAt: serverTimestamp()
  });
};

document.getElementById("closeBtn").onclick = async () => {
  if (!ticketId) return;
  await updateDoc(doc(db, "tickets", ticketId), { status: "closed" });
  statusEl.textContent = "問い合わせを完了にしました。";
};

document.getElementById("deleteBtn").onclick = async () => {
  if (!ticketId) return;
  if (!confirm("この問い合わせを削除しますか？")) return;
  const msgs = await getDocs(collection(db, "tickets", ticketId, "messages"));
  for (const d of msgs.docs) await deleteDoc(d.ref);
  await deleteDoc(doc(db, "tickets", ticketId));
  ticketId = null;
  document.getElementById("messages").innerHTML = "";
  statusEl.textContent = "問い合わせを削除しました。";
};
