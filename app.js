const FB_URL = 'https://gamesense-skeet-default-rtdb' + '.firebaseio.com';
let activeThreadId = null;

async function fbGet(path) {
  const res = await fetch(FB_URL + path + '.json');
  if (!res.ok) throw new Error('Ошибка чтения: ' + res.status);
  return await res.json();
}

async function fbPut(path, data) {
  const res = await fetch(FB_URL + path + '.json', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) throw new Error('Ошибка записи: ' + res.status);
  return await res.json();
}

async function fbPatch(path, data) {
  const res = await fetch(FB_URL + path + '.json', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data)
  });
  if (!res.ok) throw new Error('Ошибка обновления: ' + res.status);
  return await res.json();
}

async function fbDelete(path) {
  const res = await fetch(FB_URL + path + '.json', { method: 'DELETE' });
  if (!res.ok) throw new Error('Ошибка удаления: ' + res.status);
}

async function initDatabase() {
  try {
    const initialized = await fbGet('/initialized');
    if (!initialized) {
      await fbPut('/invites/SKEET-2026-INVITE', { code: 'SKEET-2026-INVITE', used: false, creator: 'Admin' });
      await fbPut('/threads/1', {
        id: 1,
        title: 'Client Update v2.4.1 — Changelog',
        author: 'esoterik',
        uid: 1,
        date: '16 Dec 2026',
        posts: new Array(
          { author: 'esoterik', uid: 1, date: '16 Dec 2026', text: 'Updated resolver logic, improved menu performance and fixed minor visual bugs.' },
          { author: 'Wish', uid: 2, date: '16 Dec 2026', text: 'Loader updated, no need to redownload.' }
        )
      });
      await fbPut('/initialized', true);
    }
  } catch (e) {}
}

function showAlert(id, msg, isError = false) {
  const el = document.getElementById(id);
  if (!el) return;
  el.textContent = msg;
  el.className = isError ? 'gs-alert error' : 'gs-alert';
  el.style.display = 'block';
}

function goHome() {
  const user = JSON.parse(localStorage.getItem('gs_current_user'));
  if (user) { closeThread(); switchTab('forum'); }
  else { switchTab('login'); }
}

function switchTab(tabId) {
  document.querySelectorAll('.tab-section').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.gs-nav a').forEach(a => a.classList.remove('active'));
  const targetTab = document.getElementById('tab-' + tabId);
  if (targetTab) targetTab.classList.add('active');
  document.querySelectorAll('.gs-nav a[data-tab="' + tabId + '"]').forEach(a => a.classList.add('active'));
}
async function handleRegister(e) {
  e.preventDefault();
  const username = document.getElementById('reg-user').value.trim();
  const password = document.getElementById('reg-pass').value;
  const inviteCode = document.getElementById('reg-invite').value.trim().toUpperCase();

  showAlert('alert-register', 'Checking invitation...');

  try {
    await initDatabase();
    const usersObj = (await fbGet('/users')) || {};
    const usersList = Object.values(usersObj).filter(Boolean);

    if (usersList.some(u => u.username && u.username.toLowerCase() === username.toLowerCase())) {
      return showAlert('alert-register', 'Username is already taken.', true);
    }

    const inviteObj = await fbGet('/invites/' + encodeURIComponent(inviteCode));
    if (!inviteObj || inviteObj.used) {
      return showAlert('alert-register', 'Invalid or already used invitation code.', true);
    }

    await fbPatch('/invites/' + encodeURIComponent(inviteCode), { used: true });

    const isFirstUser = (usersList.length === 0);
    const maxUid = usersList.reduce((max, u) => Math.max(max, u.uid || 14820), 14820);
    const newUid = maxUid + 1;

    const newUser = {
      uid: newUid,
      username: username,
      password: password,
      invited_by: inviteObj.creator,
      is_admin: isFirstUser,
      has_sub: isFirstUser
    };

    await fbPut('/users/' + newUid, newUser);
    showAlert('alert-register', 'Account created! Logging in...');
    localStorage.setItem('gs_current_user', JSON.stringify(newUser));
    setTimeout(() => updateUI(), 500);
  } catch (err) {
    showAlert('alert-register', 'Error: ' + err.message, true);
  }
}

