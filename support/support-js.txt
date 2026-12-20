import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app-check.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, addDoc, collection,
  query, where, orderBy, onSnapshot, serverTimestamp, updateDoc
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
initializeAppCheck(app, {
  provider: new ReCaptchaEnterpriseProvider("6LcF_0UuAAAAADXgbguj3Pn9JHX0I4X7ueLLwdxW"),
  isTokenAutoRefreshEnabled: true
});
const auth = getAuth(app);
const db = getFirestore(app);
const statusEl = document.getElementById("status");
let ticketId = null;
let currentUser = null;
let stopMessages = null;

async function ensureUserDoc(user) {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, { role: "user", email: user.email || "", createdAt: serverTimestamp() });
    return "user";
  }
  return snap.data().role || "user";
}

async function createTicket(user) {
  const ref = await addDoc(collection(db, "tickets"), {
    ownerUid: user.uid, status: "human", createdAt: serverTimestamp()
  });
  return ref.id;
}

function openTicket(id) {
  ticketId = id;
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
  const role = await ensureUserDoc(user);
  const userSnap = await getDoc(doc(db, "users", user.uid));
  user.iconData = userSnap.exists() ? (userSnap.data().iconData || "") : "";
  statusEl.textContent = "ログイン中です（ロール: " + role + "）。お気軽にご相談ください。";
  const q = query(collection(db, "tickets"), where("ownerUid", "==", user.uid));
  onSnapshot(q, async (snap) => {
    const box = document.getElementById("tickets");
    box.innerHTML = "";
    const docs = [];
    snap.forEach((d) => docs.push(d));
    docs.sort((a,b)=>((b.data().createdAt?.seconds||0)-(a.data().createdAt?.seconds||0)));
    if (!docs.length) { openTicket(await createTicket(user)); return; }
    docs.forEach((d, i) => {
      const btn = document.createElement("button");
      const when = d.data().createdAt?.toDate ? d.data().createdAt.toDate().toLocaleString("ja-JP") : "";
      btn.textContent = "問い合わせ " + (docs.length - i) + " / " + when;
      btn.onclick = () => openTicket(d.id);
      box.appendChild(btn);
    });
    if (!ticketId || !docs.some(d=>d.id===ticketId)) openTicket(docs[0].id);
  });
});

document.getElementById("newBtn").onclick = async () => {
  if (currentUser) openTicket(await createTicket(currentUser));
};

document.getElementById("sendBtn").onclick = async () => {
  const input = document.getElementById("text");
  const text = input.value.trim();
  if (!text || !ticketId) return;
  input.value = "";
  await addDoc(collection(db, "tickets", ticketId, "messages"), {
    text, senderUid: currentUser.uid,
    senderName: currentUser.displayName || currentUser.email,
    senderPhotoURL: currentUser.iconData || currentUser.photoURL || "",
    createdAt: serverTimestamp()
  });
};

document.getElementById("humanBtn").onclick = async () => {
  if (!ticketId) return;
  await updateDoc(doc(db, "tickets", ticketId), { status: "human" });
  statusEl.textContent = "人間の担当者を呼びました。";
};
