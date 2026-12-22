// STEP 1: paste your own Firebase settings here (see the setup steps).
const firebaseConfig = {
  apiKey: "PASTE_API_KEY",
  authDomain: "PASTE_AUTH_DOMAIN",
  projectId: "PASTE_PROJECT_ID",
  appId: "PASTE_APP_ID"
};

const configured = !Object.values(firebaseConfig).some(v => v.startsWith('PASTE'));
const demo = !configured;
let initializeApp, getFirestore, collection, addDoc, doc, updateDoc, onSnapshot, query, orderBy, serverTimestamp, getAuth, signInWithEmailAndPassword, signOut;
const lload = () => { try { return JSON.parse(localStorage.getItem('airc_demo')) ?? []; } catch { return []; } };
const lsave = v => { try { localStorage.setItem('airc_demo', JSON.stringify(v)); } catch {} };
let db, auth;
const $ = s => document.querySelector(s);
const app = $('#app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const STATUSES = ['Pending', 'In progress', 'Resolved'];
const FIELDS = [['name', 'Full name'], ['empId', 'Employee ID'], ['dept', 'Department'], ['position', 'Position'], ['email', 'Gmail address', 'email'], ['phone', 'Contact number (09XXXXXXXXX)', 'tel']];
let view = 'home', tab = 'main', query1 = '', query2 = '', concerns = [], stop = null;

const field = (n, l, t = 'text') => `<label for="${n}">${l}</label><input id="${n}" name="${n}" type="${t}" required>`;
const options = (list, chosen) => list.map(o => `<option ${o === chosen ? 'selected' : ''}>${o}</option>`).join('');
const data = f => Object.fromEntries([...new FormData(f)].map(([k, v]) => [k, v.trim()]));
const say = t => { const m = $('.msg'); if (m) m.textContent = t; };

function homeView() {
  app.innerHTML = `<section><h2>Welcome. Who are you?</h2>
    <button data-go="form">Employee</button> <button class="alt" data-go="login">Admin</button></section>`;
  app.querySelectorAll('[data-go]').forEach(b => b.onclick = () => show(b.dataset.go));
}

function formView() {
  app.innerHTML = `<section><h2>Send your concern</h2><form id="f">
    ${FIELDS.map(f => field(...f)).join('')}
    ${field('category', 'Category')}
    <label for="details">Your concern</label><textarea id="details" name="details" rows="5" maxlength="2000" required></textarea>
    <button id="send">Send</button></form><p class="msg" role="status"></p></section>`;
  $('#f').onsubmit = async e => {
    e.preventDefault();
    const form = e.target, v = data(form), btn = $('#send');
    if (Object.values(v).some(x => !x)) return say('Fill in every field.');
    if (!/^[^\s@]+@gmail\.com$/i.test(v.email)) return say('Enter a valid Gmail address (name@gmail.com).');
    if (!/^(09|\+639)\d{9}$/.test(v.phone)) return say('Enter a valid mobile number, such as 09171234567.');
    btn.disabled = true; btn.textContent = 'Sending...';
    try {
      const item = { ...v, date: new Date().toLocaleString(), status: 'Pending', deleted: false };
      if (demo) lsave([{ ...item, id: String(Date.now()), createdAt: Date.now() }, ...lload()]);
      else await addDoc(collection(db, 'concerns'), { ...item, createdAt: serverTimestamp() });
      form.reset();
      say('Your details and concern were sent. Thank you.');
    } catch {
      say('Not sent. Check your internet and try again.');
    }
    btn.disabled = false; btn.textContent = 'Send';
  };
}

function loginView() {
  app.innerHTML = `<section><h2>Admin login</h2><p>For authorized admin only. Employees cannot open this page.</p><form id="f">
    ${field('user', 'Admin email', 'email')}${field('pass', 'Password', 'password')}
    <button>Log in</button></form><p class="msg" role="alert"></p></section>`;
  $('#f').onsubmit = async e => {
    e.preventDefault();
    const v = data(e.target);
    if (demo) return v.user.toLowerCase() === 'admin@demo.com' && v.pass === 'Admin@123' ? show('admin') : say('Access denied. For admin only.');
    try {
      await signInWithEmailAndPassword(auth, v.user, v.pass);
      show('admin');
    } catch {
      say('Access denied. For admin only.');
    }
  };
}

const card = c => `<article><strong>${esc(c.category)}</strong><br><small>${esc(c.date)}</small>
  <p>${FIELDS.map(([n, l]) => `${l.split(' (')[0]}: ${esc(c[n] || 'Not provided')}`).join('\n')}</p>
  <p><strong>Concern:</strong> ${esc(c.details)}</p>
  ${c.deleted ? `<button data-restore="${c.id}">Restore</button></article>` : `<label>Status<select data-status="${c.id}">${options(STATUSES, c.status)}</select></label>
  ${c.email ? `<p><a style="color:inherit" target="_blank" rel="noopener" href="https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(c.email)}&su=${encodeURIComponent('Re: ' + c.category + ' concern')}">Reply by Gmail</a></p>` : ''}
  <button class="alt" data-del="${c.id}">Delete</button></article>`}`;

const change = (id, fields) => demo ? (lsave(lload().map(c => c.id === id ? { ...c, ...fields } : c)), concerns = lload(), adminView()) : updateDoc(doc(db, 'concerns', id), fields).catch(() => alert('Could not save. Check your internet and try again.'));

function adminView() {
  const live = concerns.filter(c => !c.deleted), bin = concerns.filter(c => c.deleted);
  const open = live.filter(c => c.status !== 'Resolved'), done = live.filter(c => c.status === 'Resolved');
  app.innerHTML = `<p><button data-tab="main">Concerns (${live.length})</button> <button data-tab="trash">Deleted concerns (${bin.length})</button></p>
    <div data-panel="main"><h2>Open concerns (${open.length})</h2>
    ${open.map(card).join('') || '<p>No open concerns.</p>'}
    <h2>Resolved concerns (${done.length})</h2>
    <label for="search">Search by name or concern</label><input id="search" type="search">
    <p id="none" role="status"></p>
    <div id="done">${done.map(card).join('')}</div></div>
    <div data-panel="trash"><h2>Deleted concerns (${bin.length})</h2>
    <label for="binq">Search by name, Gmail or contact number</label><input id="binq" type="search">
    <p id="binnone" role="status"></p>
    <div id="bin">${bin.map(card).join('')}</div></div>`;
  const showTab = () => {
    app.querySelectorAll('[data-panel]').forEach(el => el.hidden = el.dataset.panel !== tab);
    app.querySelectorAll('[data-tab]').forEach(b => { b.className = b.dataset.tab === tab ? '' : 'alt'; b.setAttribute('aria-pressed', b.dataset.tab === tab); });
  };
  app.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { tab = b.dataset.tab; showTab(); });
  showTab();
  const filterList = (box, list, fields, q, msgEl, empty) => {
    let found = 0;
    [...box.children].forEach((el, i) => {
      el.hidden = !fields(list[i]).join(' ').toLowerCase().includes(q.trim().toLowerCase());
      if (!el.hidden) found++;
    });
    msgEl.textContent = found ? '' : list.length ? 'No match. Try another word.' : empty;
  };
  const s1 = () => filterList($('#done'), done, c => [c.name, c.category, c.details], query1, $('#none'), 'No resolved concerns yet.');
  const s2 = () => filterList($('#bin'), bin, c => [c.name, c.email, c.phone], query2, $('#binnone'), 'No deleted concerns.');
  $('#search').value = query1; $('#binq').value = query2;
  $('#search').oninput = () => { query1 = $('#search').value; s1(); };
  $('#binq').oninput = () => { query2 = $('#binq').value; s2(); };
  s1(); s2();
  app.querySelectorAll('[data-status]').forEach(el => el.onchange = () => change(el.dataset.status, { status: el.value }));
  app.querySelectorAll('[data-restore]').forEach(b => b.onclick = () => change(b.dataset.restore, { deleted: false }));
  app.querySelectorAll('[data-del]').forEach(b => b.onclick = () => {
    if (b.textContent !== 'Confirm delete') return b.textContent = 'Confirm delete';
    change(b.dataset.del, { deleted: true });
  });
}

