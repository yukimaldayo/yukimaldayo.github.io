import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, setDoc, updateDoc, deleteDoc, addDoc, collection,
  getDocs, runTransaction, serverTimestamp, Timestamp, query, orderBy, limit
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

// 管理API（Bot API Apps Scriptに相乗り。deleteAccount等）
const ADMIN_API_URL = "https://script.google.com/macros/s/AKfycbztxCqKRGb3egA7yMJlu7GQyTZKjYOGpsHz9OW26Q6_m0IBZhtvLggGtDDRfo2Q2YF5YQ/exec";

let me = null;
let target = null;

// window.confirm の代わり。クラウドブラウザ等で標準ダイアログが自動で閉じても使える。
function askConfirm(message, okLabel) {
  return new Promise((resolve) => {
    const overlay = document.createElement("div");
    overlay.className = "confirm-overlay";
    const box = document.createElement("div");
    box.className = "confirm-box";
    const text = document.createElement("p");
    text.className = "confirm-text";
    text.textContent = message;
    const row = document.createElement("div");
    row.className = "confirm-row";
    const cancelBtn = document.createElement("button");
    cancelBtn.type = "button";
    cancelBtn.textContent = "キャンセル";
    const okBtn = document.createElement("button");
    okBtn.type = "button";
    okBtn.className = "confirm-ok";
    okBtn.textContent = okLabel || "実行する";
    const done = (v) => { overlay.remove(); resolve(v); };
    cancelBtn.onclick = () => done(false);
    okBtn.onclick = () => done(true);
    overlay.onclick = (e) => { if (e.target === overlay) done(false); };
    row.append(cancelBtn, okBtn);
    box.append(text, row);
    overlay.appendChild(box);
    document.body.appendChild(overlay);
    okBtn.focus();
  });
}
const SCOPE_NAMES = { "support": "サポート", "store-post": "ゲーム投稿", "community": "コミュニティ" };
function scopeLabel(scopes) {
  const list = (scopes || []).map((v) => SCOPE_NAMES[v] || v);
  return list.length ? list.join("／") : "なし";
}
// ユーザー名登録（yukimalid/login.js）と同じ予約名。
const RESERVED_USERNAMES = new Set([
  "admin", "support", "official", "yukimal-official",
  "yukimal_id", "system", "moderator", "staff"
]);
function statusLabelJa(status) {
  if (status === "banned") return "BAN中（無期限）";
  if (status === "restricted") return "制限中";
  if (status === "warned") return "警告のみ";
  return "通常";
}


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
  ["bot", "Bot", "badge-bot", '<svg viewBox="0 0 24 24"><path d="M12 2a2 2 0 012 2v1h3a3 3 0 013 3v8a3 3 0 01-3 3H7a3 3 0 01-3-3V8a3 3 0 013-3h3V4a2 2 0 012-2zm-3.5 9A1.5 1.5 0 107 12.5 1.5 1.5 0 008.5 11zm7 0A1.5 1.5 0 1014 12.5 1.5 1.5 0 0015.5 11zM8 16h8v2H8v-2z"/></svg>'],
  ["assistant", "アシスタント", "badge-assistant", '<svg viewBox="0 0 24 24"><path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2zm7 11l.9 3.1L23 17l-3.1.9L19 21l-.9-3.1L15 17l3.1-.9L19 13z"/></svg>']
];
function profileBadges(prof) {
  let list;
  if (Array.isArray(prof.badges)) {
    list = BADGES.filter((b) => prof.badges.includes(b[0]));
  } else {
    const ids = [];
    if (prof.isAdmin) ids.push("admin");
    if (prof.isOfficial) ids.push("official");
    if (prof.isModerator) ids.push("moderator");
    if (prof.isDeveloper) ids.push("developer");
    list = BADGES.filter((b) => ids.includes(b[0]));
  }
  // Botアカウントは isBot で「Bot」ラベル（Botバッジ）を出す（badges配列とは別）。
  // 既存のBotラベル表示はそのまま残し、badgesに "bot" が無くても自動で表示する。
  // 管理者が badges に "bot" を手動付与した場合も重複しない。
  if (prof.isBot && !list.some((b) => b[0] === "bot")) {
    const botBadge = BADGES.find((b) => b[0] === "bot");
    if (botBadge) list.push(botBadge);
  }
  return list;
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
  const modText = mod
    ? ["状態: " + statusLabelJa(mod.status),
       "警告: " + (mod.warningCount != null ? mod.warningCount : (mod.warnCount || 0)) + "回",
       "制限範囲: " + scopeLabel(mod.scopes),
       "期限: " + (mod.status === "banned" ? "無期限"
         : (mod.until ? mod.until.toDate().toLocaleString("ja-JP") + " まで" : "なし")),
       "理由: " + (mod.reason || "（理由の記載なし）")].join("\n")
    : "記録なし";
  const modEl = el("p", "モデレーション:\n" + modText, "mod-detail");
  box.appendChild(modEl);
  if (!target.profile) {
    box.appendChild(el("p", "※ 旧アカウント（プロフィール未作成）です。バッジは付けられません。ロール変更とWarning/BANはできます。"));
  }

  // ユーザー名変更は公式サポート（admin）のみ。表示名は本人が自由に変えられる。
  box.appendChild(el("h3", "ユーザー名を変更"));
  if (!target.profile) {
    box.appendChild(el("p", "※ 旧アカウント（プロフィール未作成）はユーザー名を変更できません。本人がログインしてユーザー名を登録してください。"));
  } else {
    box.appendChild(el("p", "現在のユーザー名: @" + (p.username || "?") +
      "（英数字と _ の3〜20文字。大文字・小文字は区別されません）"));
    const nameRow = el("div", null, "row");
    const nameInput = document.createElement("input");
    nameInput.type = "text";
    nameInput.value = p.username || "";
    nameInput.placeholder = "新しいユーザー名";
    nameInput.maxLength = 20;
    nameInput.autocomplete = "off";
    nameInput.style.flex = "2 1 160px";
    const nameBtn = el("button", "ユーザー名を変更", "ok-btn");
    nameBtn.style.flex = "1 1 120px";
    nameBtn.onclick = async () => {
      const username = nameInput.value.trim().replace(/^@/, "");
      const lower = username.toLowerCase();
      const oldLower = (p.usernameLower || (p.username || "").toLowerCase());
      if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
        statusEl.textContent = "ユーザー名は英数字と _ の3〜20文字にしてください。";
        return;
      }
      if (RESERVED_USERNAMES.has(lower)) {
        statusEl.textContent = "そのユーザー名は予約名のため使えません。";
        return;
      }
      if (username === p.username) {
        statusEl.textContent = "現在のユーザー名と同じです。";
        return;
      }
      const ok = await askConfirm(
        (p.displayName || "") + " のユーザー名を変更しますか？\n@" +
        (p.username || "?") + " → @" + username +
        "\n旧ユーザー名の予約は削除され、他の人が使えるようになります。",
        "変更する");
      if (!ok) return;
      nameBtn.disabled = true;
      statusEl.textContent = "ユーザー名を変更中…";
      try {
        await runTransaction(db, async (tx) => {
          const profileRef = doc(db, "profiles", target.uid);
          const newRef = doc(db, "usernames", lower);
          const oldRef = doc(db, "usernames", oldLower);
          const [profileSnap, newSnap, oldSnap] = await Promise.all([
            tx.get(profileRef), tx.get(newRef),
            lower === oldLower ? Promise.resolve(null) : tx.get(oldRef)
          ]);
          if (!profileSnap.exists()) throw new Error("profile-missing");
          const curLower = profileSnap.data().usernameLower ||
            (profileSnap.data().username || "").toLowerCase();
          if (curLower !== oldLower) throw new Error("username-changed");
          if (newSnap.exists() && newSnap.data().uid !== target.uid) {
            throw new Error("username-taken");
          }
          if (lower !== oldLower) {
            tx.set(newRef, { uid: target.uid, createdAt: serverTimestamp() });
          }
          tx.update(profileRef, {
            username, usernameLower: lower, updatedAt: serverTimestamp()
          });
          if (lower !== oldLower && oldSnap && oldSnap.exists() &&
              oldSnap.data().uid === target.uid) {
            tx.delete(oldRef);
          }
        });
        statusEl.textContent = "ユーザー名を @" + username + " に変更しました。";
        loadTarget(target.uid);
      } catch (e) {
        nameBtn.disabled = false;
        if (e.message === "username-taken") {
          statusEl.textContent = "そのユーザー名は既に使われています。変更していません。";
        } else if (e.message === "username-changed") {
          statusEl.textContent = "ユーザー名が既に変わっています。再読み込みしてください。";
          loadTarget(target.uid);
        } else if (e.message === "profile-missing") {
          statusEl.textContent = "プロフィールが見つかりません。変更していません。";
        } else {
          statusEl.textContent = "変更に失敗しました（" + (e.code || e.message) + "）。";
        }
      }
    };
    nameInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") nameBtn.onclick();
    });
    nameRow.append(nameInput, nameBtn);
    box.appendChild(nameRow);
  }

  box.appendChild(el("h3", "バッジ（クリックで付け外し）"));
  const badgeBox = el("div", null, "row");
  // 付け外しの対象は保存済みbadgesのみ（isBotによる自動表示のBotバッジは含めない）。
  // 自動表示分は上のバッジ行に出る。ここでBotをクリックすると手動付与として保存される。
  const current = (Array.isArray(p.badges) ? p.badges.filter((id) => BADGES.some((b) => b[0] === id))
    : profileBadges(p).map((b) => b[0]).filter((id) => id !== "bot"));
  BADGES.forEach((b) => {
    const btn = badgeSpan(b, false);
    btn.classList.add("badge-toggle");
    if (current.includes(b[0])) btn.classList.add("on");
    if (b[0] === "bot" && p.isBot && !current.includes("bot")) {
      btn.classList.add("on");
      btn.title = "Botアカウントのため自動表示中（クリックで手動付与として保存）";
    }
    if (!target.profile) { btn.style.pointerEvents = "none"; btn.style.opacity = ".15"; }
    btn.onclick = async () => {
      if (!target.profile) return;
      const next = current.includes(b[0])
        ? current.filter((x) => x !== b[0]) : [...current, b[0]];
      await updateDoc(doc(db, "profiles", target.uid), { badges: next, isDeveloper: next.includes("developer") });
      statusEl.textContent = "バッジを更新しました。";
      loadTarget(target.uid);
    };
    badgeBox.appendChild(btn);
  });
  box.appendChild(badgeBox);

  box.appendChild(el("h3", "ロール"));
  const roleRow = el("div", null, "row");
  const currentRole = (target.user && target.user.role) || "user";
  ["user", "bot", "moderator", "admin"].forEach((role) => {
    const btn = el("button", role + (role === currentRole ? "（現在）" : ""));
    if (role === currentRole) btn.disabled = true;
    btn.onclick = async () => {
      const name = (target.profile && target.profile.username) ? "@" + target.profile.username : target.uid;
      if (!await askConfirm(name + " のロールを " + role + " に変更しますか？", "変更する")) return;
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
  const targetName = () => (target.profile && target.profile.username)
    ? "@" + target.profile.username : ("uid: " + target.uid);
  const tempBtn = el("button", "TEMPBAN", "danger");
  tempBtn.onclick = async () => {
    const d = Number(days.value || 7);
    const ok = await askConfirm(
      targetName() + " を " + d + " 日間制限します。\n範囲: " + scopeLabel(chosenScopes()) +
      "\n理由: " + (reason.value.trim() || "（未記入）"), "TEMPBANする");
    if (!ok) return;
    const until = Timestamp.fromMillis(Date.now() + d * 86400000);
    writeMod({ status: "restricted", scopes: chosenScopes(), reason: reason.value.trim(), until }, "tempban");
  };
  const banBtn = el("button", "BAN（無期限）", "danger");
  banBtn.onclick = async () => {
    const ok = await askConfirm(
      targetName() + " を無期限BANします。\n範囲: " + scopeLabel(chosenScopes()) +
      "\n理由: " + (reason.value.trim() || "（未記入）"), "BANする");
    if (!ok) return;
    writeMod({ status: "banned", scopes: chosenScopes(), reason: reason.value.trim(), until: null }, "ban");
  };
  const releaseBtn = el("button", "解除", "ok-btn");
  releaseBtn.onclick = async () => {
    if (!await askConfirm(targetName() + " の制限を解除しますか？", "解除する")) return;
    writeMod({ status: "normal", scopes: [], reason: "", until: null }, "release");
  };
  const resetBtn = el("button", "モデレーションをリセット", "danger");
  resetBtn.onclick = async () => {
    const prev = target.mod || {};
    const ok = await askConfirm(
      targetName() + " のモデレーションをリセットしますか？\n" +
      "警告回数（現在 " + (prev.warningCount || 0) + " 回）・制限状態・理由・期限がすべて初期化されます。\n" +
      "履歴は監査のため消去せず、リセットした記録を履歴に追記します。",
      "リセットする");
    if (!ok) return;
    writeMod({
      warningCount: 0, status: "normal", scopes: [], reason: "", until: null
    }, "reset");
  };
  actRow.append(warnBtn, tempBtn, banBtn, releaseBtn, resetBtn);
  box.appendChild(actRow);

  box.appendChild(el("h3", "アカウント削除"));
  box.appendChild(el("p", "プロフィール・ユーザー名・users・Bot設定に加えて、ログイン用アカウント（Auth）も削除します。自分自身と管理者アカウントは削除できません（管理者を消す場合は先にロールを外してください）。"));
  const delBtn = el("button", "アカウントを削除", "danger");
  delBtn.onclick = async () => {
    const name = (p.username ? "@" + p.username : "uid: " + target.uid);
    const targetUid = target.uid;
    if (!await askConfirm(name + " を削除しますか？\nプロフィール・ユーザー名・users・Bot設定と、ログイン用アカウント（Auth）を削除します。元に戻せません。", "削除する")) return;
    delBtn.disabled = true;
    statusEl.textContent = "削除中…";
    try {
      if (!auth.currentUser) throw new Error("ログインが必要です。もう一度ログインしてください。");
      const idToken = await auth.currentUser.getIdToken();
      const res = await fetch(ADMIN_API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({ action: "deleteAccount", idToken, targetUid })
      });
      const data = await res.json().catch(() => null);
      if (!data || !data.ok) {
        // forbidden（自分・管理者対象・非admin）/ partial / rate-limited 等は
        // API側の日本語メッセージをそのまま表示する。partial は再実行で収束する。
        throw new Error((data && data.message) ||
          "削除に失敗しました。時間をおいてお試しください。");
      }
      statusEl.textContent = name + " を削除しました（ログイン用アカウント含む）。";
      target = null; box.innerHTML = "";
      // 一覧を表示中なら、削除済みを除いて再描画する
      if (typeof allAccounts !== "undefined" && allAccounts.length) {
        allAccounts = allAccounts.filter((a) => a.uid !== targetUid);
        renderResults(document.getElementById("filter").value);
      }
    } catch (e) {
      delBtn.disabled = false;
      statusEl.textContent = "削除できませんでした: " + (e.message || e);
    }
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

async function doSearch() {
  const raw = document.getElementById("search").value.trim().replace(/^@/, "");
  if (!raw) return;
  statusEl.textContent = "検索中…";
  const snap = await getDoc(doc(db, "usernames", raw.toLowerCase()));
  if (snap.exists()) { statusEl.textContent = "見つかりました。"; loadTarget(snap.data().uid); return; }
  // ユーザー名で見つからなければ uid として探す（旧アカウント用）
  const [profSnap, userSnap] = await Promise.all([
    getDoc(doc(db, "profiles", raw)).catch(() => null),
    getDoc(doc(db, "users", raw)).catch(() => null)
  ]);
  if ((profSnap && profSnap.exists()) || (userSnap && userSnap.exists())) {
    statusEl.textContent = "uidで見つかりました。";
    loadTarget(raw);
    return;
  }
  statusEl.textContent = "そのユーザー名／uidは見つかりませんでした。";
}
document.getElementById("searchBtn").onclick = doSearch;
document.getElementById("search").addEventListener("keydown", (e) => {
  if (e.key === "Enter") doSearch();
});

let allAccounts = [];
function renderResults(filter) {
  const box = document.getElementById("results");
  box.innerHTML = "";
  const q = (filter || "").trim().toLowerCase();
  const list = allAccounts.filter((a) => !q || a.searchText.includes(q));
  box.appendChild(el("p", list.length + " 件" + (q ? "（絞り込み中）" : "") +
    " ※旧アカウントはプロフィール未作成のアカウントです"));
  list.forEach((a) => {
    const btn = el("button", a.label, "account-item");
    btn.onclick = () => {
      loadTarget(a.uid);
      document.getElementById("detail").scrollIntoView({ behavior: "smooth" });
    };
    box.appendChild(btn);
  });
  if (!list.length) box.appendChild(el("p", "該当するアカウントがありません。"));
}
document.getElementById("listBtn").onclick = async () => {
  statusEl.textContent = "一覧を読み込み中…";
  const [profSnap, userSnap] = await Promise.all([
    getDocs(collection(db, "profiles")),
    getDocs(collection(db, "users")).catch(() => null)
  ]);
  const map = new Map();
  profSnap.forEach((d) => map.set(d.id, { uid: d.id, profile: d.data(), user: null }));
  if (userSnap) userSnap.forEach((d) => {
    const cur = map.get(d.id) || { uid: d.id, profile: null, user: null };
    cur.user = d.data();
    map.set(d.id, cur);
  });
  allAccounts = [...map.values()].map((a) => {
    const p = a.profile || {};
    const u = a.user || {};
    const label = a.profile
      ? ((p.displayName || "") + " @" + (p.username || "?") +
         (u.role && u.role !== "user" ? " [" + u.role + "]" : ""))
      : ("旧アカウント（プロフィールなし） " + (u.email || "") +
         (u.role && u.role !== "user" ? " [" + u.role + "]" : "") +
         " uid:" + a.uid.slice(0, 8) + "…");
    return { uid: a.uid, label,
      searchText: (label + " " + a.uid + " " + (u.email || "")).toLowerCase() };
  }).sort((x, y) => x.label.localeCompare(y.label, "ja"));
  statusEl.textContent = "全 " + allAccounts.length + " 件（旧アカウント含む）";
  renderResults(document.getElementById("filter").value);
};
document.getElementById("filter").addEventListener("input", (e) => {
  if (allAccounts.length) renderResults(e.target.value);
});

// ---- 通報一覧 ----
const REPORT_CATEGORIES = {
  spam: "スパム・荒らし", harassment: "嫌がらせ", impersonation: "なりすまし",
  inappropriate: "不適切な内容", other: "その他"
};
async function loadReports() {
  const box = document.getElementById("reports");
  const badge = document.getElementById("reportBadge");
  box.innerHTML = "";
  try {
    const snap = await getDocs(query(collection(db, "reports"), orderBy("createdAt", "desc"), limit(100)));
    let open = 0;
    if (snap.empty) box.appendChild(el("p", "通報はまだありません。"));
    snap.forEach((d) => {
      const v = d.data();
      if (v.status === "open") open++;
      const item = el("div", null, "report-item");
      const when = v.createdAt && v.createdAt.toDate ? v.createdAt.toDate().toLocaleString("ja-JP") : "";
      item.appendChild(el("p", (v.status === "open" ? "【未対応】" : "【対応済み】") + (REPORT_CATEGORIES[v.category] || v.category || "") + " / 対象: @" + (v.targetUsername || "?") + " / " + when));
      if (v.detail) item.appendChild(el("p", v.detail));
      item.appendChild(el("p", "対象uid: " + (v.targetUid || "") + " / 通報者uid: " + (v.reporterUid || "")));
      const row = el("div", null, "row");
      const viewBtn = el("button", "対象アカウントを見る");
      viewBtn.onclick = () => {
        if (v.targetUid) {
          loadTarget(v.targetUid);
          document.getElementById("detail").scrollIntoView({ behavior: "smooth" });
        }
      };
      row.appendChild(viewBtn);
      if (v.status === "open") {
        const doneBtn = el("button", "対応済みにする", "ok-btn");
        doneBtn.onclick = async () => {
          doneBtn.disabled = true;
          try {
            await updateDoc(d.ref, { status: "resolved", resolvedAt: serverTimestamp(), resolvedBy: me ? me.uid : "" });
            loadReports();
          } catch (e) { doneBtn.disabled = false; }
        };
        row.appendChild(doneBtn);
      }
      item.appendChild(row);
      box.appendChild(item);
    });
    badge.hidden = open === 0;
    badge.textContent = open ? "未対応 " + open : "";
  } catch (e) {
    box.appendChild(el("p", "通報を読み込めませんでした。"));
  }
}
document.getElementById("reportsBtn").onclick = loadReports;
