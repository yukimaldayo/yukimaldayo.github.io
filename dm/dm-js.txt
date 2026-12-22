import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getFirestore, doc, setDoc, getDoc, runTransaction, serverTimestamp, collection, addDoc, query, orderBy, limit, getDocs, where, updateDoc, deleteDoc, onSnapshot, arrayUnion, arrayRemove } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app-check.js";
import {
  getAuth, GoogleAuthProvider, GithubAuthProvider, signInWithPopup,
  signInWithEmailAndPassword, createUserWithEmailAndPassword,
  signOut, onAuthStateChanged, updateProfile,
  sendEmailVerification, sendPasswordResetEmail, deleteUser,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword,
  linkWithPopup, unlink, reload
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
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
initializeAppCheck(app, {
  provider: new ReCaptchaV3Provider("6LcF_0UuAAAAADXgbguj3Pn9JHX0I4X7ueLLwdxW"),
  isTokenAutoRefreshEnabled: true
});
const auth = getAuth(app);
const db = getFirestore(app);

// 管理API（Bot API Apps Scriptに相乗り。notifyMention用）
const ADMIN_API_URL = "https://script.google.com/macros/s/AKfycbztxCqKRGb3egA7yMJlu7GQyTZKjYOGpsHz9OW26Q6_m0IBZhtvLggGtDDRfo2Q2YF5YQ/exec";

// メンションのメール通知を管理APIに依頼する（fire-and-forget）。
// 宛先が通知ONの場合のみサーバー側で送信される。失敗してもUIは止めない。
async function notifyMentionEmail(targetUid, conversationId) {
  try {
    if (!auth.currentUser || !targetUid || targetUid === me.uid) return;
    const idToken = await auth.currentUser.getIdToken();
    fetch(ADMIN_API_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "notifyMention", idToken, targetUid, conversationId
      })
    }).catch(() => {});
  } catch (e) { /* メール通知の失敗は無視 */ }
}

const msg = document.getElementById("msg");
let me = null;
let myProfile = null;
let currentConversation = null;
let unsubscribeMessages = null;
const profileCache = new Map();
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




function loadProfile(uid) {
  if (!profileCache.has(uid)) {
    profileCache.set(uid, getDoc(doc(db, "profiles", uid))
      .then((s) => (s.exists() ? s.data() : null)).catch(() => null));
  }
  return profileCache.get(uid);
}
function displayOf(prof, uid) {
  if (!prof) return "（非公開または削除済み）";
  return (prof.displayName || prof.username || uid) + " (@" + (prof.username || "?") + ")";
}
async function notify(uid, type, text, link) {
  if (!uid || uid === me.uid) return;
  try {
    await addDoc(collection(db, "notifications", uid, "items"), {
      type, actorUid: me.uid,
      actorUsername: (myProfile && myProfile.username) || "",
      actorDisplayName: (myProfile && myProfile.displayName) || "",
      text: text.slice(0, 200), link: link || "",
      read: false, createdAt: serverTimestamp()
    });
  } catch (e) { /* 通知失敗は無視 */ }
}


async function notifyMentions(text, link) {
  const mentioned = new Set();
  try {
    const uids = await resolveMentionUids(text);
    const targets = uids.filter((uid) => uid !== me.uid
      && currentConversation && currentConversation.members.includes(uid)).slice(0, 5);
    for (const uid of targets) {
      // 自分がブロックしている相手には通知しない（相手が自分をブロックしている場合はルールで弾かれる）
      const blocked = await getDoc(doc(db, "blocks", me.uid + "_" + uid)).catch(() => null);
      if (blocked && blocked.exists()) continue;
      mentioned.add(uid);
      const myName = (myProfile && (myProfile.displayName || myProfile.username)) || "誰か";
      await notify(uid, "mention", myName + " さんがあなたをメンションしました。", link);
      // メール通知（宛先がONの場合のみ送信。Bot宛はサーバー側でも
      // 設定OFF扱いになるが、無駄な呼び出しを避けるためここでも除く）
      const targetProfile = await loadProfile(uid).catch(() => null);
      if (!(targetProfile && targetProfile.isBot)) {
        notifyMentionEmail(uid, currentConversation.id);
      }
    }
  } catch (e) { /* メンション通知失敗は無視 */ }
  return mentioned;
}

