// Yukimal ID ログインセッション管理（Firestoreベースの疑似失効）
// Firebase Auth の refresh token 自体は失効させられないため、各ページが
// 定期的に自分のセッションの失効フラグを確認し、失効していたら signOut する。
import {
  doc, getDoc, setDoc, updateDoc, collection, getDocs, query, orderBy, limit,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/13.5.0/firebase-firestore.js";

const TOUCH_INTERVAL_MS = 5 * 60 * 1000;   // 最終確認の書き込みは5分に1回まで
const CHECK_INTERVAL_MS = 60 * 1000;       // 失効確認は1分ごと（読み取りのみ）

function storageKey(uid) { return "yukimalid-session-" + uid; }
function touchKey(uid) { return "yukimalid-session-touch-" + uid; }
export const REVOKED_FLAG_KEY = "yukimalid-session-revoked";

export function shortUserAgent() {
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

export function currentSessionId(uid) {
  try { return localStorage.getItem(storageKey(uid)) || null; } catch (e) { return null; }
}

function newSessionId() {
  if (crypto && crypto.randomUUID) return crypto.randomUUID().replace(/-/g, "");
  const a = new Uint8Array(16);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => b.toString(16).padStart(2, "0")).join("");
}

function sessionRef(db, uid, sessionId) {
  return doc(db, "sessions", uid, "items", sessionId);
}

// ログイン直後（fresh=true）や既存ログインの移行時にセッションを登録する。
// 戻り値: { status: "ok" | "revoked" | "error",
//           created: セッションドキュメントを新規作成したか,
//           hadSessionId: 呼び出し前からこのブラウザにセッションIDがあったか }
// ログイン通知（新しい端末判定）は created / hadSessionId を使う。
export async function ensureSessionDetailed(db, user, method, fresh) {
  const hadSessionId = !!currentSessionId(user.uid);
  try {
    let sessionId = fresh ? null : currentSessionId(user.uid);
    if (sessionId) {
      const snap = await getDoc(sessionRef(db, user.uid, sessionId));
      if (snap.exists()) {
        if (snap.data().revoked) return { status: "revoked", created: false, hadSessionId };
        await touchSession(db, user.uid, sessionId);
        return { status: "ok", created: false, hadSessionId };
      }
      // ドキュメントが消えている場合は作り直す（同じIDで再登録）
    } else {
      sessionId = newSessionId();
    }
    await setDoc(sessionRef(db, user.uid, sessionId), {
      ua: shortUserAgent(),
      method: method || "existing",
      createdAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
      revoked: false
    });
    try {
      localStorage.setItem(storageKey(user.uid), sessionId);
      localStorage.setItem(touchKey(user.uid), String(Date.now()));
    } catch (e) { /* 保存できなくてもログインは止めない */ }
    return { status: "ok", created: true, hadSessionId };
  } catch (e) {
    return { status: "error", created: false, hadSessionId };
  }
}

// 従来の戻り値（文字列）版。他ページとの互換のため残す。
export async function ensureSession(db, user, method, fresh) {
  const r = await ensureSessionDetailed(db, user, method, fresh);
  return r.status;
}

async function touchSession(db, uid, sessionId) {
  try {
    const last = Number(localStorage.getItem(touchKey(uid)) || 0);
    if (Date.now() - last < TOUCH_INTERVAL_MS) return;
    await updateDoc(sessionRef(db, uid, sessionId), { lastSeenAt: serverTimestamp() });
    localStorage.setItem(touchKey(uid), String(Date.now()));
  } catch (e) { /* 失敗しても止めない */ }
}

// 失効していたらサインアウトして案内を出す。定期確認を開始する。
export function startSessionGuard(auth, db, signOutFn, user) {
  let stopped = false;
  const check = async () => {
    if (stopped || !auth.currentUser || auth.currentUser.uid !== user.uid) return;
    const sessionId = currentSessionId(user.uid);
    if (!sessionId) return;
    try {
      const snap = await getDoc(sessionRef(db, user.uid, sessionId));
      if (snap.exists() && snap.data().revoked) {
        stopped = true;
        try {
          localStorage.removeItem(storageKey(user.uid));
          localStorage.setItem(REVOKED_FLAG_KEY, "1");
        } catch (e) { /* 無視 */ }
        await signOutFn(auth);
        location.reload();
        return;
      }
      await touchSession(db, user.uid, sessionId);
    } catch (e) { /* 通信失敗時は次回に回す */ }
  };
  const timer = setInterval(check, CHECK_INTERVAL_MS);
  return () => { stopped = true; clearInterval(timer); };
}

export async function listSessions(db, uid) {
  const snap = await getDocs(query(
    collection(db, "sessions", uid, "items"),
    orderBy("lastSeenAt", "desc"), limit(50)));
  const rows = [];
  snap.forEach((d) => rows.push(Object.assign({ id: d.id }, d.data())));
  return rows;
}

export async function revokeSession(db, uid, sessionId) {
  await updateDoc(sessionRef(db, uid, sessionId), {
    revoked: true, revokedAt: serverTimestamp()
  });
}

// 自分以外の有効セッションを全部失効させる。失効させた件数を返す。
export async function revokeOtherSessions(db, uid) {
  const mine = currentSessionId(uid);
  const rows = await listSessions(db, uid);
  let count = 0;
  for (const row of rows) {
    if (row.id !== mine && !row.revoked) {
      await revokeSession(db, uid, row.id);
      count++;
    }
  }
  return count;
}

// 自分でログアウトするときに自分のセッションも失効させる
export async function revokeOwnSession(db, uid) {
  const sessionId = currentSessionId(uid);
  try { localStorage.removeItem(storageKey(uid)); } catch (e) { /* 無視 */ }
  if (!sessionId) return;
  try { await revokeSession(db, uid, sessionId); } catch (e) { /* 無視 */ }
}
