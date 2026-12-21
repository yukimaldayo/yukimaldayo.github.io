import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getAuth, onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {
  getFirestore, doc, getDoc, addDoc, collection,
  query, orderBy, onSnapshot, serverTimestamp, updateDoc, deleteDoc, getDocs
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { ensureSession, startSessionGuard, REVOKED_FLAG_KEY } from "../yukimalid/session.js";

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
let stopSessionGuard = null;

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
function statusLabelJa(status) {
  if (status === "banned") return "BAN中（無期限）";
  if (status === "restricted") return "制限中";
  if (status === "warned") return "警告のみ";
  return "通常";
}


function statusLabel(status) {
  if (status === "human") return "人間の担当者を呼んでいます";
  if (status === "closed") return "完了";
  return "対応中";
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

const BADGE_DESCRIPTIONS = {
  owner: "Yukimal IDの所有者であることを示す、最も特別なバッジです。",
  ownerchan: "Ownerのネタ枠バージョンです。かわいさ重視で、権限は普通です。",
  admin: "管理者アカウントです。アカウント管理やサポート管理など、すべての管理操作ができます。",
  official: "公式に認められたアカウントであることを示すバッジです。なりすましではありません。",
  developer: "開発者アカウントであることを示すバッジです。アカウント設定から自分で付けることもできます。",
  moderator: "コミュニティの秩序を守るモデレーターです。ルール違反への対応を担当します。",
  staff: "Yukimalのスタッフであることを示すバッジです。",
  unei: "サービスの運営に携わっていることを示すバッジです。",
  support: "サポートで問い合わせに対応する担当者であることを示すバッジです。",
  beta: "新機能をいち早く試してくれるベータテスターのバッジです。",
  early: "サービスの初期から参加してくれている初期メンバーのバッジです。",
  supporter: "Yukimalを応援してくれているサポーターのバッジです。",
  assistant: "公式アシスタントであることを示すバッジです。サポートや案内をお手伝いします。",
  bot: "Botアカウントであることを示すバッジです。"
};
function showBadgeDetail(b) {
  const old = document.querySelector(".badge-detail-overlay");
  if (old) old.remove();
  const overlay = document.createElement("div");
  overlay.className = "badge-detail-overlay";
  const box = document.createElement("div");
  box.className = "badge-detail-box";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", b[1] + "バッジの詳細");
  const icon = document.createElement("div");
  icon.className = "badge-detail-icon " + b[2];
  icon.innerHTML = b[3];
  const name = document.createElement("h3");
  name.className = "badge-detail-name";
  name.textContent = b[1];
  const desc = document.createElement("p");
  desc.className = "badge-detail-desc";
  desc.textContent = BADGE_DESCRIPTIONS[b[0]] || "";
  const closeBtn = document.createElement("button");
  closeBtn.type = "button";
  closeBtn.className = "badge-detail-close";
  closeBtn.textContent = "閉じる";
  function close() {
    overlay.remove();
    document.removeEventListener("keydown", onKey);
  }
  function onKey(e) {
    if (e.key === "Escape") close();
  }
  closeBtn.addEventListener("click", close);
  overlay.addEventListener("click", (e) => {
    if (e.target === overlay) close();
  });
  document.addEventListener("keydown", onKey);
  box.append(icon, name, desc, closeBtn);
  overlay.appendChild(box);
  document.body.appendChild(overlay);
  closeBtn.focus();
}
function badgeSpan(b, iconOnly) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "badge " + b[2] + (iconOnly ? " icon-only" : "");
  el.title = b[1] + "バッジの詳細を見る";
  el.setAttribute("aria-label", b[1] + "バッジの詳細を見る");
  el.innerHTML = b[3] + (iconOnly ? "" : "<span>" + b[1] + "</span>");
  el.addEventListener("click", () => showBadgeDetail(b));
  return el;
}
function appendBadges(head, prof) {
  const list = profileBadges(prof);
  const iconOnly = list.length >= 3;
  list.forEach((b) => head.appendChild(badgeSpan(b, iconOnly)));
}

const profileCache = new Map();
function loadProfile(uid) {
  if (!uid) return Promise.resolve(null);
  if (!profileCache.has(uid)) {
    profileCache.set(uid, getDoc(doc(db, "profiles", uid))
      .then((s) => (s.exists() ? s.data() : null)).catch(() => null));
  }
  return profileCache.get(uid);
}
// 本文中のメディアURL埋め込み（画像/GIF・音声・動画）。httpsのみ埋め込み（文字リンクと置き換え、失敗時はリンク表示）、httpはリンクのみ。
const MEDIA_EXTS = {
  image: ["png", "jpg", "jpeg", "gif", "webp", "avif", "svg"],
  audio: ["mp3", "wav", "ogg", "m4a"],
  video: ["mp4", "webm", "mov"]
};
function mediaKind(url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (u.protocol !== "https:") return null;
  const m = u.pathname.toLowerCase().match(/\.([a-z0-9]+)$/);
  if (!m) return null;
  for (const kind of Object.keys(MEDIA_EXTS)) {
    if (MEDIA_EXTS[kind].includes(m[1])) return kind;
  }
  return null;
}

// ---- メンション（@username） ----
// 前が文頭か空白・開き括弧のときだけ拾う（URL・メールアドレス内の@を誤検出しない）
const MENTION_RE = /(^|[\s(（「『【])@([A-Za-z0-9_]{3,20})(?![A-Za-z0-9_])/g;
function appendPlainWithMentions(el, text) {
  let last = 0; let m;
  MENTION_RE.lastIndex = 0;
  while ((m = MENTION_RE.exec(text)) !== null) {
    const at = m.index + m[1].length;
    if (at > last) el.appendChild(document.createTextNode(text.slice(last, at)));
    const a = document.createElement("a");
    a.href = "../profile/?u=" + encodeURIComponent(m[2]);
    a.textContent = "@" + m[2];
    a.className = "msg-mention";
    a.title = "@" + m[2] + " のプロフィール";
    el.appendChild(a);
    last = at + 1 + m[2].length;
  }
  if (last < text.length) el.appendChild(document.createTextNode(text.slice(last)));
}
function extractMentions(text) {
  const names = []; const seen = new Set(); let m;
  MENTION_RE.lastIndex = 0;
  while ((m = MENTION_RE.exec(text)) !== null) {
    const lower = m[2].toLowerCase();
    if (!seen.has(lower)) { seen.add(lower); names.push(lower); }
  }
  return names;
}
async function resolveMentionUids(text) {
  const uids = [];
  for (const name of extractMentions(text)) {
    try {
      const snap = await getDoc(doc(db, "usernames", name));
      if (snap.exists() && snap.data().uid) uids.push(snap.data().uid);
    } catch (e) { /* 解決できないメンションは表示だけ */ }
  }
  return [...new Set(uids)];
}

function appendMessageText(el, text) {
  const urlRe = /https?:\/\/[^\s<>"']+/g;
  let last = 0;
  let match;
  while ((match = urlRe.exec(text)) !== null) {
    let url = match[0];
    // 文末の句読点や閉じ括弧はURLに含めない
    const trail = url.match(/[.,!?;:。、）)\]}>]+$/);
    if (trail) url = url.slice(0, url.length - trail[0].length);
    if (!url) continue;
    if (match.index > last) appendPlainWithMentions(el, text.slice(last, match.index));
    const kind = mediaKind(url);
    if (!kind) {
      const a = document.createElement("a");
      a.href = url;
      a.textContent = url;
      a.className = "msg-link";
      a.target = "_blank";
      a.rel = "noopener noreferrer";
      el.appendChild(a);
    }
    if (kind) {
      const wrap = document.createElement("span");
      wrap.className = "msg-media";
      let media;
      if (kind === "image") {
        const link = document.createElement("a");
        link.href = url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        link.title = "原寸で開く";
        media = document.createElement("img");
        media.src = url;
        media.alt = "";
        media.loading = "lazy";
        media.referrerPolicy = "no-referrer";
        link.appendChild(media);
        wrap.appendChild(link);
      } else {
        media = document.createElement(kind);
        media.src = url;
        media.controls = true;
        media.preload = "metadata";
        if (kind === "video") media.playsInline = true;
        wrap.appendChild(media);
      }
      // 読み込み失敗時はURL文字列のリンク表示に切り替える
      media.addEventListener("error", () => {
        const a = document.createElement("a");
        a.href = url;
        a.textContent = url;
        a.className = "msg-link";
        a.target = "_blank";
        a.rel = "noopener noreferrer";
        wrap.replaceWith(a);
      });
      el.appendChild(wrap);
    }
    last = match.index + url.length;
    urlRe.lastIndex = last;
  }
  if (last < text.length) appendPlainWithMentions(el, text.slice(last));
}
function renderMessage(m) {
  const p = document.createElement("p");
  const head = document.createElement("span");
  head.className = "msg-head";
  const icon = document.createElement("span");
  icon.className = "msg-icon";
  icon.textContent = (m.senderName || "?").trim().charAt(0).toUpperCase() || "?";
  const nameEl = document.createElement("strong");
  nameEl.textContent = m.senderName || "不明";
  head.appendChild(icon);
  head.appendChild(nameEl);
  const timeEl = document.createElement("span");
  timeEl.className = "msg-time";
  timeEl.textContent = m.createdAt && m.createdAt.toDate
    ? m.createdAt.toDate().toLocaleString("ja-JP")
    : "";
  head.appendChild(timeEl);
  const textEl = document.createElement("span");
  textEl.className = "msg-text";
  appendMessageText(textEl, m.text || "");
  if (typeof m.imageData === "string" && /^data:image\/(png|jpeg|gif|webp);base64,/.test(m.imageData)) {
    const img = document.createElement("img");
    img.src = m.imageData;
    img.alt = "Botが生成した説明画像";
    img.loading = "lazy";
    img.style.maxWidth = "100%";
    textEl.appendChild(document.createElement("br"));
    textEl.appendChild(img);
  }
  p.appendChild(head);
  p.appendChild(document.createElement("br"));
  p.appendChild(textEl);
  if (!m.isBot) loadProfile(m.senderUid).then((prof) => {
    if (!prof) return;
    const iconData = prof.iconData || m.senderPhotoURL || "";
    if (iconData) {
      const img = document.createElement("img");
      img.src = iconData; img.width = 24; img.height = 24;
      img.className = "msg-icon-img";
      icon.replaceWith(img);
    }
    if (prof.username) {
      const a = document.createElement("a");
      a.href = "../profile/?u=" + encodeURIComponent(prof.username);
      a.className = "msg-name-link";
      a.title = "@" + prof.username + " のプロフィール";
      nameEl.replaceWith(a);
      a.appendChild(nameEl);
    }
    appendBadges(head, prof);
  });
  return p;
}

