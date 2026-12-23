import { initializeApp } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app.js";
import { getFirestore, doc, setDoc, getDoc, runTransaction, serverTimestamp, collection, addDoc, query, orderBy, limit, getDocs, where, updateDoc, deleteDoc } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";
import { initializeAppCheck, ReCaptchaV3Provider } from "https://www.gstatic.com/firebasejs/13.5.0/firebase-app-check.js";
import {
  getAuth, GoogleAuthProvider, GithubAuthProvider, signInWithPopup,
  signInWithEmailAndPassword, createUserWithEmailAndPassword, signInWithCustomToken,
  signOut, onAuthStateChanged, updateProfile,
  sendEmailVerification, sendPasswordResetEmail, deleteUser,
  EmailAuthProvider, reauthenticateWithCredential, updatePassword,
  linkWithPopup, unlink, reload
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-auth.js";
import {
  ensureSession, ensureSessionDetailed, startSessionGuard, listSessions, revokeSession,
  revokeOtherSessions, revokeOwnSession, currentSessionId, REVOKED_FLAG_KEY
} from "./session.js";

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
const msg = document.getElementById("msg");
// 6桁メール確認コード用 Apps Script Web App URL（未設定時はリンク方式のみ）
// Bot API（Apps Script Web App）URL。未設定時はサンプルにプレースホルダを表示する
const BOT_API_URL = "https://script.google.com/macros/s/AKfycbztxCqKRGb3egA7yMJlu7GQyTZKjYOGpsHz9OW26Q6_m0IBZhtvLggGtDDRfo2Q2YF5YQ/exec";
const EMAIL_CODE_API_URL = "https://script.google.com/macros/s/AKfycbwFGzkgf_hE5ACcvw-BlzBlHyQ5vYELPx0vthsoDbW_3jsxsSXufE0FQCOskumr9MOL/exec";

const errors = {
  "auth/invalid-email": "メールアドレスの形式が正しくありません。",
  "auth/missing-password": "パスワードを入力してください。",
  "auth/weak-password": "パスワードは6文字以上にしてください。",
  "auth/email-already-in-use": "そのメールアドレスは既に登録されています。ログインしてください。",
  "auth/invalid-credential": "メールアドレスまたはパスワードが正しくありません。",
  "auth/popup-closed-by-user": "Googleの画面が閉じられました。",
  "auth/unauthorized-domain": "このドメインは承認済みドメインに登録されていません。",
  "auth/requires-recent-login": "安全のため、もう一度ログインしてからお試しください。",
  "auth/wrong-password": "現在のパスワードが正しくありません。",
  "auth/user-not-found": "そのメールアドレスのアカウントが見つかりませんでした。",
  "auth/too-many-requests": "試行回数が多すぎます。しばらく待ってからお試しください。",
  "auth/operation-not-allowed": "このログイン方法はまだ有効化されていません（未設定です）。",
  "auth/account-exists-with-different-credential": "同じメールアドレスのアカウントが、別のログイン方法で既に登録されています。先にその方法でログインしてから、アカウントページで連携してください。",
  "auth/credential-already-in-use": "そのアカウントは既に別のYukimal IDに連携されています。",
  "auth/provider-already-linked": "そのアカウントは既に連携されています。",
  "auth/no-such-provider": "その連携は見つかりませんでした。",
  "auth/popup-blocked": "ポップアップがブロックされました。ブラウザの設定で許可してください。",
  "auth/cancelled-popup-request": "ログイン画面がキャンセルされました。",
  "auth/network-request-failed": "通信に失敗しました。接続を確認してください。"
};
const showError = (e) => { msg.textContent = errors[e.code] || ("エラーが発生しました: " + e.code); };

// ---- リンク集・公開設定 ----
const LINK_FIELDS = [
  ["youtube", "linkYoutube"], ["x", "linkX"], ["github", "linkGithub"],
  ["twitch", "linkTwitch"], ["website", "linkWebsite"]
];
function validLinkUrl(v) {
  if (!v) return true;
  if (v.length > 300) return false;
  try {
    const u = new URL(v);
    return u.protocol === "https:" && !!u.hostname;
  } catch (e) { return false; }
}
function fmtDate(v) {
  const d = v && v.toDate ? v.toDate() : (v ? new Date(v) : null);
  return d && !isNaN(d) ? d.toLocaleDateString("ja-JP") : "";
}
// オンライン状態: 5分に1回だけ lastSeenAt を更新する（書き込み頻度を抑える）
async function touchPresence(user) {
  try {
    const key = "yukimalPresenceAt";
    const last = Number(localStorage.getItem(key) || 0);
    if (Date.now() - last < 5 * 60 * 1000) return;
    localStorage.setItem(key, String(Date.now()));
    await updateDoc(doc(db, "profiles", user.uid), { lastSeenAt: serverTimestamp() });
  } catch (e) { /* プロフィール未作成等では無視 */ }
}

// ---- 通知 ----
// features4: 同じ会話のDM/メンション通知は表示側で集約し、個別・まとめて
// 削除できるようにした。一覧はスクロール領域に埋め込む。
let notificationDocs = [];
// [features4-pure-start]
// 通知の集約。items: [{id, data}]（新しい順）
// dm / mention / group-invite は「種類＋リンク（＝会話）」でまとめ、それ以外は個別。
function aggregateNotifications(items) {
  const groups = [];
  const byKey = new Map();
  for (const item of items) {
    const v = item.data || {};
    const aggregatable = ["dm", "mention", "group-invite"].includes(v.type)
      && typeof v.link === "string" && v.link;
    const key = aggregatable ? v.type + "|" + v.link : null;
    if (key && byKey.has(key)) {
      byKey.get(key).items.push(item);
    } else {
      const group = { key, items: [item] };
      groups.push(group);
      if (key) byKey.set(key, group);
    }
  }
  return groups;
}
// [features4-pure-end]
function notificationLinkHref(v) {
  if (typeof v.link === "string" && /^\/(support|yukimalid|dm|profile)\//.test(v.link)) {
    return v.link.replace(/^\/yukimalid\/(dm|profile)\.html/, "/$1/");
  }
  return null;
}
async function loadNotifications(user) {
  const list = document.getElementById("notificationsList");
  const empty = document.getElementById("notificationsEmpty");
  const badge = document.getElementById("notificationBadge");
  list.textContent = "";
  // スクロール領域に埋め込む（通知が増えてもページが伸びない）
  list.style.maxHeight = "420px";
  list.style.overflowY = "auto";
  list.style.border = "1px solid rgba(128,128,128,.4)";
  list.style.borderRadius = "8px";
  list.style.padding = "6px 10px";
  try {
    const snap = await getDocs(query(
      collection(db, "notifications", user.uid, "items"),
      orderBy("createdAt", "desc"), limit(100)));
    notificationDocs = snap.docs;
    empty.hidden = !snap.empty;
    let unread = 0;
    snap.forEach((d) => { if (!d.data().read) unread++; });
    const items = snap.docs.map((d) => ({ id: d.id, ref: d.ref, data: d.data() }));
    const groups = aggregateNotifications(items);
    for (const group of groups) {
      const latest = group.items[0];
      const v = latest.data;
      const groupUnread = group.items.filter((it) => !it.data.read).length;
      const li = document.createElement("li");
      li.className = "notification-item" + (groupUnread ? " unread" : "");
      const text = document.createElement("div");
      text.textContent = (v.type === "mention" ? "【メンション】" : "")
        + (v.text || "通知があります。")
        + (group.items.length > 1
          ? "（同じ会話の通知が合計 " + group.items.length + " 件あります）" : "");
      li.appendChild(text);
      const when = v.createdAt && v.createdAt.toDate
        ? v.createdAt.toDate().toLocaleString("ja-JP") : "";
      if (when || groupUnread) {
        const date = document.createElement("div");
        date.className = "notification-date";
        date.textContent = when
          + (groupUnread ? " ・ 未読 " + groupUnread + " 件" : "");
        li.appendChild(date);
      }
      const actions = document.createElement("div");
      actions.style.display = "flex";
      actions.style.gap = "8px";
      actions.style.alignItems = "center";
      actions.style.flexWrap = "wrap";
      const href = notificationLinkHref(v);
      if (href) {
        const a = document.createElement("a");
        a.href = href;
        a.textContent = "開く";
        a.addEventListener("click", () => {
          group.items.filter((it) => !it.data.read)
            .forEach((it) => updateDoc(it.ref, { read: true }).catch(() => {}));
        });
        actions.appendChild(a);
      }
      const deleteBtn = document.createElement("button");
      deleteBtn.type = "button";
      deleteBtn.textContent = group.items.length > 1 ? "まとめて削除する" : "削除する";
      deleteBtn.style.width = "auto";
      deleteBtn.style.margin = "0";
      deleteBtn.style.padding = "2px 12px";
      deleteBtn.addEventListener("click", async () => {
        if (!window.confirm(group.items.length > 1
          ? "この会話の通知 " + group.items.length + " 件を削除しますか？"
          : "この通知を削除しますか？")) return;
        deleteBtn.disabled = true;
        try {
          await Promise.all(group.items.map((it) => deleteDoc(it.ref)));
          loadNotifications(user);
        } catch (e) {
          msg.textContent = "通知を削除できませんでした。";
          deleteBtn.disabled = false;
        }
      });
      actions.appendChild(deleteBtn);
      li.appendChild(actions);
      // 集約グループは個別表示もできる
      if (group.items.length > 1) {
        const expandBtn = document.createElement("button");
        expandBtn.type = "button";
        expandBtn.textContent = "個別に表示する";
        expandBtn.style.width = "auto";
        expandBtn.style.margin = "0";
        expandBtn.style.padding = "2px 12px";
        const sub = document.createElement("ul");
        sub.hidden = true;
        sub.style.margin = "6px 0 0";
        for (const it of group.items) {
          const subLi = document.createElement("li");
          const subText = document.createElement("span");
          const subWhen = it.data.createdAt && it.data.createdAt.toDate
            ? it.data.createdAt.toDate().toLocaleString("ja-JP") : "";
          subText.textContent = (it.data.text || "通知があります。")
            + (subWhen ? "（" + subWhen + "）" : "")
            + (it.data.read ? "" : " ・ 未読");
          const subDelete = document.createElement("button");
          subDelete.type = "button";
          subDelete.textContent = "削除する";
          subDelete.style.width = "auto";
          subDelete.style.margin = "0 0 0 8px";
          subDelete.style.padding = "1px 10px";
          subDelete.addEventListener("click", async () => {
            subDelete.disabled = true;
            try {
              await deleteDoc(it.ref);
              loadNotifications(user);
            } catch (e) {
              msg.textContent = "通知を削除できませんでした。";
              subDelete.disabled = false;
            }
          });
          subLi.append(subText, subDelete);
          sub.appendChild(subLi);
        }
        expandBtn.addEventListener("click", () => {
          sub.hidden = !sub.hidden;
          expandBtn.textContent = sub.hidden ? "個別に表示する" : "個別表示を閉じる";
        });
        actions.appendChild(expandBtn);
        li.appendChild(sub);
      }
      list.appendChild(li);
    }
    badge.hidden = unread === 0;
    badge.textContent = unread ? String(unread) : "";
  } catch (e) {
    empty.hidden = false;
    empty.textContent = "通知を読み込めませんでした。";
  }
}
document.getElementById("markAllReadBtn").onclick = async () => {
  const user = auth.currentUser;
  if (!user) return;
  await Promise.all(notificationDocs
    .filter((d) => !d.data().read)
    .map((d) => updateDoc(d.ref, { read: true }).catch(() => {})));
  loadNotifications(user);
};

// ---- サポート未読 ----
async function loadSupportUnread(user) {
  const badge = document.getElementById("supportUnreadBadge");
  try {
    const snap = await getDocs(query(collection(db, "tickets"),
      where("ownerUid", "==", user.uid)));
    let unread = 0;
    snap.forEach((d) => { if (d.data().ownerUnread) unread++; });
    badge.hidden = unread === 0;
    badge.textContent = unread ? "未読 " + unread : "";
  } catch (e) { badge.hidden = true; }
}

// ---- ブロック一覧 ----
async function loadBlocks(user) {
  const list = document.getElementById("blocksList");
  const empty = document.getElementById("blocksEmpty");
  list.textContent = "";
  try {
    const snap = await getDocs(query(collection(db, "blocks"),
      where("blockerUid", "==", user.uid), limit(100)));
    empty.hidden = !snap.empty;
    for (const d of snap.docs) {
      const blockedUid = d.data().blockedUid;
      const li = document.createElement("li");
      li.className = "block-item";
      const label = document.createElement("span");
      const profSnap = await getDoc(doc(db, "profiles", blockedUid)).catch(() => null);
      label.textContent = profSnap && profSnap.exists()
        ? ((profSnap.data().displayName || "") + " (@" + (profSnap.data().username || "?") + ")")
        : "（非公開または削除済みのアカウント）";
      const btn = document.createElement("button");
      btn.type = "button";
      btn.textContent = "ブロック解除";
      btn.onclick = async () => {
        btn.disabled = true;
        try {
          await deleteDoc(d.ref);
          msg.textContent = "ブロックを解除しました。";
          loadBlocks(user);
    loadFriends(user);
    loadDmUnread(user);
        } catch (e) { showError(e); btn.disabled = false; }
      };
      li.append(label, btn);
      list.appendChild(li);
    }
  } catch (e) {
    empty.hidden = false;
    empty.textContent = "ブロック一覧を読み込めませんでした。";
  }
}

// ---- ユーザー検索 ----
// 公開アカウント（isPrivate == false）を最大200件読み、ユーザー名・表示名の部分一致で絞る。
// 完全一致のユーザー名は非公開でも存在確認だけ行い、詳細は表示しない。
async function searchUsers() {
  const input = document.getElementById("userSearchInput");
  const q = input.value.trim().replace(/^@/, "").toLowerCase();
  const list = document.getElementById("userSearchResults");
  const empty = document.getElementById("userSearchEmpty");
  list.textContent = "";
  empty.hidden = true;
  if (!q) { empty.hidden = false; empty.textContent = "検索ワードを入力してください。"; return; }
  const found = new Map();
  try {
    const snap = await getDocs(query(collection(db, "profiles"),
      where("isPrivate", "==", false), limit(200)));
    snap.forEach((d) => {
      const v = d.data();
      const hay = ((v.usernameLower || "") + " " + (v.displayNameLower || "")
        + " " + (v.displayName || "").toLowerCase());
      if (hay.includes(q)) found.set(d.id, v);
    });
  } catch (e) { /* 完全一致検索へフォールバック */ }
  if (!found.size && /^[a-z0-9_]{3,20}$/.test(q)) {
    try {
      const nameSnap = await getDoc(doc(db, "usernames", q));
      if (nameSnap.exists()) {
        const profSnap = await getDoc(doc(db, "profiles", nameSnap.data().uid))
          .catch(() => null);
        if (profSnap && profSnap.exists() && !profSnap.data().isPrivate) {
          found.set(nameSnap.data().uid, profSnap.data());
        }
      }
    } catch (e) { /* 無視 */ }
  }
  const results = [...found.values()].slice(0, 50);
  empty.hidden = results.length > 0;
  if (!results.length) empty.textContent = "該当するユーザーが見つかりませんでした。";
  results.forEach((v) => {
    const li = document.createElement("li");
    li.className = "search-item";
    if (v.iconData) {
      const img = document.createElement("img");
      img.src = v.iconData; img.alt = ""; img.width = 32; img.height = 32;
      img.className = "search-icon";
      li.appendChild(img);
    }
    const a = document.createElement("a");
    a.href = "../profile/?u=" + encodeURIComponent(v.username || "");
    a.textContent = (v.displayName || v.username || "") + " (@" + (v.username || "?") + ")";
    li.appendChild(a);
    list.appendChild(li);
  });
}
document.getElementById("userSearchBtn").onclick = searchUsers;
document.getElementById("userSearchInput").addEventListener("keydown", (e) => {
  if (e.key === "Enter") searchUsers();
});



// ---- フレンド ----
async function profileLabel(uid) {
  const snap = await getDoc(doc(db, "profiles", uid)).catch(() => null);
  if (!snap || !snap.exists()) return { text: "（非公開または削除済み）", prof: null };
  const prof = snap.data();
  return {
    text: (prof.displayName || prof.username || "") + " (@" + (prof.username || "?") + ")",
    prof
  };
}
function friendItem(label, prof) {
  const li = document.createElement("li");
  li.className = "friend-item";
  if (prof && prof.iconData) {
    const img = document.createElement("img");
    img.src = prof.iconData; img.alt = ""; img.width = 32; img.height = 32;
    li.appendChild(img);
  }
  if (prof && prof.username) {
    const a = document.createElement("a");
    a.href = "../profile/?u=" + encodeURIComponent(prof.username);
    a.textContent = label;
    li.appendChild(a);
  } else {
    const span = document.createElement("span");
    span.textContent = label;
    li.appendChild(span);
  }
  return li;
}
// プロフィール表示用の方向付き一覧（friendEdges）を friends 本体に合わせる。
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
async function syncFriendEdges(user, friendsSnap) {
  try {
    const friendUids = new Set(friendsSnap.docs
      .map((d) => d.data().members.find((u) => u !== user.uid))
      .filter(Boolean));
    const [ownEdges, reverseEdges] = await Promise.all([
      getDocs(query(collection(db, "friendEdges"),
        where("ownerUid", "==", user.uid), limit(500))),
      getDocs(query(collection(db, "friendEdges"),
        where("friendUid", "==", user.uid), limit(500)))
    ]);
    const ownIds = new Set(ownEdges.docs.map((d) => d.id));
    const reverseIds = new Set(reverseEdges.docs.map((d) => d.id));
    const jobs = [];
    friendUids.forEach((otherUid) => {
      if (!ownIds.has(user.uid + "_" + otherUid)) {
        jobs.push(setDoc(doc(db, "friendEdges", user.uid + "_" + otherUid),
          { ownerUid: user.uid, friendUid: otherUid, createdAt: serverTimestamp() })
          .catch(() => {}));
      }
      if (!reverseIds.has(otherUid + "_" + user.uid)) {
        jobs.push(setDoc(doc(db, "friendEdges", otherUid + "_" + user.uid),
          { ownerUid: otherUid, friendUid: user.uid, createdAt: serverTimestamp() })
          .catch(() => {}));
      }
    });
    ownEdges.docs.forEach((d) => {
      if (!friendUids.has(d.data().friendUid)) jobs.push(deleteDoc(d.ref).catch(() => {}));
    });
    reverseEdges.docs.forEach((d) => {
      if (!friendUids.has(d.data().ownerUid)) jobs.push(deleteDoc(d.ref).catch(() => {}));
    });
    await Promise.all(jobs);
  } catch (e) { /* 一覧表示用データの同期失敗は無視 */ }
}
async function loadFriends(user) {
  const reqList = document.getElementById("friendRequestsList");
  const outList = document.getElementById("friendOutgoingList");
  const list = document.getElementById("friendsList");
  reqList.textContent = ""; outList.textContent = ""; list.textContent = "";
  try {
    const [incoming, outgoing, friendsSnap] = await Promise.all([
      getDocs(query(collection(db, "friendRequests"),
        where("toUid", "==", user.uid), limit(100))),
      getDocs(query(collection(db, "friendRequests"),
        where("fromUid", "==", user.uid), limit(100))),
      getDocs(query(collection(db, "friends"),
        where("members", "array-contains", user.uid), limit(100)))
    ]);
    document.getElementById("friendRequestsEmpty").hidden = !incoming.empty;
    document.getElementById("friendOutgoingEmpty").hidden = !outgoing.empty;
    document.getElementById("friendsEmpty").hidden = !friendsSnap.empty;
    syncFriendEdges(user, friendsSnap);
    for (const d of incoming.docs) {
      const fromUid = d.data().fromUid;
      const { text, prof } = await profileLabel(fromUid);
      const li = friendItem(text, prof);
      const acceptBtn = document.createElement("button");
      acceptBtn.type = "button"; acceptBtn.textContent = "承認する";
      acceptBtn.onclick = async () => {
        acceptBtn.disabled = true;
        try {
          const pair = [user.uid, fromUid].sort();
          await setDoc(doc(db, "friends", pair[0] + "_" + pair[1]), {
            members: pair, createdAt: serverTimestamp()
          });
          await createFriendEdges(user.uid, fromUid).catch(() => {});
          await deleteDoc(d.ref);
          // 承認通知
          try {
            const mySnap = await getDoc(doc(db, "profiles", user.uid));
            const me = mySnap.exists() ? mySnap.data() : {};
            await addDoc(collection(db, "notifications", fromUid, "items"), {
              type: "friend-accepted", actorUid: user.uid,
              actorUsername: me.username || "",
              actorDisplayName: me.displayName || "",
              text: (me.displayName || me.username || "誰か") + " さんがフレンド申請を承認しました。",
              link: me.username
                ? "/profile/?u=" + encodeURIComponent(me.username) : "",
              read: false, createdAt: serverTimestamp()
            });
          } catch (e) { /* 通知失敗は無視 */ }
          msg.textContent = "フレンドになりました。";
          loadFriends(user);
        } catch (e) { showError(e); acceptBtn.disabled = false; }
      };
      const rejectBtn = document.createElement("button");
      rejectBtn.type = "button"; rejectBtn.textContent = "拒否する";
      rejectBtn.onclick = async () => {
        rejectBtn.disabled = true;
        try {
          await deleteDoc(d.ref);
          msg.textContent = "申請を拒否しました。";
          loadFriends(user);
        } catch (e) { showError(e); rejectBtn.disabled = false; }
      };
      li.append(acceptBtn, rejectBtn);
      reqList.appendChild(li);
    }
    for (const d of outgoing.docs) {
      const { text, prof } = await profileLabel(d.data().toUid);
      const li = friendItem(text, prof);
      const cancelBtn = document.createElement("button");
      cancelBtn.type = "button"; cancelBtn.textContent = "申請を取り下げる";
      cancelBtn.onclick = async () => {
        cancelBtn.disabled = true;
        try {
          await deleteDoc(d.ref);
          loadFriends(user);
        } catch (e) { showError(e); cancelBtn.disabled = false; }
      };
      li.appendChild(cancelBtn);
      outList.appendChild(li);
    }
    for (const d of friendsSnap.docs) {
      const otherUid = d.data().members.find((u) => u !== user.uid);
      const { text, prof } = await profileLabel(otherUid);
      const li = friendItem(text, prof);
      if (prof && prof.username) {
        const dmLink = document.createElement("a");
        dmLink.href = "../dm/?u=" + encodeURIComponent(prof.username);
        dmLink.textContent = "DM";
        dmLink.className = "dm-link";
        li.appendChild(dmLink);
      }
      const removeBtn = document.createElement("button");
      removeBtn.type = "button"; removeBtn.textContent = "フレンド解除";
      let armed = false;
      removeBtn.onclick = async () => {
        if (!armed) {
          armed = true;
          removeBtn.textContent = "本当に解除する（もう一度押す）";
          setTimeout(() => { armed = false; removeBtn.textContent = "フレンド解除"; }, 10000);
          return;
        }
        removeBtn.disabled = true;
        try {
          await deleteDoc(d.ref);
          await deleteFriendEdges(user.uid, otherUid);
          msg.textContent = "フレンドを解除しました。";
          loadFriends(user);
        } catch (e) { showError(e); removeBtn.disabled = false; }
      };
      li.appendChild(removeBtn);
      list.appendChild(li);
    }
  } catch (e) {
    document.getElementById("friendsEmpty").hidden = false;
    document.getElementById("friendsEmpty").textContent = "フレンド一覧を読み込めませんでした。";
  }
}

// ---- DM未読 ----
async function loadDmUnread(user) {
  const badge = document.getElementById("dmUnreadBadge");
  try {
    const snap = await getDocs(query(collection(db, "conversations"),
      where("members", "array-contains", user.uid), limit(100)));
    let unread = 0;
    for (const d of snap.docs) {
      const conv = d.data();
      if (!conv.lastMessageText || conv.lastSenderUid === user.uid) continue;
      const prefSnap = await getDoc(doc(db, "conversations", d.id, "prefs", user.uid))
        .catch(() => null);
      if (prefSnap && prefSnap.exists()
          && (prefSnap.data().muted || prefSnap.data().archived)) continue;
      const readSnap = await getDoc(doc(db, "conversations", d.id, "reads", user.uid))
        .catch(() => null);
      const readAt = readSnap && readSnap.exists() && readSnap.data().lastReadAt
        ? readSnap.data().lastReadAt.toMillis() : 0;
      const lastAt = conv.lastMessageAt && conv.lastMessageAt.toMillis
        ? conv.lastMessageAt.toMillis() : 0;
      if (lastAt > readAt) unread++;
    }
    badge.hidden = unread === 0;
    badge.textContent = unread ? "未読 " + unread : "";
  } catch (e) { badge.hidden = true; }
}

// ---- ログイン履歴 ----
function shortUserAgent() {
  const ua = navigator.userAgent || "";
  let browser = "ブラウザ不明";
  if (/Edg\//.test(ua)) browser = "Edge";
  else if (/OPR\/|Opera/.test(ua)) browser = "Opera";
  else if (/Firefox\//.test(ua)) browser = "Firefox";
  else if (/Chrome\//.test(ua)) browser = "Chrome";
  else if (/Safari\//.test(ua)) browser = "Safari";
  let os = "OS不明";
  if (/Windows/.test(ua)) os = "Windows";
  else if (/iPhone|iPad|iPod/.test(ua)) os = "iOS";
  else if (/Android/.test(ua)) os = "Android";
  else if (/Mac OS X|Macintosh/.test(ua)) os = "macOS";
  else if (/Linux/.test(ua)) os = "Linux";
  return (browser + " / " + os).slice(0, 120);
}
// ログイン操作の実行中フラグ。onAuthStateChanged 側の既存セッション登録と
// 競合して「新しい端末」判定がずれないよう、ログイン操作中はそちらを止める。
let loginInProgress = false;
// ---- ログイン通知（新しい端末のみ） ----
// fresh なログインでは毎回新しいセッションが作られるため、セッション作成だけでは
// 「新しい端末」とは言えない。ログイン前にこのブラウザへセッションIDが無く、
// かつ既知端末フラグも無い場合だけを新しい端末として通知する。
// 既知端末フラグはログアウト後も残るので、同じブラウザでの再ログインでは送らない。
function loginDeviceKnownKey(uid) { return "yukimalid-login-device-known-" + uid; }
function isLoginDeviceKnown(uid) {
  try { return localStorage.getItem(loginDeviceKnownKey(uid)) === "1"; }
  catch (e) { return false; }
}
function markLoginDeviceKnown(uid) {
  try { localStorage.setItem(loginDeviceKnownKey(uid), "1"); } catch (e) { /* 無視 */ }
}
let loginNotifyGuard = { uid: "", at: 0 };
function notifyLoginIfNewDevice(user, method, hadSessionId) {
  const known = isLoginDeviceKnown(user.uid);
  markLoginDeviceKnown(user.uid);
  if (hadSessionId || known) return;
  const now = Date.now();
  if (loginNotifyGuard.uid === user.uid && now - loginNotifyGuard.at < 60000) return;
  loginNotifyGuard = { uid: user.uid, at: now };
  // fire-and-forget。失敗してもログインは止めない。
  (async () => {
    try {
      // 設定が明示的にOFFの場合だけ送らない（既定ON）。読めない場合は
      // サーバー側の判定に任せて送る。
      const snap = await getDoc(doc(db, "users", user.uid)).catch(() => null);
      if (snap && snap.exists() && snap.data().loginEmailNotify === false) return;
      const idToken = await user.getIdToken();
      await fetch(BOT_API_URL, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify({
          action: "notifyLogin", idToken,
          deviceLabel: shortUserAgent().slice(0, 120), method
        })
      });
    } catch (e) { /* 通知の失敗は無視する */ }
  })();
}
// 記録に失敗してもログイン自体は止めない。IPアドレスは記録しない。
async function recordLogin(user, method) {
  const hadSessionId = !!currentSessionId(user.uid);
  await ensureSessionDetailed(db, user, method, true);
  notifyLoginIfNewDevice(user, method, hadSessionId);
  startGuardAndSessions(user);
  try {
    await addDoc(collection(db, "loginHistory", user.uid, "entries"), {
      at: serverTimestamp(), ua: shortUserAgent(), method
    });
  } catch (e) { /* 履歴記録の失敗は無視する */ }
}
async function loadLoginHistory(user) {
  const list = document.getElementById("loginHistoryList");
  const empty = document.getElementById("loginHistoryEmpty");
  list.textContent = "";
  try {
    const snap = await getDocs(query(
      collection(db, "loginHistory", user.uid, "entries"),
      orderBy("at", "desc"), limit(20)));
    empty.hidden = !snap.empty;
    const methodNames = { password: "メール／パスワード", "email-code": "メールコード", google: "Google", github: "GitHub" };
    snap.forEach((d) => {
      const v = d.data();
      const li = document.createElement("li");
      const when = v.at && v.at.toDate ? v.at.toDate().toLocaleString("ja-JP") : "日時不明";
      li.textContent = when + " ・ " + (methodNames[v.method] || v.method || "不明")
        + " ・ " + (v.ua || "");
      list.appendChild(li);
    });
  } catch (e) {
    empty.hidden = false;
    empty.textContent = "ログイン履歴を読み込めませんでした。";
  }
}

document.getElementById("googleBtn").onclick = async () => {
  msg.textContent = "";
  try {
    loginInProgress = true;
    const cred = await signInWithPopup(auth, new GoogleAuthProvider());
    await recordLogin(cred.user, "google");
  } catch (e) { showError(e); }
  finally { loginInProgress = false; }
};

const email = () => document.getElementById("email").value.trim();
const password = () => document.getElementById("password").value;

// ---- ログイン方法の選択（パスワード／メールコード） ----
// メールコード方式は、コード確認成功時にメールコード側Apps Scriptが
// 署名付きチケットを返し、それを管理API（Bot API相乗り）の
// issueCustomToken でカスタムトークンに交換してログインを完了します
// （パスワード不要）。チケットが無い／交換に失敗した場合は、従来どおり
// コード確認後にパスワード入力でログインする方式へフォールバックします。
// コード確認済みの状態は sessionStorage にメールアドレスと期限（10分）で
// 保持し、同じメールアドレスでのログイン時にのみ有効とします。
// これはフロント側の案内・強制であり、APIを直接叩く経路までは防げません
// （パスワード自体は従来どおり Firebase が検証します）。
const EMAIL_LOGIN_CODE_VERIFIED_KEY = "yukimalid-email-login-code-verified";
const EMAIL_LOGIN_CODE_TTL_MS = 10 * 60 * 1000;

function setLoginMethod(method) {
  const isCode = method === "code";
  document.getElementById("passwordLoginBox").hidden = isCode;
  document.getElementById("emailCodeLoginBox").hidden = !isCode;
  const passwordTab = document.getElementById("loginMethodPasswordTab");
  const codeTab = document.getElementById("loginMethodCodeTab");
  passwordTab.classList.toggle("is-active", !isCode);
  codeTab.classList.toggle("is-active", isCode);
  passwordTab.setAttribute("aria-selected", String(!isCode));
  codeTab.setAttribute("aria-selected", String(isCode));
}
document.getElementById("loginMethodPasswordTab").onclick = () => setLoginMethod("password");
document.getElementById("loginMethodCodeTab").onclick = () => setLoginMethod("code");

function storeEmailLoginCodeVerified(addr) {
  try {
    sessionStorage.setItem(EMAIL_LOGIN_CODE_VERIFIED_KEY, JSON.stringify({
      email: addr.trim().toLowerCase(),
      expiresAt: Date.now() + EMAIL_LOGIN_CODE_TTL_MS
    }));
  } catch (e) { /* 保存できない環境では、その場の表示のみで進めます */ }
}
function clearEmailLoginCodeVerified() {
  try { sessionStorage.removeItem(EMAIL_LOGIN_CODE_VERIFIED_KEY); } catch (e) { /* 無視 */ }
}
// 現在のメール入力に対してコード確認が有効かどうかを返します。
// 期限切れの記録はここで消します。
function emailLoginCodeVerifiedFor(addr) {
  try {
    const raw = sessionStorage.getItem(EMAIL_LOGIN_CODE_VERIFIED_KEY);
    if (!raw) return false;
    const rec = JSON.parse(raw);
    if (!rec || typeof rec.expiresAt !== "number" || Date.now() > rec.expiresAt) {
      clearEmailLoginCodeVerified();
      return false;
    }
    return rec.email === addr.trim().toLowerCase();
  } catch (e) { return false; }
}
// 再読み込み時に、期限内のコード確認があればパスワード欄を復元します。
(function restoreEmailLoginCodeState() {
  try {
    const raw = sessionStorage.getItem(EMAIL_LOGIN_CODE_VERIFIED_KEY);
    if (!raw) return;
    const rec = JSON.parse(raw);
    if (!rec || typeof rec.expiresAt !== "number" || Date.now() > rec.expiresAt) {
      clearEmailLoginCodeVerified();
      return;
    }
    if (rec.email) document.getElementById("email").value = rec.email;
    setLoginMethod("code");
    document.getElementById("loginCodePasswordBox").hidden = false;
    document.getElementById("loginCodeMsg").textContent =
      "コードの確認が完了しています。10分以内にパスワードを入力して「ログイン」を押してください。";
  } catch (e) { /* 復元できない場合は通常表示のままにします */ }
})();

// 未ログイン用（idTokenなし）のメールコードAPIを呼びます。
async function preloginEmailCodeApi(action, extra) {
  if (!EMAIL_CODE_API_URL) return null;
  const res = await fetch(EMAIL_CODE_API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(Object.assign({ action }, extra || {}))
  });
  return res.json();
}

// コード確認チケットを管理APIでカスタムトークンに交換してログインします。
// 失敗時は例外を投げ、呼び出し側でパスワード入力へフォールバックします。
async function loginWithTicket(ticket) {
  const res = await fetch(BOT_API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action: "issueCustomToken", ticket })
  });
  const data = await res.json().catch(() => null);
  if (!data || !data.ok || !data.customToken) {
    throw new Error((data && data.message) || "ログインできませんでした。");
  }
  return signInWithCustomToken(auth, data.customToken);
}

