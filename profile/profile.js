import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getFirestore, doc, getDoc, collection, getDocs, query, where, limit, getCountFromServer, setDoc, deleteDoc, serverTimestamp, addDoc, updateDoc } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app-check.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";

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
const db = getFirestore(app);
const auth = getAuth(app);
let currentUser = null;
let authReady = new Promise((resolve) => {
  onAuthStateChanged(auth, (user) => { currentUser = user; resolve(user); });
});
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
  // Botアカウントは isBot で「Bot」ラベルを出す（badges配列とは別）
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



// ---- プロフィールQRコード ----
// 外部APIにURLを送らず、CDNライブラリでブラウザ内生成する。
// ライブラリの読み込みに失敗した場合はURLテキストとコピーボタンのみ表示する。
const QRCODE_LIB_URL = "https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js";
let qrLibPromise = null;
function loadQrLib() {
  if (window.QRCode) return Promise.resolve(true);
  if (qrLibPromise) return qrLibPromise;
  qrLibPromise = new Promise((resolve) => {
    const script = document.createElement("script");
    let done = false;
    const finish = (ok) => { if (!done) { done = true; resolve(ok); } };
    script.src = QRCODE_LIB_URL;
    script.async = true;
    script.onload = () => finish(!!window.QRCode);
    script.onerror = () => finish(false);
    setTimeout(() => finish(!!window.QRCode), 8000);
    document.head.appendChild(script);
  });
  return qrLibPromise;
}
function profileUrlFor(username) {
  return "https://yukimaldayo.github.io/profile/?u=" + encodeURIComponent(username);
}
async function renderProfileQr(container, username) {
  if (!container || !username) return;
  const url = profileUrlFor(username);
  if (container.dataset.qrUrl === url) return;
  container.dataset.qrUrl = url;
  container.textContent = "";
  container.style.textAlign = "center";
  const title = document.createElement("h3");
  title.textContent = "プロフィールQRコード";
  const qrBox = document.createElement("div");
  qrBox.style.cssText = "display:block;width:fit-content;margin:0 auto;background:#fff;padding:8px;line-height:0;";
  qrBox.setAttribute("aria-label", "プロフィールURLのQRコード");
  const urlText = document.createElement("p");
  urlText.style.cssText = "text-align:center;word-break:break-all;";
  const a = document.createElement("a");
  a.href = url;
  a.textContent = url;
  urlText.appendChild(a);
  const copyBtn = document.createElement("button");
  copyBtn.type = "button";
  copyBtn.textContent = "URLをコピーする";
  const status = document.createElement("p");
  copyBtn.onclick = async () => {
    try {
      await navigator.clipboard.writeText(url);
      status.textContent = "プロフィールURLをコピーしました。";
    } catch (e) {
      const input = document.createElement("input");
      input.value = url;
      input.readOnly = true;
      container.appendChild(input);
      input.select();
      let ok = false;
      try { ok = document.execCommand("copy"); } catch (err) { /* 手動コピー案内へ */ }
      input.remove();
      status.textContent = ok
        ? "プロフィールURLをコピーしました。"
        : "コピーできませんでした。上のURLを選択してコピーしてください。";
    }
  };
  container.append(title, qrBox, urlText, copyBtn, status);
  const loaded = await loadQrLib();
  if (container.dataset.qrUrl !== url) return;
  if (!loaded) {
    qrBox.remove();
    status.textContent = "QRコードを表示できませんでした。URLをご利用ください。";
    return;
  }
  try {
    new window.QRCode(qrBox, {
      text: url, width: 160, height: 160,
      correctLevel: window.QRCode.CorrectLevel.M
    });
  } catch (e) {
    qrBox.remove();
    status.textContent = "QRコードを表示できませんでした。URLをご利用ください。";
  }
}

// QRコード表示欄はHTML側に無いため、JSで生成して差し込む。
function insertProfileQr(username) {
  if (!username) return;
  let section = document.getElementById("profileQrBox");
  if (!section) {
    section = document.createElement("section");
    section.id = "profileQrBox";
    const links = document.getElementById("profileLinks");
    if (links && links.parentNode) {
      links.parentNode.insertBefore(section, links.nextSibling);
    } else {
      const view = document.getElementById("profileView");
      if (!view) return;
      view.appendChild(section);
    }
  }
  section.hidden = false;
  renderProfileQr(section, username);
}