let currentTicketData = null;
function openTicket(id, data) {
  ticketId = id;
  currentTicketData = data;
  if (data && data.adminUnread) {
    updateDoc(doc(db, "tickets", id), { adminUnread: false }).catch(() => {});
  }
  document.getElementById("ticketTitle").textContent =
    "問い合わせ（" + statusLabel(data.status) + "）";
  if (stopMessages) stopMessages();
  const q = query(collection(db, "tickets", id, "messages"), orderBy("createdAt"));
  stopMessages = onSnapshot(q, (snap) => {
    const box = document.getElementById("messages");
    box.innerHTML = "";
    snap.forEach((d) => {
      box.appendChild(renderMessage(d.data()));
    });
  });
}

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  // ログインセッション管理: 失効済み端末ならサインアウトし、それ以外は定期確認を開始する
  if (stopSessionGuard) { stopSessionGuard(); stopSessionGuard = null; }
  if (user) {
    ensureSession(db, user, "existing", false).then((r) => {
      if (r === "revoked") {
        try { localStorage.setItem(REVOKED_FLAG_KEY, "1"); } catch (e) { /* 無視 */ }
        signOut(auth).then(() => location.reload());
        return;
      }
      stopSessionGuard = startSessionGuard(auth, db, signOut, user);
    });
  }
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
  currentUser.profileUsername = profile.username || "";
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
    let unread = 0;
    docs.forEach((d) => {
      const data = d.data();
      const p = document.createElement("p");
      const btn = document.createElement("button");
      const when = data.createdAt && data.createdAt.toDate
        ? data.createdAt.toDate().toLocaleString("ja-JP") : "";
      const isUnread = !!data.adminUnread && d.id !== ticketId;
      if (isUnread) unread++;
      btn.textContent = statusLabel(data.status) + " / " + when + (isUnread ? " ●未読" : "");
      if (isUnread) btn.className = "unread-ticket";
      btn.onclick = () => openTicket(d.id, data);
      p.appendChild(btn);
      box.appendChild(p);
    });
    const badge = document.getElementById("unreadBadge");
    badge.hidden = unread === 0;
    badge.textContent = unread ? "未読 " + unread : "";
  });
});

