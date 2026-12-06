// UI: HUD, 메뉴(차고/딜러/경매장/업그레이드/튜닝/도색/지도/휠스핀/프로필/랭킹/설정), 채팅, 결과
import { CARS, CAR_BY_ID, BRANDS } from '/shared/cars.js';
import * as E from '/shared/economy.js';
import { CIRCUITS } from './tracks.js';
import { fmtTime } from './race.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const cr = n => Math.round(n).toLocaleString('ko-KR') + ' CR';
const clsBadge = cls => `<span class="cls" style="background:${E.classColor(cls)}">${cls}</span>`;

export class UI {
  constructor(game) {
    this.g = game; this.tab = 'garage'; this.menuOpen = false;
    this.dealerFilter = { q: '', brand: '', cls: '', sort: 'price' };
    this.chatLog = [];
    this.popups = $('#popups');
    this.bindHud();
  }

  bindHud() {
    $('#chat-input').addEventListener('keydown', e => {
      if (e.key === 'Enter') { const t = e.target.value.trim(); if (t) this.g.sendChat(t); e.target.value = ''; e.target.blur(); }
      if (e.key === 'Escape') e.target.blur();
      e.stopPropagation();
    });
    $('#chat-send').addEventListener('click', () => { const i = $('#chat-input'); const t = i.value.trim(); if (t) this.g.sendChat(t); i.value = ''; });
    $('#chat-toggle').addEventListener('click', () => $('#chat').classList.toggle('collapsed'));
    $('#prompt-btn').addEventListener('click', () => this.g.input.push('interact'));
    $('#map-close').addEventListener('click', () => this.toggleMap(false));
    $('#results-ok').addEventListener('click', () => { $('#results').classList.add('hidden'); });
    $('#mapcanvas').addEventListener('click', e => this.mapClick(e));
  }

  // ---------- HUD ----------
  updateProfileChip() {
    const p = this.g.net.profile; if (!p) return;
    const lv = E.levelFromXp(p.xp), tier = E.tierFor(lv.level);
    $('#pc-name').textContent = p.name;
    $('#pc-level').textContent = 'Lv.' + lv.level;
    $('#pc-tier').textContent = tier.name; $('#pc-tier').style.background = tier.color;
    $('#pc-badge').className = 'badge ' + tier.key;
    $('#pc-xp').style.width = (lv.need ? lv.into / lv.need * 100 : 100) + '%';
    $('#pc-cr').textContent = cr(p.credits);
    $('#pc-spin').textContent = p.wheelspins > 0 ? `🎡 ${p.wheelspins}` : '';
  }
  setOnline(on) { $('#net-status').textContent = on ? '● 온라인' : '● 오프라인'; $('#net-status').className = on ? 'on' : 'off'; }

  drawSpeedo(v) {
    const c = this.speedo || (this.speedo = $('#speedo')), g = this.sg || (this.sg = c.getContext('2d'));
    const W = c.width, H = c.height, cx = W / 2, cy = H / 2, R = W * 0.42;
    g.clearRect(0, 0, W, H);
    const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25;
    const rpmK = Math.min(1, v.rpm / v.redline);
    g.lineWidth = W * 0.05; g.lineCap = 'round';
    g.strokeStyle = 'rgba(255,255,255,0.12)'; g.beginPath(); g.arc(cx, cy, R, a0, a1); g.stroke();
    const grad = g.createLinearGradient(0, H, W, 0); grad.addColorStop(0, '#2ee6c8'); grad.addColorStop(0.7, '#ffd23f'); grad.addColorStop(1, '#ff3b3b');
    g.strokeStyle = rpmK > 0.92 ? '#ff3b3b' : grad; g.beginPath(); g.arc(cx, cy, R, a0, a0 + (a1 - a0) * rpmK); g.stroke();
    g.lineWidth = 2; g.strokeStyle = 'rgba(255,80,80,0.8)'; g.beginPath(); g.arc(cx, cy, R + W * 0.04, a0 + (a1 - a0) * 0.92, a1); g.stroke();
    g.fillStyle = '#fff'; g.textAlign = 'center';
    g.font = `800 ${W * 0.26}px "Segoe UI", sans-serif`; g.fillText(Math.round(v.kmh), cx, cy + W * 0.07);
    g.font = `600 ${W * 0.07}px sans-serif`; g.fillStyle = '#aab'; g.fillText('km/h', cx, cy + W * 0.17);
    g.font = `800 ${W * 0.13}px sans-serif`; g.fillStyle = rpmK > 0.92 ? '#ff5050' : '#ffd23f';
    g.fillText(v.reverse ? 'R' : v.vx < 0.3 && v.throttle < 0.05 && v.speed < 0.5 ? 'N' : String(v.gear), cx, cy + W * 0.36);
    g.font = `600 ${W * 0.06}px sans-serif`; g.fillStyle = '#889';
    g.fillText(`${Math.round(v.rpm)} RPM`, cx, cy - W * 0.2);
    if (v.spin > 0.15 || Math.abs(v.slipAngle) > 0.3) { g.fillStyle = '#ff8c2a'; g.fillText(Math.abs(v.slipAngle) > 0.3 ? 'DRIFT' : 'TCS', cx, cy - W * 0.29); }
  }

