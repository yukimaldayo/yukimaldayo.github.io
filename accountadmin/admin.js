import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection,
  getDocs, serverTimestamp, Timestamp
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
let me = null;
let target = null;

const BADGES = [
  ["owner", "Owner", "badge-owner", '<svg viewBox="0 0 24 24"><path d="M3 18h18l-1.5-9L14 13l-2-7-2 7-5.5-4L3 18zm0 2h18v2H3z"/></svg>'],
  ["ownerchan", "Ownerちゃん", "badge-ownerchan", '<svg viewBox="0 0 24 24"><path d="M3 18h18l-1.5-9L14 13l-2-7-2 7-5.5-4L3 18zm0 2h18v2H3z"/></svg>'],
  ["admin", "Admin", "badge-admin", '<svg viewBox="0 0 24 24"><path d="M12 2l8 3v6c0 5-3.4 9.4-8 11-4.6-1.6-8-6-8-11V5l8-3zm-1 14l6-6-1.4-1.4L11 13.2 8.4 10.6 7 12l4 4z"/></svg>'],
  ["official", "公式", "badge-official", '<svg viewBox="0 0 24 24"><path d="M9 16.2l-3.5-3.5L4 14.2 9 19.2 20 8.2l-1.5-1.5z"/></svg>'],
  ["developer", "Developer", "badge-developer", '<svg viewBox="0 0 24 24"><path d="M8.7 6.3L3.4 11.6c-.8.8-.8 2 0 2.8l5.3 5.3 1.4-1.4-5.3-5.3 5.3-5.3L8.7 6.3zm6.6 0l-1.4 1.4 5.3 5.3-5.3 5.3 1.4 1.4 5.3-5.3c.8-.8.8-2 0-2.8l-5.3-5.3z"/></svg>'],
  ["moderator", "モデレーター", "badge-moderator", '<svg viewBox="0 0 24 24"><path d="M21.7 6.3l-3.4-3.4c-.4-.4-1-.4-1.4 0l-2.1 2.1-2.5-2.5c-.4-.4-1-.4-1.4 0L8.8 4.6c-.4.4-.4 1 0 1.4l2.5 2.5-8.5 8.5c-.8.8-.8 2 0 2.8l1.4 1.4c.8.8 2 .8 2.8 0l8.5-8.5 2.5 2.5c.4.4 1 .4 1.4 0l2.1-2.1c.4-.4.4-1 0-1.4l-2.5-2.5 2.1-2.1c.6-.4.6-1.2.6-1.8z"/></svg>'],
  ["staff", "Staff", "badge-staff", '<svg viewBox="0 0 24 24"><path d="M12 3a4 4 0 110 8 4 4 0 010-8zm0 10c4.4 0 8 2.2 8 5v3H4v-3c0-2.8 3.6-5 8-5z"/></svg>'],
  ["unei", "運営", "badge-unei", '<svg viewBox="0 0 24 24"><path d="M19.4 13a7.5 7.5 0 000-2l2-1.6-2-3.4-2.4 1a7.6 7.6 0 00-1.7-1L14.9 3h-4l-.4 2.6a7.6 7.6 0 00-1.7 1l-2.4-1-2 3.4L6.4 11a7.5 7.5 0 000 2l-2 1.6 2 3.4 2.4-1a7.6 7.6 0 001.7 1l.4 2.6h4l.4-2.6a7.6 7.6 0 001.7-1l2.4 1 2-3.4-2-1.6zM12 15.5A3.5 3.5 0 1112 8.5a3.5 3.5 0 010 7z"/></svg>'],
  ["support", "サポート対応", "badge-support", '<svg viewBox="0 0 24 24"><path d="M12 3a8 8 0 00-8 8v5a3 3 0 003 3h1v-8H6v-1a6 6 0 0112 0v1h-2v8h1a3 3 0 003-3v-5a8 8 0 00-8-8zm-1 16h5v2h-5z"/></svg>'],
  ["beta", "ベータテスター", "badge-beta", '<svg viewBox="0 0 24 24"><path d="M10 2h4v2h-1v5.2l4.6 8A2.4 2.4 0 0115.5 21h-7a2.4 2.4 0 01-2.1-3.8L11 9.2V4h-1V2zm-1.8 13l-1 1.8c-.3.5.1 1.2.7 1.2h8.2c.6 0 1-.7.7-1.2l-1-1.8H8.2z"/></svg>'],
  ["early", "初期メンバー", "badge-early", '<svg viewBox="0 0 24 24"><path d="M12 2l2.9 6.3 6.9.8-5.1 4.7 1.4 6.8L12 17.2l-6.1 3.4 1.4-6.8L2.2 9.1l6.9-.8L12 2z"/></svg>'],
  ["supporter", "サポーター", "badge-supporter", '<svg viewBox="0 0 24 24"><path d="M12 21s-7.5-4.7-10-9.3C.4 8.6 2.4 5 5.7 5c2 0 3.4 1.1 4.3 2.4h4c.9-1.3 2.3-2.4 4.3-2.4 3.3 0 5.3 3.6 3.7 6.7C19.5 16.3 12 21 12 21z"/></svg>'],
  ["assistant", "アシスタント", "badge-assistant", '<svg viewBox="0 0 24 24"><path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2zm7 11l.9 3.1L23 17l-3.1.9L19 21l-.9-3.1L15 17l3.1-.9L19 13z"/></svg>']
];
function profileBadges(prof) {
  const list = Array.isArray(prof.badges) ? [...prof.badges] : [];
  if (prof.isAdmin && !list.includes("admin")) list.push("admin");
  if (prof.isOfficial && !list.includes("official")) list.push("official");
  if (prof.isModerator && !list.includes("moderator")) list.push("moderator");
  if (prof.isDeveloper && !list.includes("developer")) list.push("developer");
  return BADGES.filter((b) => list.includes(b[0]));
}
function badgeSpan(b, iconOnly) {
  const el = document.createElement("span");
  el.className = "badge " + b[2] + (iconOnly ? " icon-only" : "");
  el.title = b[1];
  el.innerHTML = b[3] + (iconOnly ? "" : "<span>" + b[1] + "</span>");
  return el;
}
function appendBadges(head, prof) {
  const list = profileBadges(prof);
  const iconOnly = list.length >= 3;
  list.forEach((b) => head.appendChild(badgeSpan(b, iconOnly)));
}