// ---- メディアURL埋め込み（サポートと同じ方式。ユーザー入力をinnerHTMLに入れない） ----
const MEDIA_EXTS = {
  image: ["png", "jpg", "jpeg", "gif", "webp", "avif", "svg"],
  audio: ["mp3", "wav", "ogg", "m4a"],
  video: ["mp4", "webm", "mov"]
};
function mediaKind(url) {
  let u;
  try { u = new URL(url); } catch (e) { return null; }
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
    const trail = url.match(/[.,!?;:。、）)\]}>]+$/);
    if (trail) url = url.slice(0, url.length - trail[0].length);
    if (!url) continue;
    if (match.index > last) appendPlainWithMentions(el, text.slice(last, match.index));
    const kind = mediaKind(url);
    if (!kind) {
      const a = document.createElement("a");
      a.href = url; a.textContent = url; a.className = "msg-link";
      a.target = "_blank"; a.rel = "noopener noreferrer";
      el.appendChild(a);
    } else {
      const wrap = document.createElement("span");
      wrap.className = "msg-media";
      let media;
      if (kind === "image") {
        const link = document.createElement("a");
        link.href = url; link.target = "_blank";
        link.rel = "noopener noreferrer"; link.title = "原寸で開く";
        media = document.createElement("img");
        media.src = url; media.alt = ""; media.loading = "lazy";
        media.referrerPolicy = "no-referrer";
        link.appendChild(media);
        wrap.appendChild(link);
      } else {
        media = document.createElement(kind);
        media.src = url; media.controls = true; media.preload = "metadata";
        if (kind === "video") media.playsInline = true;
        wrap.appendChild(media);
      }
      media.addEventListener("error", () => {
        const a = document.createElement("a");
        a.href = url; a.textContent = url; a.className = "msg-link";
        a.target = "_blank"; a.rel = "noopener noreferrer";
        wrap.replaceWith(a);
      });
      el.appendChild(wrap);
    }
    last = match.index + url.length;
    urlRe.lastIndex = last;
  }
  if (last < text.length) appendPlainWithMentions(el, text.slice(last));
}

// ---- 会話一覧 ----
async function loadConversations() {
  const list = document.getElementById("conversationList");
  const empty = document.getElementById("conversationEmpty");
  list.textContent = "";
  try {
    const snap = await getDocs(query(collection(db, "conversations"),
      where("members", "array-contains", me.uid), limit(100)));
    const convs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    convs.sort((a, b) => {
      const ta = a.lastMessageAt && a.lastMessageAt.toMillis ? a.lastMessageAt.toMillis() : 0;
      const tb = b.lastMessageAt && b.lastMessageAt.toMillis ? b.lastMessageAt.toMillis() : 0;
      return tb - ta;
    });
    empty.hidden = convs.length > 0;
    for (const conv of convs) {
      const li = document.createElement("li");
      li.className = "conversation-item";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "conversation-btn";
      let title = conv.title || "";
      if (conv.type === "dm") {
        const otherUid = conv.members.find((u) => u !== me.uid);
        title = displayOf(await loadProfile(otherUid), otherUid);
      } else {
        title = "👥 " + title + "（" + conv.members.length + "人）";
      }
      // 未読判定: 自分の既読位置より新しいメッセージがあり、送信者が自分でない
      let unread = false;
      try {
        const readSnap = await getDoc(doc(db, "conversations", conv.id, "reads", me.uid));
        const readAt = readSnap.exists() && readSnap.data().lastReadAt
          ? readSnap.data().lastReadAt.toMillis() : 0;
        const lastAt = conv.lastMessageAt && conv.lastMessageAt.toMillis
          ? conv.lastMessageAt.toMillis() : 0;
        unread = lastAt > readAt && conv.lastSenderUid !== me.uid
          && !!conv.lastMessageText;
      } catch (e) { /* 無視 */ }
      const titleEl = document.createElement("span");
      titleEl.textContent = (unread ? "● " : "") + title;
      if (unread) titleEl.className = "conversation-unread";
      btn.appendChild(titleEl);
      if (conv.lastMessageText) {
        const preview = document.createElement("span");
        preview.className = "conversation-preview";
        preview.textContent = conv.lastMessageText;
        btn.appendChild(preview);
      }
      btn.onclick = () => openConversation(conv.id);
      li.appendChild(btn);
      list.appendChild(li);
    }
  } catch (e) {
    empty.hidden = false;
    empty.textContent = "会話一覧を読み込めませんでした。";
  }
}

