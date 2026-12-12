import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, addDoc, collection,
  query, orderBy, onSnapshot, serverTimestamp, updateDoc
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "ここに自分のapiKeyを貼る",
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
let ticketId = null;
let currentUser = null;

async function ensureUserDoc(user) {
  const ref = doc(db, "users", user.uid);
  const snap = await getDoc(ref);
  if (!snap.exists()) {
    await setDoc(ref, { role: "user", email: user.email || "", createdAt: serverTimestamp() });
    return "user";
  }
  return snap.data().role || "user";
}

async function ensureTicket(user) {
  const ref = await addDoc(collection(db, "tickets"), {
    ownerUid: user.uid,
    status: "bot",
    createdAt: serverTimestamp()
  });
  return ref.id;
}

function botReply(text) {
  if (text.includes("ログイン")) return "ログインできない場合は、メールアドレスとパスワードをご確認ください。解決しない場合は「人間の担当者を呼ぶ」を押してください。";
  if (text.includes("削除")) return "アカウント削除はYukimal IDのページから行えます。";
  return "ご質問ありがとうございます。詳しく教えていただけますか？解決しない場合は「人間の担当者を呼ぶ」を押してください。";
}

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  document.getElementById("needLogin").hidden = !!user;
  document.getElementById("main").hidden = !user;
  if (!user) { statusEl.textContent = "未ログインです。"; return; }

  const role = await ensureUserDoc(user);
  statusEl.textContent = "ログイン中です（ロール: " + role + "）。まずはBotがお答えします。";
  ticketId = await ensureTicket(user);

  const q = query(collection(db, "tickets", ticketId, "messages"), orderBy("createdAt"));
  onSnapshot(q, (snap) => {
    const box = document.getElementById("messages");
    box.innerHTML = "";
    snap.forEach((d) => {
      const m = d.data();
      const p = document.createElement("p");
      p.textContent = (m.senderName || "不明") + ": " + m.text;
      box.appendChild(p);
    });
  });
});

document.getElementById("sendBtn").onclick = async () => {
  const input = document.getElementById("text");
  const text = input.value.trim();
  if (!text || !ticketId) return;
  input.value = "";
  await addDoc(collection(db, "tickets", ticketId, "messages"), {
    text, senderUid: currentUser.uid,
    senderName: currentUser.displayName || currentUser.email,
    createdAt: serverTimestamp()
  });
  await addDoc(collection(db, "tickets", ticketId, "messages"), {
    text: botReply(text), senderUid: "bot", senderName: "サポートBot",
    createdAt: serverTimestamp()
  });
};

document.getElementById("humanBtn").onclick = async () => {
  if (!ticketId) return;
  await updateDoc(doc(db, "tickets", ticketId), { status: "human" });
  await addDoc(collection(db, "tickets", ticketId, "messages"), {
    text: "人間の担当者を呼びました。しばらくお待ちください。",
    senderUid: "bot", senderName: "サポートBot", createdAt: serverTimestamp()
  });
  statusEl.textContent = "人間の担当者を呼びました。";
};
