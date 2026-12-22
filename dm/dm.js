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
let unsubscribeConversation = null;
// ---- DM新機能（リアクション・返信・ピン留め・スラッシュコマンド）状態 ----
let replyTarget = null; // {messageId, senderUid, senderName, excerpt}
let botCommandsList = []; // [{name, description, botUid, botName}]
let commandSuggestions = [];
let commandSuggestionIndex = 0;
let pinsCollapsed = false;
let editingMessageId = null; // 編集中のメッセージID
let editingDraft = ""; // 編集中の下書き（再描画で消えないよう保持）
let currentMessagesById = new Map(); // 表示中メッセージの最新状態（引用・ピンの抜粋解決用）
// 引用・ピンの抜粋は保存時のコピーなので、そのまま出すと編集前の文や
// 取り消した本文が残ってしまう。表示中の元メッセージがあれば最新状態で出す。
function liveExcerpt(messageId, savedExcerpt) {
  const orig = messageId ? currentMessagesById.get(messageId) : null;
  if (!orig) return String(savedExcerpt || "").slice(0, 80);
  if (orig.deleted) return "このメッセージは取り消されました。";
  return excerptOf(orig.text) || "（本文なし）";
}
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


// ============================================================
// DM新機能: リアクション・返信・ピン留め・スラッシュコマンド候補
// HTML/CSSは変更せず、必要な要素とスタイルをJS側で生成する。
// データ:
//  - messages/{id}.reactions: {uid: emoji}（1人1つ）
//  - messages/{id}.replyTo: {messageId, senderUid, senderName, excerpt}
//  - messages/{id}.commandName / commandBotUid（任意）
//  - conversations/{id}.pinnedMessages: [{messageId, senderUid,
//      senderName, excerpt, pinnedByUid}]（最大20件）
//  - profiles/{uid}.botCommands: [{name, description}]（登録UIは別担当）
//  - messages/{id}.edited / editedAt（編集時）、deleted / deletedAt（送信取り消し時。ソフト削除）
//  - messages/{id}.forwardedFrom: {senderUid, senderName}（転送時。元会話IDは保存しない）
// ============================================================
const REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🎉"];
const QUICK_REACTION_EMOJIS = ["👍", "❤️", "😂", "😮", "😢", "🎉", "🔥", "👀", "🙏", "💯"];
const MAX_PINNED_MESSAGES = 20;

function excerptOf(text) {
  return String(text || "").replace(/\s+/g, " ").trim().slice(0, 80);
}