document.getElementById("sendLoginCodeBtn").onclick = async () => {
  const codeMsg = document.getElementById("loginCodeMsg");
  const addr = email();
  msg.textContent = "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) {
    codeMsg.textContent = "メールアドレスの形式をご確認ください。";
    return;
  }
  const btn = document.getElementById("sendLoginCodeBtn");
  btn.disabled = true;
  codeMsg.textContent = "コードを送信しています…";
  try {
    const data = await preloginEmailCodeApi("sendLoginCode", { email: addr });
    codeMsg.textContent = (data && data.message) ||
      "コードの送信に失敗しました。時間をおいてお試しください。";
    // 送信済み（クールダウン中を含む）の場合は、届いたコードを入力できるようにします。
    if (data && (data.ok || data.error === "cooldown")) {
      document.getElementById("loginCodeVerifyBox").hidden = false;
      document.getElementById("loginCode").focus();
    }
  } catch (e) {
    codeMsg.textContent = "通信に失敗しました。接続をご確認ください。";
  } finally {
    btn.disabled = false;
  }
};

document.getElementById("verifyLoginCodeBtn").onclick = async () => {
  const codeMsg = document.getElementById("loginCodeMsg");
  const addr = email();
  const code = document.getElementById("loginCode").value.trim();
  msg.textContent = "";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(addr)) {
    codeMsg.textContent = "メールアドレスの形式をご確認ください。";
    return;
  }
  if (!/^[0-9]{6}$/.test(code)) {
    codeMsg.textContent = "6桁の数字を入力してください。";
    return;
  }
  const btn = document.getElementById("verifyLoginCodeBtn");
  btn.disabled = true;
  codeMsg.textContent = "コードを確認しています…";
  try {
    const data = await preloginEmailCodeApi("verifyLoginCode", { email: addr, code });
    if (data && data.ok && data.verified) {
      storeEmailLoginCodeVerified(addr);
      // チケットがあればパスワードなしでログインを試みる。
      // 失敗しても下のパスワード入力へフォールバックする（壊さない）。
      if (data.ticket) {
        codeMsg.textContent = "コードの確認が完了しました。ログインしています…";
        loginInProgress = true;
        const cred = await loginWithTicket(data.ticket).catch(() => null);
        if (cred) {
          clearEmailLoginCodeVerified();
          // このセッションでメールコード確認を済ませているため、ログイン後の
          // 確認コードゲート（新端末・常時ON）で二重にコードを求めない。
          markCodePassed(cred.user.uid);
          await recordLogin(cred.user, "email-code");
          return;
        }
      }
      document.getElementById("loginCodePasswordBox").hidden = false;
      codeMsg.textContent =
        "コードの確認が完了しました。パスワードを入力して「ログイン」を押してください。";
      document.getElementById("loginCodePassword").focus();
    } else {
      // 期限切れ・試行上限・コードなしの場合は、再送信からやり直していただきます。
      if (data && (data.error === "expired" || data.error === "no-code" ||
                   data.error === "too-many-attempts")) {
        clearEmailLoginCodeVerified();
        document.getElementById("loginCodePasswordBox").hidden = true;
      }
      codeMsg.textContent = (data && data.message) ||
        "コードの確認に失敗しました。コードを再送信してください。";
    }
  } catch (e) {
    codeMsg.textContent = "通信に失敗しました。接続をご確認ください。";
  } finally {
    btn.disabled = false;
    loginInProgress = false;
  }
};