const loading = document.getElementById("loading");
const msg = document.getElementById("msg");


// ---- テーマ色・背景 ----
function applyTheme(p) {
  if (/^#[0-9a-fA-F]{6}$/.test(p.themeColor || "")) {
    document.documentElement.style.setProperty("--theme", p.themeColor);
  }
  if (typeof p.backgroundData === "string"
      && /^data:image\/(jpeg|gif);base64,/.test(p.backgroundData)) {
    document.body.style.backgroundImage = "url(" + p.backgroundData + ")";
    document.body.classList.add("has-background");
  }
}

// ---- フォロー ----
let profileUid = null;
let profileUsername = "";
let profileData = null;
let blockedByMe = false;
let viewerIsAdmin = false;
let friendListVisible = false;

const LINK_LABELS = { youtube: "YouTube", x: "X", github: "GitHub", twitch: "Twitch", website: "Webサイト" };
function safeHttpsUrl(v) {
  if (typeof v !== "string" || v.length > 300) return null;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && u.hostname ? u.href : null;
  } catch (e) { return null; }
}
function renderLinks(p) {
  const ul = document.getElementById("profileLinks");
  ul.textContent = "";
  const links = p.links || {};
  Object.keys(LINK_LABELS).forEach((key) => {
    const url = safeHttpsUrl(links[key]);
    if (!url) return;
    const li = document.createElement("li");
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    a.textContent = LINK_LABELS[key] + ": " + url;
    li.appendChild(a);
    ul.appendChild(li);
  });
}
function renderMeta(p) {
  const lines = [];
  const created = p.createdAt && p.createdAt.toDate ? p.createdAt.toDate() : null;
  if (created) lines.push("登録日: " + created.toLocaleDateString("ja-JP"));
  if (p.showOnline !== false && p.lastSeenAt && p.lastSeenAt.toDate) {
    const seen = p.lastSeenAt.toDate();
    if (Date.now() - seen.getTime() < 5 * 60 * 1000) lines.push("● オンライン");
    else lines.push("最終ログイン: " + seen.toLocaleString("ja-JP"));
  }
  document.getElementById("profileMeta").textContent = lines.join("\n");
}
async function touchPresence() {
  if (!currentUser) return;
  try {
    const key = "yukimalPresenceAt";
    const last = Number(localStorage.getItem(key) || 0);
    if (Date.now() - last < 5 * 60 * 1000) return;
    localStorage.setItem(key, String(Date.now()));
    await updateDoc(doc(db, "profiles", currentUser.uid),
      { lastSeenAt: serverTimestamp() });
  } catch (e) { /* 無視 */ }
}
async function refreshBlockState() {
  const blockBtn = document.getElementById("blockBtn");
  const reportBtn = document.getElementById("reportBtn");
  if (!currentUser || currentUser.uid === profileUid) {
    blockBtn.hidden = true;
    reportBtn.hidden = true;
    return;
  }
  reportBtn.hidden = false;
  blockBtn.hidden = false;
  try {
    const snap = await getDoc(doc(db, "blocks", currentUser.uid + "_" + profileUid));
    blockedByMe = snap.exists();
  } catch (e) { blockedByMe = false; }
  blockBtn.textContent = blockedByMe ? "ブロックを解除する" : "ブロックする";
  if (blockedByMe) {
    document.getElementById("followBtn").hidden = true;
    document.getElementById("friendBtn").hidden = true;
    document.getElementById("dmBtn").hidden = true;
    const notice = document.getElementById("privateNotice");
    notice.hidden = false;
    notice.textContent = "このユーザーをブロック中です。プロフィール詳細とフォローは表示されません。";
    document.getElementById("bio").textContent = "";
    document.getElementById("profileLinks").textContent = "";
    document.getElementById("achievementsBox").hidden = true;
    document.getElementById("friendsListBtn").hidden = true;
    document.getElementById("friendListBox").hidden = true;
    const qrBox = document.getElementById("profileQrBox");
    if (qrBox) qrBox.hidden = true;
    friendListVisible = false;
  }
}
let blockArmed = false;
document.getElementById("blockBtn").addEventListener("click", async (ev) => {
  if (!currentUser || currentUser.uid === profileUid) return;
  if (!blockedByMe && !blockArmed) {
    blockArmed = true;
    ev.currentTarget.textContent = "本当にブロックする（もう一度押す）";
    setTimeout(() => {
      blockArmed = false;
      ev.currentTarget.textContent = blockedByMe ? "ブロックを解除する" : "ブロックする";
    }, 10000);
    return;
  }
  blockArmed = false;
  ev.currentTarget.disabled = true;
  try {
    const ref = doc(db, "blocks", currentUser.uid + "_" + profileUid);
    if (blockedByMe) {
      await deleteDoc(ref);
      msg.textContent = "ブロックを解除しました。";
      location.reload();
      return;
    }
    await setDoc(ref, {
      blockerUid: currentUser.uid, blockedUid: profileUid,
      createdAt: serverTimestamp()
    });
    // ブロックしたらフォローも外す
    await deleteDoc(doc(db, "follows", currentUser.uid + "_" + profileUid))
      .catch(() => {});
    msg.textContent = "ブロックしました。";
    await refreshBlockState();
  } catch (e) {
    msg.textContent = "ブロック操作に失敗しました。";
  } finally { ev.currentTarget.disabled = false; }
});
document.getElementById("reportBtn").addEventListener("click", () => {
  if (!currentUser) { location.href = "../yukimalid/"; return; }
  const box = document.getElementById("reportBox");
  box.hidden = !box.hidden;
});
document.getElementById("reportSendBtn").addEventListener("click", async (ev) => {
  if (!currentUser || currentUser.uid === profileUid) return;
  ev.currentTarget.disabled = true;
  try {
    await addDoc(collection(db, "reports"), {
      reporterUid: currentUser.uid,
      targetUid: profileUid,
      targetUsername: profileUsername,
      category: document.getElementById("reportCategory").value,
      detail: document.getElementById("reportDetail").value.trim().slice(0, 1000),
      status: "open",
      createdAt: serverTimestamp()
    });
    document.getElementById("reportBox").hidden = true;
    document.getElementById("reportDetail").value = "";
    msg.textContent = "通報を送信しました。ご協力ありがとうございます。";
  } catch (e) {
    msg.textContent = "通報の送信に失敗しました。";
  } finally { ev.currentTarget.disabled = false; }
});
async function refreshFollowCounts() {
  try {
    const jobs = [
      getCountFromServer(query(collection(db, "follows"), where("followerUid", "==", profileUid))),
      getCountFromServer(query(collection(db, "follows"), where("followingUid", "==", profileUid)))
    ];
    if (friendListVisible) {
      jobs.push(getCountFromServer(query(collection(db, "friendEdges"),
        where("ownerUid", "==", profileUid))).catch(() => null));
    }
    const counts = await Promise.all(jobs);
    let text = "フォロー中 " + counts[0].data().count
      + " ・ フォロワー " + counts[1].data().count;
    if (friendListVisible && counts[2]) {
      text += " ・ フレンド " + counts[2].data().count;
    } else if (friendListVisible && !counts[2]) {
      // 相手にブロックされている場合などは件数もボタンも出さない
      friendListVisible = false;
      document.getElementById("friendsListBtn").hidden = true;
      document.getElementById("friendListBox").hidden = true;
    }
    document.getElementById("followCounts").textContent = text;
  } catch (e) {
    document.getElementById("followCounts").textContent = "";
  }
}
async function refreshFollowButton() {
  const btn = document.getElementById("followBtn");
  btn.hidden = false;
  if (!currentUser) {
    btn.textContent = "フォローする（ログインが必要です）";
    btn.dataset.state = "logged-out";
    return;
  }
  if (currentUser.uid === profileUid) {
    btn.textContent = "自分のプロフィールです";
    btn.disabled = true;
    btn.dataset.state = "self";
    return;
  }
  btn.disabled = false;
  try {
    const snap = await getDoc(doc(db, "follows", currentUser.uid + "_" + profileUid));
    btn.dataset.state = snap.exists() ? "following" : "not-following";
    btn.textContent = snap.exists() ? "フォロー中（押すと解除）" : "フォローする";
  } catch (e) {
    btn.dataset.state = "not-following";
    btn.textContent = "フォローする";
  }
}
document.getElementById("followBtn").addEventListener("click", async (ev) => {
  const btn = ev.currentTarget;
  if (btn.dataset.state === "logged-out") { location.href = "../yukimalid/"; return; }
  if (!currentUser || currentUser.uid === profileUid) return;
  btn.disabled = true;
  try {
    const ref = doc(db, "follows", currentUser.uid + "_" + profileUid);
    if (btn.dataset.state === "following") await deleteDoc(ref);
    else {
      await setDoc(ref, {
        followerUid: currentUser.uid, followingUid: profileUid,
        createdAt: serverTimestamp()
      });
      // フォロー通知（失敗してもフォロー自体は成立させる）
      try {
        const mySnap = await getDoc(doc(db, "profiles", currentUser.uid));
        const me = mySnap.exists() ? mySnap.data() : {};
        await addDoc(collection(db, "notifications", profileUid, "items"), {
          type: "follow",
          actorUid: currentUser.uid,
          actorUsername: me.username || "",
          actorDisplayName: me.displayName || "",
          text: (me.displayName || me.username || "誰か") + " さんにフォローされました。",
          link: me.username
            ? "/profile/?u=" + encodeURIComponent(me.username) : "",
          read: false,
          createdAt: serverTimestamp()
        });
      } catch (e) { /* 通知失敗は無視 */ }
    }
    await refreshFollowButton();
    await refreshFollowCounts();
  } catch (e) {
    msg.textContent = "フォロー操作に失敗しました。時間をおいてお試しください。";
  } finally { btn.disabled = false; }
});