function ensureDmFeatureUI() {
  if (!document.getElementById("dmFeatures3Style")) {
    const style = document.createElement("style");
    style.id = "dmFeatures3Style";
    style.textContent = [
      ".dm-quote{position:relative;text-align:left;margin:2px 0 2px 20px;padding:1px 4px;opacity:.8;font-size:.88em;white-space:pre-wrap;word-break:break-word;cursor:pointer;border-radius:4px}",
      ".dm-quote::before{content:\"\";position:absolute;left:-15px;top:55%;width:13px;height:11px;border-left:2px solid rgba(128,128,128,.65);border-top:2px solid rgba(128,128,128,.65);border-top-left-radius:8px}",
      ".dm-quote:hover{opacity:1;background:rgba(128,128,128,.12)}",
      ".dm-quote-name{font-weight:700;margin-right:6px}",
      ".dm-actions{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px;align-items:center}",
      ".dm-actions button,.dm-reactions button,.dm-reply-preview button{width:auto!important;min-width:0!important;margin:0!important;flex:0 0 auto;line-height:1.4}",
      ".dm-action-btn{font-size:.82em;padding:2px 8px!important;border-radius:999px;border:1px solid rgba(128,128,128,.5);background:transparent;color:inherit;cursor:pointer}",
      ".dm-action-btn:hover{background:rgba(128,128,128,.15)}",
      ".dm-reaction-picker-btn{font-size:1em;padding:1px 5px!important;border-radius:999px;border:1px solid transparent;background:transparent;cursor:pointer}",
      ".dm-reaction-picker-btn:hover{background:rgba(128,128,128,.18)}",
      ".dm-reactions{display:flex;flex-wrap:wrap;gap:4px;margin-top:4px}",
      ".dm-reaction-btn{font-size:.9em;padding:1px 8px!important;border-radius:999px;border:1px solid rgba(128,128,128,.5);background:transparent;color:inherit;cursor:pointer}",
      ".dm-reaction-btn.mine{border-color:#4a90d9;background:rgba(74,144,217,.22);font-weight:700}",
      ".dm-pin-bar{border:1px solid rgba(128,128,128,.45);border-radius:8px;padding:6px 10px;margin:6px 0}",
      ".dm-pin-header{width:100%!important;margin:0!important;text-align:left;background:transparent;border:none;color:inherit;cursor:pointer;font-weight:700;padding:2px 0!important}",
      ".dm-pin-item{display:flex;gap:8px;align-items:center;padding:3px 0}",
      ".dm-pin-text{flex:1;min-width:0;width:auto!important;margin:0!important;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer;background:transparent;border:none;color:inherit;text-align:left;padding:0!important}",
      ".dm-reply-preview,.dm-command-suggestions{flex:0 0 100%}",
      ".dm-reply-preview[hidden]{display:none!important}",
      ".dm-reply-preview{display:flex;gap:8px;align-items:center;background:rgba(128,128,128,.16);border-radius:8px 8px 0 0;padding:6px 10px;margin:6px 0 0;font-size:.9em}",
      ".dm-reply-preview-text{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-align:left}",
      ".dm-reply-preview .dm-action-btn{padding:0 8px!important;height:24px;line-height:1}",
      ".dm-command-suggestions{border:1px solid rgba(128,128,128,.5);border-radius:8px;margin:6px 0;overflow:hidden}",
      ".dm-command-item{display:block;width:100%!important;margin:0!important;text-align:left;background:transparent;border:none;color:inherit;cursor:pointer;padding:7px 10px!important}",
      ".dm-command-item.selected,.dm-command-item:hover{background:rgba(128,128,128,.18)}",
      ".dm-command-name{font-weight:700;margin-right:8px}",
      ".dm-command-bot{opacity:.75;font-size:.85em;margin-left:8px}",
      ".dm-message{position:relative}",
      ".dm-toolbar{position:absolute;top:-14px;right:8px;display:flex;gap:2px;background:rgba(58,58,58,.96);border:1px solid rgba(255,255,255,.14);border-radius:8px;padding:2px;opacity:0;pointer-events:none;transition:opacity .12s;z-index:6;box-shadow:0 2px 8px rgba(0,0,0,.35)}",
      ".dm-message:hover .dm-toolbar,.dm-message:focus-within .dm-toolbar{opacity:1;pointer-events:auto}",
      "@media (hover:none){.dm-toolbar{opacity:.94;pointer-events:auto;top:-10px}}",
      ".dm-tool-btn{width:30px!important;min-width:30px!important;height:30px;margin:0!important;padding:0!important;flex:0 0 auto;border:none;border-radius:6px;background:transparent;color:#ddd;font-size:16px;line-height:1;cursor:pointer;filter:grayscale(1)}",
      ".dm-tool-btn:hover{background:rgba(255,255,255,.16);filter:none}",
      ".dm-tool-btn.active{background:rgba(74,144,217,.55);filter:none}",
      ".dm-pin-mark{font-size:.85em;margin-left:6px}",
      ".dm-emoji-pop{position:fixed;z-index:60;display:flex;flex-wrap:wrap;gap:2px;max-width:min(92vw,360px);background:#2b2b2b;border:1px solid rgba(255,255,255,.16);border-radius:12px;padding:8px;box-shadow:0 6px 24px rgba(0,0,0,.45)}",
      ".dm-emoji-pop button{width:36px!important;min-width:36px!important;height:36px;margin:0!important;padding:0!important;flex:0 0 auto;border:none;border-radius:8px;background:transparent;font-size:20px;line-height:1;cursor:pointer}",
      ".dm-emoji-pop button:hover{background:rgba(255,255,255,.16)}",
      ".dm-emoji-more{background:rgba(128,128,128,.35)!important;color:#eee;font-size:18px!important;font-weight:700}",
      ".dm-emoji-full{flex:0 0 100%;margin-top:6px}",
      ".dm-emoji-full emoji-picker{width:100%;height:min(52vh,380px);--background:#2b2b2b;--border-color:rgba(255,255,255,.16);--input-font-color:#eee;--category-font-color:#ccc}",
      ".dm-emoji-note{flex:0 0 100%;color:#ccc;font-size:.85em;padding:4px 2px}",
      ".dm-menu-pop{position:fixed;z-index:60;min-width:190px;background:#2b2b2b;border:1px solid rgba(255,255,255,.16);border-radius:10px;padding:5px;box-shadow:0 6px 24px rgba(0,0,0,.45)}",
      ".dm-menu-item{display:block;width:100%!important;margin:0!important;padding:8px 10px!important;border:none;border-radius:6px;background:transparent;color:#eee;font-size:.92em;text-align:left;cursor:pointer}",
      ".dm-menu-item:hover{background:rgba(255,255,255,.14)}",
      ".dm-menu-item.danger{color:#ff8a8a}",
      ".dm-deleted{color:rgba(150,150,150,.95);font-style:italic}",
      ".dm-edited{font-size:.78em;opacity:.65;margin-left:6px;white-space:nowrap}",
      ".dm-edit-box{display:flex;flex-direction:column;gap:6px;margin-top:2px}",
      ".dm-edit-input{width:100%;box-sizing:border-box;min-height:56px;resize:vertical;border-radius:8px;padding:8px;font:inherit}",
      ".dm-edit-actions{display:flex;gap:6px;align-items:center;font-size:.85em}",
      ".dm-edit-actions button{width:auto!important;min-width:0!important;margin:0!important;padding:3px 12px!important;border-radius:999px;border:1px solid rgba(128,128,128,.55);background:transparent;color:inherit;cursor:pointer}",
      ".dm-edit-actions button:hover{background:rgba(128,128,128,.18)}",
      ".dm-edit-hint{opacity:.7}",
      ".dm-toast{position:fixed;left:50%;bottom:26px;transform:translateX(-50%);z-index:70;background:rgba(40,40,40,.96);color:#fff;border:1px solid rgba(255,255,255,.2);border-radius:999px;padding:8px 16px;font-size:.9em;box-shadow:0 6px 24px rgba(0,0,0,.4)}",
      ".dm-forwarded-label{font-size:.82em;opacity:.72;font-style:italic;margin:2px 0;word-break:break-word}",
      ".dm-forward-overlay{position:fixed;inset:0;z-index:65;background:rgba(0,0,0,.55);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box}",
      ".dm-forward-box{background:#2b2b2b;color:#eee;border:1px solid rgba(255,255,255,.16);border-radius:14px;box-shadow:0 10px 36px rgba(0,0,0,.5);width:min(94vw,440px);max-height:min(88vh,640px);display:flex;flex-direction:column;padding:16px;box-sizing:border-box}",
      ".dm-forward-box h3{margin:0 0 8px;font-size:1.05em}",
      ".dm-forward-preview{font-size:.88em;opacity:.85;background:rgba(255,255,255,.08);border-radius:8px;padding:8px 10px;margin:0 0 10px;white-space:pre-wrap;word-break:break-word;max-height:88px;overflow:auto}",
      ".dm-forward-search{width:100%;box-sizing:border-box;border-radius:8px;padding:8px 10px;margin:0 0 8px;font:inherit}",
      ".dm-forward-list{overflow:auto;flex:1;min-height:80px;border:1px solid rgba(255,255,255,.14);border-radius:10px;padding:4px}",
      ".dm-forward-item{display:flex;gap:8px;align-items:center;width:100%!important;margin:0!important;padding:8px 10px!important;box-sizing:border-box;border:none;border-radius:8px;background:transparent;color:#eee;font-size:.94em;text-align:left;cursor:pointer}",
      ".dm-forward-item:hover{background:rgba(255,255,255,.12)}",
      ".dm-forward-item.selected{background:rgba(74,144,217,.35)}",
      ".dm-forward-item .dm-forward-check{flex:0 0 auto;width:20px;text-align:center}",
      ".dm-forward-item .dm-forward-name{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
      ".dm-forward-note{font-size:.84em;opacity:.75;margin:8px 2px 0}",
      ".dm-forward-actions{display:flex;gap:8px;justify-content:flex-end;align-items:center;margin-top:12px}",
      ".dm-forward-actions button{width:auto!important;min-width:0!important;margin:0!important;padding:7px 16px!important;border-radius:999px;border:1px solid rgba(255,255,255,.35);background:transparent;color:#eee;cursor:pointer;font:inherit}",
      ".dm-forward-actions button:hover:not(:disabled){background:rgba(255,255,255,.14)}",
      ".dm-forward-actions button.primary{background:rgba(74,144,217,.85);border-color:transparent;color:#fff;font-weight:700}",
      ".dm-forward-actions button:disabled{opacity:.45;cursor:default}",
      ".dm-message-highlight{outline:2px solid rgba(74,144,217,.8);outline-offset:2px}"
    ].join("\n");
    document.head.appendChild(style);
  }
  const messagesBox = document.getElementById("messages");
  if (messagesBox && !document.getElementById("pinBar")) {
    const pinBar = document.createElement("div");
    pinBar.id = "pinBar";
    pinBar.className = "dm-pin-bar";
    pinBar.hidden = true;
    messagesBox.parentNode.insertBefore(pinBar, messagesBox);
  }
  const input = document.getElementById("messageInput");
  if (input && !document.getElementById("replyPreview")) {
    const preview = document.createElement("div");
    preview.id = "replyPreview";
    preview.className = "dm-reply-preview";
    preview.hidden = true;
    const label = document.createElement("span");
    label.id = "replyPreviewText";
    label.className = "dm-reply-preview-text";
    const cancel = document.createElement("button");
    cancel.type = "button";
    cancel.className = "dm-action-btn";
    cancel.textContent = "×";
    cancel.title = "返信を取り消す";
    cancel.setAttribute("aria-label", "返信を取り消す");
    cancel.addEventListener("click", clearReplyTarget);
    preview.append(label, cancel);
    input.parentNode.insertBefore(preview, input);
  }
  if (input && !document.getElementById("commandSuggestions")) {
    const box = document.createElement("div");
    box.id = "commandSuggestions";
    box.className = "dm-command-suggestions";
    box.hidden = true;
    box.setAttribute("role", "listbox");
    box.setAttribute("aria-label", "Botコマンドの候補");
    input.parentNode.insertBefore(box, input);
  }
  if (input && !input.dataset.dmFeatures3Bound) {
    input.dataset.dmFeatures3Bound = "1";
    input.addEventListener("input", updateCommandSuggestions);
    input.addEventListener("keydown", onCommandSuggestionKeydown);
    input.addEventListener("blur", () => {
      // 候補クリックを先に処理できるよう少し遅らせて閉じる
      setTimeout(hideCommandSuggestions, 150);
    });
  }
}