// コード確認後にメールアドレスを変更した場合は、その場で再送信を案内します。
document.getElementById("email").addEventListener("input", () => {
  const box = document.getElementById("loginCodePasswordBox");
  if (box.hidden) return;
  if (!emailLoginCodeVerifiedFor(email())) {
    document.getElementById("loginCodeMsg").textContent =
      "メールアドレスがコード確認時と一致しません。変更後のアドレスでコードを再送信してください。";
  }
});

document.getElementById("loginBtn").onclick = async () => {
  msg.textContent = "";
  try {
    loginInProgress = true;
    const cred = await signInWithEmailAndPassword(auth, email(), password());
    await recordLogin(cred.user, "password");
  } catch (e) { showError(e); }
  finally { loginInProgress = false; }
};

document.getElementById("loginCodeLoginBtn").onclick = async () => {
  const codeMsg = document.getElementById("loginCodeMsg");
  msg.textContent = "";
  const addr = email();
  if (!emailLoginCodeVerifiedFor(addr)) {
    // 期限切れ、またはコード確認したメールアドレスと一致しない場合です。
    clearEmailLoginCodeVerified();
    document.getElementById("loginCodePasswordBox").hidden = true;
    document.getElementById("loginCodeVerifyBox").hidden = false;
    codeMsg.textContent =
      "コード確認の有効期限が切れているか、メールアドレスが一致しません。" +
      "お手数ですが、コードを再送信して確認し直してください。";
    return;
  }
  const pw = document.getElementById("loginCodePassword").value;
  if (!pw) { codeMsg.textContent = "パスワードを入力してください。"; return; }
  const btn = document.getElementById("loginCodeLoginBtn");
  btn.disabled = true;
  try {
    loginInProgress = true;
    const cred = await signInWithEmailAndPassword(auth, addr, pw);
    clearEmailLoginCodeVerified();
    // このセッションでメールコード確認を済ませているため、ログイン後の
    // 確認コードゲート（新端末・常時ON）で二重にコードを求めません。
    // メール未確認アカウントの確認ゲートは従来どおり表示されます。
    markCodePassed(cred.user.uid);
    await recordLogin(cred.user, "email-code");
  } catch (e) {
    showError(e);
    codeMsg.textContent = "ログインできませんでした。パスワードをご確認ください。";
  } finally {
    btn.disabled = false;
    loginInProgress = false;
  }
};