document.getElementById("text").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
    e.preventDefault();
    document.getElementById("sendBtn").click();
  }
});

const STAFF_BADGES = ["owner", "admin", "moderator", "staff", "unei", "support"];
async function isStaffUid(uid) {
  const prof = await loadProfile(uid);
  if (!prof) return false;
  if (prof.isAdmin || prof.isModerator) return true;
  return Array.isArray(prof.badges) && prof.badges.some((b) => STAFF_BADGES.includes(b));
}
// サポート関係者（チケット所有者・担当者）へのメンションだけ通知する
async function notifySupportMentions(text, ownerUid) {
  try {
    const uids = await resolveMentionUids(text);
    const targets = [];
    for (const uid of uids) {
      if (uid === currentUser.uid) continue;
      if (uid === ownerUid || await isStaffUid(uid)) targets.push(uid);
      if (targets.length >= 5) break;
    }
    for (const uid of targets) {
      const blocked = await getDoc(doc(db, "blocks", currentUser.uid + "_" + uid)).catch(() => null);
      if (blocked && blocked.exists()) continue;
      await addDoc(collection(db, "notifications", uid, "items"), {
        type: "mention", actorUid: currentUser.uid,
        actorUsername: currentUser.profileUsername || "",
        actorDisplayName: currentUser.profileDisplayName || "",
        text: (currentUser.profileDisplayName || "担当者")
          + " さんがサポートであなたをメンションしました。",
        link: "/support/", read: false, createdAt: serverTimestamp()
      }).catch(() => {});
    }
  } catch (e) { /* メンション通知失敗は無視 */ }
}