// ---- 返信 ----
function setReplyTarget(messageId, m) {
  replyTarget = {
    messageId,
    senderUid: m.senderUid || "",
    senderName: String(m.senderName || "不明").slice(0, 40),
    excerpt: excerptOf(m.text)
  };
  ensureDmFeatureUI();
  const preview = document.getElementById("replyPreview");
  const label = document.getElementById("replyPreviewText");
  if (preview && label) {
    label.textContent = replyTarget.senderName + " に返信中: "
      + (replyTarget.excerpt || "（本文なし）");
    preview.hidden = false;
  }
  const input = document.getElementById("messageInput");
  if (input) input.focus();
}
function clearReplyTarget() {
  replyTarget = null;
  const preview = document.getElementById("replyPreview");
  if (preview) preview.hidden = true;
}

// ---- リアクション ----
async function toggleReaction(messageId, emoji) {
  if (!currentConversation || typeof emoji !== "string"
      || [...emoji].length < 1 || [...emoji].length > 16) return;
  const conversationId = currentConversation.id;
  try {
    const ref = doc(db, "conversations", conversationId, "messages", messageId);
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const reactions = { ...(snap.data().reactions || {}) };
      if (reactions[me.uid] === emoji) delete reactions[me.uid];
      else reactions[me.uid] = emoji;
      tx.update(ref, { reactions });
    });
  } catch (e) {
    msg.textContent = "リアクションを変更できませんでした。";
  }
}

// ---- Discord風ツールバー・絵文字ポップオーバー ----
function jumpToMessage(messageId) {
  const target = document.querySelector(
    '.dm-message[data-message-id="' + CSS.escape(messageId) + '"]');
  if (target) {
    target.scrollIntoView({ behavior: "smooth", block: "center" });
    target.classList.add("dm-message-highlight");
    setTimeout(() => target.classList.remove("dm-message-highlight"), 2000);
    return true;
  }
  msg.textContent = "元のメッセージは表示範囲の外にあります。";
  return false;
}
let emojiPopover = null;
function closeEmojiPopover() {
  if (emojiPopover) { emojiPopover.remove(); emojiPopover = null; }
  document.removeEventListener("pointerdown", onEmojiPopoverOutside, true);
  document.removeEventListener("keydown", onEmojiPopoverKeydown, true);
}
function onEmojiPopoverOutside(e) {
  if (emojiPopover && !emojiPopover.contains(e.target)) closeEmojiPopover();
}
function onEmojiPopoverKeydown(e) {
  if (e.key === "Escape") closeEmojiPopover();
}
function openEmojiPopover(messageId, anchor) {
  closeEmojiPopover();
  const pop = document.createElement("div");
  pop.className = "dm-emoji-pop";
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "リアクションする絵文字を選んでください");
  for (const emoji of QUICK_REACTION_EMOJIS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = emoji;
    btn.title = emoji + " でリアクションする";
    btn.setAttribute("aria-label", emoji + " でリアクションする");
    btn.addEventListener("click", () => {
      closeEmojiPopover();
      toggleReaction(messageId, emoji);
    });
    pop.appendChild(btn);
  }
  const more = document.createElement("button");
  more.type = "button";
  more.className = "dm-emoji-more";
  more.textContent = "+";
  more.title = "すべての絵文字から選ぶ";
  more.setAttribute("aria-label", "すべての絵文字から選ぶ");
  more.addEventListener("click", () => openFullEmojiPicker(messageId, pop, more));
  pop.appendChild(more);
  document.body.appendChild(pop);
  emojiPopover = pop;
  // アンカーの近くに置き、画面端ではみ出さないよう寄せる
  const rect = anchor.getBoundingClientRect();
  const width = pop.offsetWidth;
  const height = pop.offsetHeight;
  let left = Math.min(rect.left, window.innerWidth - width - 8);
  left = Math.max(8, left);
  let top = rect.bottom + 6;
  if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6);
  pop.style.left = left + "px";
  pop.style.top = top + "px";
  document.addEventListener("pointerdown", onEmojiPopoverOutside, true);
  document.addEventListener("keydown", onEmojiPopoverKeydown, true);
}
async function openFullEmojiPicker(messageId, pop, moreBtn) {
  if (pop.querySelector(".dm-emoji-full")) return;
  moreBtn.disabled = true;
  const wrap = document.createElement("div");
  wrap.className = "dm-emoji-full";
  const note = document.createElement("div");
  note.className = "dm-emoji-note";
  note.textContent = "絵文字を読み込んでいます…";
  wrap.appendChild(note);
  pop.appendChild(wrap);
  try {
    await import("https://cdn.jsdelivr.net/npm/emoji-picker-element@1/index.js");
    const picker = document.createElement("emoji-picker");
    picker.setAttribute("locale", "ja");
    picker.addEventListener("emoji-click", (e) => {
      const unicode = e.detail && e.detail.unicode;
      closeEmojiPopover();
      if (unicode) toggleReaction(messageId, unicode);
    });
    note.remove();
    wrap.appendChild(picker);
  } catch (e) {
    note.textContent = "すべての絵文字を読み込めませんでした。"
      + "上の絵文字から選んでください。";
    moreBtn.disabled = false;
  }
}