document.getElementById("registerBtn").onclick = async () => {
  msg.textContent = "";
  try {
    loginInProgress = true;
    const cred = await createUserWithEmailAndPassword(auth, email(), password());
    await ensureSession(db, cred.user, "password", true);
    // 登録した端末は既知として記録し、次回ログインで通知しない。
    markLoginDeviceKnown(cred.user.uid);
    startGuardAndSessions(cred.user);
    await sendEmailVerification(cred.user);
    msg.textContent = "登録しました。確認メールを送信しましたので、メールをご確認ください。";
  } catch (e) { showError(e); }
  finally { loginInProgress = false; }
};

document.getElementById("verifyBtn").onclick = async () => {
  msg.textContent = "";
  try {
    await sendEmailVerification(auth.currentUser);
    msg.textContent = "確認メールを送信しました。メールをご確認ください。";
  } catch (e) { showError(e); }
};


document.getElementById("githubBtn").onclick = async () => {
  msg.textContent = "";
  try {
    loginInProgress = true;
    const cred = await signInWithPopup(auth, new GithubAuthProvider());
    await recordLogin(cred.user, "github");
  } catch (e) { showError(e); }
  finally { loginInProgress = false; }
};

// ---- パスワード再設定（ログイン画面） ----
document.getElementById("forgotBtn").onclick = () => {
  const box = document.getElementById("resetBox");
  box.hidden = !box.hidden;
  if (!box.hidden) {
    document.getElementById("resetEmail").value = email();
    document.getElementById("resetEmail").focus();
  }
};
document.getElementById("resetBtn").onclick = async () => {
  msg.textContent = "";
  const addr = document.getElementById("resetEmail").value.trim();
  if (!addr) { msg.textContent = "メールアドレスを入力してください。"; return; }
  try {
    await sendPasswordResetEmail(auth, addr);
    msg.textContent = "登録がある場合は、再設定用のメールを送信しました。メールをご確認ください。";
  } catch (e) { showError(e); }
};

// ---- メール確認の再確認 ----
document.getElementById("verifyReloadBtn").onclick = async () => {
  msg.textContent = "";
  try {
    await reload(auth.currentUser);
    if (auth.currentUser.emailVerified) {
      msg.textContent = "メールアドレスの確認が完了しました。";
      location.reload();
    } else {
      msg.textContent = "まだ確認が完了していないようです。メールのリンクを開いてから、もう一度押してください。";
    }
  } catch (e) { showError(e); }
};


