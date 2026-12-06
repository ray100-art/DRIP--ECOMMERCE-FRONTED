/* Account page: sign in / register, then profile and order history. */
(function () {
  const { $, $$, esc, kes, api, Auth, RecentOrders, formatDate, param, toast } = Drip;
  const root = $('#accountPage');

  /* Password reset, step 2: the shopper opened the link from the email (account.html?reset=CODE). */
  function resetForm(code) {
    document.title = 'Choose a new password | ' + window.DRIP_CONFIG.STORE_NAME;
    // Keep the one-time code out of the address bar and browser history once we've read it.
    history.replaceState(null, '', 'account.html');
    root.innerHTML = `
      <div class="auth-box">
        <h1 style="font-size:28px;margin:0 0 6px">Choose a new password</h1>
        <p class="muted" style="margin:0 0 18px">This also signs you out on other devices.</p>
        <form id="resetForm" novalidate>
          <div class="field"><label for="np">New password</label><input id="np" name="password" type="password" autocomplete="new-password" minlength="8" required>
            <span class="hint">At least 8 characters.</span></div>
          <div class="field"><label for="np2">Type it again</label><input id="np2" name="confirm" type="password" autocomplete="new-password" minlength="8" required></div>
          <div class="form-error" role="alert"></div>
          <button class="btn btn-dark btn-block">Save new password</button>
        </form>
        <p style="text-align:center;margin-top:18px"><a href="account.html">Back to sign in</a></p>
      </div>`;
    const form = $('#resetForm');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const err = form.querySelector('.form-error');
      const btn = form.querySelector('button');
      err.textContent = '';
      if (form.password.value.length < 8) { err.textContent = 'Your password needs at least 8 characters'; form.password.focus(); return; }
      if (form.password.value !== form.confirm.value) { err.textContent = "The two passwords don't match"; form.confirm.focus(); return; }
      btn.disabled = true;
      try {
        const session = await api('/api/auth/reset', { method: 'POST', body: { token: code, password: form.password.value } });
        Auth.save(session);
        toast('Your password has been changed');
        signedIn();
      } catch (ex) {
        err.textContent = ex.message;
        btn.disabled = false;
      }
    });
    form.password.focus();
  }

  /* Password reset, step 1: ask for the email address and send the link. */
  function forgotForm(prefill) {
    const box = $('.auth-box');
    box.innerHTML = `
      <h1 style="font-size:28px;margin:0 0 6px">Forgot your password?</h1>
      <p class="muted" style="margin:0 0 18px">Enter the email you signed up with and we'll send you a link to choose a new one.</p>
      <form id="forgotForm" novalidate>
        <div class="field"><label for="fe">Email</label><input id="fe" name="email" type="email" autocomplete="email" required value="${esc(prefill || '')}"></div>
        <div class="form-error" role="alert"></div>
        <button class="btn btn-dark btn-block">Send reset link</button>
      </form>
      <p style="text-align:center;margin-top:18px"><button type="button" class="link-btn" id="backToLogin">Back to sign in</button></p>`;
    $('#backToLogin').addEventListener('click', signedOut);
    const form = $('#forgotForm');
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const err = form.querySelector('.form-error');
      const btn = form.querySelector('button');
      err.textContent = '';
      if (!/^\S+@\S+\.\S+$/.test(form.email.value.trim())) { err.textContent = 'Please enter a valid email address'; form.email.focus(); return; }
      btn.disabled = true;
      try {
        const res = await api('/api/auth/forgot', { method: 'POST', body: { email: form.email.value.trim() } });
        form.outerHTML = `<div class="notice notice-success" role="status"><i class="bi bi-envelope-check"></i><span>${esc(res.message)}</span></div>`;
      } catch (ex) {
        err.textContent = ex.message;
        btn.disabled = false;
      }
    });
    form.email.focus();
  }

  function signedOut() {
    const mode = param('mode') === 'register' ? 'register' : 'login';
    root.innerHTML = `
      <div class="auth-box">
        <div class="tabs" role="tablist">
          <button role="tab" data-tab="login" class="${mode === 'login' ? 'active' : ''}">Sign in</button>
          <button role="tab" data-tab="register" class="${mode === 'register' ? 'active' : ''}">Create account</button>
        </div>
        <form id="loginForm" class="${mode === 'login' ? '' : 'hidden'}" novalidate>
          <div class="field"><label for="le">Email</label><input id="le" name="email" type="email" autocomplete="email" required></div>
          <div class="field"><label for="lp">Password</label><input id="lp" name="password" type="password" autocomplete="current-password" required></div>
          <div class="form-error" role="alert"></div>
          <button class="btn btn-dark btn-block">Sign in</button>
          <p style="text-align:center;margin:14px 0 0"><button type="button" class="link-btn" id="forgotLink">Forgot your password?</button></p>
        </form>
        <form id="registerForm" class="${mode === 'register' ? '' : 'hidden'}" novalidate>
          <div class="row-2">
            <div class="field"><label for="rf">First name</label><input id="rf" name="firstName" autocomplete="given-name" required></div>
            <div class="field"><label for="rl">Last name</label><input id="rl" name="lastName" autocomplete="family-name"></div>
          </div>
          <div class="field"><label for="re">Email</label><input id="re" name="email" type="email" autocomplete="email" required></div>
          <div class="field"><label for="rp">Phone <span class="muted">(optional)</span></label><input id="rp" name="phone" type="tel" autocomplete="tel" placeholder="0712 345 678"></div>
          <div class="field"><label for="rpw">Password</label><input id="rpw" name="password" type="password" autocomplete="new-password" minlength="8" required>
            <span class="hint">At least 8 characters.</span></div>
          <div class="form-error" role="alert"></div>
          <button class="btn btn-dark btn-block">Create account</button>
        </form>
        <p class="muted" style="text-align:center;font-size:14px;margin-top:20px">You can also check out as a guest. An account saves your details and keeps all your orders in one place.</p>
        ${recentOrdersHtml()}
      </div>`;

    $$('[data-tab]').forEach(b => b.addEventListener('click', () => {
      $$('[data-tab]').forEach(x => x.classList.toggle('active', x === b));
      $('#loginForm').classList.toggle('hidden', b.dataset.tab !== 'login');
      $('#registerForm').classList.toggle('hidden', b.dataset.tab !== 'register');
    }));
    $('#forgotLink').addEventListener('click', () => forgotForm($('#le').value));
    submit('#loginForm', '/api/auth/login', f => ({ email: f.email.value, password: f.password.value }));
    submit('#registerForm', '/api/auth/register', f => ({
      firstName: f.firstName.value, lastName: f.lastName.value, email: f.email.value, phone: f.phone.value || null, password: f.password.value,
    }));
  }

  function submit(sel, path, build) {
    const form = $(sel);
    form.addEventListener('submit', async e => {
      e.preventDefault();
      const err = form.querySelector('.form-error');
      const btn = form.querySelector('button.btn');
      err.textContent = '';
      btn.disabled = true;
      try {
        const session = await api(path, { method: 'POST', body: build(form) });
        Auth.save(session);
        const next = param('next');
        if (next && /^[a-z]+\.html/.test(next)) location.href = next;
        else signedIn();
      } catch (ex) {
        err.textContent = ex.message;
        btn.disabled = false;
      }
    });
  }

  function recentOrdersHtml() {
    const recent = RecentOrders.list();
    if (!recent.length) return '';
    return `<div class="card" style="margin-top:24px" id="orders"><h2>Orders on this device</h2>
      ${recent.map(o => `<a class="order-row" href="order.html?t=${esc(o.token)}"><span><strong>${esc(o.number)}</strong>
        <span class="muted" style="font-size:13px;display:block">${formatDate(o.at)}</span></span><span>${kes(o.total)} <i class="bi bi-chevron-right"></i></span></a>`).join('')}
    </div>`;
  }

  async function signedIn() {
    const user = Auth.user();
    root.innerHTML = `
      <div class="page-head"><h1>Hello, ${esc(user.firstName || 'there')}</h1><p class="muted" style="margin:0">${esc(user.email)}</p></div>
      <div class="two-col" style="padding-top:20px">
        <div class="card" id="orders"><h2>My orders</h2><div id="orderList"><div class="skeleton" style="height:60px"></div></div></div>
        <aside class="summary-card">
          <h2>Account</h2>
          <dl class="kv">
            <dt>Name</dt><dd>${esc([user.firstName, user.lastName].filter(Boolean).join(' '))}</dd>
            <dt>Email</dt><dd>${esc(user.email)}</dd>
            ${user.phone ? `<dt>Phone</dt><dd>0${esc(user.phone.slice(3))}</dd>` : ''}
          </dl>
          ${user.admin ? '<a class="btn btn-primary btn-block" style="margin-top:18px" href="admin.html"><i class="bi bi-speedometer2"></i> Shop admin</a>' : ''}
          <a class="btn btn-ghost btn-block" style="margin-top:10px" href="wishlist.html"><i class="bi bi-heart"></i> Wishlist</a>
          <button class="btn btn-ghost btn-block" style="margin-top:10px" id="logout">Sign out</button>
        </aside>
      </div>`;
    $('#logout').addEventListener('click', () => { Auth.clear(); signedOut(); });

    try {
      const [mine, me] = await Promise.all([api('/api/orders/mine'), api('/api/auth/me')]);
      Auth.save({ token: Auth.token(), user: me });
      const seen = new Set(mine.map(o => o.publicToken));
      const deviceOnly = RecentOrders.list().filter(o => !seen.has(o.token));
      const rows = mine.map(o => ({ token: o.publicToken, number: o.orderNumber, at: o.createdAt, total: o.total, status: o.status }))
        .concat(deviceOnly);
      $('#orderList').innerHTML = rows.length ? rows.map(o => `
        <a class="order-row" href="order.html?t=${esc(o.token)}">
          <span><strong>${esc(o.number)}</strong><span class="muted" style="font-size:13px;display:block">${formatDate(o.at)}</span></span>
          <span>${o.status ? `<span class="status-pill status-${o.status}">${o.status.toLowerCase()}</span> ` : ''}${kes(o.total)} <i class="bi bi-chevron-right"></i></span>
        </a>`).join('') : `<div class="empty-state" style="padding:30px"><i class="bi bi-receipt"></i><p>No orders yet.</p><a class="btn btn-dark" href="shop.html">Start shopping</a></div>`;
    } catch (e) {
      if (e.status === 401) { signedOut(); return; }
      $('#orderList').innerHTML = `<div class="notice notice-error"><i class="bi bi-wifi-off"></i><span>${esc(e.message)}</span></div>`;
    }
  }

  if (param('reset')) resetForm(param('reset'));
  else if (Auth.token()) signedIn();
  else signedOut();
})();
