const DEFAULT_INVITES = new Array({ code: 'SKEET-2026-INVITE', used: false, creator: 'Admin' });
const DEFAULT_THREADS = new Array(
  {
    id: 1,
    title: 'Client Update v2.4.1 — Changelog',
    author: 'esoterik',
    uid: 1,
    date: '16 Dec 2026',
    posts: new Array(
      { author: 'esoterik', uid: 1, date: '16 Dec 2026', text: 'Updated resolver logic, improved menu performance and fixed minor visual bugs.' },
      { author: 'Wish', uid: 2, date: '16 Dec 2026', text: 'Loader updated, no need to redownload.' }
    )
  },
  {
    id: 2,
    title: 'Share your Lua scripts & Configs',
    author: 'Wish',
    uid: 2,
    date: '15 Dec 2026',
    posts: new Array(
      { author: 'Wish', uid: 2, date: '15 Dec 2026', text: 'Post your custom Lua scripts and rage/legit configurations in this thread.' }
    )
  }
);

let activeThreadId = null;

function getUsers() {
  const raw = localStorage.getItem('gs_users');
  return raw ? JSON.parse(raw) : new Array();
}

function saveUsers(users) {
  localStorage.setItem('gs_users', JSON.stringify(users));
}

function getInvites() {
  let inv = JSON.parse(localStorage.getItem('gs_invites'));
  if (!inv) { inv = DEFAULT_INVITES; localStorage.setItem('gs_invites', JSON.stringify(inv)); }
  return inv;
}

function saveInvites(invites) {
  localStorage.setItem('gs_invites', JSON.stringify(invites));
}

function getThreads() {
  let th = JSON.parse(localStorage.getItem('gs_threads'));
  if (!th) { th = DEFAULT_THREADS; localStorage.setItem('gs_threads', JSON.stringify(th)); }
  return th;
}

function saveThreads(threads) {
  localStorage.setItem('gs_threads', JSON.stringify(threads));
}

function showAlert(id, msg, isError = false) {
  const el = document.getElementById(id);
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

function handleRegister(e) {
  e.preventDefault();
  const username = document.getElementById('reg-user').value.trim();
  const password = document.getElementById('reg-pass').value;
  const inviteCode = document.getElementById('reg-invite').value.trim().toUpperCase();
  const users = getUsers();
  const invites = getInvites();

  if (users.some(u => u.username.toLowerCase() === username.toLowerCase())) {
    return showAlert('alert-register', 'Username is already taken.', true);
  }
  const inviteObj = invites.find(i => i.code === inviteCode && !i.used);
  if (!inviteObj) {
    return showAlert('alert-register', 'Invalid or already used invitation code.', true);
  }

  inviteObj.used = true;
  saveInvites(invites);

  const newUser = { uid: 14821 + users.length, username: username, password: password, invitedBy: inviteObj.creator };
  users.push(newUser);
  saveUsers(users);
  showAlert('alert-register', 'Account created! Logging in...');

  setTimeout(() => {
    localStorage.setItem('gs_current_user', JSON.stringify(newUser));
    updateUI();
  }, 500);
}

function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById('login-user').value.trim();
  const password = document.getElementById('login-pass').value;
  const users = getUsers();
  const user = users.find(u => u.username.toLowerCase() === username.toLowerCase() && u.password === password);

  if (!user) {
    return showAlert('alert-login', 'Invalid username or password.', true);
  }
  localStorage.setItem('gs_current_user', JSON.stringify(user));
  document.getElementById('alert-login').style.display = 'none';
  updateUI();
}

function logoutUser() {
  localStorage.removeItem('gs_current_user');
  updateUI();
}

function renderThreads() {
  const threads = getThreads();
  const container = document.getElementById('threads-container');
  container.innerHTML = threads.map(t => {
    return '<div class="thread-item" onclick="openThread(' + t.id + ')">' +
      '<div><div class="thread-title">' + escapeHtml(t.title) + '</div>' +
      '<div class="thread-meta">Started by <span class="thread-author">' + escapeHtml(t.author) + '</span> (#' + t.uid + ') • ' + t.date + '</div></div>' +
      '<div class="thread-meta">Replies: ' + (t.posts.length - 1) + '</div></div>';
  }).join('');
}