// ---- コピー・編集・送信取り消し ----
let dmToastTimer = null;
function showDmToast(text) {
  let toast = document.getElementById("dmToast");
  if (!toast) {
    toast = document.createElement("div");
    toast.id = "dmToast";
    toast.className = "dm-toast";
    toast.setAttribute("role", "status");
    document.body.appendChild(toast);
  }
  toast.textContent = text;
  toast.hidden = false;
  clearTimeout(dmToastTimer);
  dmToastTimer = setTimeout(() => { toast.hidden = true; }, 2200);
}
async function copyMessageText(m) {
  const text = String((m && m.text) || "");
  if (!text) return;
  try {
    await navigator.clipboard.writeText(text);
    showDmToast("コピーしました。");
    return;
  } catch (e) { /* フォールバックへ */ }
  const input = document.createElement("textarea");
  input.value = text;
  input.readOnly = true;
  input.style.position = "fixed";
  input.style.opacity = "0";
  document.body.appendChild(input);
  input.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch (e) { /* 手動コピー案内へ */ }
  input.remove();
  showDmToast(ok ? "コピーしました。"
    : "コピーできませんでした。テキストを選択してコピーしてください。");
}
function messageRef(messageId) {
  return doc(db, "conversations", currentConversation.id, "messages", messageId);
}
// 会話一覧の最終メッセージプレビュー（conversations.lastMessageText）は
// 送信時のコピーなので、最終メッセージを編集・取り消ししても古い本文が残る。
// 編集・取り消ししたのが本当に最終メッセージで、プレビューが編集前の文と
// 一致するときだけ追随させる。lastMessageAtは動かさないので、会話の並び順や
// 未読判定は変わらない。失敗しても編集・取り消し自体は成功扱いのまま。
async function syncLastMessagePreview(messageId, oldText, newPreview) {
  if (!currentConversation || !me) return;
  const conversationId = currentConversation.id;
  try {
    const latestSnap = await getDocs(query(
      collection(db, "conversations", conversationId, "messages"),
      orderBy("createdAt", "desc"), limit(1)));
    if (latestSnap.empty || latestSnap.docs[0].id !== messageId) return;
    const convSnap = await getDoc(doc(db, "conversations", conversationId));
    if (!convSnap.exists()) return;
    const conv = convSnap.data();
    // ルール上、最終メッセージ情報は lastSenderUid が自分でないと更新できない。
    // プレビューが編集前の文と違う場合は、間に新しいメッセージが来ている
    // 可能性があるので触らない。
    if (conv.lastSenderUid !== me.uid) return;
    if (String(conv.lastMessageText || "")
        !== String(oldText || "").slice(0, 100)) return;
    await updateDoc(doc(db, "conversations", conversationId), {
      lastMessageText: String(newPreview || "").slice(0, 100)
    });
  } catch (e) { /* プレビュー追随の失敗は無視 */ }
}
function startEditMessage(messageId, m) {
  editingMessageId = messageId;
  editingDraft = String(m.text || "");
  const div = document.querySelector(
    '.dm-message[data-message-id="' + CSS.escape(messageId) + '"]');
  const textEl = div && div.querySelector(".dm-text");
  if (textEl) renderEditBox(textEl, messageId, m);
}
function cancelEditMessage(messageId, m) {
  editingMessageId = null;
  editingDraft = "";
  const div = document.querySelector(
    '.dm-message[data-message-id="' + CSS.escape(messageId) + '"]');
  const textEl = div && div.querySelector(".dm-text");
  if (textEl) {
    textEl.textContent = "";
    appendMessageText(textEl, m.text || "");
    if (m.edited) appendEditedMark(textEl);
  }
}
function appendEditedMark(textEl) {
  const mark = document.createElement("span");
  mark.className = "dm-edited";
  mark.textContent = "（編集済み）";
  textEl.appendChild(mark);
}
function renderEditBox(textEl, messageId, m) {
  textEl.textContent = "";
  const box = document.createElement("div");
  box.className = "dm-edit-box";
  const input = document.createElement("textarea");
  input.className = "dm-edit-input";
  input.value = editingDraft;
  input.maxLength = 2000;
  input.setAttribute("aria-label", "メッセージを編集する");
  input.addEventListener("input", () => { editingDraft = input.value; });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter" && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      saveEditMessage(messageId, m, input);
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelEditMessage(messageId, m);
    }
  });
  const actions = document.createElement("div");
  actions.className = "dm-edit-actions";
  const saveBtn = document.createElement("button");
  saveBtn.type = "button";
  saveBtn.textContent = "保存する";
  saveBtn.addEventListener("click", () => saveEditMessage(messageId, m, input));
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.textContent = "取り消す";
  cancelBtn.addEventListener("click", () => cancelEditMessage(messageId, m));
  const hint = document.createElement("span");
  hint.className = "dm-edit-hint";
  hint.textContent = "Enterで保存・Escで取り消し";
  actions.append(saveBtn, cancelBtn, hint);
  box.append(input, actions);
  textEl.appendChild(box);
  input.focus();
  input.setSelectionRange(input.value.length, input.value.length);
}
async function saveEditMessage(messageId, m, input) {
  if (!currentConversation) return;
  const text = input.value.trim().slice(0, 2000);
  if (!text) {
    showDmToast("空にはできません。消したい場合は「送信を取り消す」を使ってください。");
    input.focus();
    return;
  }
  if (text === String(m.text || "")) { cancelEditMessage(messageId, m); return; }
  input.disabled = true;
  try {
    // 編集でメンションが増えても再通知はしない（仕様）
    await updateDoc(messageRef(messageId), {
      text, edited: true, editedAt: serverTimestamp()
    });
    await syncLastMessagePreview(messageId, m.text, text);
    editingMessageId = null;
    editingDraft = "";
    showDmToast("編集しました。");
  } catch (e) {
    input.disabled = false;
    showDmToast("編集できませんでした。もう一度お試しください。");
  }
}
async function deleteOwnMessage(messageId, m) {
  if (!currentConversation) return;
  if (!window.confirm("このメッセージの送信を取り消しますか？\n取り消すと元に戻せません。")) return;
  try {
    // ソフト削除（ハード削除はadminのみ）。本文を空にして取り消し表示にする
    await updateDoc(messageRef(messageId), {
      deleted: true, text: "", deletedAt: serverTimestamp()
    });
    await syncLastMessagePreview(messageId, m && m.text,
      "このメッセージは取り消されました。");
    if (replyTarget && replyTarget.messageId === messageId) clearReplyTarget();
    if (editingMessageId === messageId) {
      editingMessageId = null;
      editingDraft = "";
    }
    showDmToast("送信を取り消しました。");
  } catch (e) {
    showDmToast("送信を取り消せませんでした。もう一度お試しください。");
  }
}
// ---- 転送 ----
const MAX_FORWARD_DESTINATIONS = 10;
let forwardOverlay = null;
function closeForwardPicker() {
  if (forwardOverlay) { forwardOverlay.remove(); forwardOverlay = null; }
  document.removeEventListener("keydown", onForwardPickerKeydown, true);
}
function onForwardPickerKeydown(e) {
  if (e.key === "Escape") closeForwardPicker();
}
// 転送元の表示用情報。転送メッセージをさらに転送した場合は
// 最初の送信者を引き継ぐ。元会話ID・元メッセージIDは保存しない
// （転送先に元の会話の場所を知らせないため）。
function forwardedFromOf(m) {
  const f = (m && m.forwardedFrom && typeof m.forwardedFrom === "object")
    ? m.forwardedFrom : null;
  const senderUid = String((f && f.senderUid) || (m && m.senderUid) || "unknown")
    .slice(0, 128);
  const senderName = String((f && f.senderName) || (m && m.senderName) || "不明")
    .slice(0, 40) || "不明";
  return { senderUid, senderName };
}
async function openForwardPicker(m) {
  const text = String((m && m.text) || "").slice(0, 2000);
  if (!text.trim() || (m && m.deleted)) {
    showDmToast("このメッセージは転送できません。");
    return;
  }
  closeForwardPicker();
  closeMessageMenu();
  closeEmojiPopover();
  const overlay = document.createElement("div");
  overlay.className = "dm-forward-overlay";
  const box = document.createElement("div");
  box.className = "dm-forward-box";
  box.setAttribute("role", "dialog");
  box.setAttribute("aria-modal", "true");
  box.setAttribute("aria-label", "メッセージを転送する");
  const title = document.createElement("h3");
  title.textContent = "メッセージを転送する";
  const preview = document.createElement("p");
  preview.className = "dm-forward-preview";
  preview.textContent = text.slice(0, 300) + (text.length > 300 ? "…" : "");
  const search = document.createElement("input");
  search.type = "search";
  search.className = "dm-forward-search";
  search.placeholder = "転送先を検索する";
  search.setAttribute("aria-label", "転送先を検索する");
  const list = document.createElement("div");
  list.className = "dm-forward-list";
  list.textContent = "会話を読み込んでいます…";
  const note = document.createElement("p");
  note.className = "dm-forward-note";
  note.textContent = "転送先は最大" + MAX_FORWARD_DESTINATIONS
    + "件まで選べます。本文中のメンションでは通知しません。";
  const actions = document.createElement("div");
  actions.className = "dm-forward-actions";
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button";
  cancelBtn.textContent = "キャンセル";
  cancelBtn.addEventListener("click", closeForwardPicker);
  const sendBtn = document.createElement("button");
  sendBtn.type = "button";
  sendBtn.className = "primary";
  sendBtn.textContent = "転送する";
  sendBtn.disabled = true;
  actions.append(cancelBtn, sendBtn);
  box.append(title, preview, search, list, note, actions);
  overlay.appendChild(box);
  overlay.addEventListener("pointerdown", (e) => {
    if (e.target === overlay) closeForwardPicker();
  });
  document.body.appendChild(overlay);
  forwardOverlay = overlay;
  document.addEventListener("keydown", onForwardPickerKeydown, true);
  search.focus();

  const selected = new Set();
  const convById = new Map();
  let entries = []; // [{conv, title}]
  const updateSendBtn = () => {
    sendBtn.disabled = !selected.size;
    sendBtn.textContent = selected.size
      ? "転送する（" + selected.size + "件）" : "転送する";
  };
  const renderList = () => {
    const q = search.value.trim().toLowerCase();
    list.textContent = "";
    const shown = entries.filter((en) =>
      !q || en.title.toLowerCase().includes(q));
    if (!shown.length) {
      list.textContent = entries.length
        ? "該当する会話がありません。" : "転送できる会話がありません。";
      return;
    }
    for (const en of shown) {
      const item = document.createElement("button");
      item.type = "button";
      const isSelected = selected.has(en.conv.id);
      item.className = "dm-forward-item" + (isSelected ? " selected" : "");
      item.setAttribute("aria-pressed", isSelected ? "true" : "false");
      const check = document.createElement("span");
      check.className = "dm-forward-check";
      check.textContent = isSelected ? "☑" : "☐";
      const name = document.createElement("span");
      name.className = "dm-forward-name";
      name.textContent = en.title
        + (currentConversation && en.conv.id === currentConversation.id
          ? "（現在の会話）" : "");
      item.append(check, name);
      item.addEventListener("click", () => {
        if (selected.has(en.conv.id)) selected.delete(en.conv.id);
        else if (selected.size >= MAX_FORWARD_DESTINATIONS) {
          showDmToast("転送先は最大" + MAX_FORWARD_DESTINATIONS + "件までです。");
          return;
        } else selected.add(en.conv.id);
        updateSendBtn();
        renderList();
      });
      list.appendChild(item);
    }
  };
  search.addEventListener("input", renderList);
  try {
    const convs = await fetchMyConversations();
    if (forwardOverlay !== overlay) return; // 閉じられた後は何もしない
    for (const conv of convs) convById.set(conv.id, conv);
    entries = await Promise.all(convs.map(async (conv) => ({
      conv, title: await conversationTitle(conv)
    })));
    if (forwardOverlay !== overlay) return;
    renderList();
  } catch (e) {
    if (forwardOverlay === overlay) {
      list.textContent = "会話一覧を読み込めませんでした。";
    }
    return;
  }
  sendBtn.addEventListener("click", async () => {
    if (!selected.size || sendBtn.disabled) return;
    sendBtn.disabled = true;
    cancelBtn.disabled = true;
    sendBtn.textContent = "転送しています…";
    const forwardedFrom = forwardedFromOf(m);
    const myName = (myProfile && (myProfile.displayName || myProfile.username))
      || "誰か";
    let okCount = 0;
    let failCount = 0;
    for (const conversationId of selected) {
      const conv = convById.get(conversationId);
      if (!conv) { failCount++; continue; }
      try {
        // 通常送信と同じ後処理（最終メッセージ更新・DM通知）。
        // Botコマンド扱いにはせず、メンション通知もしない（仕様）。
        await addDoc(collection(db, "conversations", conversationId, "messages"), {
          senderUid: me.uid,
          senderName: ((myProfile && myProfile.displayName)
            || me.displayName || "名無し").slice(0, 40),
          senderUsername: ((myProfile && myProfile.username) || "").slice(0, 20),
          text, createdAt: serverTimestamp(), forwardedFrom
        });
        await updateDoc(doc(db, "conversations", conversationId), {
          lastMessageAt: serverTimestamp(),
          lastMessageText: text.slice(0, 100),
          lastSenderUid: me.uid
        }).catch(() => {});
        for (const uid of (conv.members || [])) {
          if (uid === me.uid) continue;
          notify(uid, "dm",
            conv.type === "group"
              ? myName + " さんがグループ「" + (conv.title || "")
                + "」にメッセージを送りました。"
              : myName + " さんからDMが届きました。",
            "/dm/?c=" + encodeURIComponent(conversationId));
        }
        okCount++;
      } catch (e) {
        failCount++;
      }
    }
    if (okCount && !failCount) {
      closeForwardPicker();
      showDmToast(okCount > 1
        ? okCount + "件の会話に転送しました。" : "転送しました。");
    } else if (okCount) {
      closeForwardPicker();
      showDmToast(okCount + "件に転送しましたが、" + failCount
        + "件は転送できませんでした。");
    } else {
      cancelBtn.disabled = false;
      updateSendBtn();
      showDmToast("転送できませんでした。ブロックされているか、制限中の可能性があります。");
    }
  });
}
let messageMenu = null;
function closeMessageMenu() {
  if (messageMenu) { messageMenu.remove(); messageMenu = null; }
  document.removeEventListener("pointerdown", onMessageMenuOutside, true);
  document.removeEventListener("keydown", onMessageMenuKeydown, true);
}
function onMessageMenuOutside(e) {
  if (messageMenu && !messageMenu.contains(e.target)) closeMessageMenu();
}
function onMessageMenuKeydown(e) {
  if (e.key === "Escape") closeMessageMenu();
}
function openMessageMenu(messageId, m, anchor) {
  closeMessageMenu();
  closeEmojiPopover();
  const menu = document.createElement("div");
  menu.className = "dm-menu-pop";
  menu.setAttribute("role", "menu");
  menu.setAttribute("aria-label", "メッセージの操作");
  const addItem = (label, danger, handler) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "dm-menu-item" + (danger ? " danger" : "");
    item.setAttribute("role", "menuitem");
    item.textContent = label;
    item.addEventListener("click", () => { closeMessageMenu(); handler(); });
    menu.appendChild(item);
  };
  addItem("テキストをコピーする", false, () => copyMessageText(m));
  addItem("転送する", false, () => openForwardPicker(m));
  if (m.senderUid === me.uid) {
    addItem("編集する", false, () => startEditMessage(messageId, m));
    addItem("送信を取り消す", true, () => deleteOwnMessage(messageId, m));
  }
  document.body.appendChild(menu);
  messageMenu = menu;
  const rect = anchor.getBoundingClientRect();
  let left = Math.min(rect.left, window.innerWidth - menu.offsetWidth - 8);
  left = Math.max(8, left);
  let top = rect.bottom + 6;
  if (top + menu.offsetHeight > window.innerHeight - 8) {
    top = Math.max(8, rect.top - menu.offsetHeight - 6);
  }
  menu.style.left = left + "px";
  menu.style.top = top + "px";
  document.addEventListener("pointerdown", onMessageMenuOutside, true);
  document.addEventListener("keydown", onMessageMenuKeydown, true);
}
function buildMessageToolbar(messageId, m) {
  const bar = document.createElement("div");
  bar.className = "dm-toolbar";
  const reactBtn = document.createElement("button");
  reactBtn.type = "button";
  reactBtn.className = "dm-tool-btn";
  reactBtn.textContent = "😊";
  reactBtn.title = "リアクションを追加する";
  reactBtn.setAttribute("aria-label", "リアクションを追加する");
  reactBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openEmojiPopover(messageId, reactBtn);
  });
  const replyBtn = document.createElement("button");
  replyBtn.type = "button";
  replyBtn.className = "dm-tool-btn";
  replyBtn.textContent = "↩";
  replyBtn.title = "返信する";
  replyBtn.setAttribute("aria-label", "返信する");
  replyBtn.addEventListener("click", () => setReplyTarget(messageId, m));
  const pinBtn = document.createElement("button");
  pinBtn.type = "button";
  pinBtn.className = "dm-tool-btn dm-pin-btn" + (isPinned(messageId) ? " active" : "");
  pinBtn.dataset.messageId = messageId;
  pinBtn.textContent = "📌";
  pinBtn.title = isPinned(messageId) ? "ピンを解除する" : "ピン留めする";
  pinBtn.setAttribute("aria-label", pinBtn.title);
  pinBtn.addEventListener("click", () => togglePin(messageId, m));
  const menuBtn = document.createElement("button");
  menuBtn.type = "button";
  menuBtn.className = "dm-tool-btn";
  menuBtn.textContent = "…";
  menuBtn.title = "その他の操作（コピー・転送・編集・送信取り消し）";
  menuBtn.setAttribute("aria-label", "その他の操作");
  menuBtn.setAttribute("aria-haspopup", "menu");
  menuBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    openMessageMenu(messageId, m, menuBtn);
  });
  bar.append(reactBtn, replyBtn, pinBtn, menuBtn);
  return bar;
}