function el(tag, text, cls) {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (cls) e.className = cls;
  return e;
}

async function loadTarget(uid) {
  const [profSnap, userSnap, modSnap] = await Promise.all([
    getDoc(doc(db, "profiles", uid)),
    getDoc(doc(db, "users", uid)).catch(() => null),
    getDoc(doc(db, "moderation", uid)).catch(() => null)
  ]);
  target = {
    uid,
    profile: profSnap.exists() ? profSnap.data() : null,
    user: userSnap && userSnap.exists() ? userSnap.data() : null,
    mod: modSnap && modSnap.exists() ? modSnap.data() : null
  };
  renderDetail();
}

function renderDetail() {
  const box = document.getElementById("detail");
  box.innerHTML = "";
  if (!target) return;
  const p = target.profile || {};
  const head = el("h2", (p.displayName || "（プロフィールなし）") + " @" + (p.username || "?"));
  box.appendChild(head);
  const badgeRow = el("p");
  appendBadges(badgeRow, p);
  box.appendChild(badgeRow);
  box.appendChild(el("p", "uid: " + target.uid));
  box.appendChild(el("p", "メール: " + ((target.user && target.user.email) || "不明") +
    " / ロール: " + ((target.user && target.user.role) || "user")));
  const mod = target.mod;
  box.appendChild(el("p", "モデレーション: " + (mod
    ? ("警告 " + (mod.warningCount || 0) + " 回 / 状態 " + (mod.status || "normal") +
       " / 範囲 " + ((mod.scopes || []).join(", ") || "なし") +
       " / 理由 " + (mod.reason || "なし") +
       (mod.until ? " / 期限 " + mod.until.toDate().toLocaleString("ja-JP") : ""))
    : "記録なし")));

  box.appendChild(el("h3", "バッジ（クリックで付け外し）"));
  const badgeBox = el("div", null, "row");
  const current = profileBadges(p).map((b) => b[0]);
  BADGES.forEach((b) => {
    const btn = badgeSpan(b, false);
    btn.classList.add("badge-toggle");
    if (current.includes(b[0])) btn.classList.add("on");
    btn.onclick = async () => {
      const next = current.includes(b[0])
        ? current.filter((x) => x !== b[0]) : [...current, b[0]];
      await updateDoc(doc(db, "profiles", target.uid), { badges: next });
      statusEl.textContent = "バッジを更新しました。";
      loadTarget(target.uid);
    };
    badgeBox.appendChild(btn);
  });
  box.appendChild(badgeBox);

  box.appendChild(el("h3", "ロール"));
  const roleRow = el("div", null, "row");
  ["user", "moderator", "admin"].forEach((role) => {
    const btn = el("button", role);
    btn.onclick = async () => {
      if (!confirm("ロールを " + role + " に変更しますか？")) return;
      await setDoc(doc(db, "users", target.uid), { role }, { merge: true });
      statusEl.textContent = "ロールを変更しました。";
      loadTarget(target.uid);
    };
    roleRow.appendChild(btn);
  });
  box.appendChild(roleRow);

  box.appendChild(el("h3", "Warning / BAN / TEMPBAN"));
  const reason = document.createElement("input");
  reason.type = "text"; reason.placeholder = "理由（本人にも表示されます）";
  box.appendChild(reason);
  const scopeBox = el("div");
  const scopes = {};
  [["support", "サポート"], ["store-post", "ゲーム投稿"], ["community", "コミュニティ"]].forEach(([v, label]) => {
    const lab = el("label");
    const cb = document.createElement("input");
    cb.type = "checkbox"; cb.checked = true;
    scopes[v] = cb;
    lab.appendChild(cb); lab.appendChild(document.createTextNode(label));
    scopeBox.appendChild(lab);
  });
  box.appendChild(scopeBox);
  const days = document.createElement("input");
  days.type = "number"; days.value = "7"; days.min = "1";
  const daysLab = el("label", "TEMPBAN日数: ");
  daysLab.appendChild(days);
  box.appendChild(daysLab);

  async function writeMod(data, historyType) {
    const ref = doc(db, "moderation", target.uid);
    const prev = target.mod || {};
    await setDoc(ref, {
      warningCount: prev.warningCount || 0,
      status: "normal", scopes: [], reason: "", until: null,
      ...data, updatedAt: serverTimestamp(), updatedBy: me.uid
    }, { merge: true });
    await addDoc(collection(db, "moderation", target.uid, "history"), {
      type: historyType, reason: reason.value.trim(),
      by: me.uid, createdAt: serverTimestamp()
    });
    statusEl.textContent = "モデレーションを更新しました。";
    loadTarget(target.uid);
  }
  const chosenScopes = () => Object.keys(scopes).filter((k) => scopes[k].checked);

  const actRow = el("div", null, "row");
  const warnBtn = el("button", "Warning", "warn-btn");
  warnBtn.onclick = () => writeMod({
    warningCount: ((target.mod && target.mod.warningCount) || 0) + 1,
    reason: reason.value.trim()
  }, "warning");
  const tempBtn = el("button", "TEMPBAN", "danger");
  tempBtn.onclick = () => {
    const until = Timestamp.fromMillis(Date.now() + Number(days.value || 7) * 86400000);
    writeMod({ status: "restricted", scopes: chosenScopes(), reason: reason.value.trim(), until }, "tempban");
  };
  const banBtn = el("button", "BAN（無期限）", "danger");
  banBtn.onclick = () => {
    if (!confirm("無期限BANしますか？")) return;
    writeMod({ status: "banned", scopes: chosenScopes(), reason: reason.value.trim(), until: null }, "ban");
  };
  const releaseBtn = el("button", "解除", "ok-btn");
  releaseBtn.onclick = () => writeMod(
    { status: "normal", scopes: [], reason: "", until: null }, "release");
  actRow.append(warnBtn, tempBtn, banBtn, releaseBtn);
  box.appendChild(actRow);

  box.appendChild(el("h3", "アカウント削除"));
  box.appendChild(el("p", "プロフィール・ユーザー名・usersを削除します。ログイン用アカウント（Auth）自体はFirebaseコンソールから削除してください。"));
  const delBtn = el("button", "アカウントを削除", "danger");
  delBtn.onclick = async () => {
    if (!confirm("本当に削除しますか？元に戻せません。")) return;
    if (p.usernameLower) await deleteDoc(doc(db, "usernames", p.usernameLower)).catch(() => {});
    await deleteDoc(doc(db, "profiles", target.uid)).catch(() => {});
    await deleteDoc(doc(db, "users", target.uid)).catch(() => {});
    statusEl.textContent = "削除しました。";
    target = null; box.innerHTML = "";
  };
  box.appendChild(delBtn);
}