async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById('login-user').value.trim();
  const password = document.getElementById('login-pass').value;

  showAlert('alert-login', 'Authenticating...');

  try {
    const usersObj = (await fbGet('/users')) || {};
    const usersList = Object.values(usersObj).filter(Boolean);
    const user = usersList.find(u => u.username && u.username.toLowerCase() === username.toLowerCase() && u.password === password);

    if (!user) {
      return showAlert('alert-login', 'Invalid username or password.', true);
    }

    localStorage.setItem('gs_current_user', JSON.stringify(user));
    document.getElementById('alert-login').style.display = 'none';
    updateUI();
  } catch (err) {
    showAlert('alert-login', 'Error: ' + err.message, true);
  }
}

function logoutUser() {
  localStorage.removeItem('gs_current_user');
  updateUI();
}

async function adminToggleSub(targetUid, currentSubState) {
  const currentUser = JSON.parse(localStorage.getItem('gs_current_user'));
  if (!currentUser || !currentUser.is_admin) return;

  await fbPatch('/users/' + targetUid, { has_sub: !currentSubState });
  if (targetUid === currentUser.uid) {
    updateUI();
  } else {
    renderAdminUsers();
  }
}

async function adminDeleteUser(targetUid) {
  const currentUser = JSON.parse(localStorage.getItem('gs_current_user'));
  if (!currentUser || !currentUser.is_admin) return;
  if (targetUid === currentUser.uid) {
    return alert('Нельзя удалить собственный аккаунт администратора.');
  }
  if (!confirm('Удалить пользователя #' + targetUid + '?')) return;

  await fbDelete('/users/' + targetUid);
  renderAdminUsers();
  updateTotalUsers();
}

async function renderAdminUsers() {
  const currentUser = JSON.parse(localStorage.getItem('gs_current_user'));
  const container = document.getElementById('admin-users-container');
  if (!container || !currentUser || !currentUser.is_admin) return;

  const usersObj = (await fbGet('/users')) || {};
  const users = Object.values(usersObj).filter(Boolean).sort((a, b) => a.uid - b.uid);

  container.innerHTML = users.map(u => {
    const subBadge = u.has_sub ? '<span class="status-ok">[SUB]</span>' : '<span class="status-closed">[NO SUB]</span>';
    const subBtnText = u.has_sub ? 'Remove Sub' : 'Give Sub';
    const subBtn = '<button type="button" class="gs-btn" style="padding:2px 8px;" onclick="adminToggleSub(' + u.uid + ', ' + u.has_sub + ')">' + subBtnText + '</button>';
    const delBtn = u.is_admin ? '<span class="status-ok" style="margin-left:6px;">ADMIN</span>' : '<button type="button" class="gs-btn gs-btn-danger" style="padding:2px 8px;" onclick="adminDeleteUser(' + u.uid + ')">Delete</button>';
    return '<div class="invite-item"><span><b>' + escapeHtml(u.username) + '</b> (#' + u.uid + ') ' + subBadge + '</span><div style="display:flex; gap:6px; align-items:center;">' + subBtn + delBtn + '</div></div>';
  }).join('');
}
async function renderThreads() {
  const container = document.getElementById('threads-container');
  const threadsObj = (await fbGet('/threads')) || {};
  const threads = Object.values(threadsObj).filter(Boolean).sort((a, b) => b.id - a.id);

  if (threads.length === 0) {
    container.innerHTML = '<div class="hint-text">Тем пока нет. Создайте первую тему ниже!</div>';
    return;
  }

  container.innerHTML = threads.map(t => {
    const repliesCount = t.posts ? Math.max(0, t.posts.length - 1) : 0;
    return '<div class="thread-item" onclick="openThread(' + t.id + ')">' +
      '<div><div class="thread-title">' + escapeHtml(t.title) + '</div>' +
      '<div class="thread-meta">Started by <span class="thread-author">' + escapeHtml(t.author) + '</span> (#' + t.uid + ') • ' + t.date + '</div></div>' +
      '<div class="thread-meta">Replies: ' + repliesCount + '</div></div>';
  }).join('');
}

async function createThread(e) {
  e.preventDefault();
  const user = JSON.parse(localStorage.getItem('gs_current_user'));
  if (!user) return;
  const title = document.getElementById('thread-title').value.trim();
  const body = document.getElementById('thread-body').value.trim();
  const now = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const newId = Date.now();

  await fbPut('/threads/' + newId, {
    id: newId,
    title: title,
    author: user.username,
    uid: user.uid,
    date: now,
    posts: new Array({ author: user.username, uid: user.uid, date: now, text: body })
  });

  document.getElementById('thread-title').value = '';
  document.getElementById('thread-body').value = '';
  renderThreads();
}