function buildReactionsRow(messageId, m) {
  const reactions = (m.reactions && typeof m.reactions === "object")
    ? m.reactions : {};
  const counts = new Map();
  for (const uid of Object.keys(reactions)) {
    const emoji = reactions[uid];
    if (typeof emoji !== "string" || !emoji) continue;
    counts.set(emoji, (counts.get(emoji) || 0) + 1);
  }
  if (!counts.size) return null;
  const row = document.createElement("div");
  row.className = "dm-reactions";
  const ordered = REACTION_EMOJIS.filter((e) => counts.has(e))
    .concat([...counts.keys()].filter((e) => !REACTION_EMOJIS.includes(e)));
  for (const emoji of ordered) {
    const btn = document.createElement("button");
    btn.type = "button";
    const mine = reactions[me.uid] === emoji;
    btn.className = "dm-reaction-btn" + (mine ? " mine" : "");
    btn.textContent = emoji + " " + counts.get(emoji);
    btn.title = mine ? "自分のリアクションを取り消す" : "この絵文字でリアクションする";
    btn.setAttribute("aria-pressed", mine ? "true" : "false");
    btn.addEventListener("click", () => toggleReaction(messageId, emoji));
    row.appendChild(btn);
  }
  return row;
}

// ---- ピン留め ----
function pinnedList() {
  return (currentConversation && Array.isArray(currentConversation.pinnedMessages))
    ? currentConversation.pinnedMessages : [];
}
function isPinned(messageId) {
  return pinnedList().some((pin) => pin && pin.messageId === messageId);
}
async function togglePin(messageId, m) {
  if (!currentConversation) return;
  const conversationId = currentConversation.id;
  try {
    const ref = doc(db, "conversations", conversationId);
    let limitReached = false;
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists()) return;
      const pins = Array.isArray(snap.data().pinnedMessages)
        ? snap.data().pinnedMessages.slice() : [];
      const idx = pins.findIndex((pin) => pin && pin.messageId === messageId);
      if (idx >= 0) {
        pins.splice(idx, 1);
      } else {
        if (pins.length >= MAX_PINNED_MESSAGES) { limitReached = true; return; }
        pins.push({
          messageId,
          senderUid: (m && m.senderUid) || "",
          senderName: String((m && m.senderName) || "不明").slice(0, 40),
          excerpt: excerptOf(m && m.text),
          pinnedByUid: me.uid
        });
      }
      tx.update(ref, { pinnedMessages: pins });
    });
    if (limitReached) {
      msg.textContent = "ピン留めは最大" + MAX_PINNED_MESSAGES
        + "件までです。不要なピンを解除してからお試しください。";
    }
  } catch (e) {
    msg.textContent = "ピン留めを変更できませんでした。";
  }
}
function renderPins() {
  ensureDmFeatureUI();
  const bar = document.getElementById("pinBar");
  if (!bar) return;
  const pins = pinnedList();
  bar.textContent = "";
  bar.hidden = !pins.length;
  // メッセージ側のボタン表示も合わせる
  document.querySelectorAll(".dm-pin-btn").forEach((btn) => {
    const pinned = isPinned(btn.dataset.messageId);
    btn.classList.toggle("active", pinned);
    btn.title = pinned ? "ピンを解除する" : "ピン留めする";
    btn.setAttribute("aria-label", btn.title);
  });
  document.querySelectorAll(".dm-message").forEach((el) => {
    const head = el.querySelector(".dm-head");
    if (!head) return;
    const mark = head.querySelector(".dm-pin-mark");
    if (isPinned(el.dataset.messageId) && !mark) {
      const span = document.createElement("span");
      span.className = "dm-pin-mark";
      span.textContent = "📌";
      span.title = "ピン留めされています";
      head.appendChild(span);
    } else if (!isPinned(el.dataset.messageId) && mark) {
      mark.remove();
    }
  });
  if (!pins.length) return;
  const header = document.createElement("button");
  header.type = "button";
  header.className = "dm-pin-header";
  header.textContent = (pinsCollapsed ? "▶ " : "▼ ")
    + "📌 ピン留めされたメッセージ（" + pins.length + "件）";
  header.setAttribute("aria-expanded", pinsCollapsed ? "false" : "true");
  header.addEventListener("click", () => {
    pinsCollapsed = !pinsCollapsed;
    renderPins();
  });
  bar.appendChild(header);
  if (pinsCollapsed) return;
  for (const pin of pins) {
    if (!pin || !pin.messageId) continue;
    const item = document.createElement("div");
    item.className = "dm-pin-item";
    const textBtn = document.createElement("button");
    textBtn.type = "button";
    textBtn.className = "dm-pin-text";
    textBtn.textContent = (pin.senderName || "不明") + ": "
      + liveExcerpt(pin.messageId, pin.excerpt);
    textBtn.title = "元のメッセージへ移動する";
    textBtn.addEventListener("click", () => jumpToMessage(pin.messageId));
    const unpinBtn = document.createElement("button");
    unpinBtn.type = "button";
    unpinBtn.className = "dm-action-btn";
    unpinBtn.textContent = "解除";
    unpinBtn.addEventListener("click", () => togglePin(pin.messageId, null));
    item.append(textBtn, unpinBtn);
    bar.appendChild(item);
  }
}

