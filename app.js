const PROJECT_ID = 'dluvtiflmqatzxhjwvgs';
const SUPABASE_URL = 'https://' + PROJECT_ID + '.supabase.co';
const SUPABASE_KEY = 'sb_publishable_tHCqrUoHft3fRdfjDQqW9Q_y482zz-y';
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);


let activeThreadId = null;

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

async function handleRegister(e) {
  e.preventDefault();
  const username = document.getElementById('reg-user').value.trim();
  const password = document.getElementById('reg-pass').value;
  const inviteCode = document.getElementById('reg-invite').value.trim().toUpperCase();

  showAlert('alert-register', 'Checking invitation...');

  const { data: existingUser } = await db.from('gs_users').select('uid').ilike('username', username).maybeSingle();
  if (existingUser) {
    return showAlert('alert-register', 'Username is already taken.', true);
  }

  const { data: inviteObj } = await db.from('gs_invites').select('*').eq('code', inviteCode).eq('used', false).maybeSingle();
  if (!inviteObj) {
    return showAlert('alert-register', 'Invalid or already used invitation code.', true);
  }

  const { count } = await db.from('gs_users').select('*', { count: 'exact', head: true });
  const isFirstUser = (count === 0);

  await db.from('gs_invites').update({ used: true }).eq('code', inviteCode);

  const { data: newUser, error } = await db.from('gs_users').insert({
    username: username,
    password: password,
    invited_by: inviteObj.creator,
    is_admin: isFirstUser,
    has_sub: isFirstUser
  }).select().single();

  if (error) {
    return showAlert('alert-register', 'Database error: ' + error.message, true);
  }

  showAlert('alert-register', 'Account created! Logging in...');
  localStorage.setItem('gs_current_user', JSON.stringify(newUser));
  setTimeout(() => updateUI(), 500);
}

async function handleLogin(e) {
  e.preventDefault();
  const username = document.getElementById('login-user').value.trim();
  const password = document.getElementById('login-pass').value;

  showAlert('alert-login', 'Authenticating...');

  const { data: user } = await db.from('gs_users').select('*').ilike('username', username).eq('password', password).maybeSingle();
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
async function adminToggleSub(targetUid, currentSubState) {
  const currentUser = JSON.parse(localStorage.getItem('gs_current_user'));
  if (!currentUser || !currentUser.is_admin) return;

  await db.from('gs_users').update({ has_sub: !currentSubState }).eq('uid', targetUid);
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

  await db.from('gs_users').delete().eq('uid', targetUid);
  renderAdminUsers();
  updateTotalUsers();
}

async function renderAdminUsers() {
  const currentUser = JSON.parse(localStorage.getItem('gs_current_user'));
  const container = document.getElementById('admin-users-container');
  if (!container || !currentUser || !currentUser.is_admin) return;

  const { data: users } = await db.from('gs_users').select('*').order('uid', { ascending: true });
  if (!users) return;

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
  const { data: threads } = await db.from('gs_threads').select('*').order('id', { ascending: false });

  if (!threads || threads.length === 0) {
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

  await db.from('gs_threads').insert({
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
  const { data: thread } = await db.from('gs_threads').select('*').eq('id', id).maybeSingle();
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
  const { data: thread } = await db.from('gs_threads').select('*').eq('id', activeThreadId).maybeSingle();
  if (!thread) return;

  const now = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  const updatedPosts = thread.posts || new Array();
  updatedPosts.push({ author: user.username, uid: user.uid, date: now, text: body });

  await db.from('gs_threads').update({ posts: updatedPosts }).eq('id', activeThreadId);
  document.getElementById('reply-body').value = '';
  openThread(activeThreadId);
}

async function generateInvite() {
  const currentUser = JSON.parse(localStorage.getItem('gs_current_user'));
  if (!currentUser) return;
  const part = () => Math.random().toString(36).substring(2, 6).toUpperCase();
  const code = 'GS-' + part() + '-' + part() + '-' + part();

  await db.from('gs_invites').insert({ code: code, used: false, creator: currentUser.username });
  renderInvites();
}

async function renderInvites() {
  const currentUser = JSON.parse(localStorage.getItem('gs_current_user'));
  const container = document.getElementById('invites-container');
  const { data: invites } = await db.from('gs_invites').select('*').eq('creator', currentUser.username);

  if (!invites || invites.length === 0) {
    container.innerHTML = '<div class="hint-text" style="margin-top:8px;">Нет созданных инвайтов.</div>';
    return;
  }

  container.innerHTML = invites.map(inv => {
    const color = inv.used ? '#666' : '#95b806';
    const status = inv.used ? 'USED' : 'AVAILABLE (click to copy)';
    return '<div class="invite-item" style="cursor:pointer;" onclick="navigator.clipboard.writeText(\'' + inv.code + '\'); alert(\'Скопировано: ' + inv.code + '\')"><span style="color:' + color + '">' + inv.code + '</span><span>' + status + '</span></div>';
  }).join('');
}

async function downloadLoader() {
  const sessionUser = JSON.parse(localStorage.getItem('gs_current_user'));
  const { data: freshUser } = await db.from('gs_users').select('*').eq('uid', sessionUser.uid).maybeSingle();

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
  const { count } = await db.from('gs_users').select('*', { count: 'exact', head: true });
  const usersCount = 14820 + (count || 0);
  document.getElementById('total-users').textContent = usersCount.toLocaleString();
}

async function updateUI() {
  await updateTotalUsers();
  const sessionUser = JSON.parse(localStorage.getItem('gs_current_user'));

  if (sessionUser) {
    const { data: currentUser } = await db.from('gs_users').select('*').eq('uid', sessionUser.uid).maybeSingle();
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
  } else {
    document.getElementById('nav-guest').style.display = 'flex';
    document.getElementById('nav-user').style.display = 'none';
    document.getElementById('nav-admin').style.display = 'none';
    document.getElementById('footer-uid').textContent = 'Guest Session';
    switchTab('login');
  }
}

updateUI();