// ---- チャット ----
async function markRead(conversationId) {
  try {
    await setDoc(doc(db, "conversations", conversationId, "reads", me.uid),
      { lastReadAt: serverTimestamp() });
  } catch (e) { /* 無視 */ }
}
async function openConversation(conversationId) {
  msg.textContent = "";
  try {
    const snap = await getDoc(doc(db, "conversations", conversationId));
    if (!snap.exists()) { msg.textContent = "会話が見つかりませんでした。"; return; }
    const conv = { id: snap.id, ...snap.data() };
    if (!conv.members.includes(me.uid)) {
      msg.textContent = "この会話の参加者ではありません。"; return;
    }
    currentConversation = conv;
    document.getElementById("conversationListBox").hidden = true;
    document.getElementById("chatBox").hidden = false;
    document.getElementById("groupTools").hidden = conv.type !== "group";
    let title = conv.title || "";
    if (conv.type === "dm") {
      const otherUid = conv.members.find((u) => u !== me.uid);
      title = displayOf(await loadProfile(otherUid), otherUid);
    }
    document.getElementById("chatTitle").textContent = title;
    const names = [];
    for (const uid of conv.members) {
      names.push(displayOf(await loadProfile(uid), uid));
    }
    document.getElementById("chatMembers").textContent =
      "メンバー: " + names.join("、");
    history.replaceState(null, "", "?c=" + encodeURIComponent(conversationId));
    markRead(conversationId);
    if (unsubscribeMessages) unsubscribeMessages();
    const box = document.getElementById("messages");
    unsubscribeMessages = onSnapshot(
      query(collection(db, "conversations", conversationId, "messages"),
        orderBy("createdAt", "asc"), limit(200)),
      (snap2) => {
        box.textContent = "";
        snap2.forEach((d) => {
          const m = d.data();
          const div = document.createElement("div");
          div.className = "dm-message" + (m.senderUid === me.uid ? " mine" : "");
          const head = document.createElement("div");
          head.className = "dm-head";
          const name = document.createElement("strong");
          name.textContent = m.senderName || "不明";
          head.appendChild(name);
          if (m.senderUid) {
            loadProfile(m.senderUid).then((prof) => {
              if (prof) appendBadges(head, prof);
            });
          }
          if (m.senderUsername) {
            const a = document.createElement("a");
            a.href = "../profile/?u=" + encodeURIComponent(m.senderUsername);
            a.textContent = "@" + m.senderUsername;
            a.className = "dm-username";
            head.appendChild(a);
          }
          const when = m.createdAt && m.createdAt.toDate
            ? m.createdAt.toDate().toLocaleString("ja-JP") : "";
          if (when) {
            const date = document.createElement("span");
            date.className = "dm-date";
            date.textContent = when;
            head.appendChild(date);
          }
          const textEl = document.createElement("div");
          textEl.className = "dm-text";
          appendMessageText(textEl, m.text || "");
          div.append(head, textEl);
          box.appendChild(div);
        });
        box.scrollTop = box.scrollHeight;
        markRead(conversationId);
      },
      () => { msg.textContent = "メッセージを読み込めませんでした。"; });
  } catch (e) {
    msg.textContent = "会話を開けませんでした。";
  }
}
document.getElementById("backBtn").onclick = () => {
  if (unsubscribeMessages) unsubscribeMessages();
  currentConversation = null;
  document.getElementById("chatBox").hidden = true;
  document.getElementById("conversationListBox").hidden = false;
  history.replaceState(null, "", "./");
  loadConversations();
};