// ---- 6桁メール確認コード ----
async function emailCodeApi(action, extra) {
  const user = auth.currentUser;
  if (!user || !EMAIL_CODE_API_URL) return null;
  const idToken = await user.getIdToken();
  const res = await fetch(EMAIL_CODE_API_URL, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify(Object.assign({ action, idToken }, extra || {}))
  });
  return res.json();
}
function showCodeVerified() {
  document.getElementById("verifyBox").hidden = true;
  const ok = document.getElementById("verifiedOk");
  ok.hidden = false;
  ok.textContent = "✓ メールアドレスは確認済みです。";
}

// ---- 確認コードゲート（新規登録必須／新端末／常時ON） ----
// IPは取得・記録しない。新端末判定は localStorage の既知端末フラグと
// 既存セッション（sessions）の有無で行う。
let codeGateMode = null; // "verify"（メール未確認）| "login"（ログイン認証）| null
function knownDeviceKey(uid) { return "yukimalid-known-device-" + uid; }
function codeOkKey(uid) { return "yukimalid-code-ok-" + uid; }
function isKnownDevice(uid) {
  try { return localStorage.getItem(knownDeviceKey(uid)) === "1"; } catch (e) { return false; }
}
function markKnownDevice(uid) {
  try { localStorage.setItem(knownDeviceKey(uid), "1"); } catch (e) { /* 無視 */ }
}
function codePassedThisSession(uid) {
  try { return sessionStorage.getItem(codeOkKey(uid)) === "1"; } catch (e) { return false; }
}
function markCodePassed(uid) {
  try { sessionStorage.setItem(codeOkKey(uid), "1"); } catch (e) { /* 無視 */ }
  markKnownDevice(uid);
}
function setCodeGate(mode, reason) {
  codeGateMode = mode;
  const loggedIn = document.getElementById("loggedIn");
  const gate = document.getElementById("codeGateBox");
  if (mode) {
    loggedIn.classList.add("gated");
    gate.hidden = false;
    document.getElementById("codeGateReason").textContent = reason;
    document.getElementById("verifyBox").hidden = false;
    document.getElementById("emailCodeBox").hidden = false;
    document.getElementById("verifiedOk").hidden = true;
  } else {
    loggedIn.classList.remove("gated");
    gate.hidden = true;
  }
}
async function refreshEmailCodeStatus(user) {
  const box = document.getElementById("emailCodeBox");
  if (!EMAIL_CODE_API_URL) { box.hidden = true; setCodeGate(null); return; }
  let verified = !!user.emailVerified;
  try {
    const data = await emailCodeApi("status");
    if (data && data.ok) verified = !!data.verified;
  } catch (e) { /* 判定不能時は下のロックアウト回避に従う */ }

  // 1. メール未確認（新規登録直後を含む）は必須ゲート。
  //    リンク方式の確認もゲート内で使える。
  if (!verified) {
    document.getElementById("verified").textContent =
      "⚠ メールアドレスの確認が完了するまで、他の機能は使えません。6桁の確認コード、または確認メール内のリンクで確認してください。";
    setCodeGate("verify",
      "メールアドレスの確認が必要です。確認コードを送信して、届いた6桁の数字を入力してください。");
    return;
  }
  showCodeVerified();
  if (codePassedThisSession(user.uid)) { setCodeGate(null); return; }

  // 2. 常時ON設定／新端末判定。判定材料が取れない場合は
  //    ロックアウト回避のためゲートしない。
  let always = false;
  try {
    const snap = await getDoc(doc(db, "profiles", user.uid));
    always = !!(snap.exists() && snap.data().emailCodeAlways);
  } catch (e) { setCodeGate(null); return; }
  if (always) {
    document.getElementById("verified").textContent =
      "設定により、ログインのたびに確認コード認証が必要です。";
    setCodeGate("login",
      "「常にログイン時に確認コード認証」がONのため、確認コードの入力が必要です。");
    return;
  }
  if (!isKnownDevice(user.uid)) {
    let others = null;
    try {
      const rows = await listSessions(db, user.uid);
      const mine = currentSessionId(user.uid);
      others = rows.filter((r) => !r.revoked && r.id !== mine).length;
    } catch (e) { others = null; }
    if (others === null) { setCodeGate(null); return; }
    if (others > 0) {
      document.getElementById("verified").textContent =
        "いつもと違う端末からのログインのため、確認コード認証が必要です。";
      setCodeGate("login",
        "いつもと違う端末からのログインです。確認コードを送信して、届いた6桁の数字を入力してください。");
      return;
    }
    // 既存セッションがない初回端末は要求せず、既知端末として記録する
    markKnownDevice(user.uid);
  }
  setCodeGate(null);
}
document.getElementById("sendCodeBtn").onclick = async () => {
  const codeMsg = document.getElementById("emailCodeMsg");
  codeMsg.textContent = "送信しています…";
  try {
    const data = await emailCodeApi(codeGateMode === "login" ? "sendLogin" : "send");
    if (data && data.alreadyVerified && codeGateMode !== "login") {
      markCodePassed(auth.currentUser.uid);
      setCodeGate(null);
      showCodeVerified();
      return;
    }
    codeMsg.textContent = (data && data.message) || "送信に失敗しました。時間をおいてお試しください。";
    if (data && data.ok) document.getElementById("emailCode").focus();
  } catch (e) {
    codeMsg.textContent = "通信に失敗しました。接続を確認してください。";
  }
};
document.getElementById("verifyCodeBtn").onclick = async () => {
  const codeMsg = document.getElementById("emailCodeMsg");
  const code = document.getElementById("emailCode").value.trim();
  if (!/^[0-9]{6}$/.test(code)) { codeMsg.textContent = "6桁の数字を入力してください。"; return; }
  codeMsg.textContent = "確認しています…";
  try {
    const data = await emailCodeApi(
      codeGateMode === "login" ? "verifyLogin" : "verify", { code });
    if (data && data.ok && data.verified) {
      codeMsg.textContent = data.message || "確認が完了しました。";
      markCodePassed(auth.currentUser.uid);
      setCodeGate(null);
      showCodeVerified();
    } else {
      codeMsg.textContent = (data && data.message) || "確認に失敗しました。";
    }
  } catch (e) {
    codeMsg.textContent = "通信に失敗しました。接続を確認してください。";
  }
};

// ---- パスワード変更 ----
document.getElementById("changePasswordBtn").onclick = async () => {
  msg.textContent = "";
  const user = auth.currentUser;
  const current = document.getElementById("currentPassword").value;
  const next = document.getElementById("newPassword").value;
  const confirm = document.getElementById("newPasswordConfirm").value;
  if (!current) { msg.textContent = "現在のパスワードを入力してください。"; return; }
  if (next.length < 6) { msg.textContent = "新しいパスワードは6文字以上にしてください。"; return; }
  if (next !== confirm) { msg.textContent = "新しいパスワードと確認入力が一致しません。"; return; }
  try {
    const cred = EmailAuthProvider.credential(user.email, current);
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, next);
    document.getElementById("currentPassword").value = "";
    document.getElementById("newPassword").value = "";
    document.getElementById("newPasswordConfirm").value = "";
    msg.textContent = "パスワードを変更しました。";
  } catch (e) { showError(e); }
};

// ---- アカウント連携 ----
const PROVIDERS = [
  { id: "password", name: "メール／パスワード" },
  { id: "google.com", name: "Google" },
  { id: "github.com", name: "GitHub" }
];
function refreshProviders(user) {
  const linked = new Set((user.providerData || []).map((v) => v.providerId));
  document.getElementById("providersText").textContent =
    "連携中: " + PROVIDERS.filter((v) => linked.has(v.id)).map((v) => v.name).join("、");
  document.getElementById("linkGoogleBtn").hidden = linked.has("google.com");
  document.getElementById("linkGithubBtn").hidden = linked.has("github.com");
  document.getElementById("unlinkGoogleBtn").hidden = !linked.has("google.com");
  document.getElementById("unlinkGithubBtn").hidden = !linked.has("github.com");
  const hasPassword = linked.has("password");
  document.getElementById("passwordFields").hidden = !hasPassword;
  document.getElementById("passwordNote").textContent = hasPassword
    ? "現在のパスワードで本人確認をしてから変更します。"
    : "このアカウントにはパスワードが設定されていません（Google／GitHubログインのみ）。パスワードはログイン画面の「パスワードを忘れた方はこちら」から設定できます。";
}
async function linkProvider(provider) {
  msg.textContent = "";
  try {
    await linkWithPopup(auth.currentUser, provider);
    await reload(auth.currentUser);
    refreshProviders(auth.currentUser);
    msg.textContent = "アカウントを連携しました。";
  } catch (e) { showError(e); }
}
document.getElementById("linkGoogleBtn").onclick = () => linkProvider(new GoogleAuthProvider());
document.getElementById("linkGithubBtn").onclick = () => linkProvider(new GithubAuthProvider());
function armUnlink(btnId, providerId, label) {
  let armed = false;
  document.getElementById(btnId).onclick = async (ev) => {
    const user = auth.currentUser;
    if ((user.providerData || []).length <= 1) {
      msg.textContent = "最後のログイン方法は解除できません。先に別の方法を連携してください。";
      return;
    }
    if (!armed) {
      armed = true;
      ev.currentTarget.textContent = label + "連携を本当に解除する（もう一度押す）";
      setTimeout(() => {
        armed = false;
        document.getElementById(btnId).textContent = label + "連携を解除する";
      }, 10000);
      return;
    }
    armed = false;
    ev.currentTarget.textContent = label + "連携を解除する";
    msg.textContent = "";
    try {
      await unlink(user, providerId);
      await reload(user);
      refreshProviders(user);
      msg.textContent = label + "連携を解除しました。";
    } catch (e) { showError(e); }
  };
}
armUnlink("unlinkGoogleBtn", "google.com", "Google");
armUnlink("unlinkGithubBtn", "github.com", "GitHub");