function createThread(e) {
  e.preventDefault();
  const user = JSON.parse(localStorage.getItem('gs_current_user'));
  if (!user) return;
  const title = document.getElementById('thread-title').value.trim();
  const body = document.getElementById('thread-body').value.trim();
  const threads = getThreads();
  const now = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  threads.unshift({
    id: Date.now(),
    title: title,
    author: user.username,
    uid: user.uid,
    date: now,
    posts: new Array({ author: user.username, uid: user.uid, date: now, text: body })
  });
  saveThreads(threads);
  document.getElementById('thread-title').value = '';
  document.getElementById('thread-body').value = '';
  renderThreads();
}

function openThread(id) {
  activeThreadId = id;
  const thread = getThreads().find(t => t.id === id);
  if (!thread) return;
  document.getElementById('forum-list-view').style.display = 'none';
  document.getElementById('forum-thread-view').style.display = 'block';
  document.getElementById('view-thread-title').textContent = thread.title;

  document.getElementById('view-thread-posts').innerHTML = thread.posts.map(p => {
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

function replyThread(e) {
  e.preventDefault();
  const user = JSON.parse(localStorage.getItem('gs_current_user'));
  if (!user || !activeThreadId) return;
  const body = document.getElementById('reply-body').value.trim();
  const threads = getThreads();
  const thread = threads.find(t => t.id === activeThreadId);
  if (!thread) return;
  const now = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });

  thread.posts.push({ author: user.username, uid: user.uid, date: now, text: body });
  saveThreads(threads);
  document.getElementById('reply-body').value = '';
  openThread(activeThreadId);
}

function generateInvite() {
  const currentUser = JSON.parse(localStorage.getItem('gs_current_user'));
  if (!currentUser) return;
  const invites = getInvites();
  const part = () => Math.random().toString(36).substring(2, 6).toUpperCase();
  const code = 'GS-' + part() + '-' + part() + '-' + part();
  invites.push({ code: code, used: false, creator: currentUser.username });
  saveInvites(invites);
  renderInvites();
}

function renderInvites() {
  const currentUser = JSON.parse(localStorage.getItem('gs_current_user'));
  const container = document.getElementById('invites-container');
  const invites = getInvites().filter(i => i.creator === currentUser.username);
  if (invites.length === 0) {
    container.innerHTML = '<div class="hint-text" style="margin-top:8px;">Нет созданных инвайтов.</div>';
    return;
  }
  container.innerHTML = invites.map(inv => {
    const color = inv.used ? '#666' : '#95b806';
    const status = inv.used ? 'USED' : 'AVAILABLE';
    return '<div class="invite-item"><span style="color:' + color + '">' + inv.code + '</span><span>' + status + '</span></div>';
  }).join('');
}

function downloadLoader() {
  const blob = new Blob(new Array('GameSense Loader v2.4.1\nHWID Verified.\nReady to inject.'), { type: 'text/plain' });
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = 'gamesense_loader.txt';
  link.click();
}

function escapeHtml(str) {
  return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function updateUI() {
  const currentUser = JSON.parse(localStorage.getItem('gs_current_user'));
  const usersCount = 14820 + getUsers().length;
  document.getElementById('total-users').textContent = usersCount.toLocaleString();

  if (currentUser) {
    document.getElementById('nav-guest').style.display = 'none';
    document.getElementById('nav-user').style.display = 'flex';
    document.getElementById('prof-name').textContent = currentUser.username;
    document.getElementById('prof-uid').textContent = '#' + currentUser.uid;
    document.getElementById('prof-inviter').textContent = currentUser.invitedBy;
    document.getElementById('side-name').textContent = currentUser.username;
    document.getElementById('side-uid').textContent = '#' + currentUser.uid;
    document.getElementById('footer-uid').textContent = 'UID: #' + currentUser.uid + ' (' + currentUser.username + ')';
    renderInvites();
    renderThreads();
    switchTab('forum');
  } else {
    document.getElementById('nav-guest').style.display = 'flex';
    document.getElementById('nav-user').style.display = 'none';
    document.getElementById('footer-uid').textContent = 'Guest Session';
    switchTab('login');
  }
}

updateUI();