document.getElementById("sendBtn").onclick = async () => {
  const input = document.getElementById("text");
  const text = input.value.trim();
  if (!ticketId) { statusEl.textContent = "先に問い合わせを選んでください。"; return; }
  if (!text || !currentUser) return;
  input.value = "";
  await addDoc(collection(db, "tickets", ticketId, "messages"), {
    text,
    senderUid: currentUser.uid,
    senderName: (currentUser.profileDisplayName || currentUser.displayName || "Yukimal") + "（担当者）",
    senderPhotoURL: currentUser.iconData || currentUser.photoURL || "",
    createdAt: serverTimestamp()
  });
  await updateDoc(doc(db, "tickets", ticketId), {
    ownerUnread: true, adminUnread: false,
    lastMessageAt: serverTimestamp(), lastSenderUid: currentUser.uid
  }).catch(() => {});
  const ownerUid = currentTicketData && currentTicketData.ownerUid;
  if (ownerUid && ownerUid !== currentUser.uid) {
    try {
      await addDoc(collection(db, "notifications", ownerUid, "items"), {
        type: "support-reply", actorUid: currentUser.uid, actorUsername: "",
        actorDisplayName: currentUser.profileDisplayName || "",
        text: "サポートから返信が届きました。", link: "/support/",
        read: false, createdAt: serverTimestamp()
      });
    } catch (e) { /* 通知失敗は無視 */ }
  }
  notifySupportMentions(text, ownerUid);
};

document.getElementById("closeBtn").onclick = async () => {
  if (!ticketId) return;
  if (!await askConfirm("この問い合わせを完了にしますか？", "完了にする")) return;
  await updateDoc(doc(db, "tickets", ticketId), { status: "closed" });
  statusEl.textContent = "問い合わせを完了にしました。";
};

document.getElementById("deleteBtn").onclick = async () => {
  if (!ticketId) return;
  if (!await askConfirm("この問い合わせを削除しますか？\nメッセージも含めて元に戻せません。", "削除する")) return;
  const msgs = await getDocs(collection(db, "tickets", ticketId, "messages"));
  for (const d of msgs.docs) await deleteDoc(d.ref);
  await deleteDoc(doc(db, "tickets", ticketId));
  ticketId = null;
  document.getElementById("messages").innerHTML = "";
  statusEl.textContent = "問い合わせを削除しました。";
};