// ---- スラッシュコマンド候補 ----
async function loadBotCommands(conv) {
  botCommandsList = [];
  const others = (conv.members || []).filter((uid) => uid !== me.uid);
  const found = [];
  for (const uid of others) {
    try {
      // 登録直後の変更を拾えるよう、キャッシュではなく最新を読む
      const snap = await getDoc(doc(db, "profiles", uid));
      if (!snap.exists()) continue;
      const prof = snap.data();
      if (!Array.isArray(prof.botCommands)) continue;
      const botName = prof.displayName || prof.username || "Bot";
      for (const cmd of prof.botCommands.slice(0, 20)) {
        if (!cmd || typeof cmd.name !== "string") continue;
        if (!/^[a-z0-9_-]{1,32}$/.test(cmd.name)) continue;
        found.push({
          name: cmd.name,
          description: String(cmd.description || "").slice(0, 100),
          botUid: uid,
          botName
        });
      }
    } catch (e) { /* 読めないプロフィールは候補に出さない */ }
  }
  // 会話を切り替えた後に古い結果で上書きしない
  if (currentConversation && currentConversation.id === conv.id) {
    botCommandsList = found;
  }
}
function hideCommandSuggestions() {
  commandSuggestions = [];
  commandSuggestionIndex = 0;
  const box = document.getElementById("commandSuggestions");
  if (box) { box.hidden = true; box.textContent = ""; }
}
function updateCommandSuggestions() {
  ensureDmFeatureUI();
  const input = document.getElementById("messageInput");
  const box = document.getElementById("commandSuggestions");
  if (!input || !box || !currentConversation) return;
  // 「/」から始まり、まだ空白（引数）に入っていない間だけ候補を出す
  const match = input.value.match(/^\/([a-z0-9_-]*)$/i);
  if (!match || !botCommandsList.length) { hideCommandSuggestions(); return; }
  const query = match[1].toLowerCase();
  commandSuggestions = botCommandsList
    .filter((cmd) => cmd.name.startsWith(query));
  if (!commandSuggestions.length) { hideCommandSuggestions(); return; }
  if (commandSuggestionIndex >= commandSuggestions.length) {
    commandSuggestionIndex = 0;
  }
  box.textContent = "";
  commandSuggestions.forEach((cmd, i) => {
    const item = document.createElement("button");
    item.type = "button";
    item.className = "dm-command-item"
      + (i === commandSuggestionIndex ? " selected" : "");
    item.setAttribute("role", "option");
    const nameEl = document.createElement("span");
    nameEl.className = "dm-command-name";
    nameEl.textContent = "/" + cmd.name;
    item.appendChild(nameEl);
    if (cmd.description) {
      const descEl = document.createElement("span");
      descEl.textContent = cmd.description;
      item.appendChild(descEl);
    }
    const botEl = document.createElement("span");
    botEl.className = "dm-command-bot";
    botEl.textContent = cmd.botName;
    item.appendChild(botEl);
    item.addEventListener("mousedown", (e) => {
      e.preventDefault();
      selectCommandSuggestion(cmd);
    });
    box.appendChild(item);
  });
  box.hidden = false;
}
function selectCommandSuggestion(cmd) {
  const input = document.getElementById("messageInput");
  if (!input) return;
  input.value = "/" + cmd.name + " ";
  hideCommandSuggestions();
  input.focus();
}
function onCommandSuggestionKeydown(e) {
  if (!commandSuggestions.length) return;
  if (e.key === "ArrowDown" || e.key === "ArrowUp") {
    e.preventDefault();
    const delta = e.key === "ArrowDown" ? 1 : -1;
    commandSuggestionIndex = (commandSuggestionIndex + delta
      + commandSuggestions.length) % commandSuggestions.length;
    updateCommandSuggestions();
  } else if ((e.key === "Enter" && !e.ctrlKey && !e.metaKey) || e.key === "Tab") {
    e.preventDefault();
    selectCommandSuggestion(commandSuggestions[commandSuggestionIndex]);
  } else if (e.key === "Escape") {
    hideCommandSuggestions();
  }
}
// 送信本文が登録コマンドに一致すればメタデータを返す（本文自体は変えないので
// 既存の /ping のようなテキスト判定はそのまま動く）
function matchBotCommand(text) {
  const match = text.match(/^\/([a-z0-9_-]{1,32})(?:\s|$)/);
  if (!match) return null;
  return botCommandsList.find((cmd) => cmd.name === match[1]) || null;
}