async function openThread(id) {
  activeThreadId = id;
  const thread = await fbGet('/threads/' + id);
  if (!thread) return;

  document.getElementById('forum-list-view').style.display = 'none';
  document.getElementById('forum-thread-view').style.display = 'block';
  document.getElementById('view-thread-title').textContent = thread.title;

  document.getElementById('view-thread-posts').innerHTML = (thread.posts || new Array()).map(p => {
    return '<div class="post-box"><div class="post-header"><span><b class="thread-author">' + escapeHtml(p.author) + '</b> (UID: #' + p.uid + ')</span><span>' + p.date + '</span></div>' +
      '<div class="post-body">' + escapeHtml(p.text) + '</div></div>';
  }).join('');
}

function closeThread() {
  activeThreadId = null;
  document.getElementById('forum-thread-view').style.display = 'none';
  document.getElementById('forum-list-view').style.display = 'block';
  renderThreads();
}

async function replyThread(e) {
  e.preventDefault();
  const user = JSON.parse(localStorage.getItem('gs_current_user'));
  if (!user || !activeThreadId) return;
  const body = document.getElementById('reply-body').value.trim();
  const thread = await fbGet('/threads/' + activeThreadId);
  if (!thread) return;

  const now = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const updatedPosts = thread.posts || new Array();
  updatedPosts.push({ author: user.username, uid: user.uid, date: now, text: body });

  await fbPatch('/threads/' + activeThreadId, { posts: updatedPosts });
  document.getElementById('reply-body').value = '';
  openThread(activeThreadId);
}

async function generateInvite() {
  const currentUser = JSON.parse(localStorage.getItem('gs_current_user'));
  if (!currentUser) return alert('Сначала войдите в аккаунт.');

  const part = () => Math.random().toString(36).substring(2, 6).toUpperCase();
  const code = 'GS-' + part() + '-' + part() + '-' + part();

  try {
    await fbPut('/invites/' + code, { code: code, used: false, creator: currentUser.username });
    await renderInvites();
  } catch (err) {
    alert('Ошибка создания инвайта: ' + err.message);
  }
}

async function renderInvites() {
  const currentUser = JSON.parse(localStorage.getItem('gs_current_user'));
  const container = document.getElementById('invites-container');
  if (!currentUser || !container) return;

  try {
    const invitesObj = (await fbGet('/invites')) || {};
    const allInvites = Array.isArray(invitesObj) ? invitesObj : Object.values(invitesObj);
    const invites = allInvites.filter(i => i && i.code && i.creator === currentUser.username);

    if (invites.length === 0) {
      container.innerHTML = '<div class="hint-text" style="margin-top:8px;">Нет созданных инвайтов.</div>';
      return;
    }

    container.innerHTML = invites.map(inv => {
      const color = inv.used ? '#666' : '#95b806';
      const status = inv.used ? 'USED' : 'AVAILABLE (click to copy)';
      return '<div class="invite-item" style="cursor:pointer;" onclick="navigator.clipboard.writeText(\'' + inv.code + '\'); alert(\'Скопировано: ' + inv.code + '\')"><span style="color:' + color + '">' + inv.code + '</span><span>' + status + '</span></div>';
    }).join('');
  } catch (err) {
    container.innerHTML = '<div class="hint-text" style="color:#d9534f;">Ошибка загрузки инвайтов: ' + err.message + '</div>';
  }
}