// ---- フレンド / DM ----
async function createFriendEdges(a, b) {
  await Promise.all([
    setDoc(doc(db, "friendEdges", a + "_" + b),
      { ownerUid: a, friendUid: b, createdAt: serverTimestamp() }),
    setDoc(doc(db, "friendEdges", b + "_" + a),
      { ownerUid: b, friendUid: a, createdAt: serverTimestamp() })
  ]);
}
async function deleteFriendEdges(a, b) {
  await Promise.all([
    deleteDoc(doc(db, "friendEdges", a + "_" + b)).catch(() => {}),
    deleteDoc(doc(db, "friendEdges", b + "_" + a)).catch(() => {})
  ]);
}
async function refreshFriendButton() {
  const btn = document.getElementById("friendBtn");
  const dmBtn = document.getElementById("dmBtn");
  if (!currentUser || currentUser.uid === profileUid || blockedByMe) {
    btn.hidden = true; dmBtn.hidden = true;
    return;
  }
  btn.hidden = false; dmBtn.hidden = false;
  btn.disabled = false;
  try {
    const pair = [currentUser.uid, profileUid].sort();
    const [friendSnap, outSnap, inSnap] = await Promise.all([
      getDoc(doc(db, "friends", pair[0] + "_" + pair[1])).catch(() => null),
      getDoc(doc(db, "friendRequests", currentUser.uid + "_" + profileUid)).catch(() => null),
      getDoc(doc(db, "friendRequests", profileUid + "_" + currentUser.uid)).catch(() => null)
    ]);
    if (friendSnap && friendSnap.exists()) {
      btn.dataset.state = "friends";
      btn.textContent = "フレンドです（押すと解除）";
    } else if (outSnap && outSnap.exists()) {
      btn.dataset.state = "requested";
      btn.textContent = "申請中（押すと取り下げ）";
    } else if (inSnap && inSnap.exists()) {
      btn.dataset.state = "incoming";
      btn.textContent = "フレンド申請を承認する";
    } else {
      btn.dataset.state = "none";
      btn.textContent = "フレンド申請する";
    }
  } catch (e) {
    btn.dataset.state = "none";
    btn.textContent = "フレンド申請する";
  }
}
document.getElementById("dmBtn").addEventListener("click", () => {
  if (!currentUser) { location.href = "../yukimalid/"; return; }
  location.href = "../dm/?u=" + encodeURIComponent(profileUsername);
});
let friendRemoveArmed = false;
document.getElementById("friendBtn").addEventListener("click", async (ev) => {
  const btn = ev.currentTarget;
  if (!currentUser || currentUser.uid === profileUid) return;
  const state = btn.dataset.state;
  if (state === "friends" && !friendRemoveArmed) {
    friendRemoveArmed = true;
    btn.textContent = "本当にフレンド解除する（もう一度押す）";
    setTimeout(() => { friendRemoveArmed = false; refreshFriendButton(); }, 10000);
    return;
  }
  friendRemoveArmed = false;
  btn.disabled = true;
  msg.textContent = "";
  try {
    const pair = [currentUser.uid, profileUid].sort();
    if (state === "friends") {
      await deleteDoc(doc(db, "friends", pair[0] + "_" + pair[1]));
      await deleteFriendEdges(currentUser.uid, profileUid);
      msg.textContent = "フレンドを解除しました。";
    } else if (state === "requested") {
      await deleteDoc(doc(db, "friendRequests", currentUser.uid + "_" + profileUid));
      msg.textContent = "申請を取り下げました。";
    } else if (state === "incoming") {
      await setDoc(doc(db, "friends", pair[0] + "_" + pair[1]), {
        members: pair, createdAt: serverTimestamp()
      });
      await createFriendEdges(currentUser.uid, profileUid).catch(() => {});
      await deleteDoc(doc(db, "friendRequests", profileUid + "_" + currentUser.uid));
      msg.textContent = "フレンドになりました。";
      try {
        const mySnap = await getDoc(doc(db, "profiles", currentUser.uid));
        const me = mySnap.exists() ? mySnap.data() : {};
        await addDoc(collection(db, "notifications", profileUid, "items"), {
          type: "friend-accepted", actorUid: currentUser.uid,
          actorUsername: me.username || "", actorDisplayName: me.displayName || "",
          text: (me.displayName || me.username || "誰か") + " さんがフレンド申請を承認しました。",
          link: me.username
            ? "/profile/?u=" + encodeURIComponent(me.username) : "",
          read: false, createdAt: serverTimestamp()
        });
      } catch (e) { /* 通知失敗は無視 */ }
    } else {
      await setDoc(doc(db, "friendRequests", currentUser.uid + "_" + profileUid), {
        fromUid: currentUser.uid, toUid: profileUid,
        status: "pending", createdAt: serverTimestamp()
      });
      msg.textContent = "フレンド申請を送りました。";
      try {
        const mySnap = await getDoc(doc(db, "profiles", currentUser.uid));
        const me = mySnap.exists() ? mySnap.data() : {};
        await addDoc(collection(db, "notifications", profileUid, "items"), {
          type: "friend-request", actorUid: currentUser.uid,
          actorUsername: me.username || "", actorDisplayName: me.displayName || "",
          text: (me.displayName || me.username || "誰か") + " さんからフレンド申請が届きました。",
          link: "/yukimalid/",
          read: false, createdAt: serverTimestamp()
        });
      } catch (e) { /* 通知失敗は無視 */ }
    }
    await refreshFriendButton();
    refreshFollowCounts();
    if (!document.getElementById("friendListBox").hidden) showFriendList();
  } catch (e) {
    msg.textContent = "フレンド操作に失敗しました。相手の申請受付設定か、ブロック・制限が原因の可能性があります。";
  } finally { btn.disabled = false; }
});