// ---- テーマ色プリセット / 背景画像 ----
const THEME_PRESETS = ["#1d9bf0", "#16a34a", "#db2777", "#ea580c", "#7c3aed", "#0891b2", "#ca8a04", "#111827"];
{
  const wrap = document.getElementById("themePresets");
  THEME_PRESETS.forEach((color) => {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "theme-preset";
    b.style.background = color;
    b.title = color;
    b.setAttribute("aria-label", "テーマ色 " + color);
    b.onclick = () => { document.getElementById("themeColor").value = color; };
    wrap.appendChild(b);
  });
}
let backgroundRemoved = false;
document.getElementById("backgroundRemoveBtn").onclick = (ev) => {
  backgroundRemoved = true;
  document.getElementById("backgroundFile").value = "";
  document.getElementById("backgroundPreview").hidden = true;
  ev.currentTarget.hidden = true;
  msg.textContent = "背景画像は「プロフィールを保存する」を押すと削除されます。";
};
document.getElementById("backgroundFile").addEventListener("change", (ev) => {
  const file = ev.target.files[0];
  if (!file) return;
  backgroundRemoved = false;
  const img = document.getElementById("backgroundPreview");
  img.src = URL.createObjectURL(file);
  img.hidden = false;
  document.getElementById("backgroundRemoveBtn").hidden = false;
});
async function readBackgroundData(file) {
  if (file.type === "image/gif") {
    if (file.size > 140 * 1024) throw new Error("background-gif-too-large");
    return await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
  }
  const bitmap = await createImageBitmap(file);
  // 幅1200px程度まで縮小し、Firestoreの上限に配慮して数百KB以内に収める
  let width = Math.min(1200, bitmap.width);
  for (let attempt = 0; attempt < 6; attempt++) {
    const height = Math.max(1, Math.round(bitmap.height * width / bitmap.width));
    const canvas = document.createElement("canvas");
    canvas.width = width; canvas.height = height;
    canvas.getContext("2d").drawImage(bitmap, 0, 0, width, height);
    const data = canvas.toDataURL("image/jpeg", 0.8 - attempt * 0.1);
    if (data.length <= 400000) return data;
    width = Math.round(width * 0.75);
  }
  throw new Error("background-too-large");
}

const RESERVED = new Set(["admin","support","official","yukimal-official","yukimal_id","system","moderator","staff"]);

document.getElementById("claimUsernameBtn").onclick = async () => {
  msg.textContent = "";
  const user = auth.currentUser;
  const username = document.getElementById("username").value.trim();
  const lower = username.toLowerCase();
  if (!/^[A-Za-z0-9_]{3,20}$/.test(username)) {
    msg.textContent = "ユーザー名は英数字と _ の3〜20文字にしてください。"; return;
  }
  if (RESERVED.has(lower)) {
    msg.textContent = "そのユーザー名は使えません。"; return;
  }
  try {
    await runTransaction(db, async (tx) => {
      const nameRef = doc(db, "usernames", lower);
      const profileRef = doc(db, "profiles", user.uid);
      const [nameSnap, profileSnap] = await Promise.all([tx.get(nameRef), tx.get(profileRef)]);
      if (nameSnap.exists()) throw new Error("username-taken");
      if (profileSnap.exists() && profileSnap.data().username) throw new Error("already-has-username");
      tx.set(nameRef, { uid: user.uid, createdAt: serverTimestamp() });
      tx.set(profileRef, {
        username, usernameLower: lower,
        displayName: user.displayName || username,
        displayNameLower: (user.displayName || username).toLowerCase(),
        bio: "", iconData: "", isDeveloper: false, isBot: false, botLanguage: "javascript",
        isPrivate: false, showOnline: true, showFriends: true, links: {},
        dmFrom: "everyone", friendRequestsFrom: "everyone", groupInviteFrom: "everyone", emailCodeAlways: false,
        createdAt: serverTimestamp(), updatedAt: serverTimestamp()
      });
    });
    msg.textContent = "ユーザー名を登録しました。";
    location.reload();
  } catch (e) {
    if (e.message === "username-taken") msg.textContent = "そのユーザー名は既に使われています。";
    else if (e.message === "already-has-username") msg.textContent = "既にユーザー名が登録されています。";
    else showError(e);
  }
};

document.getElementById("profileBtn").onclick = async () => {
  msg.textContent = "";
  try {
    const user = auth.currentUser;
    const links = {};
    for (const [key, id] of LINK_FIELDS) {
      const v = document.getElementById(id).value.trim();
      if (!validLinkUrl(v)) {
        msg.textContent = "リンクは https:// で始まる正しいURLにしてください。";
        return;
      }
      if (v) links[key] = v;
    }
    const displayName = document.getElementById("displayName").value.trim().slice(0, 40);
    const patch = {
      displayName,
      displayNameLower: displayName.toLowerCase(),
      bio: document.getElementById("bio").value.trim().slice(0, 300),
      isDeveloper: document.getElementById("isDeveloper").checked,
      isBot: document.getElementById("isBot").checked,
      botLanguage: document.getElementById("botLanguage").value,
      botCommands: sanitizeBotCommands(botCommands),
      isPrivate: document.getElementById("isPrivate").checked,
      showOnline: document.getElementById("showOnline").checked,
      showFriends: document.getElementById("showFriends").checked,
      dmFrom: document.getElementById("dmFrom").value,
      friendRequestsFrom: document.getElementById("friendRequestsFrom").value,
      groupInviteFrom: document.getElementById("groupInviteFrom").value,
      emailCodeAlways: document.getElementById("emailCodeAlways").checked,
      links,
      themeColor: document.getElementById("themeColor").value,
      updatedAt: serverTimestamp()
    };
    const file = document.getElementById("iconFile").files[0];
    if (file) {
      if (file.type === "image/gif") {
        if (file.size > 140 * 1024) {
          msg.textContent = "GIFアイコンは140KB以下にしてください。";
          return;
        }
        patch.iconData = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(file);
        });
      } else {
        const bitmap = await createImageBitmap(file);
        const canvas = document.createElement("canvas");
        canvas.width = 128; canvas.height = 128;
        canvas.getContext("2d").drawImage(bitmap, 0, 0, 128, 128);
        patch.iconData = canvas.toDataURL("image/jpeg", 0.8);
      }
      // サポート側の既存表示用にも複製する。正は profiles。
      await setDoc(doc(db, "users", user.uid), { iconData: patch.iconData }, { merge: true });
    }
    const bgFile = document.getElementById("backgroundFile").files[0];
    if (bgFile) {
      try { patch.backgroundData = await readBackgroundData(bgFile); }
      catch (e) {
        if (e.message === "background-gif-too-large") {
          msg.textContent = "GIFの背景画像は140KB以下にしてください。"; return;
        }
        if (e.message === "background-too-large") {
          msg.textContent = "背景画像が大きすぎます。別の画像をお試しください。"; return;
        }
        throw e;
      }
    } else if (backgroundRemoved) {
      patch.backgroundData = "";
    }
    await setDoc(doc(db, "profiles", user.uid), patch, { merge: true });
    // ロール同期: user <-> bot のみ（admin/moderatorは変えない）
    // メンションのメール通知設定は非公開の users ドキュメント側に保存する
    // （既定OFF。公開プロフィールには置かない）。
    let notifySettingsSaved = true;
    try {
      const mentionEmailNotify =
        document.getElementById("mentionEmailNotify").checked;
      const loginEmailNotify =
        document.getElementById("loginEmailNotify").checked;
      const userSnap = await getDoc(doc(db, "users", user.uid)).catch(() => null);
      const role = userSnap && userSnap.exists() ? (userSnap.data().role || "user") : "user";
      if (role === "user" || role === "bot") {
        await setDoc(doc(db, "users", user.uid),
          { role: patch.isBot ? "bot" : "user", mentionEmailNotify, loginEmailNotify },
          { merge: true });
      } else {
        await setDoc(doc(db, "users", user.uid),
          { mentionEmailNotify, loginEmailNotify }, { merge: true });
      }
    } catch (e) { notifySettingsSaved = false; }
    if (!notifySettingsSaved) {
      msg.textContent = "プロフィールは保存しましたが、通知の設定を保存できませんでした。時間をおいてもう一度お試しください。";
      return;
    }
    await updateProfile(user, { displayName: patch.displayName || null });
    msg.textContent = "保存しました。";
    location.reload();
  } catch (e) { showError(e); }
};


// ---- Botアカウント（トークン発行・サンプルコード） ----
function botSampleCode(language) {
  const url = BOT_API_URL || "https://script.google.com/macros/s/XXXX/exec";
  const samples = {
    javascript: [
      "// Node.js 18+ / ブラウザ fetch",
      "const BOT_API_URL = \"" + url + "\";",
      "const TOKEN = process.env.YUKIMAL_BOT_TOKEN; // 発行したトークン",
      "",
      "async function bot(action, params) {",
      "  const res = await fetch(BOT_API_URL, {",
      "    method: \"POST\",",
      "    headers: { \"Content-Type\": \"text/plain;charset=utf-8\" },",
      "    body: JSON.stringify({ action, token: TOKEN, ...params })",
      "  });",
      "  return res.json();",
      "}",
      "",
      "console.log(await bot(\"verify\", {}));",
      "// DM送信（会話IDは dm_小さいuid_大きいuid）",
      "// console.log(await bot(\"sendDm\", { conversationId: \"dm_xxx_yyy\", text: \"こんにちは！\" }));"
    ].join("\n"),
    python: [
      "# pip install requests",
      "import os, requests",
      "",
      "BOT_API_URL = \"" + url + "\"",
      "TOKEN = os.environ[\"YUKIMAL_BOT_TOKEN\"]  # 発行したトークン",
      "",
      "def bot(action, **params):",
      "    res = requests.post(BOT_API_URL, json={\"action\": action, \"token\": TOKEN, **params})",
      "    return res.json()",
      "",
      "print(bot(\"verify\"))",
      "# DM送信（会話IDは dm_小さいuid_大きいuid）",
      "# print(bot(\"sendDm\", conversationId=\"dm_xxx_yyy\", text=\"こんにちは！\"))"
    ].join("\n"),
    csharp: [
      "// .NET 6+",
      "using System.Net.Http.Json;",
      "",
      "var url = \"" + url + "\";",
      "var token = Environment.GetEnvironmentVariable(\"YUKIMAL_BOT_TOKEN\");",
      "using var http = new HttpClient();",
      "var res = await http.PostAsJsonAsync(url, new { action = \"verify\", token });",
      "Console.WriteLine(await res.Content.ReadAsStringAsync());",
      "// DM送信: new { action = \"sendDm\", token, conversationId = \"dm_xxx_yyy\", text = \"こんにちは！\" }"
    ].join("\n"),
    java: [
      "// Java 11+（標準HttpClient）",
      "var url = \"" + url + "\";",
      "var token = System.getenv(\"YUKIMAL_BOT_TOKEN\");",
      "var body = \"{\\\"action\\\":\\\"verify\\\",\\\"token\\\":\\\"\" + token + \"\\\"}\";",
      "var req = java.net.http.HttpRequest.newBuilder(java.net.URI.create(url))",
      "    .header(\"Content-Type\", \"text/plain;charset=utf-8\")",
      "    .POST(java.net.http.HttpRequest.BodyPublishers.ofString(body)).build();",
      "var res = java.net.http.HttpClient.newHttpClient()",
      "    .send(req, java.net.http.HttpResponse.BodyHandlers.ofString());",
      "System.out.println(res.body());"
    ].join("\n"),
    go: [
      "package main",
      "",
      "import (",
      "    \"bytes\"",
      "    \"encoding/json\"",
      "    \"fmt\"",
      "    \"io\"",
      "    \"net/http\"",
      "    \"os\"",
      ")",
      "",
      "func main() {",
      "    url := \"" + url + "\"",
      "    body, _ := json.Marshal(map[string]string{",
      "        \"action\": \"verify\",",
      "        \"token\":  os.Getenv(\"YUKIMAL_BOT_TOKEN\"),",
      "    })",
      "    res, err := http.Post(url, \"text/plain;charset=utf-8\", bytes.NewReader(body))",
      "    if err != nil { panic(err) }",
      "    defer res.Body.Close()",
      "    out, _ := io.ReadAll(res.Body)",
      "    fmt.Println(string(out))",
      "}"
    ].join("\n"),
    other: [
      "Bot API は HTTPS POST + JSON です。",
      "POST " + url,
      "Content-Type: text/plain;charset=utf-8",
      "",
      "{ \"action\": \"verify\", \"token\": \"発行したトークン\" }",
      "{ \"action\": \"sendDm\", \"token\": \"...\", \"conversationId\": \"dm_xxx_yyy\", \"text\": \"こんにちは！\" }",
      "{ \"action\": \"getProfile\", \"token\": \"...\", \"username\": \"yukimal\" }"
    ].join("\n")
  };
  return samples[language] || samples.javascript;
}
function refreshBotSettings() {
  const isBot = document.getElementById("isBot").checked;
  document.getElementById("botSettings").hidden = !isBot;
  document.getElementById("botSample").textContent =
    botSampleCode(document.getElementById("botLanguage").value);
}
document.getElementById("isBot").addEventListener("change", refreshBotSettings);
document.getElementById("botLanguage").addEventListener("change", refreshBotSettings);

