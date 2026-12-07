/* Pedalou - ligacao com o Supabase (sem bibliotecas, so fetch). */
(function () {
  const CFG = window.PEDALOU_CONFIG || {};
  const ON = !!(CFG.url && CFG.anonKey);
  if (!ON) { console.info('Pedalou: modo local (Supabase nao configurado)'); return; }
  const BASE = CFG.url.replace(/\/$/, '');

  /* ---------- HTTP ---------- */
  async function refreshToken() {
    const s = getSession();
    if (!s || !s.refresh) return false;
    try {
      const r = await fetch(BASE + '/auth/v1/token?grant_type=refresh_token', {
        method: 'POST', headers: { apikey: CFG.anonKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: s.refresh })
      });
      if (!r.ok) throw 0;
      const j = await r.json();
      setSession(Object.assign({}, s, { token: j.access_token, refresh: j.refresh_token }));
      syncUserProfile();
      return true;
    } catch (e) { clearSession(); syncUserProfile(); return false; }
  }
  async function req(path, opts, retry) {
    opts = opts || {}; if (retry === undefined) retry = true;
    const s = getSession();
    const headers = Object.assign({
      apikey: CFG.anonKey,
      Authorization: 'Bearer ' + ((s && s.token) || CFG.anonKey),
      'Content-Type': 'application/json'
    }, opts.headers || {});
    const r = await fetch(BASE + path, Object.assign({}, opts, { headers }));
    if (r.status === 401 && retry) { await refreshToken(); return req(path, opts, false); }
    if (!r.ok) { let t = ''; try { t = await r.text(); } catch (e) {} throw new Error(t || ('Erro ' + r.status)); }
    if (r.status === 204) return null;
    const tx = await r.text();
    return tx ? JSON.parse(tx) : null;
  }
  const sbGet = p => req(p);
  const sbPost = (p, body) => req(p, { method: 'POST', body: JSON.stringify(body), headers: { Prefer: 'return=minimal' } });
  const sbDelete = p => req(p, { method: 'DELETE' });

  /* ---------- Utilidades ---------- */
  function me() { const s = getSession(); return s && s.token ? s : null; }
  function needLogin() {
    if (me()) return true;
    alert('Entre na sua conta para fazer isso.');
    go('login');
    return false;
  }
  function relTime(iso) {
    const m = Math.max(0, Math.round((Date.now() - new Date(iso)) / 60000));
    if (m < 1) return 'Agora';
    if (m < 60) return 'Há ' + m + ' min';
    const h = Math.round(m / 60); if (h < 24) return 'Há ' + h + ' h';
    const d = Math.round(h / 24); return 'Há ' + d + (d === 1 ? ' dia' : ' dias');
  }
  const CAT = {
    obra: ['bg-yellow-100', 'text-yellow-700'], furto: ['bg-orange-100', 'text-orange-700'],
    alagamento: ['bg-blue-100', 'text-blue-700'], acidente: ['bg-red-100', 'text-red-700'],
    ciclovia: ['bg-purple-100', 'text-purple-700'], via: ['bg-gray-100', 'text-gray-700']
  };

  /* ---------- Login e cadastro ---------- */
  function toSession(j) {
    const u = j.user || {}, m = u.user_metadata || {};
    const name = m.name || (u.email || '').split('@')[0];
    return {
      id: u.id, name, email: u.email, initials: initialsFor(name),
      level: m.type === 'estabelecimento' ? 'Estabelecimento' : 'Ciclista Iniciante',
      since: (u.created_at || new Date().toISOString()).slice(0, 4), type: m.type || 'ciclista',
      token: j.access_token, refresh: j.refresh_token
    };
  }
  async function authCall(path, body) {
    const r = await fetch(BASE + path, { method: 'POST', headers: { apikey: CFG.anonKey, 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const j = await r.json().catch(() => ({}));
    if (!r.ok) {
      const msg = (j.msg || j.error_description || j.message || '').toString();
      if (/invalid login/i.test(msg)) throw new Error('E-mail ou senha incorretos.');
      if (/not confirmed/i.test(msg)) throw new Error('Confirme seu e-mail antes de entrar (veja sua caixa de entrada).');
      if (/already|registered/i.test(msg)) throw new Error('Esse e-mail já possui uma conta. Faça login.');
      throw new Error(msg || 'Não foi possível concluir. Tente novamente.');
    }
    return j;
  }
  window.doLogin = async function () {
    const inputs = document.querySelectorAll('#app input');
    const email = (inputs[0] && inputs[0].value || '').trim().toLowerCase(), password = inputs[1] && inputs[1].value || '';
    if (!email || !password) { alert('Digite e-mail e senha.'); return; }
    try {
      const j = await authCall('/auth/v1/token?grant_type=password', { email, password });
      setSession(toSession(j)); syncUserProfile(); go('home'); refresh(true).then(ok => ok && render());
    } catch (e) { alert(e.message); }
  };
  window.createAccount = async function () {
    const name = sessionStorage.getItem('pedalou_reg_name') || '', email = sessionStorage.getItem('pedalou_reg_email') || '';
    const password = (document.getElementById('reg-password') || {}).value || '', confirm = (document.getElementById('reg-confirm') || {}).value || '';
    if (password.length < 8) { alert('A senha precisa ter pelo menos 8 caracteres.'); return; }
    if (password !== confirm) { alert('As senhas não coincidem.'); return; }
    try {
      const j = await authCall('/auth/v1/signup', { email, password, data: { name, type: regType } });
      regStep = 1;
      if (j.access_token) { setSession(toSession(j)); syncUserProfile(); go('home'); }
      else { alert('Conta criada! Confirme seu e-mail e depois faça login.'); go('login'); }
    } catch (e) { alert(e.message); }
  };

  /* ---------- Carregar dados ---------- */
  const dbAlertIds = new Set(), dbPostIds = new Set();
  let last = 0, busy = false;
  async function refresh(force) {
    if (busy || (!force && Date.now() - last < 15000)) return false;
    busy = true;
    try {
      const s = me();
      const [al, po, pl, mine] = await Promise.all([
        sbGet('/rest/v1/alerts_view?select=*&order=created_at.desc&limit=100'),
        sbGet('/rest/v1/posts?select=*,replies(author,text,created_at)&order=created_at.desc&limit=50'),
        sbGet('/rest/v1/places?select=*&approved=eq.true&order=created_at.desc&limit=100'),
        s ? sbGet('/rest/v1/alert_confirmations?select=alert_id&user_id=eq.' + s.id) : Promise.resolve([])
      ]);
      const myConf = new Set((mine || []).map(x => x.alert_id));
      if (al.length) {
        dbAlertIds.clear();
        const items = al.map(r => {
          dbAlertIds.add(r.id);
          const c = CAT[r.cat] || CAT.via;
          return {
            id: r.id, type: safeText(r.label), cat: r.cat, icon: (mapReportTypes[r.cat] || {}).icon || 'warning',
            bg: c[0], text: c[1], location: safeText(r.location || ''), time: relTime(r.created_at),
            confirmations: Math.max(0, r.confirmations - (myConf.has(r.id) ? 1 : 0)),
            description: safeText(r.description || ''), comments: 0
          };
        });
        alertsData.splice(0, alertsData.length, ...items);
        alertConfirmed.clear(); myConf.forEach(id => alertConfirmed.add(id));
        userMapReports.splice(0, userMapReports.length, ...al.map(r => ({
          type: 'alert', id: 'db' + r.id, lat: r.lat, lng: r.lng, name: safeText(r.label),
          distance: 'Relato da comunidade', rating: 'Novo relato'
        })));
      }
      if (po.length) {
        dbPostIds.clear();
        const items = po.map(r => {
          dbPostIds.add(r.id);
          const th = (r.replies || []).slice().sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
            .map(x => ({ author: safeText(x.author), text: safeText(x.text) }));
          return {
            id: r.id, author: safeText(r.author), avatar: initialsFor(r.author), time: relTime(r.created_at),
            text: safeText(r.text), likes: 0, replies: th.length, thread: th
          };
        });
        communityPosts.splice(0, communityPosts.length, ...items);
      }
      for (let i = workshops.length - 1; i >= 0; i--) if (workshops[i].id >= 1000) workshops.splice(i, 1);
      pl.forEach((r, i) => {
        const id = 1000 + i;
        const services = (r.services && r.services.length ? r.services : []).map(safeText);
        if (r.kind === 'loja') services.unshift('Loja de bikes');
        workshops.push({
          id, name: safeText(r.name), address: safeText(r.address || ''), distance: '—', rating: 'Novo', reviews: 0,
          services: services.length ? services : ['Oficina'], hours: safeText(r.hours || 'Consulte'),
          priceRange: 'Consulte', img: 'grad-photo1'
        });
        wGeo[id] = [r.lat, r.lng];
        workshopPhotos[id] = r.photo_url || '';
      });
      last = Date.now();
      return true;
    } catch (e) { console.warn('Pedalou: falha ao sincronizar', e); return false; }
    finally { busy = false; }
  }

  /* ---------- Escrever dados ---------- */
  const _submitMapReport = window.submitMapReport;
  window.submitMapReport = function () {
    if (!needLogin()) return;
    const cfg = mapReportTypes[mapReportType], lat = mapReportLocation.lat, lng = mapReportLocation.lng;
    const ref = mapReportReference.trim(), desc = mapReportDescription.trim();
    _submitMapReport();
    sbPost('/rest/v1/alerts', {
      cat: cfg.cat, label: cfg.label, location: ref || lat.toFixed(5) + ', ' + lng.toFixed(5),
      description: desc || 'Problema relatado por um ciclista no mapa.', lat, lng, author: me().name
    }).then(() => refresh(true)).then(ok => ok && render())
      .catch(e => alert('Não foi possível enviar o alerta: ' + e.message));
  };
  const _toggleConfirm = window.toggleConfirm;
  window.toggleConfirm = function (id) {
    if (!dbAlertIds.has(id)) return _toggleConfirm(id);
    if (!needLogin()) return;
    _toggleConfirm(id);
    const on = alertConfirmed.has(id);
    (on ? sbPost('/rest/v1/alert_confirmations', { alert_id: id })
        : sbDelete('/rest/v1/alert_confirmations?alert_id=eq.' + id + '&user_id=eq.' + me().id)).catch(() => {});
  };
  const _addPost = window.addPost;
  window.addPost = function () {
    const el = document.getElementById('comm-input'); const t = el && el.value.trim(); if (!t) return;
    if (!needLogin()) return;
    _addPost();
    if (communityPosts[0]) { communityPosts[0].text = safeText(t); communityPosts[0].author = safeText(communityPosts[0].author); render(); }
    sbPost('/rest/v1/posts', { author: me().name, text: t }).then(() => refresh(true)).then(ok => ok && render())
      .catch(e => alert('Não foi possível publicar: ' + e.message));
  };
  const _addReply = window.addReply;
  window.addReply = function (id) {
    const el = document.getElementById('reply-' + id); const t = el && el.value.trim(); if (!t) return;
    if (!dbPostIds.has(id)) return _addReply(id);
    if (!needLogin()) return;
    _addReply(id);
    const p = communityPosts.find(x => x.id === id);
    if (p && p.thread.length) { const l = p.thread[p.thread.length - 1]; l.text = safeText(t); l.author = safeText(l.author); render(); }
    sbPost('/rest/v1/replies', { post_id: id, author: me().name, text: t }).catch(e => alert('Não foi possível responder: ' + e.message));
  };

  /* ---------- Cadastro de oficinas e lojas ---------- */
  function resizeImage(file, max) {
    max = max || 1280;
    return new Promise((ok, no) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const k = Math.min(1, max / Math.max(img.width, img.height)), c = document.createElement('canvas');
        c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        c.toBlob(b => { URL.revokeObjectURL(url); b ? ok(b) : no(new Error('Falha ao processar a foto.')); }, 'image/jpeg', 0.82);
      };
      img.onerror = () => no(new Error('Foto inválida.')); img.src = url;
    });
  }
  async function uploadPhoto(file) {
    const blob = await resizeImage(file), s = me();
    const path = s.id + '/' + Date.now() + '.jpg';
    const r = await fetch(BASE + '/storage/v1/object/place-photos/' + path, {
      method: 'POST', headers: { apikey: CFG.anonKey, Authorization: 'Bearer ' + s.token, 'Content-Type': 'image/jpeg' }, body: blob
    });
    if (!r.ok) throw new Error('Não foi possível enviar a foto.');
    return BASE + '/storage/v1/object/public/place-photos/' + path;
  }
  const field = (id, label, ph, type) => '<div><label class="text-xs font-semibold text-gray-500 mb-1 block">' + label +
    '</label><input id="' + id + '" type="' + (type || 'text') + '" placeholder="' + ph + '" class="w-full h-12 rounded-xl border border-gray-200 px-3 text-sm outline-none bg-white"></div>';
  window.screenRegisterPlace = function () {
    return '<div class="min-h-screen bg-app-bg pb-10">' + header('Cadastrar local', 'maintenance') +
      '<div class="px-4 pt-4"><div class="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col gap-3">' +
      '<p class="text-gray-400 text-xs leading-relaxed">Cadastre uma oficina ou loja de bikes para toda a comunidade ver no mapa.</p>' +
      '<div><label class="text-xs font-semibold text-gray-500 mb-1 block">Tipo</label><select id="pl-kind" class="w-full h-12 rounded-xl border border-gray-200 px-3 text-sm bg-white"><option value="oficina">Oficina de bikes</option><option value="loja">Loja de bikes</option></select></div>' +
      field('pl-name', 'Nome do local', 'Ex.: Bike Fácil') +
      field('pl-address', 'Endereço completo', 'Rua, número, bairro, cidade') +
      field('pl-phone', 'Telefone ou WhatsApp', '(81) 90000-0000', 'tel') +
      field('pl-hours', 'Horário de funcionamento', 'Ex.: 08:00 – 18:00') +
      field('pl-services', 'Serviços (separe por vírgula)', 'Calibragem, freios, revisão') +
      '<div><label class="text-xs font-semibold text-gray-500 mb-1 block">Foto do local</label><input id="pl-photo" type="file" accept="image/*" class="w-full text-xs text-gray-500"></div>' +
      '<button id="pl-btn" onclick="submitPlace(this)" class="w-full h-12 bg-primary text-white rounded-2xl font-semibold text-sm mt-1">Cadastrar local</button>' +
      '</div></div></div>';
  };
  screens.registerPlace = window.screenRegisterPlace;
  window.submitPlace = async function (btn) {
    if (!needLogin()) return;
    const v = id => ((document.getElementById(id) || {}).value || '').trim();
    const name = v('pl-name'), address = v('pl-address');
    if (!name || !address) { alert('Preencha o nome e o endereço.'); return; }
    btn.disabled = true; btn.textContent = 'Cadastrando...';
    try {
      const g = await geocodePlace(address);
      const f = document.getElementById('pl-photo') && document.getElementById('pl-photo').files[0];
      const photo_url = f ? await uploadPhoto(f) : null;
      await sbPost('/rest/v1/places', {
        kind: v('pl-kind'), name, address, phone: v('pl-phone') || null, hours: v('pl-hours') || null,
        services: v('pl-services') ? v('pl-services').split(',').map(x => x.trim()).filter(Boolean) : [],
        photo_url, lat: g.lat, lng: g.lon
      });
      await refresh(true);
      alert('Local cadastrado! Ele já aparece para a comunidade.');
      go('maintenance');
    } catch (e) {
      alert('Não foi possível cadastrar: ' + (e && e.message ? e.message : e));
      btn.disabled = false; btn.textContent = 'Cadastrar local';
    }
  };
  const _screenMaintenance = window.screenMaintenance;
  window.screenMaintenance = function () {
    const btn = '<div class="px-4 pt-4"><button onclick="go(\'registerPlace\')" class="w-full h-12 border-2 border-dashed border-primary text-primary rounded-2xl text-sm font-semibold">Cadastrar oficina ou loja</button></div>';
    return _screenMaintenance().replace('<div class="px-4 py-4 flex flex-col gap-4">', btn + '<div class="px-4 py-4 flex flex-col gap-4">');
  };
  screens.maintenance = window.screenMaintenance;

  /* ---------- Atualizar ao trocar de tela ---------- */
  const _go = window.go;
  window.go = function (t) {
    _go(t);
    if (['home', 'map', 'alerts', 'community', 'maintenance'].includes(t)) {
      setTimeout(() => refresh(false).then(ok => {
        const a = document.activeElement;
        if (ok && current === t && !(a && /^(INPUT|TEXTAREA)$/.test(a.tagName))) render();
      }), 400);
    }
  };

  refresh(true).then(ok => ok && render());
})();