onAuthStateChanged(auth, async (user) => {
  me = user;
  document.getElementById("needLogin").hidden = !!user;
  document.getElementById("main").hidden = !user;
  if (!user) { statusEl.textContent = "未ログインです。"; return; }
  const snap = await getDoc(doc(db, "users", user.uid)).catch(() => null);
  const role = snap && snap.exists() ? (snap.data().role || "user") : "user";
  if (role !== "admin") {
    document.getElementById("main").hidden = true;
    statusEl.textContent = "このアカウントはadminではありません。";
    return;
  }
  statusEl.textContent = "adminとしてログイン中です。";
});

document.getElementById("searchBtn").onclick = async () => {
  const name = document.getElementById("search").value.trim().toLowerCase();
  if (!name) return;
  const snap = await getDoc(doc(db, "usernames", name));
  if (!snap.exists()) { statusEl.textContent = "そのユーザー名は見つかりませんでした。"; return; }
  loadTarget(snap.data().uid);
};

document.getElementById("listBtn").onclick = async () => {
  const snap = await getDocs(collection(db, "profiles"));
  const box = document.getElementById("results");
  box.innerHTML = "";
  snap.forEach((d) => {
    const p = d.data();
    const btn = el("button", (p.displayName || "") + " @" + (p.username || ""));
    btn.onclick = () => loadTarget(d.id);
    box.appendChild(btn);
  });
  if (!snap.size) box.textContent = "アカウントがありません。";
};