async function downloadLoader() {
  const sessionUser = JSON.parse(localStorage.getItem('gs_current_user'));
  if (!sessionUser) return alert('Сначала войдите в аккаунт.');
  const freshUser = await fbGet('/users/' + sessionUser.uid);

  if (!freshUser || !freshUser.has_sub) {
    return alert('У вас нет активной подписки (No Sub). Обратитесь к администратору для активации.');
  }

  const blob = new Blob(new Array('GameSense Loader v2.4.1\nUser: ' + freshUser.username + '\nHWID Verified.\nReady to inject.'), { type: 'text/plain' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'gamesense_loader.txt';
  link.click();
}

function escapeHtml(str) {
  return String(str).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function updateTotalUsers() {
  try {
    const usersObj = (await fbGet('/users')) || {};
    const usersList = Object.values(usersObj).filter(Boolean);
    const usersCount = 14820 + usersList.length;
    document.getElementById('total-users').textContent = usersCount.toLocaleString();
  } catch (e) {}
}

async function updateUI() {
  await initDatabase();
  await updateTotalUsers();
  const sessionUser = JSON.parse(localStorage.getItem('gs_current_user'));

  if (sessionUser) {
    try {
      const currentUser = await fbGet('/users/' + sessionUser.uid);
      if (!currentUser) {
        localStorage.removeItem('gs_current_user');
        return updateUI();
      }
      localStorage.setItem('gs_current_user', JSON.stringify(currentUser));

      document.getElementById('nav-guest').style.display = 'none';
      document.getElementById('nav-user').style.display = 'flex';
      document.getElementById('nav-admin').style.display = currentUser.is_admin ? 'inline' : 'none';

      document.getElementById('prof-name').textContent = currentUser.username;
      document.getElementById('prof-uid').textContent = '#' + currentUser.uid;
      document.getElementById('prof-inviter').textContent = currentUser.invited_by || 'System';

      const profSub = document.getElementById('prof-sub');
      profSub.textContent = currentUser.has_sub ? 'ACTIVE (Lifetime)' : 'No Sub';
      profSub.className = currentUser.has_sub ? 'status-ok' : 'status-closed';

      const sideSub = document.getElementById('side-sub');
      sideSub.textContent = currentUser.has_sub ? 'Active' : 'None';
      sideSub.className = currentUser.has_sub ? 'status-ok' : 'status-closed';

      document.getElementById('side-name').textContent = currentUser.username;
      document.getElementById('side-uid').textContent = '#' + currentUser.uid;
      document.getElementById('footer-uid').textContent = 'UID: #' + currentUser.uid + ' (' + currentUser.username + ')';

      renderInvites();
      renderThreads();
      renderAdminUsers();
      switchTab('forum');
    } catch (e) {
      localStorage.removeItem('gs_current_user');
      switchTab('login');
    }
  } else {
    document.getElementById('nav-guest').style.display = 'flex';
    document.getElementById('nav-user').style.display = 'none';
    document.getElementById('nav-admin').style.display = 'none';
    document.getElementById('footer-uid').textContent = 'Guest Session';
    switchTab('login');
  }
}
async function updateUI() {
  await initDatabase();
  await updateTotalUsers();
  const sessionUser = JSON.parse(localStorage.getItem('gs_current_user'));
  const navGuest = document.getElementById('nav-guest');
  const navUser = document.getElementById('nav-user');
  const navAdmin = document.getElementById('nav-admin');
  const footerUid = document.getElementById('footer-uid');

  if (sessionUser) {
    try {
      const currentUser = await fbGet('/users/' + sessionUser.uid);
      if (!currentUser) {
        localStorage.removeItem('gs_current_user');
        return updateUI();
      }
      localStorage.setItem('gs_current_user', JSON.stringify(currentUser));

      if (navGuest) navGuest.style.display = 'none';
      if (navUser) navUser.style.display = 'flex';
      if (navAdmin) navAdmin.style.display = currentUser.is_admin ? 'inline' : 'none';

      document.getElementById('prof-name').textContent = currentUser.username;
      document.getElementById('prof-uid').textContent = '#' + currentUser.uid;
      document.getElementById('prof-inviter').textContent = currentUser.invited_by || 'System';

      const profSub = document.getElementById('prof-sub');
      if (profSub) {
        profSub.textContent = currentUser.has_sub ? 'ACTIVE (Lifetime)' : 'No Sub';
        profSub.className = currentUser.has_sub ? 'status-ok' : 'status-closed';
      }

      const sideSub = document.getElementById('side-sub');
      if (sideSub) {
        sideSub.textContent = currentUser.has_sub ? 'Active' : 'None';
        sideSub.className = currentUser.has_sub ? 'status-ok' : 'status-closed';
      }

      document.getElementById('side-name').textContent = currentUser.username;
      document.getElementById('side-uid').textContent = '#' + currentUser.uid;
      if (footerUid) footerUid.textContent = 'UID: #' + currentUser.uid + ' (' + currentUser.username + ')';

      renderInvites();
      renderThreads();
      renderAdminUsers();
      switchTab('forum');
    } catch (e) {
      localStorage.removeItem('gs_current_user');
      switchTab('login');
    }
  } else {
    if (navGuest) navGuest.style.display = 'flex';
    if (navUser) navUser.style.display = 'none';
    if (navAdmin) navAdmin.style.display = 'none';
    if (footerUid) footerUid.textContent = 'Guest Session';
    switchTab('login');
  }
}

updateUI();