async function sendMessage() {
  if (!currentConversation) return;
  const input = document.getElementById("messageInput");
  const text = input.value.trim().slice(0, 2000);
  if (!text) return;
  const btn = document.getElementById("sendBtn");
  btn.disabled = true;
  msg.textContent = "";
  try {
    await addDoc(collection(db, "conversations", currentConversation.id, "messages"), {
      senderUid: me.uid,
      senderName: (myProfile && myProfile.displayName) || me.displayName || "名無し",
      senderUsername: (myProfile && myProfile.username) || "",
      text, createdAt: serverTimestamp()
    });
    await updateDoc(doc(db, "conversations", currentConversation.id), {
      lastMessageAt: serverTimestamp(),
      lastMessageText: text.slice(0, 100),
      lastSenderUid: me.uid
    }).catch(() => {});
    input.value = "";
    // メンション通知（参加者のみ・最大5人）。メンション済みの相手には通常のDM通知を重ねない
    const mentioned = await notifyMentions(text,
      "/dm/?c=" + encodeURIComponent(currentConversation.id));
    // 相手へ通知（本文は含めない）
    const myName = (myProfile && (myProfile.displayName || myProfile.username)) || "誰か";
    for (const uid of currentConversation.members) {
      if (uid === me.uid || mentioned.has(uid)) continue;
      notify(uid, "dm",
        currentConversation.type === "group"
          ? myName + " さんがグループ「" + (currentConversation.title || "") + "」にメッセージを送りました。"
          : myName + " さんからDMが届きました。",
        "/dm/?c=" + encodeURIComponent(currentConversation.id));
    }
  } catch (e) {
    msg.textContent = "送信できませんでした。ブロックされているか、制限中の可能性があります。";
  } finally { btn.disabled = false; }
}
document.getElementById("sendBtn").onclick = sendMessage;
document.getElementById("messageInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) sendMessage();
});

// ---- 1対1DM開始（?u=ユーザー名） ----
async function startDmWith(username) {
  const nameSnap = await getDoc(doc(db, "usernames", username.toLowerCase()));
  if (!nameSnap.exists()) { msg.textContent = "そのユーザーが見つかりませんでした。"; return; }
  const otherUid = nameSnap.data().uid;
  if (otherUid === me.uid) { msg.textContent = "自分自身にはDMを送れません。"; return; }
  const members = [me.uid, otherUid].sort();
  const conversationId = "dm_" + members[0] + "_" + members[1];
  const existing = await getDoc(doc(db, "conversations", conversationId))
    .catch(() => null);
  if (existing && existing.exists()) { openConversation(conversationId); return; }
  try {
    await setDoc(doc(db, "conversations", conversationId), {
      type: "dm", members, title: "", createdBy: me.uid,
      createdAt: serverTimestamp(), lastMessageAt: serverTimestamp(),
      lastMessageText: "", lastSenderUid: me.uid
    });
    openConversation(conversationId);
  } catch (e) {
    msg.textContent = "DMを開始できませんでした。相手のDM許可範囲の設定か、ブロック・制限が原因の可能性があります。";
  }
}