// ---- Botスラッシュコマンド登録 ----
// profiles/{uid}.botCommands = [{ name, description }]（最大20件）。
// 追加・削除は画面上の状態だけを変え、「プロフィールを保存する」で保存する。
const BOT_COMMAND_MAX = 20;
const BOT_COMMAND_NAME_RE = /^[a-z0-9_-]{1,32}$/;
let botCommands = [];
function sanitizeBotCommands(list) {
  if (!Array.isArray(list)) return [];
  const seen = new Set();
  const out = [];
  for (const item of list) {
    if (!item || typeof item.name !== "string") continue;
    const name = item.name.trim().replace(/^\/+/, "").toLowerCase();
    if (!BOT_COMMAND_NAME_RE.test(name) || seen.has(name)) continue;
    seen.add(name);
    out.push({
      name,
      description: typeof item.description === "string"
        ? item.description.trim().slice(0, 100) : ""
    });
    if (out.length >= BOT_COMMAND_MAX) break;
  }
  return out;
}
function renderBotCommands() {
  const list = document.getElementById("botCommandsList");
  const empty = document.getElementById("botCommandsEmpty");
  const count = document.getElementById("botCommandsCount");
  if (!list) return;
  list.textContent = "";
  empty.hidden = botCommands.length > 0;
  count.textContent = "登録済み " + botCommands.length + " / " + BOT_COMMAND_MAX + " 件";
  botCommands.forEach((cmd, index) => {
    const li = document.createElement("li");
    const label = document.createElement("span");
    label.textContent = "/" + cmd.name + (cmd.description ? " — " + cmd.description : "");
    const btn = document.createElement("button");
    btn.type = "button";
    btn.textContent = "削除する";
    btn.onclick = () => {
      botCommands.splice(index, 1);
      renderBotCommands();
      document.getElementById("botCommandMsg").textContent =
        "削除しました。「プロフィールを保存する」を押すと反映されます。";
    };
    li.append(label, btn);
    list.appendChild(li);
  });
  document.getElementById("botCommandAddBtn").disabled =
    botCommands.length >= BOT_COMMAND_MAX;
}
function addBotCommand() {
  const nameInput = document.getElementById("botCommandName");
  const descInput = document.getElementById("botCommandDescription");
  const cmdMsg = document.getElementById("botCommandMsg");
  // 先頭の / と大文字は入力ミスとして吸収し、保存形式に正規化する。
  const name = nameInput.value.trim().replace(/^\/+/, "").toLowerCase();
  const description = descInput.value.trim();
  if (botCommands.length >= BOT_COMMAND_MAX) {
    cmdMsg.textContent = "コマンドは最大20件まで登録できます。";
    return;
  }
  if (!BOT_COMMAND_NAME_RE.test(name)) {
    cmdMsg.textContent =
      "コマンド名は半角英小文字・数字・_・- の1〜32文字にしてください（先頭の / は不要です）。";
    return;
  }
  if (description.length > 100) {
    cmdMsg.textContent = "説明は100文字以内にしてください。";
    return;
  }
  if (botCommands.some((c) => c.name === name)) {
    cmdMsg.textContent = "そのコマンド名は既に登録されています。";
    return;
  }
  botCommands.push({ name, description });
  nameInput.value = "";
  descInput.value = "";
  renderBotCommands();
  cmdMsg.textContent = "追加しました。「プロフィールを保存する」を押すと反映されます。";
  nameInput.focus();
}
document.getElementById("botCommandAddBtn").onclick = addBotCommand;
["botCommandName", "botCommandDescription"].forEach((id) => {
  document.getElementById(id).addEventListener("keydown", (e) => {
    if (e.key === "Enter") { e.preventDefault(); addBotCommand(); }
  });
});

