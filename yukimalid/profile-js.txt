import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getFirestore, doc, getDoc, collection, getDocs, query, where, limit, getCountFromServer, setDoc, deleteDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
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
  ["assistant", "アシスタント", "badge-assistant", '<svg viewBox="0 0 24 24"><path d="M12 2l1.8 6.2L20 10l-6.2 1.8L12 18l-1.8-6.2L4 10l6.2-1.8L12 2zm7 11l.9 3.1L23 17l-3.1.9L19 21l-.9-3.1L15 17l3.1-.9L19 13z"/></svg>']
];
function profileBadges(prof) {
  if (Array.isArray(prof.badges)) {
    return BADGES.filter((b) => prof.badges.includes(b[0]));
  }
  const list = [];
  if (prof.isAdmin) list.push("admin");
  if (prof.isOfficial) list.push("official");
  if (prof.isModerator) list.push("moderator");
  if (prof.isDeveloper) list.push("developer");
  return BADGES.filter((b) => list.includes(b[0]));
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
  assistant: "公式アシスタントであることを示すバッジです。サポートや案内をお手伝いします。"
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
async function refreshFollowCounts() {
  try {
    const [following, followers] = await Promise.all([
      getCountFromServer(query(collection(db, "follows"), where("followerUid", "==", profileUid))),
      getCountFromServer(query(collection(db, "follows"), where("followingUid", "==", profileUid)))
    ]);
    document.getElementById("followCounts").textContent =
      "フォロー中 " + following.data().count + " ・ フォロワー " + followers.data().count;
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
  if (btn.dataset.state === "logged-out") { location.href = "./"; return; }
  if (!currentUser || currentUser.uid === profileUid) return;
  btn.disabled = true;
  try {
    const ref = doc(db, "follows", currentUser.uid + "_" + profileUid);
    if (btn.dataset.state === "following") await deleteDoc(ref);
    else await setDoc(ref, {
      followerUid: currentUser.uid, followingUid: profileUid,
      createdAt: serverTimestamp()
    });
    await refreshFollowButton();
    await refreshFollowCounts();
  } catch (e) {
    msg.textContent = "フォロー操作に失敗しました。時間をおいてお試しください。";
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
      const profSnap = await getDoc(doc(db, "profiles", uid)).catch(() => null);
      if (profSnap && profSnap.exists()) {
        const prof = profSnap.data();
        if (prof.iconData) {
          const img = document.createElement("img");
          img.src = prof.iconData; img.alt = ""; img.width = 32; img.height = 32;
          img.className = "follow-icon";
          li.appendChild(img);
        }
        const a = document.createElement("a");
        a.href = "profile.html?u=" + encodeURIComponent(prof.username);
        a.textContent = (prof.displayName || prof.username) + " (@" + prof.username + ")";
        li.appendChild(a);
      } else {
        li.textContent = "（プロフィールが見つかりません）";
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
    const profileSnap = await getDoc(doc(db, "profiles", nameSnap.data().uid));
    if (!profileSnap.exists()) {
      loading.hidden = true;
      msg.textContent = "そのユーザー名のプロフィールは見つかりませんでした。";
      return;
    }
    const p = profileSnap.data();
    profileUid = nameSnap.data().uid;
    profileUsername = p.username;
    applyTheme(p);
    const displayName = p.displayName || p.username;
    document.title = displayName + " (@" + p.username + ") - Yukimal ID";
    document.getElementById("displayName").textContent = displayName;
    document.getElementById("username").textContent = "@" + p.username;
    appendBadges(document.getElementById("badges"), p);
    document.getElementById("bio").textContent = p.bio || "";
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
    await authReady;
    refreshFollowButton();
    refreshFollowCounts();
    loadAchievements(profileUid);
  } catch (e) {
    loading.hidden = true;
    msg.textContent = "プロフィールを読み込めませんでした。";
  }
}

showProfile();