// ---- グループ ----
async function resolveUsername(name) {
  const snap = await getDoc(doc(db, "usernames", name.trim().replace(/^@/, "").toLowerCase()));
  return snap.exists() ? snap.data().uid : null;
}
async function checkGroupInvite(uid) {
  // 相手のグループ招待許可範囲を確認（読めない場合は許可扱いでルール/相手判断に委ねる）
  const prof = await loadProfile(uid);
  if (!prof) return true;
  const setting = prof.groupInviteFrom || "everyone";
  if (setting === "everyone") return true;
  if (setting === "none") return false;
  if (setting === "friends") {
    const pair = [me.uid, uid].sort();
    const snap = await getDoc(doc(db, "friends", pair[0] + "_" + pair[1]))
      .catch(() => null);
    return !!(snap && snap.exists());
  }
  return true;
}
document.getElementById("createGroupBtn").onclick = async (ev) => {
  msg.textContent = "";
  const title = document.getElementById("groupTitle").value.trim().slice(0, 50);
  const names = document.getElementById("groupMembers").value
    .split(/[,、\s]+/).map((v) => v.trim()).filter(Boolean);
  if (!title) { msg.textContent = "グループ名を入力してください。"; return; }
  if (!names.length) { msg.textContent = "メンバーを1人以上指定してください。"; return; }
  ev.currentTarget.disabled = true;
  try {
    const memberUids = [me.uid];
    for (const name of names) {
      const uid = await resolveUsername(name);
      if (!uid) { msg.textContent = "@" + name + " が見つかりませんでした。"; return; }
      if (uid === me.uid || memberUids.includes(uid)) continue;
      if (!(await checkGroupInvite(uid))) {
        msg.textContent = "@" + name + " はグループ招待を受け付けていない設定です。";
        return;
      }
      memberUids.push(uid);
    }
    if (memberUids.length < 2) { msg.textContent = "メンバーを1人以上指定してください。"; return; }
    if (memberUids.length > 50) { msg.textContent = "グループは50人までです。"; return; }
    const ref = await addDoc(collection(db, "conversations"), {
      type: "group", members: memberUids, title, createdBy: me.uid,
      createdAt: serverTimestamp(), lastMessageAt: serverTimestamp(),
      lastMessageText: "", lastSenderUid: me.uid
    });
    const myName = (myProfile && (myProfile.displayName || myProfile.username)) || "誰か";
    for (const uid of memberUids) {
      notify(uid, "group-invite",
        myName + " さんがグループ「" + title + "」に招待しました。",
        "/dm/?c=" + encodeURIComponent(ref.id));
    }
    document.getElementById("groupTitle").value = "";
    document.getElementById("groupMembers").value = "";
    openConversation(ref.id);
  } catch (e) {
    msg.textContent = "グループを作成できませんでした。制限中の可能性があります。";
  } finally { ev.currentTarget.disabled = false; }
};
document.getElementById("addMemberBtn").onclick = async (ev) => {
  if (!currentConversation || currentConversation.type !== "group") return;
  msg.textContent = "";
  const name = document.getElementById("addMemberName").value.trim();
  if (!name) { msg.textContent = "追加するユーザー名を入力してください。"; return; }
  ev.currentTarget.disabled = true;
  try {
    const uid = await resolveUsername(name);
    if (!uid) { msg.textContent = "そのユーザーが見つかりませんでした。"; return; }
    if (currentConversation.members.includes(uid)) {
      msg.textContent = "既にメンバーです。"; return;
    }
    if (!(await checkGroupInvite(uid))) {
      msg.textContent = "そのユーザーはグループ招待を受け付けていない設定です。"; return;
    }
    await updateDoc(doc(db, "conversations", currentConversation.id),
      { members: arrayUnion(uid) });
    currentConversation.members.push(uid);
    const myName = (myProfile && (myProfile.displayName || myProfile.username)) || "誰か";
    notify(uid, "group-invite",
      myName + " さんがグループ「" + (currentConversation.title || "") + "」に招待しました。",
      "/dm/?c=" + encodeURIComponent(currentConversation.id));
    document.getElementById("addMemberName").value = "";
    msg.textContent = "メンバーを追加しました。";
    openConversation(currentConversation.id);
  } catch (e) {
    msg.textContent = "メンバーを追加できませんでした。";
  } finally { ev.currentTarget.disabled = false; }
};
let leaveArmed = false;
document.getElementById("leaveGroupBtn").onclick = async (ev) => {
  if (!currentConversation || currentConversation.type !== "group") return;
  if (!leaveArmed) {
    leaveArmed = true;
    ev.currentTarget.textContent = "本当に退出する（もう一度押す）";
    setTimeout(() => {
      leaveArmed = false;
      document.getElementById("leaveGroupBtn").textContent = "グループを退出する";
    }, 10000);
    return;
  }
  leaveArmed = false;
  try {
    await updateDoc(doc(db, "conversations", currentConversation.id),
      { members: arrayRemove(me.uid) });
    msg.textContent = "グループを退出しました。";
    document.getElementById("backBtn").click();
  } catch (e) {
    msg.textContent = "退出できませんでした。";
  }
};

let stopSessionGuard = null;
onAuthStateChanged(auth, async (user) => {
  document.getElementById("loading").hidden = true;
  me = user;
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
  document.getElementById("dmMain").hidden = !user;
  if (!user) return;
  myProfile = await loadProfile(user.uid);
  const params = new URLSearchParams(location.search);
  const convId = params.get("c");
  const targetUser = params.get("u");
  await loadConversations();
  if (convId) openConversation(convId);
  else if (targetUser) startDmWith(targetUser);
});