async function showFollowList(kind) {
  const box = document.getElementById("followListBox");
  const list = document.getElementById("followList");
  const empty = document.getElementById("followListEmpty");
  document.getElementById("followListTitle").textContent =
    kind === "following" ? "フォロー中" : "フォロワー";
  box.hidden = false;
  list.textContent = "";
  empty.hidden = true;
  try {
    const field = kind === "following" ? "followerUid" : "followingUid";
    const snap = await getDocs(query(collection(db, "follows"),
      where(field, "==", profileUid), limit(100)));
    const uids = snap.docs.map((d) =>
      kind === "following" ? d.data().followingUid : d.data().followerUid);
    empty.hidden = uids.length > 0;
    for (const uid of uids) {
      const li = document.createElement("li");
      li.className = "follow-item";
      let profSnap = null;
      let profPrivate = false;
      try { profSnap = await getDoc(doc(db, "profiles", uid)); }
      catch (e) { profPrivate = true; }
      if (profSnap && profSnap.exists()) {
        const prof = profSnap.data();
        if (prof.iconData) {
          const img = document.createElement("img");
          img.src = prof.iconData; img.alt = ""; img.width = 32; img.height = 32;
          img.className = "follow-icon";
          li.appendChild(img);
        }
        const a = document.createElement("a");
        a.href = "?u=" + encodeURIComponent(prof.username);
        a.textContent = (prof.displayName || prof.username) + " (@" + prof.username + ")";
        li.appendChild(a);
      } else {
        li.textContent = profPrivate
          ? "（非公開アカウント）" : "（プロフィールが見つかりません）";
      }
      list.appendChild(li);
    }
  } catch (e) {
    empty.hidden = false;
    empty.textContent = "一覧を読み込めませんでした。";
  }
}
document.getElementById("followingListBtn").addEventListener("click", () => showFollowList("following"));
document.getElementById("followersListBtn").addEventListener("click", () => showFollowList("followers"));