// ---- 会話一覧 ----
// 自分が参加している会話を最終メッセージの新しい順に返す
// （会話一覧と転送先選択で共用）
async function fetchMyConversations() {
  const snap = await getDocs(query(collection(db, "conversations"),
    where("members", "array-contains", me.uid), limit(100)));
  const convs = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  convs.sort((a, b) => {
    const ta = a.lastMessageAt && a.lastMessageAt.toMillis ? a.lastMessageAt.toMillis() : 0;
    const tb = b.lastMessageAt && b.lastMessageAt.toMillis ? b.lastMessageAt.toMillis() : 0;
    return tb - ta;
  });
  return convs;
}
async function conversationTitle(conv) {
  if (conv.type === "dm") {
    const otherUid = (conv.members || []).find((u) => u !== me.uid);
    return displayOf(await loadProfile(otherUid), otherUid);
  }
  return "👥 " + (conv.title || "") + "（" + (conv.members || []).length + "人）";
}
async function loadConversations() {
  const list = document.getElementById("conversationList");
  const empty = document.getElementById("conversationEmpty");
  list.textContent = "";
  try {
    const convs = await fetchMyConversations();
    empty.hidden = convs.length > 0;
    for (const conv of convs) {
      const li = document.createElement("li");
      li.className = "conversation-item";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "conversation-btn";
      const title = await conversationTitle(conv);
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
    currentMessagesById = new Map(); // 前の会話の最新状態を持ち越さない
    ensureDmFeatureUI();
    clearReplyTarget();
    hideCommandSuggestions();
    renderPins();
    loadBotCommands(conv);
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
    if (unsubscribeConversation) unsubscribeConversation();
    unsubscribeConversation = onSnapshot(
      doc(db, "conversations", conversationId),
      (convSnap) => {
        if (!convSnap.exists() || !currentConversation
            || currentConversation.id !== conversationId) return;
        currentConversation.pinnedMessages =
          convSnap.data().pinnedMessages || [];
        renderPins();
      },
      () => { /* ピン留めの購読失敗は無視 */ });
    if (unsubscribeMessages) unsubscribeMessages();
    const box = document.getElementById("messages");
    unsubscribeMessages = onSnapshot(
      query(collection(db, "conversations", conversationId, "messages"),
        orderBy("createdAt", "asc"), limit(200)),
      (snap2) => {
        const wasNearBottom = box.scrollHeight - box.scrollTop
          - box.clientHeight < 160;
        currentMessagesById = new Map();
        snap2.forEach((d) => currentMessagesById.set(d.id, d.data()));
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
          div.dataset.messageId = d.id;
          if (isPinned(d.id)) {
            const pinMark = document.createElement("span");
            pinMark.className = "dm-pin-mark";
            pinMark.textContent = "📌";
            pinMark.title = "ピン留めされています";
            head.appendChild(pinMark);
          }
          div.appendChild(head);
          if (m.replyTo && typeof m.replyTo === "object") {
            const quote = document.createElement("div");
            quote.className = "dm-quote";
            const quoteName = document.createElement("span");
            quoteName.className = "dm-quote-name";
            quoteName.textContent = String(m.replyTo.senderName || "不明")
              .slice(0, 40);
            quote.appendChild(quoteName);
            quote.appendChild(document.createTextNode(
              liveExcerpt(m.replyTo.messageId, m.replyTo.excerpt)));
            if (m.replyTo.messageId) {
              quote.title = "元のメッセージへ移動する";
              quote.addEventListener("click",
                () => jumpToMessage(m.replyTo.messageId));
            }
            div.appendChild(quote);
          }
          if (!m.deleted && m.forwardedFrom
              && typeof m.forwardedFrom === "object") {
            const fwdLabel = document.createElement("div");
            fwdLabel.className = "dm-forwarded-label";
            fwdLabel.textContent = "↪ 転送されたメッセージ（元の送信者: "
              + String(m.forwardedFrom.senderName || "不明").slice(0, 40) + "）";
            div.appendChild(fwdLabel);
          }
          const textEl = document.createElement("div");
          textEl.className = "dm-text";
          if (m.deleted) {
            // 送信取り消し済み: グレー表示のみ。リアクション/返信/ピンの対象外
            textEl.classList.add("dm-deleted");
            textEl.textContent = "このメッセージは取り消されました。";
            div.appendChild(textEl);
          } else if (editingMessageId === d.id && m.senderUid === me.uid) {
            div.appendChild(textEl);
            renderEditBox(textEl, d.id, m);
          } else {
            appendMessageText(textEl, m.text || "");
            if (m.edited) appendEditedMark(textEl);
            div.appendChild(textEl);
            const reactionsRow = buildReactionsRow(d.id, m);
            if (reactionsRow) div.appendChild(reactionsRow);
            div.appendChild(buildMessageToolbar(d.id, m));
          }
          box.appendChild(div);
        });
        if (wasNearBottom) box.scrollTop = box.scrollHeight;
        renderPins(); // ピン抜粋も最新状態（編集・取り消し）に合わせる
        markRead(conversationId);
      },
      () => { msg.textContent = "メッセージを読み込めませんでした。"; });
  } catch (e) {
    msg.textContent = "会話を開けませんでした。";
  }
}
document.getElementById("backBtn").onclick = () => {
  if (unsubscribeMessages) unsubscribeMessages();
  if (unsubscribeConversation) unsubscribeConversation();
  currentConversation = null;
  currentMessagesById = new Map();
  botCommandsList = [];
  clearReplyTarget();
  hideCommandSuggestions();
  closeEmojiPopover();
  closeMessageMenu();
  closeForwardPicker();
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
    const payload = {
      senderUid: me.uid,
      senderName: (myProfile && myProfile.displayName) || me.displayName || "名無し",
      senderUsername: (myProfile && myProfile.username) || "",
      text, createdAt: serverTimestamp()
    };
    if (replyTarget) payload.replyTo = { ...replyTarget };
    const matchedCommand = matchBotCommand(text);
    if (matchedCommand) {
      payload.commandName = matchedCommand.name;
      payload.commandBotUid = matchedCommand.botUid;
    }
    await addDoc(collection(db, "conversations", currentConversation.id, "messages"),
      payload);
    await updateDoc(doc(db, "conversations", currentConversation.id), {
      lastMessageAt: serverTimestamp(),
      lastMessageText: text.slice(0, 100),
      lastSenderUid: me.uid
    }).catch(() => {});
    input.value = "";
    clearReplyTarget();
    hideCommandSuggestions();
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