async function sha256Hex(text) {
  const buf = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
async function loadBotTokenStatus(user) {
  const status = document.getElementById("botTokenStatus");
  const issueBtn = document.getElementById("botTokenIssueBtn");
  const disableBtn = document.getElementById("botTokenDisableBtn");
  try {
    const snap = await getDoc(doc(db, "bots", user.uid));
    const active = snap.exists() && snap.data().enabled === true;
    status.textContent = active
      ? "Botトークン: 発行済み（有効）。平文は再表示できません。"
      : "Botトークン: 未発行（または無効化済み）";
    issueBtn.textContent = active ? "Botトークンを再発行する（古いトークンは無効になります）"
                                  : "Botトークンを発行する";
    disableBtn.hidden = !active;
  } catch (e) {
    status.textContent = "Botトークン: 状態を確認できませんでした。";
  }
}
let botTokenArmed = false;
document.getElementById("botTokenIssueBtn").onclick = async () => {
  const user = auth.currentUser;
  if (!user) return;
  if (!document.getElementById("isBot").checked) {
    msg.textContent = "先に「Botにする」にチェックして、プロフィールを保存してください。";
    return;
  }
  const btn = document.getElementById("botTokenIssueBtn");
  if (!botTokenArmed) {
    botTokenArmed = true;
    btn.textContent = "本当に発行する（もう一度押す。古いトークンは無効になります）";
    setTimeout(() => { botTokenArmed = false; loadBotTokenStatus(user); }, 10000);
    return;
  }
  botTokenArmed = false;
  btn.disabled = true;
  try {
    const bytes = new Uint8Array(32);
    crypto.getRandomValues(bytes);
    const secret = btoa(String.fromCharCode(...bytes))
      .replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
    const token = "ykb_" + user.uid + "." + secret;
    // 保存するのはSHA-256ハッシュだけ。平文はこの画面で一度だけ表示する。
    await setDoc(doc(db, "bots", user.uid), {
      tokenHash: await sha256Hex(token),
      enabled: true,
      language: document.getElementById("botLanguage").value,
      updatedAt: serverTimestamp()
    }, { merge: true });
    document.getElementById("botTokenValue").value = token;
    document.getElementById("botTokenBox").hidden = false;
    msg.textContent = "Botトークンを発行しました。今すぐコピーして安全な場所に保存してください。";
    loadBotTokenStatus(user);
  } catch (e) { showError(e); }
  finally { btn.disabled = false; }
};
document.getElementById("botTokenCopyBtn").onclick = async () => {
  const value = document.getElementById("botTokenValue").value;
  if (!value) return;
  try {
    await navigator.clipboard.writeText(value);
    msg.textContent = "トークンをコピーしました。";
  } catch (e) {
    document.getElementById("botTokenValue").select();
    msg.textContent = "コピーできませんでした。選択したので手動でコピーしてください。";
  }
};
let botDisableArmed = false;
document.getElementById("botTokenDisableBtn").onclick = async () => {
  const user = auth.currentUser;
  if (!user) return;
  const btn = document.getElementById("botTokenDisableBtn");
  if (!botDisableArmed) {
    botDisableArmed = true;
    btn.textContent = "本当に無効化する（もう一度押す）";
    setTimeout(() => {
      botDisableArmed = false;
      btn.textContent = "Botトークンを無効化する";
    }, 10000);
    return;
  }
  botDisableArmed = false;
  btn.disabled = true;
  try {
    await deleteDoc(doc(db, "bots", user.uid));
    document.getElementById("botTokenBox").hidden = true;
    document.getElementById("botTokenValue").value = "";
    msg.textContent = "Botトークンを無効化しました。";
    loadBotTokenStatus(user);
  } catch (e) { showError(e); }
  finally { btn.disabled = false; }
};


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

async function loadAccount(user) {
  const profileSnap = await getDoc(doc(db, "profiles", user.uid)).catch(() => null);
  const profile = profileSnap && profileSnap.exists() ? profileSnap.data() : null;
  document.getElementById("usernameSetup").hidden = !!(profile && profile.username);
  document.getElementById("profileBox").hidden = !(profile && profile.username);
  if (profile && profile.username) {
    document.getElementById("publicId").textContent = "ID: @" + profile.username;
    document.getElementById("myProfileLink").href = "../profile/?u=" + encodeURIComponent(profile.username);
    renderProfileQr(document.getElementById("profileQrBox"), profile.username);
    document.getElementById("displayName").value = profile.displayName || "";
    document.getElementById("bio").value = profile.bio || "";
    document.getElementById("isDeveloper").checked = !!profile.isDeveloper;
    document.getElementById("isBot").checked = !!profile.isBot;
    document.getElementById("botLanguage").value = profile.botLanguage || "javascript";
    refreshBotSettings();
    botCommands = sanitizeBotCommands(profile.botCommands);
    renderBotCommands();
    loadBotTokenStatus(user);
    document.getElementById("isPrivate").checked = !!profile.isPrivate;
    document.getElementById("showOnline").checked = profile.showOnline !== false;
    document.getElementById("showFriends").checked = profile.showFriends !== false;
    document.getElementById("dmFrom").value = profile.dmFrom || "everyone";
    document.getElementById("friendRequestsFrom").value = profile.friendRequestsFrom || "everyone";
    document.getElementById("groupInviteFrom").value = profile.groupInviteFrom || "everyone";
    document.getElementById("emailCodeAlways").checked = !!profile.emailCodeAlways;
    // メンションのメール通知設定（users側・既定OFF）
    const usersSnap = await getDoc(doc(db, "users", user.uid)).catch(() => null);
    document.getElementById("mentionEmailNotify").checked =
      !!(usersSnap && usersSnap.exists() && usersSnap.data().mentionEmailNotify);
    // ログイン通知（users側・既定ON。falseのときだけOFF）
    document.getElementById("loginEmailNotify").checked =
      !(usersSnap && usersSnap.exists() && usersSnap.data().loginEmailNotify === false);
    const links = profile.links || {};
    LINK_FIELDS.forEach(([key, id]) => {
      document.getElementById(id).value = links[key] || "";
    });
    const reg = fmtDate(profile.createdAt);
    document.getElementById("registeredAt").textContent =
      reg ? "登録日: " + reg : "";
    if (/^#[0-9a-fA-F]{6}$/.test(profile.themeColor || "")) {
      document.getElementById("themeColor").value = profile.themeColor;
    }
    if (profile.backgroundData) {
      const preview = document.getElementById("backgroundPreview");
      preview.src = profile.backgroundData;
      preview.hidden = false;
      document.getElementById("backgroundRemoveBtn").hidden = false;
    }
    if (profile.iconData) {
      const icon = document.getElementById("icon");
      icon.src = profile.iconData; icon.hidden = false;
      document.getElementById("initialIcon").hidden = true;
    }
  }
  const modSnap = await getDoc(doc(db, "moderation", user.uid)).catch(() => null);
  if (modSnap && modSnap.exists()) {
    const m = modSnap.data();
    const until = m.until && m.until.toDate ? m.until.toDate() : (m.until ? new Date(m.until) : null);
    const expired = until && until <= new Date();
    const active = (m.status === "banned" || m.status === "restricted") && !expired;
    const warnCount = m.warningCount != null ? m.warningCount : (m.warnCount || 0);
    if (warnCount || active) {
      const scopeNames = { "support": "サポート", "store-post": "ゲーム投稿", "community": "コミュニティ" };
      const lines = [];
      if (active && m.status === "banned") lines.push("状態: BAN中（無期限）");
      else if (active) lines.push("状態: 制限中");
      else lines.push("状態: 警告のみ（現在制限はありません）");
      lines.push("警告: " + warnCount + "回");
      if (active) {
        const scopes = (m.scopes || []).map((v) => scopeNames[v] || v);
        lines.push("制限範囲: " + (scopes.length ? scopes.join("／") : "指定なし"));
        lines.push("期限: " + (m.status === "banned" ? "無期限"
          : (until ? until.toLocaleString("ja-JP") + " まで" : "未設定")));
      }
      lines.push("理由: " + (m.reason ? m.reason : "（理由の記載なし）"));
      document.getElementById("moderationBox").hidden = false;
      document.getElementById("moderationText").textContent = lines.join("\n");
    }
  }
}

document.getElementById("logoutBtn").onclick = async () => {
  if (auth.currentUser) {
    try { sessionStorage.removeItem(codeOkKey(auth.currentUser.uid)); } catch (e) { /* 無視 */ }
    await revokeOwnSession(db, auth.currentUser.uid);
  }
  await signOut(auth);
};

let deleteArmed = false;
document.getElementById("deleteBtn").onclick = async (ev) => {
  if (!deleteArmed) {
    deleteArmed = true;
    ev.currentTarget.textContent = "本当に削除する（もう一度押すと削除します）";
    msg.textContent = "アカウント削除は取り消せません。よければもう一度押してください。";
    setTimeout(() => {
      deleteArmed = false;
      document.getElementById("deleteBtn").textContent = "アカウントを削除する";
    }, 10000);
    return;
  }
  msg.textContent = "";
  try {
    await deleteUser(auth.currentUser);
    msg.textContent = "アカウントを削除しました。";
  } catch (e) { showError(e); }
};


// ---- ログインセッション管理 ----
let stopSessionGuard = null;
function startGuardAndSessions(user) {
  if (stopSessionGuard) { stopSessionGuard(); stopSessionGuard = null; }
  stopSessionGuard = startSessionGuard(auth, db, signOut, user);
  loadSessions(user);
}
function showSessionConfirm(text, onOk) {
  const overlay = document.createElement("div");
  overlay.className = "session-confirm-overlay";
  const box = document.createElement("div");
  box.className = "session-confirm-box";
  const p = document.createElement("p");
  p.textContent = text;
  const okBtn = document.createElement("button");
  okBtn.type = "button"; okBtn.textContent = "ログアウトさせる";
  const cancelBtn = document.createElement("button");
  cancelBtn.type = "button"; cancelBtn.textContent = "キャンセル";
  okBtn.onclick = async () => { overlay.remove(); await onOk(); };
  cancelBtn.onclick = () => overlay.remove();
  overlay.onclick = (e) => { if (e.target === overlay) overlay.remove(); };
  box.append(p, okBtn, cancelBtn);
  overlay.appendChild(box);
  document.body.appendChild(overlay);
}
async function loadSessions(user) {
  const list = document.getElementById("sessionsList");
  const empty = document.getElementById("sessionsEmpty");
  list.textContent = "";
  try {
    const rows = await listSessions(db, user.uid);
    const mine = currentSessionId(user.uid);
    const methodNames = { password: "メール／パスワード", google: "Google", github: "GitHub", existing: "既存ログイン" };
    let shown = 0;
    for (const row of rows) {
      if (row.revoked) continue;
      shown++;
      const li = document.createElement("li");
      const last = row.lastSeenAt && row.lastSeenAt.toDate
        ? row.lastSeenAt.toDate().toLocaleString("ja-JP") : "日時不明";
      const label = document.createElement("span");
      label.textContent = (row.ua || "端末不明") + " ・ "
        + (methodNames[row.method] || row.method || "不明")
        + " ・ 最終確認: " + last
        + (row.id === mine ? "（この端末）" : "");
      li.appendChild(label);
      if (row.id !== mine) {
        const btn = document.createElement("button");
        btn.type = "button"; btn.textContent = "ログアウト";
        btn.onclick = () => showSessionConfirm(
          "この端末をログアウトさせますか？その端末では次回の確認時（最大1分ほど）にログアウトされます。",
          async () => {
            try { await revokeSession(db, user.uid, row.id); msg.textContent = "ログアウトさせました。"; }
            catch (e) { msg.textContent = "ログアウトに失敗しました。"; }
            loadSessions(user);
          });
        li.appendChild(btn);
      }
      list.appendChild(li);
    }
    empty.hidden = shown !== 0;
  } catch (e) {
    empty.hidden = false;
    empty.textContent = "セッション一覧を読み込めませんでした。";
  }
}
document.getElementById("revokeOthersBtn").onclick = () => {
  const user = auth.currentUser;
  if (!user) return;
  showSessionConfirm(
    "この端末以外のすべての端末をログアウトさせますか？各端末では次回の確認時（最大1分ほど）にログアウトされます。",
    async () => {
      try {
        const n = await revokeOtherSessions(db, user.uid);
        msg.textContent = n + "件の端末をログアウトさせました。";
      } catch (e) { msg.textContent = "ログアウトに失敗しました。"; }
      loadSessions(user);
    });
};

onAuthStateChanged(auth, (user) => {
  document.getElementById("loading").hidden = true;
  document.getElementById("loggedOut").hidden = !!user;
  document.getElementById("loggedIn").hidden = !user;
  if (stopSessionGuard) { stopSessionGuard(); stopSessionGuard = null; }
  if (!user) {
    try {
      if (localStorage.getItem(REVOKED_FLAG_KEY)) {
        localStorage.removeItem(REVOKED_FLAG_KEY);
        msg.textContent = "この端末はログアウトされました。もう一度ログインしてください。";
      }
    } catch (e) { /* 無視 */ }
  }
  if (user) {
    // ログイン操作中は recordLogin 側でセッションを作るため、ここでは作らない。
    if (!loginInProgress) {
      ensureSessionDetailed(db, user, "existing", false).then((r) => {
        if (r.status === "revoked") {
          try { localStorage.setItem(REVOKED_FLAG_KEY, "1"); } catch (e) { /* 無視 */ }
          signOut(auth).then(() => location.reload());
          return;
        }
        // 既存ログインの移行・修復でセッションを新規作成した場合は
        // ログイン操作ではないため通知せず、この端末を既知として記録する。
        if (r.created && !r.hadSessionId) markLoginDeviceKnown(user.uid);
        startGuardAndSessions(user);
      });
    }
    document.getElementById("who").textContent =
      "ログイン中です: " + (user.displayName || user.email);
    document.getElementById("verifyBox").hidden = user.emailVerified;
    document.getElementById("verifiedOk").hidden = !user.emailVerified;
    if (!user.emailVerified) {
      document.getElementById("verified").textContent =
        "⚠ メールアドレスが未確認です。6桁の確認コード、または確認メール内のリンクで確認してください。";
    }
    refreshEmailCodeStatus(user);
    refreshProviders(user);
    loadLoginHistory(user);
    loadNotifications(user);
    loadSupportUnread(user);
    loadBlocks(user);
    loadFriends(user);
    loadDmUnread(user);
    touchPresence(user);
    document.getElementById("displayName").value = user.displayName || "";
    loadAccount(user);
    const icon = document.getElementById("icon");
    getDoc(doc(db, "users", user.uid)).then((snap) => {
      const data = snap.exists() ? snap.data().iconData : null;
      if (data) { icon.src = data; icon.hidden = false;
        document.getElementById("initialIcon").hidden = true; }
    }).catch(() => {});
    const initialIcon = document.getElementById("initialIcon");
    icon.hidden = !user.photoURL;
    initialIcon.hidden = !!user.photoURL;
    if (user.photoURL) {
      icon.src = user.photoURL;
    } else {
      const name = user.displayName || user.email || "?";
      initialIcon.textContent = name.charAt(0).toUpperCase();
      const colors = ["#e53935", "#8e24aa", "#3949ab", "#00897b", "#fb8c00", "#6d4c41", "#546e7a"];
      let hash = 0;
      for (const c of name) hash = (hash * 31 + c.codePointAt(0)) >>> 0;
      initialIcon.style.background = colors[hash % colors.length];
    }
  }
});