  drawMinimap(pos, yaw, others, markers) {
    const c = this.mm || (this.mm = $('#minimap')), g = this.mg || (this.mg = c.getContext('2d'));
    const W = c.width, src = this.g.world.minimapCanvas, toM = this.g.world.toMap;
    g.save(); g.clearRect(0, 0, W, W);
    g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); g.clip();
    g.translate(W / 2, W / 2); g.rotate(yaw + Math.PI);
    const zoom = 2.2; g.scale(zoom, zoom);
    g.drawImage(src, -toM(pos.x), -toM(pos.z));
    for (const m of markers) {
      g.fillStyle = '#' + m.color.toString(16).padStart(6, '0');
      g.beginPath(); g.arc(toM(m.x) - toM(pos.x), toM(m.z) - toM(pos.z), 3.5 / zoom * 2, 0, Math.PI * 2); g.fill();
    }
    g.fillStyle = '#4fc3ff';
    for (const o of others) { g.beginPath(); g.arc(toM(o.x) - toM(pos.x), toM(o.z) - toM(pos.z), 2.5, 0, Math.PI * 2); g.fill(); }
    g.restore();
    g.fillStyle = '#ffd23f'; g.beginPath(); g.moveTo(W / 2, W / 2 - 9); g.lineTo(W / 2 - 6, W / 2 + 7); g.lineTo(W / 2 + 6, W / 2 + 7); g.fill();
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 3; g.beginPath(); g.arc(W / 2, W / 2, W / 2 - 2, 0, Math.PI * 2); g.stroke();
  }

  popup(title, sub, color = '#ffd23f') {
    const d = document.createElement('div'); d.className = 'popup';
    d.style.borderColor = color; d.innerHTML = `<b style="color:${color}">${esc(title)}</b><span>${esc(sub || '')}</span>`;
    this.popups.prepend(d);
    setTimeout(() => d.classList.add('out'), 3200); setTimeout(() => d.remove(), 3800);
    while (this.popups.children.length > 4) this.popups.lastChild.remove();
  }
  setSkill(s) {
    const el = $('#skill');
    if (!s) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.innerHTML = `<div class="sk-name">${s.label}</div><div class="sk-score">${Math.round(s.score).toLocaleString()}</div><div class="sk-mult">x${s.mult.toFixed(1)}</div>`;
    el.classList.toggle('lost', !!s.lost);
  }
  setPrompt(m) {
    const el = $('#prompt');
    if (!m) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    $('#prompt-text').innerHTML = `<b>${esc(m.title)}</b><br><small>${esc(m.sub)}</small>`;
  }
  setRaceHud(h) {
    const el = $('#racehud'), tw = $('#tower');
    if (!h) { el.classList.add('hidden'); tw.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    const extra = `<div class="rh-x">🛞 타이어 ${h.tire}% ${h.draft ? '<span class="draft">💨 슬립스트림</span>' : ''}${h.penalty ? ` <span class="pen">+${h.penalty}s 페널티</span>` : ''}${h.warnings ? ` <span class="warn">⚠ ${h.warnings}</span>` : ''}</div>`;
    const warn = h.wrong ? '<div class="rh-warn">⛔ 역주행!</div>' : h.off ? '<div class="rh-warn">코스로 돌아가세요</div>' : '';
    el.innerHTML = h.solo
      ? `<div class="rh-pos">⏱</div><div><div>랩 <b>${h.lap}/${h.laps}</b></div><div>현재 ${h.lapTime}</div><div>베스트 ${h.best}</div>${extra}</div>${warn}`
      : `<div class="rh-pos">${h.pos}<small>/${h.total}</small></div><div><div>랩 <b>${h.lap}/${h.laps}</b> · ${h.time}</div><div>랩 ${h.lapTime} · 베스트 ${h.best}</div>${extra}</div>${warn}`;
    if (h.tower) {
      tw.classList.remove('hidden');
      tw.innerHTML = h.tower.map(x => `<div class="${x.me ? 'me' : ''} ${x.rival ? 'rv' : ''}"><span>${x.pos}</span><b>${esc(x.name)}</b><em>${x.gap}</em></div>`).join('');
    } else tw.classList.add('hidden');
  }
  startLights(n) {
    const el = $('#lights');
    if (n < 0) { el.classList.add('hidden'); return; }
    el.classList.remove('hidden');
    el.innerHTML = [0, 1, 2, 3, 4].map(i => `<i class="${i < n ? 'on' : ''}"></i>`).join('');
  }
  sectorFlash(text, col) {
    const el = $('#sector'); el.textContent = text; el.style.borderColor = col; el.style.color = col;
    el.classList.remove('hidden'); clearTimeout(this.secT); this.secT = setTimeout(() => el.classList.add('hidden'), 2500);
  }
  setEventHud(html) { const el = $('#eventhud'); el.innerHTML = html; el.classList.toggle('hidden', !html); }
  showCountdown() { $('#countdown').classList.remove('hidden'); }
  countdown(t) { const el = $('#countdown'); el.textContent = t; el.classList.remove('hidden'); el.classList.remove('pulse'); void el.offsetWidth; el.classList.add('pulse'); if (t === 'GO!') setTimeout(() => el.classList.add('hidden'), 900); }

  showResults(r) {
    const el = $('#results'); el.classList.remove('hidden');
    $('#results-body').innerHTML = `
      <h2>${esc(r.title)} <small>${r.kind === 'race' ? '레이스 결과' : '타임어택 결과'}</small></h2>
      ${r.kind === 'race' ? `<div class="res-pos">${r.pos}${['st', 'nd', 'rd'][r.pos - 1] || 'th'}</div>` : `<div class="res-pos">${r.best}</div>`}
      <table class="res">${r.results.map((x, i) => `<tr class="${x.me ? 'me' : ''}"><td>${i + 1}</td><td>${esc(x.name)}</td><td>${esc(x.car.name)}</td><td>${x.time ? r.fmt(x.total ?? x.time) : 'DNF'}</td></tr>`).join('')}</table>
      <div class="res-laps">랩 타임: ${r.lapTimes.join(' · ')}</div>
      ${r.penalty ? `<div class="res-laps" style="color:#ff6b6b">페널티 +${r.penalty}초 반영됨</div>` : ''}
      ${r.rival ? `<div class="res-rival ${r.rivalBeaten ? 'win' : 'lose'}">${r.rivalBeaten ? '⚔ 라이벌 레온 크로스 격파!' : '⚔ 레온 크로스에게 패배... 다시 도전하세요'}</div>` : ''}
      <div class="res-reward">+${r.xp.toLocaleString()} XP · +${cr(r.credits)}</div>`;
  }

  addChat(m) {
    const log = $('#chat-log'); const d = document.createElement('div');
    if (m.sys) d.className = 'sys', d.textContent = m.text;
    else d.innerHTML = `<span class="lv">Lv${m.lv || 1}</span> <b>${esc(m.from)}</b>: ${esc(m.text)}`;
    log.appendChild(d); while (log.children.length > 60) log.firstChild.remove();
    log.scrollTop = log.scrollHeight;
    $('#chat').classList.add('flash'); setTimeout(() => $('#chat').classList.remove('flash'), 600);
  }

  // ---------- 지도 ----------
  toggleMap(on = !this.mapOpen) {
    this.mapOpen = on; $('#map').classList.toggle('hidden', !on);
    if (on) this.drawMap();
    this.g.paused = on || this.menuOpen;
  }
  drawMap() {
    const c = $('#mapcanvas'), g = c.getContext('2d'), W = c.width, w = this.g.world;
    g.drawImage(w.minimapCanvas, 0, 0, W, W);
    const k = W / 1024;
    for (const m of this.g.events.markers) {
      const x = w.toMap(m.x) * k, y = w.toMap(m.z) * k;
      g.fillStyle = '#' + m.color.toString(16).padStart(6, '0'); g.strokeStyle = '#000'; g.lineWidth = 2;
      g.beginPath(); g.arc(x, y, m.kind === 'race' ? 9 : 6, 0, Math.PI * 2); g.fill(); g.stroke();
      if (m.kind === 'race') { g.fillStyle = '#fff'; g.font = 'bold 13px sans-serif'; g.fillText(m.title, x + 12, y + 4); }
    }
    const p = this.g.player.veh.pos;
    g.fillStyle = '#ffd23f'; g.beginPath(); g.arc(w.toMap(p.x) * k, w.toMap(p.z) * k, 8, 0, Math.PI * 2); g.fill();
    g.strokeStyle = '#000'; g.stroke();
    for (const o of this.g.remotePositions()) { g.fillStyle = '#4fc3ff'; g.beginPath(); g.arc(w.toMap(o.x) * k, w.toMap(o.z) * k, 5, 0, Math.PI * 2); g.fill(); }
    $('#map-list').innerHTML = this.g.events.markers.filter(m => m.kind === 'race' || m.kind === 'timeattack').map((m, i) => `<button data-mi="${this.g.events.markers.indexOf(m)}" class="${m.kind}">${m.kind === 'race' ? '🏁' : '⏱'} ${esc(m.title)}</button>`).join('');
    $('#map-list').querySelectorAll('button').forEach(b => b.onclick = () => { const m = this.g.events.markers[+b.dataset.mi]; this.g.teleport(m.x, m.z); this.toggleMap(false); });
  }
  mapClick(e) {
    const c = $('#mapcanvas'), rect = c.getBoundingClientRect();
    const fx = (e.clientX - rect.left) / rect.width, fz = (e.clientY - rect.top) / rect.height;
    const x = fx * 6000 - 3000, z = fz * 6000 - 3000;
    const near = this.g.world.nearestRoad(x, z, 4);
    if (near) { this.g.teleport(near.p.x, near.p.z, Math.atan2(near.p.dx, near.p.dz)); this.toggleMap(false); this.popup('빠른 이동', '선택한 위치로 이동했습니다', '#4fc3ff'); }
  }

  // ---------- 메뉴 ----------
  openMenu(tab) {
    this.menuOpen = true; if (tab) this.tab = tab;
    $('#menu').classList.remove('hidden'); document.body.classList.add('menu-open');
    this.g.paused = true; this.g.onMenu(true);
    this.renderMenu();
  }
  closeMenu() {
    if (!this.menuOpen) return;
    this.menuOpen = false; $('#menu').classList.add('hidden'); document.body.classList.remove('menu-open');
    this.g.paused = this.mapOpen; this.g.onMenu(false);
  }
  renderMenu() {
    const tabs = [['story', '📖 스토리'], ['garage', '🏠 차고'], ['dealer', '🚗 딜러'], ['auction', '🔨 경매장'], ['upgrade', '🔧 업그레이드'], ['tune', '⚙️ 튜닝'], ['paint', '🎨 도색'], ['events', '🏁 이벤트'], ['spin', '🎡 휠스핀'], ['profile', '🏅 프로필'], ['ranking', '🏆 랭킹'], ['settings', '⚙ 설정']];
    $('#menu-tabs').innerHTML = tabs.map(([k, n]) => `<button class="${k === this.tab ? 'act' : ''}" data-tab="${k}">${n}</button>`).join('') + `<button class="close" id="menu-close">✕ 닫기</button>`;
    $('#menu-tabs').querySelectorAll('[data-tab]').forEach(b => b.onclick = () => { this.tab = b.dataset.tab; this.g.restorePreview(); this.renderMenu(); });
    $('#menu-close').onclick = () => this.closeMenu();
    const fn = this['tab_' + this.tab]; const body = $('#menu-body');
    body.innerHTML = ''; fn && fn.call(this, body);
  }
  current() { const p = this.g.net.profile; return p.cars.find(c => c.uid === p.current); }
  async act(a, okMsg) {
    const r = await this.g.net.act(a);
    if (!r.ok) this.popup('실패', r.err || '오류', '#ff5050'); else if (okMsg) this.popup(okMsg, '', '#2ee68a');
    if (r.ok) {
      if (a.type === 'upgrade' && r.cost > 0) this.g.emit('upgrade', a);
      if (a.type === 'paint') this.g.emit('paint', a);
      if (a.type === 'buy') this.g.emit('buy', a);
    }
    this.updateProfileChip();
    return r;
  }
  statBars(carId, up, tune) {
    const s = E.carStats(carId, up, tune);
    const bar = (n, v) => `<div class="stat"><span>${n}</span><div class="bar"><i style="width:${v * 10}%"></i></div><em>${v.toFixed(1)}</em></div>`;
    return `<div class="pi">${clsBadge(s.cls)} <b>${s.pi}</b> <small>${Math.round(s.power)}hp · ${Math.round(s.weight)}kg · 최고 ${Math.round(s.topSpeed)}km/h</small></div>
      ${bar('가속', s.accel)}${bar('최고속도', s.speedRating)}${bar('핸들링', s.handlingRating)}${bar('제동', s.brakingRating)}`;
  }

  tab_story(el) { this.g.story.renderTab(el); }

  tab_garage(el) {
    const p = this.g.net.profile;
    el.innerHTML = `<h2>내 차고 <small>${p.cars.length}대</small></h2><div class="grid" id="gl"></div>`;
    const gl = el.querySelector('#gl');
    gl.innerHTML = p.cars.map(oc => {
      const c = CAR_BY_ID[oc.carId], s = E.carStats(oc.carId, oc.up, oc.tune);
      return `<div class="card ${oc.uid === p.current ? 'sel' : ''}" data-uid="${oc.uid}"><div class="sw" style="background:${oc.paint.body}"></div>
        <div class="cn">${esc(c.brand)}</div><div class="cm">${esc(c.model)} <small>${c.year}</small></div><div>${clsBadge(s.cls)} ${s.pi}</div></div>`;
    }).join('');
    gl.querySelectorAll('.card').forEach(cd => cd.onclick = () => this.showOwned(cd.dataset.uid));
    const cur = this.current(); if (cur) this.showOwned(cur.uid, true);
  }
  showOwned(uid, silent) {
    const p = this.g.net.profile, oc = p.cars.find(c => c.uid === uid); if (!oc) return;
    const c = CAR_BY_ID[oc.carId];
    this.g.previewOwned(oc);
    let d = $('#menu-detail'); if (!d) { d = document.createElement('div'); d.id = 'menu-detail'; $('#menu-body').appendChild(d); }
    d.innerHTML = `<h3>${esc(c.name)}</h3><div class="spec">${c.drive} · ${c.engine} · ${({ hatch: '해치백', sedan: '세단', coupe: '쿠페', sports: '스포츠카', super: '슈퍼카', hyper: '하이퍼카', suv: 'SUV', truck: '픽업트럭', offroad: '오프로더', wagon: '왜건', muscle: '머슬카', classic: '클래식', rally: '랠리', track: '트랙 전용' })[c.body]}</div>
      ${this.statBars(oc.carId, oc.up, oc.tune)}
      <div class="btns"><button class="pri" id="b-drive">${uid === p.current ? '✔ 운전 중' : '이 차로 운전'}</button>
      <button id="b-sell">딜러 판매 (${cr(E.sellValue(oc))})</button><button id="b-auc">경매 출품</button></div>`;
    d.querySelector('#b-drive').onclick = async () => { const r = await this.act({ type: 'select', uid }); if (r.ok) { this.g.applyCurrentCar(); this.renderMenu(); } };
    d.querySelector('#b-sell').onclick = async () => { if (!confirm(`${c.name} 을(를) ${cr(E.sellValue(oc))} 에 판매할까요?`)) return; const r = await this.act({ type: 'sell', uid }, '판매 완료'); if (r.ok) { this.g.applyCurrentCar(); this.renderMenu(); } };
    d.querySelector('#b-auc').onclick = () => { this.auctionSell = uid; this.tab = 'auction'; this.renderMenu(); };
  }

  tab_dealer(el) {
    const f = this.dealerFilter;
    el.innerHTML = `<h2>자동차 딜러 <small>${CARS.length}종 · ${BRANDS.length}개 브랜드</small></h2>
      <div class="filters"><input id="df-q" placeholder="검색 (모델/브랜드)" value="${esc(f.q)}">
      <select id="df-b"><option value="">전체 브랜드</option>${BRANDS.map(b => `<option ${b === f.brand ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select>
      <select id="df-c"><option value="">전체 클래스</option>${E.CLASSES.map(c => `<option ${c.cls === f.cls ? 'selected' : ''}>${c.cls}</option>`).join('')}</select>
      <select id="df-s"><option value="price" ${f.sort === 'price' ? 'selected' : ''}>가격순</option><option value="pi" ${f.sort === 'pi' ? 'selected' : ''}>PI순</option><option value="year" ${f.sort === 'year' ? 'selected' : ''}>연식순</option><option value="brand" ${f.sort === 'brand' ? 'selected' : ''}>브랜드순</option></select></div>
      <div class="grid" id="dl"></div>`;
    const draw = () => {
      let list = CARS.map(c => ({ c, s: E.carStats(c.id) }));
      const q = f.q.toLowerCase();
      if (q) list = list.filter(x => (x.c.brand + ' ' + x.c.model).toLowerCase().includes(q));
      if (f.brand) list = list.filter(x => x.c.brand === f.brand);
      if (f.cls) list = list.filter(x => x.s.cls === f.cls);
      list.sort((a, b) => f.sort === 'pi' ? b.s.pi - a.s.pi : f.sort === 'year' ? b.c.year - a.c.year : f.sort === 'brand' ? a.c.brand.localeCompare(b.c.brand) : a.c.price - b.c.price);
      const dl = el.querySelector('#dl');
      dl.innerHTML = list.map(({ c, s }) => `<div class="card" data-id="${c.id}"><div class="sw" style="background:${c.color}"></div><div class="cn">${esc(c.brand)}</div><div class="cm">${esc(c.model)} <small>${c.year}</small></div><div>${clsBadge(s.cls)} ${s.pi} · <b>${cr(c.price)}</b></div></div>`).join('') || '<p>검색 결과가 없습니다</p>';
      dl.querySelectorAll('.card').forEach(cd => cd.onclick = () => this.showDealerCar(cd.dataset.id));
    };
    el.querySelector('#df-q').oninput = e => { f.q = e.target.value; draw(); };
    el.querySelector('#df-b').onchange = e => { f.brand = e.target.value; draw(); };
    el.querySelector('#df-c').onchange = e => { f.cls = e.target.value; draw(); };
    el.querySelector('#df-s').onchange = e => { f.sort = e.target.value; draw(); };
    draw();
  }
  showDealerCar(id) {
    const c = CAR_BY_ID[id]; const p = this.g.net.profile;
    this.g.previewCar(id);
    let d = $('#menu-detail'); if (!d) { d = document.createElement('div'); d.id = 'menu-detail'; $('#menu-body').appendChild(d); }
    const owned = p.cars.filter(x => x.carId === id).length;
    d.innerHTML = `<h3>${esc(c.name)}</h3><div class="spec">${c.drive} · ${c.engine} · ${c.hp}hp · ${c.kg}kg ${owned ? `· 보유 ${owned}대` : ''}</div>
      ${this.statBars(id, E.defaultUpgrades(), E.defaultTune())}
      <div class="btns"><button class="pri" id="b-buy" ${p.credits < c.price ? 'disabled' : ''}>구매 ${cr(c.price)}</button><button id="b-hear">🔊 배기음 듣기</button></div>`;
    d.querySelector('#b-buy').onclick = async () => {
      if (!confirm(`${c.name} 을(를) ${cr(c.price)} 에 구매할까요?`)) return;
      const r = await this.act({ type: 'buy', carId: id }, '구매 완료! 차고에 추가되었습니다');
      if (r.ok && r.car) { await this.act({ type: 'select', uid: r.car.uid }); this.g.applyCurrentCar(); this.tab = 'garage'; this.renderMenu(); }
    };
    d.querySelector('#b-hear').onclick = () => this.g.revPreview(id);
  }

  tab_auction(el) {
    const list = this.g.auctions || [];
    const p = this.g.net.profile;
    if (!this.g.net.online) { el.innerHTML = '<h2>경매장</h2><p>경매장은 서버 연결(온라인)이 필요합니다.</p>'; return; }
    const sell = this.auctionSell && p.cars.find(c => c.uid === this.auctionSell);
    el.innerHTML = `<h2>경매장 <small>실시간 · 플레이어 간 거래</small></h2>
      <div class="auc-sell">${sell ? `<b>출품:</b> ${esc(CAR_BY_ID[sell.carId].name)}
        <input id="as-start" type="number" placeholder="시작가" value="${Math.round(E.sellValue(sell) * 1.2)}"> <input id="as-buy" type="number" placeholder="즉시구매가(선택)" value="${Math.round(E.sellValue(sell) * 2)}">
        <select id="as-h"><option value="0.5">30분</option><option value="1" selected>1시간</option><option value="3">3시간</option><option value="6">6시간</option><option value="12">12시간</option><option value="24">24시간</option></select>
        <button class="pri" id="as-go">출품하기</button> <button id="as-x">취소</button>` : `<small>차고에서 차량을 선택해 '경매 출품'을 누르면 출품할 수 있습니다.</small>`}</div>
      <div class="filters"><input id="af-q" placeholder="검색"></div>
      <div class="grid" id="al"></div>`;
    if (sell) {
      el.querySelector('#as-go').onclick = async () => {
        const r = await this.g.net.req({ t: 'auctionCreate', uid: sell.uid, start: +el.querySelector('#as-start').value, buyout: +el.querySelector('#as-buy').value, hours: +el.querySelector('#as-h').value });
        if (r.ok) { this.g.net.setProfile(r.profile); this.popup('출품 완료', '경매가 시작되었습니다', '#2ee68a'); this.auctionSell = null; this.g.applyCurrentCar(); this.renderMenu(); }
        else this.popup('실패', r.err, '#ff5050');
      };
      el.querySelector('#as-x').onclick = () => { this.auctionSell = null; this.renderMenu(); };
    }
    const draw = () => {
      const q = (el.querySelector('#af-q').value || '').toLowerCase();
      const now = Date.now();
      const al = el.querySelector('#al');
      al.innerHTML = list.filter(a => CAR_BY_ID[a.car.carId] && CAR_BY_ID[a.car.carId].name.toLowerCase().includes(q)).sort((a, b) => a.ends - b.ends).map(a => {
        const c = CAR_BY_ID[a.car.carId], s = E.carStats(a.car.carId, a.car.up, a.car.tune);
        const left = Math.max(0, a.ends - now), mm = Math.floor(left / 60000), ss = Math.floor(left / 1000) % 60;
        return `<div class="card auc" data-id="${a.id}"><div class="sw" style="background:${a.car.paint.body}"></div><div class="cn">${esc(c.brand)}</div><div class="cm">${esc(c.model)} <small>${c.year}</small></div>
          <div>${clsBadge(s.cls)} ${s.pi}</div><div class="ab">현재가 <b>${cr(a.bid || a.start)}</b>${a.bidder ? ` <small>(${esc(a.bidder)})</small>` : ''}</div>
          ${a.buyout ? `<div class="ab">즉시구매 ${cr(a.buyout)}</div>` : ''}<div class="at">⏳ ${mm >= 60 ? Math.floor(mm / 60) + '시간 ' + (mm % 60) + '분' : mm + '분 ' + ss + '초'} · 판매자 ${esc(a.seller)}</div></div>`;
      }).join('') || '<p>진행 중인 경매가 없습니다</p>';
      al.querySelectorAll('.card').forEach(cd => cd.onclick = () => this.showAuction(+cd.dataset.id));
    };
    el.querySelector('#af-q').oninput = draw;
    draw();
    clearInterval(this.aucTimer); this.aucTimer = setInterval(() => { if (this.menuOpen && this.tab === 'auction' && !document.activeElement.matches('input')) draw(); else if (!this.menuOpen || this.tab !== 'auction') clearInterval(this.aucTimer); }, 1000);
  }
  showAuction(id) {
    const a = (this.g.auctions || []).find(x => x.id === id); if (!a) return;
    const c = CAR_BY_ID[a.car.carId];
    this.g.previewCar(a.car.carId, a.car.paint);
    let d = $('#menu-detail'); if (!d) { d = document.createElement('div'); d.id = 'menu-detail'; $('#menu-body').appendChild(d); }
    const min = a.bid ? Math.ceil(a.bid * 1.05) : a.start;
    const ups = Object.entries(a.car.up).filter(([, v]) => v > 0).map(([k, v]) => `${E.UPGRADES[k].name.split(' ')[0]} ${v}`).join(', ') || '순정';
    d.innerHTML = `<h3>${esc(c.name)}</h3><div class="spec">업그레이드: ${esc(ups)} · 입찰 ${a.bids}회</div>${this.statBars(a.car.carId, a.car.up, a.car.tune)}
      <div class="btns"><input id="bid-amt" type="number" value="${min}" min="${min}"><button class="pri" id="b-bid">입찰</button>${a.buyout ? `<button id="b-bo">즉시구매 ${cr(a.buyout)}</button>` : ''}</div>`;
    d.querySelector('#b-bid').onclick = async () => {
      const r = await this.g.net.req({ t: 'auctionBid', id, amount: +d.querySelector('#bid-amt').value });
      if (r.ok) { this.g.net.setProfile(r.profile); this.popup('입찰 성공', '최고 입찰자입니다', '#2ee68a'); } else this.popup('입찰 실패', r.err, '#ff5050');
      this.updateProfileChip();
    };
    const bo = d.querySelector('#b-bo');
    if (bo) bo.onclick = async () => {
      if (!confirm(`${cr(a.buyout)} 에 즉시 구매할까요?`)) return;
      const r = await this.g.net.req({ t: 'auctionBuyout', id });
      if (r.ok) { this.g.net.setProfile(r.profile); this.popup('즉시구매 완료', '곧 차고에 도착합니다', '#2ee68a'); } else this.popup('실패', r.err, '#ff5050');
      this.updateProfileChip();
    };
  }

  tab_upgrade(el) {
    const oc = this.current(); if (!oc) return;
    const c = CAR_BY_ID[oc.carId];
    this.g.previewOwned(oc);
    el.innerHTML = `<h2>업그레이드 <small>${esc(c.name)}</small></h2><div id="upstats">${this.statBars(oc.carId, oc.up, oc.tune)}</div><div class="ups"></div>`;
    const ups = el.querySelector('.ups');
    ups.innerHTML = Object.entries(E.UPGRADES).map(([k, u]) => `<div class="up"><div><b>${u.name}</b><small>${u.desc}</small></div><div class="lv">${[0, 1, 2, 3].map(l => {
      const cost = l > oc.up[k] ? Array.from({ length: l - oc.up[k] }, (_, i) => E.upgradeCost(oc.carId, k, oc.up[k] + i + 1)).reduce((a, b) => a + b, 0) : 0;
      return `<button class="${l === oc.up[k] ? 'act' : l < oc.up[k] ? 'own' : ''}" data-k="${k}" data-l="${l}">${['순정', '스트리트', '스포츠', '레이스'][l]}${cost ? `<small>${cr(cost)}</small>` : ''}</button>`;
    }).join('')}</div></div>`).join('');
    ups.querySelectorAll('button').forEach(b => b.onclick = async () => {
      const r = await this.act({ type: 'upgrade', uid: oc.uid, key: b.dataset.k, level: +b.dataset.l }, '업그레이드 적용');
      if (r.ok) { this.g.applyCurrentCar(); this.renderMenu(); }
    });
  }

  tab_tune(el) {
    const oc = this.current(); if (!oc) return; const t = oc.tune;
    this.g.previewOwned(oc);
    const sl = (k, n, a, b, step, desc) => `<div class="tn"><label>${n} <em id="tv-${k}">${(+t[k]).toFixed(2)}</em></label><input type="range" data-k="${k}" min="${a}" max="${b}" step="${step}" value="${t[k]}"><small>${desc}</small></div>`;
    el.innerHTML = `<h2>튜닝 <small>${esc(CAR_BY_ID[oc.carId].name)}</small></h2>
      ${sl('finalDrive', '기어비 (파이널)', 0.7, 1.4, 0.01, '높을수록 최고속도↑, 가속↓')}
      ${sl('downforce', '다운포스', 0, 1, 0.01, '높을수록 코너 그립↑, 최고속도↓ (에어로 업그레이드 필요)')}
      ${sl('brakeBias', '브레이크 밸런스 (앞)', 0.3, 0.8, 0.01, '앞쪽 비율이 낮을수록 오버스티어 성향')}
      ${sl('steerLock', '조향각', 0, 1, 0.01, '드리프트에는 큰 조향각이 유리')}
      ${sl('rideHeight', '차고 높이', 0, 1, 0.01, '낮을수록 시각적으로 낮아짐')}
      <div class="tn"><label><input type="checkbox" data-k="driftMode" ${t.driftMode ? 'checked' : ''}> 드리프트 세팅 (뒤 그립 감소, 보조 해제)</label></div>
      <div class="tn"><label><input type="checkbox" data-k="manual" ${t.manual ? 'checked' : ''}> 수동 변속 (Q/E, LB/RB, 화면 버튼)</label></div>
      <div class="btns"><button class="pri" id="tn-save">튜닝 저장</button><button id="tn-reset">기본값</button></div>`;
    el.querySelectorAll('input[type=range]').forEach(i => i.oninput = () => { el.querySelector('#tv-' + i.dataset.k).textContent = (+i.value).toFixed(2); });
    const collect = () => { const o = {}; el.querySelectorAll('[data-k]').forEach(i => o[i.dataset.k] = i.type === 'checkbox' ? i.checked : +i.value); return o; };
    el.querySelector('#tn-save').onclick = async () => { const r = await this.act({ type: 'tune', uid: oc.uid, tune: collect() }, '튜닝 저장 완료'); if (r.ok) this.g.applyCurrentCar(); };
    el.querySelector('#tn-reset').onclick = async () => { const r = await this.act({ type: 'tune', uid: oc.uid, tune: E.defaultTune() }, '기본값 복원'); if (r.ok) { this.g.applyCurrentCar(); this.renderMenu(); } };
  }

  tab_paint(el) {
    const oc = this.current(); if (!oc) return;
    const p = { ...oc.paint };
    this.g.previewOwned(oc);
    const swatches = ['#c0121c', '#ff6a00', '#f5c400', '#2e8b57', '#00a6d6', '#1d4fd8', '#6a0dad', '#ff2d78', '#f2f2f2', '#8a8f98', '#2b2f36', '#111111', '#b5a642', '#7a1020', '#5ad1c4', '#ffb3c7'];
    el.innerHTML = `<h2>도색 <small>${esc(CAR_BY_ID[oc.carId].name)} · 적용 비용 500 CR</small></h2>
      <div class="tn"><label>바디 색상</label><div class="sws">${swatches.map(s => `<i data-c="${s}" style="background:${s}"></i>`).join('')}<input type="color" id="pc-body" value="${p.body}"></div></div>
      <div class="tn"><label>메탈릭 <em id="pv-m">${p.metallic.toFixed(2)}</em></label><input type="range" id="pc-m" min="0" max="1" step="0.01" value="${p.metallic}"></div>
      <div class="tn"><label>광택 (거칠기) <em id="pv-r">${p.rough.toFixed(2)}</em></label><input type="range" id="pc-r" min="0.02" max="1" step="0.01" value="${p.rough}"><small>낮을수록 유광, 높을수록 무광(매트)</small></div>
      <div class="tn"><label>스트라이프 / 리버리</label><select id="pc-st">${[['none', '없음'], ['center', '센터 스트라이프'], ['twin', '트윈 스트라이프'], ['side', '사이드 라인'], ['livery', '레이싱 리버리']].map(([v, n]) => `<option value="${v}" ${p.stripe === v ? 'selected' : ''}>${n}</option>`).join('')}</select>
        <input type="color" id="pc-sc" value="${p.stripeColor}"></div>
      <div class="tn"><label>레이싱 넘버 (0=없음)</label><input type="number" id="pc-num" min="0" max="99" value="${p.number || 0}"></div>
      <div class="tn"><label>휠 색상</label><input type="color" id="pc-rim" value="${p.rim}"> <label>캘리퍼</label><input type="color" id="pc-cal" value="${p.caliper}"></div>
      <div class="tn"><label>프리셋</label><div class="btns"><button data-pre="matte">매트 블랙</button><button data-pre="chrome">크롬</button><button data-pre="pearl">펄 화이트</button><button data-pre="gold">골드</button></div></div>
      <div class="btns"><button class="pri" id="pc-save">도색 적용</button><button id="pc-undo">되돌리기</button></div>`;
    const live = () => this.g.previewPaint(p);
    el.querySelectorAll('.sws i').forEach(i => i.onclick = () => { p.body = i.dataset.c; el.querySelector('#pc-body').value = p.body; live(); });
    el.querySelector('#pc-body').oninput = e => { p.body = e.target.value; live(); };
    el.querySelector('#pc-m').oninput = e => { p.metallic = +e.target.value; el.querySelector('#pv-m').textContent = p.metallic.toFixed(2); live(); };
    el.querySelector('#pc-r').oninput = e => { p.rough = +e.target.value; el.querySelector('#pv-r').textContent = p.rough.toFixed(2); live(); };
    el.querySelector('#pc-st').onchange = e => { p.stripe = e.target.value; live(); };
    el.querySelector('#pc-sc').oninput = e => { p.stripeColor = e.target.value; live(); };
    el.querySelector('#pc-num').oninput = e => { p.number = Math.max(0, Math.min(99, +e.target.value | 0)); live(); };
    el.querySelector('#pc-rim').oninput = e => { p.rim = e.target.value; live(); };
    el.querySelector('#pc-cal').oninput = e => { p.caliper = e.target.value; live(); };
    el.querySelectorAll('[data-pre]').forEach(b => b.onclick = () => {
      const pre = { matte: { body: '#141414', metallic: 0.1, rough: 0.85 }, chrome: { body: '#d8dde3', metallic: 1, rough: 0.04 }, pearl: { body: '#f4f1ea', metallic: 0.55, rough: 0.12 }, gold: { body: '#c9a227', metallic: 1, rough: 0.18 } }[b.dataset.pre];
      Object.assign(p, pre); this.renderMenuKeep = true; live();
      el.querySelector('#pc-body').value = p.body; el.querySelector('#pc-m').value = p.metallic; el.querySelector('#pc-r').value = p.rough;
    });
    el.querySelector('#pc-save').onclick = async () => { const r = await this.act({ type: 'paint', uid: oc.uid, paint: p }, '도색 완료!'); if (r.ok) this.g.applyCurrentCar(); };
    el.querySelector('#pc-undo').onclick = () => { this.g.previewOwned(oc); this.renderMenu(); };
  }

  tab_events(el) {
    const p = this.g.net.profile;
    const diff = +(localStorage.getItem('rw_diff') ?? 1);
    el.innerHTML = `<h2>이벤트 <small>서킷 10개 · 드리프트 존 · 스피드 트랩</small></h2>
    <div class="tn"><label>AI 난이도 (높을수록 보상 증가)</label><div class="btns diff">${['쉬움 x0.8', '보통 x1.0', '어려움 x1.35', '프로 x1.7'].map((t, i) => `<button class="${i === diff ? 'pri' : ''}" data-diff="${i}">${t}</button>`).join('')}</div></div>
    <div class="evl">${CIRCUITS.map(c => {
      const r = this.g.world.roads.find(x => x.id === c.id);
      const won = p.stats.circuitsWon[c.id] || 0; const ta = +localStorage.getItem('rw_ta_' + c.id);
      return `<div class="ev"><div><b>🏁 ${esc(c.name)}</b><small>${esc(c.desc)} · ${(r.len / 1000).toFixed(2)}km · ${c.laps}랩 ${won ? `· 🏆${won}승` : ''} ${ta ? `· TA ${fmtTime(ta)}` : ''}</small></div>
        <div class="btns"><button class="pri" data-race="${c.id}">레이스</button><button data-ta="${c.id}">타임어택</button><button data-go="${c.id}">이동</button></div></div>`;
    }).join('')}</div>
    <h3>기록</h3><div class="evl">${Object.entries(this.g.events.speedBest).map(([k, v]) => `<div class="ev"><b>📸 ${esc(k)}</b> ${v} km/h</div>`).join('')}${Object.entries(this.g.events.driftBest).map(([k, v]) => `<div class="ev"><b>🌀 ${esc(k)}</b> ${v.toLocaleString()} 점</div>`).join('')}</div>`;
    el.querySelectorAll('[data-diff]').forEach(b => b.onclick = () => { localStorage.setItem('rw_diff', b.dataset.diff); this.renderMenu(); });
    const mk = (id, kind) => this.g.events.markers.find(m => m.kind === kind && m.data.circuit && m.data.circuit.id === id);
    el.querySelectorAll('[data-race]').forEach(b => b.onclick = () => { this.closeMenu(); this.g.events.start(mk(b.dataset.race, 'race')); });
    el.querySelectorAll('[data-ta]').forEach(b => b.onclick = () => { this.closeMenu(); this.g.events.start(mk(b.dataset.ta, 'timeattack')); });
    el.querySelectorAll('[data-go]').forEach(b => b.onclick = () => { const m = mk(b.dataset.go, 'race'); this.g.teleport(m.x, m.z); this.closeMenu(); });
  }

  tab_spin(el) {
    const p = this.g.net.profile;
    el.innerHTML = `<h2>휠스핀 <small>레벨업 할 때마다 1회 획득</small></h2><div class="spin"><div class="wheel" id="wheel">🎡</div>
      <p>보유 휠스핀: <b>${p.wheelspins}</b></p><button class="pri big" id="spin-go" ${p.wheelspins > 0 ? '' : 'disabled'}>돌리기!</button><div id="spin-res"></div></div>`;
    el.querySelector('#spin-go').onclick = async () => {
      const w = el.querySelector('#wheel'); w.classList.add('spinning'); el.querySelector('#spin-go').disabled = true;
      const r = await this.g.net.act({ type: 'wheelspin' });
      setTimeout(() => {
        w.classList.remove('spinning');
        if (!r.ok) { this.popup('실패', r.err, '#ff5050'); return; }
        const txt = r.prize === 'car' ? `🚗 ${CAR_BY_ID[r.carId].name} 획득!` : `💰 ${cr(r.amount)} 획득!`;
        el.querySelector('#spin-res').innerHTML = `<div class="prize">${esc(txt)}</div>`;
        this.popup('휠스핀 보상', txt, '#ffd23f'); this.g.audio.chime();
        if (r.prize === 'car') this.g.previewCar(r.carId, r.car && r.car.paint);
        this.updateProfileChip();
        setTimeout(() => { if (this.tab === 'spin' && this.menuOpen) { const keep = el.querySelector('#spin-res').innerHTML; this.renderMenu(); $('#spin-res').innerHTML = keep; } }, 300);
      }, 2200);
    };
  }

  tab_profile(el) {
    const p = this.g.net.profile, lv = E.levelFromXp(p.xp), tier = E.tierFor(lv.level);
    const next = E.TIERS.find(t => t.min > lv.level);
    el.innerHTML = `<h2>프로필</h2>
      <div class="prof"><div class="badge big ${tier.key}"></div><div><div class="pn">${esc(p.name)} <button id="rn">이름 변경</button></div>
      <div>레벨 <b>${lv.level}</b> / ${E.MAX_LEVEL} · <span style="color:${tier.color}">${tier.name} 등급</span></div>
      <div class="xpbar"><i style="width:${lv.need ? lv.into / lv.need * 100 : 100}%"></i></div><small>${lv.need ? `${lv.into.toLocaleString()} / ${lv.need.toLocaleString()} XP` : '최고 레벨!'}</small>
      <div class="goal">${next ? `🎯 다음 등급 <b style="color:${next.color}">${next.name}</b> 까지 Lv.${next.min} (${next.min - lv.level}레벨 남음)` : '🏅 금색 배지 달성! 당신은 Racing World 골드 드라이버입니다'}</div></div></div>
      <div class="tiers">${E.TIERS.map(t => `<div class="tier ${lv.level >= t.min ? 'got' : ''}"><div class="badge ${t.key}"></div><b>${t.name}</b><small>Lv.${t.min}+</small></div>`).join('')}</div>
      <div class="statsg"><div>레이스 <b>${p.stats.races}</b></div><div>우승 <b>${p.stats.wins}</b></div><div>포디움 <b>${p.stats.podiums}</b></div>
      <div>최고 드리프트 <b>${(p.stats.driftBest || 0).toLocaleString()}</b></div><div>최고 속도 <b>${p.stats.speedBest || 0} km/h</b></div><div>주행거리 <b>${(p.stats.distance || 0).toFixed(1)} km</b></div>
      <div>보유 차량 <b>${p.cars.length}</b></div><div>크레딧 <b>${cr(p.credits)}</b></div></div>`;
    el.querySelector('#rn').onclick = async () => { const n = prompt('새 이름 (최대 16자)', p.name); if (n) { await this.act({ type: 'rename', name: n }, '이름 변경 완료'); this.renderMenu(); } };
  }

  async tab_ranking(el) {
    el.innerHTML = '<h2>랭킹</h2><p>불러오는 중...</p>';
    if (!this.g.net.online) { el.innerHTML = '<h2>랭킹</h2><p>온라인 연결이 필요합니다.</p>'; return; }
    const r = await this.g.net.req({ t: 'leaderboard' });
    if (!r.ok) return;
    el.innerHTML = `<h2>랭킹 <small>XP 기준 상위 30</small></h2><table class="res">${r.list.map((x, i) => {
      const t = E.tierFor(x.level);
      return `<tr><td>${i + 1}</td><td><span class="badge sm ${t.key}"></span> ${esc(x.name)}</td><td>Lv.${x.level}</td><td>🏆${x.wins}</td><td>🌀${(x.drift || 0).toLocaleString()}</td><td>${x.speed || 0}km/h</td></tr>`;
    }).join('')}</table>`;
  }

  tab_settings(el) {
    const g = this.g;
    el.innerHTML = `<h2>설정</h2>
      <div class="tn"><label>그래픽 품질 (재시작 시 완전 적용)</label><select id="st-q"><option value="low">낮음</option><option value="medium">중간</option><option value="high">높음 (AAA)</option></select></div>
      <div class="tn"><label>시간대 <em id="st-tv"></em></label><input type="range" id="st-t" min="0" max="1" step="0.005" value="${g.world.time}"><label><input type="checkbox" id="st-cycle" ${g.dayCycle ? 'checked' : ''}> 낮/밤 자동 순환</label></div>
      <div class="tn"><label>조향 방식 (아이패드)</label><select id="st-steer"><option value="slider">슬라이드 조향</option><option value="buttons">좌/우 버튼</option><option value="tilt">기울기 (자이로)</option></select></div>
      <div class="tn"><label><input type="checkbox" id="st-tcs" ${g.player.veh.assist.tcs ? 'checked' : ''}> 트랙션 컨트롤</label> <label><input type="checkbox" id="st-stm" ${g.player.veh.assist.stm ? 'checked' : ''}> 주행 안정 보조</label></div>
      <div class="tn"><label>음량</label><input type="range" id="st-vol" min="0" max="1" step="0.01" value="${g.audio.volume}"></div>
      <div class="tn"><label><input type="checkbox" id="st-touch" ${document.body.classList.contains('show-touch') ? 'checked' : ''}> 터치 컨트롤 표시</label></div>
      <div class="tn"><small>조작: W/↑ 가속 · S/↓ 브레이크/후진 · A/D 조향 · Space 핸드브레이크 · C 카메라 · R 리셋 · Q/E 변속 · M 지도 · F 이벤트 · Enter 채팅 · Esc 메뉴<br>게임패드: RT 가속 · LT 브레이크 · A 핸드브레이크 · Y 카메라 · X 리셋 · LB/RB 변속 · Start 메뉴</small></div>
      <div class="btns"><button id="st-save">저장 데이터 내보내기</button><button id="st-load">불러오기</button></div>`;
    const q = el.querySelector('#st-q'); q.value = g.quality;
    q.onchange = () => { localStorage.setItem('rw_quality', q.value); g.applyQuality(q.value); this.popup('그래픽 설정', '일부 설정은 새로고침 후 적용됩니다', '#4fc3ff'); };
    const tv = () => { const h = g.world.time * 24; el.querySelector('#st-tv').textContent = `${String(Math.floor(h)).padStart(2, '0')}:${String(Math.floor(h % 1 * 60)).padStart(2, '0')}`; };
    tv();
    el.querySelector('#st-t').oninput = e => { g.world.setTimeOfDay(+e.target.value); tv(); };
    el.querySelector('#st-cycle').onchange = e => { g.dayCycle = e.target.checked; };
    const sm = el.querySelector('#st-steer'); sm.value = g.input.mode; sm.onchange = () => g.input.setMode(sm.value);
    el.querySelector('#st-tcs').onchange = e => { g.player.veh.assist.tcs = e.target.checked; };
    el.querySelector('#st-stm').onchange = e => { g.player.veh.assist.stm = e.target.checked; };
    el.querySelector('#st-vol').oninput = e => g.audio.setVolume(+e.target.value);
    el.querySelector('#st-touch').onchange = e => document.body.classList.toggle('show-touch', e.target.checked);
    el.querySelector('#st-save').onclick = () => { prompt('아래 데이터를 복사해 보관하세요', btoa(unescape(encodeURIComponent(JSON.stringify(g.net.profile))))); };
    el.querySelector('#st-load').onclick = () => {
      const s = prompt('저장 데이터를 붙여넣으세요 (오프라인 모드에서만 적용)'); if (!s) return;
      try { const p = E.sanitizeProfile(JSON.parse(decodeURIComponent(escape(atob(s))))); if (!g.net.online && p) { g.net.setProfile(p); g.applyCurrentCar(); this.popup('불러오기 완료', '', '#2ee68a'); } else this.popup('온라인에서는 서버 데이터가 우선합니다', '', '#ff8c2a'); } catch { this.popup('잘못된 데이터', '', '#ff5050'); }
    };
  }

  // ---------- 스타터 선택 ----------
  showStarter() {
    return new Promise(res => {
      const el = $('#starter'); el.classList.remove('hidden');
      el.querySelector('.cards').innerHTML = E.STARTER_CARS.map(id => {
        const c = CAR_BY_ID[id], s = E.carStats(id);
        return `<div class="card big" data-id="${id}"><div class="sw" style="background:${c.color}"></div><div class="cn">${esc(c.brand)}</div><div class="cm">${esc(c.model)} <small>${c.year}</small></div><div>${clsBadge(s.cls)} ${s.pi} · ${c.drive} · ${c.hp}hp</div></div>`;
      }).join('');
      el.querySelectorAll('.card').forEach(cd => {
        cd.onmouseenter = () => this.g.previewCar(cd.dataset.id);
        cd.onclick = async () => {
          const r = await this.g.net.act({ type: 'starter', carId: cd.dataset.id });
          if (r.ok || this.g.net.profile.starterPicked) { el.classList.add('hidden'); res(); }
        };
      });
    });
  }
}