async function showFriendList() {
  if (!friendListVisible || blockedByMe) return;
  const box = document.getElementById("friendListBox");
  const list = document.getElementById("friendList");
  const empty = document.getElementById("friendListEmpty");
  box.hidden = false;
  list.textContent = "";
  empty.hidden = true;
  empty.textContent = "フレンドはまだいません。";
  try {
    const snap = await getDocs(query(collection(db, "friendEdges"),
      where("ownerUid", "==", profileUid), limit(100)));
    document.getElementById("friendListTitle").textContent =
      "フレンド（" + snap.size + (snap.size >= 100 ? "人以上" : "人") + "）";
    empty.hidden = snap.size > 0;
    for (const d of snap.docs) {
      const uid = d.data().friendUid;
      const li = document.createElement("li");
      li.className = "friend-profile-item";
      let profSnap = null;
      let profPrivate = false;
      try { profSnap = await getDoc(doc(db, "profiles", uid)); }
      catch (e) { profPrivate = true; }
      if (profSnap && profSnap.exists() && profSnap.data().username) {
        const prof = profSnap.data();
        if (prof.iconData) {
          const img = document.createElement("img");
          img.src = prof.iconData; img.alt = ""; img.width = 32; img.height = 32;
          img.className = "follow-icon";
          li.appendChild(img);
        }
        const a = document.createElement("a");
        a.href = "?u=" + encodeURIComponent(prof.username);
        a.textContent = (prof.displayName || prof.username) + " (@" + prof.username + ")";
        li.appendChild(a);
        const badges = document.createElement("span");
        badges.className = "friend-profile-badges";
        appendBadges(badges, prof);
        if (badges.childNodes.length) li.appendChild(badges);
      } else {
        li.textContent = profPrivate
          ? "（非公開アカウント）" : "（プロフィールが見つかりません）";
      }
      list.appendChild(li);
    }
  } catch (e) {
    // 相手にブロックされている場合などは一覧自体を出さない
    box.hidden = true;
    document.getElementById("friendsListBtn").hidden = true;
    friendListVisible = false;
    refreshFollowCounts();
  }
}
document.getElementById("friendsListBtn").addEventListener("click", showFriendList);