function watch() {
  if (demo) { concerns = lload(); return adminView(); }
  app.innerHTML = '<p>Loading concerns...</p>';
  stop = onSnapshot(query(collection(db, 'concerns'), orderBy('createdAt', 'desc')), snap => {
    concerns = snap.docs.map(d => ({ id: d.id, ...d.data() }));
    adminView();
  }, () => {
    app.innerHTML = '<section><h2>Access denied</h2><p>This account is not allowed to open the admin page.</p></section>';
    signOut(auth);
  });
}

async function show(next) {
  if (stop) { stop(); stop = null; }
  if (view === 'admin' && next !== 'admin' && auth) signOut(auth);
  $('#demo').hidden = !demo;
  view = next;
  $('#nav').hidden = view === 'home';
  $('#nav').textContent = view === 'admin' ? 'Log out' : 'Home';
  if (view === 'admin') return watch();
  ({ home: homeView, form: formView, login: loginView })[view]();
}
$('#nav').onclick = () => show('home');
async function init() {
  if (configured) {
    try {
      const base = 'https://www.gstatic.com/firebasejs/10.12.2/';
      const [a, f, u] = await Promise.all([import(base + 'firebase-app.js'), import(base + 'firebase-firestore.js'), import(base + 'firebase-auth.js')]);
      ({ initializeApp } = a);
      ({ getFirestore, collection, addDoc, doc, updateDoc, onSnapshot, query, orderBy, serverTimestamp } = f);
      ({ getAuth, signInWithEmailAndPassword, signOut } = u);
      const fb = initializeApp(firebaseConfig);
      db = getFirestore(fb);
      auth = getAuth(fb);
    } catch {
      app.innerHTML = '<section><h2>Cannot connect</h2><p>Check your internet and reload the page.</p></section>';
      return;
    }
  }
  show('home');
}
init();