// ---- 実績 ----
async function loadAchievements(uid) {
  const list = document.getElementById("achievementsList");
  const empty = document.getElementById("achievementsEmpty");
  try {
    const snap = await getDocs(collection(db, "achievements", uid, "games"));
    empty.hidden = !snap.empty;
    snap.forEach((d) => {
      const v = d.data() || {};
      const li = document.createElement("li");
      li.className = "achievement-item";
      const iconSrc = v.icon || v.iconData || v.imageUrl || v.image;
      if (typeof iconSrc === "string"
          && (/^data:image\//.test(iconSrc) || /^https:\/\//.test(iconSrc))) {
        const img = document.createElement("img");
        img.src = iconSrc; img.alt = ""; img.width = 40; img.height = 40;
        img.className = "achievement-icon";
        li.appendChild(img);
      }
      const body = document.createElement("div");
      const title = document.createElement("strong");
      title.textContent = v.title || v.name || d.id;
      body.appendChild(title);
      const desc = v.description || v.desc;
      if (desc) {
        const pEl = document.createElement("div");
        pEl.textContent = String(desc);
        body.appendChild(pEl);
      }
      const when = v.unlockedAt || v.achievedAt || v.createdAt;
      if (when) {
        const pEl = document.createElement("div");
        pEl.className = "achievement-date";
        pEl.textContent = (when.toDate ? when.toDate() : new Date(when)).toLocaleString("ja-JP");
        body.appendChild(pEl);
      }
      const known = new Set(["title","name","description","desc","unlockedAt","achievedAt","createdAt","icon","iconData","imageUrl","image"]);
      const rest = Object.entries(v)
        .filter(([k, val]) => !known.has(k) && ["string","number","boolean"].includes(typeof val))
        .map(([k, val]) => k + ": " + String(val).slice(0, 80));
      if (rest.length) {
        const pEl = document.createElement("div");
        pEl.className = "achievement-extra";
        pEl.textContent = rest.join(" / ");
        body.appendChild(pEl);
      }
      li.appendChild(body);
      list.appendChild(li);
    });
  } catch (e) {
    empty.hidden = false;
    empty.textContent = "実績を読み込めませんでした。";
  }
}

async function showProfile() {
  const params = new URLSearchParams(location.search);
  const name = (params.get("u") || "").trim().toLowerCase();
  if (!name) {
    loading.hidden = true;
    msg.textContent = "ユーザー名が指定されていません。URLの末尾に ?u=ユーザー名 を付けてください。";
    return;
  }
  try {
    const nameSnap = await getDoc(doc(db, "usernames", name));
    if (!nameSnap.exists()) {
      loading.hidden = true;
      msg.textContent = "そのユーザー名のプロフィールは見つかりませんでした。";
      return;
    }
    await authReady;
    if (currentUser) {
      const myUserSnap = await getDoc(doc(db, "users", currentUser.uid)).catch(() => null);
      viewerIsAdmin = !!(myUserSnap && myUserSnap.exists()
        && myUserSnap.data().role === "admin");
    }
    let profileSnap = null;
    try {
      profileSnap = await getDoc(doc(db, "profiles", nameSnap.data().uid));
    } catch (e) {
      // 非公開アカウントは本人・管理者以外読めない（Firestoreルール）
      loading.hidden = true;
      document.getElementById("profileView").hidden = false;
      document.getElementById("displayName").textContent = "@" + name;
      document.getElementById("username").textContent = "@" + name;
      const notice = document.getElementById("privateNotice");
      notice.hidden = false;
      notice.textContent = "このアカウントは非公開です。プロフィール詳細は表示されません。";
      document.getElementById("followBtn").hidden = true;
      document.getElementById("achievementsBox").hidden = true;
      document.getElementById("friendsListBtn").hidden = true;
      document.getElementById("friendListBox").hidden = true;
      insertProfileQr(name);
      return;
    }
    if (!profileSnap.exists()) {
      loading.hidden = true;
      msg.textContent = "そのユーザー名のプロフィールは見つかりませんでした。";
      return;
    }
    const p = profileSnap.data();
    profileUid = nameSnap.data().uid;
    profileUsername = p.username;
    profileData = p;
    applyTheme(p);
    const displayName = p.displayName || p.username;
    document.title = displayName + " (@" + p.username + ") - Yukimal ID";
    document.getElementById("displayName").textContent = displayName;
    document.getElementById("username").textContent = "@" + p.username;
    appendBadges(document.getElementById("badges"), p);
    document.getElementById("bio").textContent = p.bio || "";
    renderMeta(p);
    renderLinks(p);
    if (p.isPrivate) {
      const notice = document.getElementById("privateNotice");
      notice.hidden = false;
      notice.textContent = "非公開アカウントです（本人と管理者にのみ詳細が表示されています）。";
    }
    const icon = document.getElementById("icon");
    const initialIcon = document.getElementById("initialIcon");
    if (p.iconData) {
      icon.src = p.iconData;
      icon.hidden = false;
      initialIcon.hidden = true;
    } else {
      icon.hidden = true;
      initialIcon.hidden = false;
      initialIcon.textContent = displayName.charAt(0).toUpperCase();
      initialIcon.style.background = "#888";
    }
    loading.hidden = true;
    document.getElementById("profileView").hidden = false;
    insertProfileQr(p.username);
    touchPresence();
    await refreshBlockState();
    friendListVisible = !blockedByMe && (
      (currentUser && currentUser.uid === profileUid)
      || viewerIsAdmin
      || (!p.isPrivate && p.showFriends !== false));
    document.getElementById("friendsListBtn").hidden = !friendListVisible;
    if (!blockedByMe) {
      refreshFollowButton();
      refreshFriendButton();
      refreshFollowCounts();
      loadAchievements(profileUid);
    }
  } catch (e) {
    loading.hidden = true;
    msg.textContent = "プロフィールを読み込めませんでした。";
  }
}

showProfile();
