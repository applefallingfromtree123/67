// 스토리 모드 진행 관리 (대화 연출 + 목표 추적 + 라이벌 레이스)
import { CAST, CHAPTERS } from '/shared/story.js';
import { CAR_BY_ID } from '/shared/cars.js';
import { CLASSES, carStats, levelFromXp } from '/shared/economy.js';

const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export class Story {
  constructor(game) {
    this.g = game; this.busy = false;
    this.load();
    game.on('raceFinish', e => this.onEvent('race', e));
    game.on('drift', e => this.onEvent('drift', e));
    game.on('trap', e => this.onEvent('trap', e));
    game.on('upgrade', e => this.onEvent('upgrade', e));
    game.on('paint', e => this.onEvent('paint', e));
    game.on('buy', e => this.onEvent('buy', e));
    game.on('level', e => this.onEvent('level', e));
  }
  get ch() { const p = this.g.net.profile; return p && p.story ? p.story.ch : 0; }
  get chapter() { return CHAPTERS[this.ch] || null; }
  load() { try { this.done = JSON.parse(localStorage.getItem('rw_story_goals') || '{}'); } catch { this.done = {}; } }
  save() { localStorage.setItem('rw_story_goals', JSON.stringify(this.done)); }
  goalDone(i) { return !!(this.done[this.ch] && this.done[this.ch][i]); }
  introSeen() { return localStorage.getItem('rw_story_intro_' + this.ch) === '1'; }

  // 게임 시작/챕터 시작 시 인트로 대화
  async begin() {
    const c = this.chapter; if (!c) { this.renderTracker(); return; }
    if (!this.introSeen()) {
      await this.dialog(c.intro, c.title);
      localStorage.setItem('rw_story_intro_' + this.ch, '1');
    }
    this.onEvent('level', {});
    this.renderTracker();
  }

  onEvent(type, e) {
    const c = this.chapter; if (!c || this.busy) return;
    const lvl = levelFromXp(this.g.net.profile.xp).level;
    c.goals.forEach((gl, i) => {
      if (this.goalDone(i)) return;
      let ok = false;
      if (gl.type === 'race' && type === 'race' && e.kind === 'race' && !e.rival && (!gl.circuit || gl.circuit === e.circuit) && e.pos <= gl.pos) ok = true;
      if (gl.type === 'rival' && type === 'race' && e.rival && e.circuit === gl.circuit && e.rivalBeaten) ok = true;
      if (gl.type === 'drift' && type === 'drift' && e.score >= gl.score) ok = true;
      if (gl.type === 'trap' && type === 'trap' && e.kmh >= gl.kmh) ok = true;
      if (gl.type === 'upgrade' && type === 'upgrade') ok = true;
      if (gl.type === 'paint' && type === 'paint') ok = true;
      if (gl.type === 'buy' && type === 'buy') {
        const order = CLASSES.map(x => x.cls);
        if (order.indexOf(carStats(e.carId).cls) >= order.indexOf(gl.cls)) ok = true;
      }
      if (gl.type === 'level' && lvl >= gl.n) ok = true;
      if (ok) {
        (this.done[this.ch] = this.done[this.ch] || {})[i] = true; this.save();
        this.g.ui.popup('📖 스토리 목표 달성', gl.text, '#ffd23f'); this.g.audio.chime();
      }
    });
    if (type === 'race' && e.rival && !e.rivalBeaten) {
      this.dialog([['leon', '그게 다냐? 다시 도전해라. 언제든 상대해 주지.']]);
    }
    this.renderTracker();
    if (c.goals.every((_, i) => this.goalDone(i))) setTimeout(() => this.complete(), 1500);
  }

  async complete() {
    if (this.busy) return; this.busy = true;
    const ch = this.ch, c = CHAPTERS[ch];
    await this.dialog(c.outro, c.title + ' · 완료');
    const r = await this.g.net.act({ type: 'story', ch });
    this.busy = false;
    if (!r.ok) { this.g.ui.popup('스토리 보상 오류', r.err || '', '#ff5050'); return; }
    this.g.ui.popup(`${c.title} 클리어!`, `+${c.reward.credits.toLocaleString()} CR · +${c.reward.xp.toLocaleString()} XP${c.reward.car ? ' · 🚗 ' + CAR_BY_ID[c.reward.car].name : ''}`, '#ffd23f');
    this.g.ui.updateProfileChip();
    if (!CHAPTERS[ch + 1]) {
      $('#promo').innerHTML = `<div class="badge huge gold"></div><h1>레이싱 월드 챔피언!</h1><p>스토리 모드 클리어 · 다음 목표: 레벨 45 골드 배지</p>`;
      $('#promo').classList.remove('hidden'); setTimeout(() => $('#promo').classList.add('hidden'), 6000);
    }
    setTimeout(() => this.begin(), 1200);
  }

  // 라이벌 레이스 시작
  startRival(goal) {
    const m = this.g.events.markers.find(x => x.kind === 'race' && x.data.circuit.id === goal.circuit);
    if (!m) return;
    this.g.ui.closeMenu();
    this.dialog([['leon', '왔군. 출발선에 서라.']]).then(() => this.g.events.start(m, { rival: { carId: goal.carId, skill: goal.skill } }));
  }

  // 대화 연출 (탭/클릭/엔터로 진행)
  dialog(lines, title) {
    return new Promise(res => {
      const box = $('#dialog'); box.classList.remove('hidden');
      const wasPaused = this.g.paused; this.g.paused = true; this.g.dialogOpen = true;
      let i = 0, typing = null, full = '';
      const show = () => {
        const [who, text] = lines[i]; const c = CAST[who] || CAST.me;
        box.innerHTML = `${title && i === 0 ? `<div class="dl-title">${esc(title)}</div>` : ''}<div class="dl-row"><div class="dl-face" style="background:${c.color}">${esc(c.init)}</div>
          <div class="dl-body"><div class="dl-name" style="color:${c.color}">${esc(c.name)} <small>${esc(c.role)}</small></div><div class="dl-text"></div></div></div><div class="dl-next">탭하여 계속 ▶ (${i + 1}/${lines.length})</div>`;
        const el = box.querySelector('.dl-text'); full = text; let k = 0;
        clearInterval(typing);
        typing = setInterval(() => { k += 2; el.textContent = full.slice(0, k); if (k >= full.length) { clearInterval(typing); typing = null; } }, 22);
      };
      const next = e => {
        if (e) { e.preventDefault(); e.stopPropagation(); }
        if (typing) { clearInterval(typing); typing = null; box.querySelector('.dl-text').textContent = full; return; }
        i++;
        if (i >= lines.length) { box.classList.add('hidden'); box.onclick = null; removeEventListener('keydown', key); this.g.paused = wasPaused; this.g.dialogOpen = false; res(); return; }
        show();
      };
      const key = e => { if (e.code === 'Enter' || e.code === 'Space') next(e); };
      box.onclick = next; addEventListener('keydown', key);
      show();
    });
  }

  renderTracker() {
    const el = $('#story-track'); const c = this.chapter;
    if (!c) { el.innerHTML = '<b>📖 스토리 클리어!</b><br><small>최종 목표: Lv.45 골드 배지</small>'; return; }
    el.innerHTML = `<b>📖 ${esc(c.title)}</b>` + c.goals.map((g, i) => `<div class="${this.goalDone(i) ? 'ok' : ''}">${this.goalDone(i) ? '✔' : '○'} ${esc(g.text)}</div>`).join('');
  }

  // 메뉴 탭
  renderTab(el) {
    const ch = this.ch;
    el.innerHTML = `<h2>스토리 <small>레이싱 월드 챔피언을 향한 여정 · ${Math.min(ch, CHAPTERS.length)}/${CHAPTERS.length}장</small></h2>
      <div class="cast">${['seoyun', 'marco', 'hana', 'jay', 'leon'].map(k => `<div><div class="dl-face sm" style="background:${CAST[k].color}">${esc(CAST[k].init)}</div><b>${esc(CAST[k].name)}</b><small>${esc(CAST[k].role)}</small></div>`).join('')}</div>
      <div class="evl">${CHAPTERS.map((c, i) => {
        const state = i < ch ? 'done' : i === ch ? 'cur' : 'lock';
        const goals = i === ch ? c.goals.map((g, gi) => `<div class="sg ${this.goalDone(gi) ? 'ok' : ''}">${this.goalDone(gi) ? '✔' : '○'} ${esc(g.text)}
          ${!this.goalDone(gi) && g.type === 'rival' ? `<button class="pri" data-rival="${gi}">⚔ 라이벌 레이스 시작</button>` : ''}
          ${!this.goalDone(gi) && g.type === 'race' && g.circuit ? `<button data-race="${g.circuit}">레이스 시작</button>` : ''}</div>`).join('') : '';
        return `<div class="ev story ${state}"><div><b>${state === 'done' ? '✅' : state === 'cur' ? '▶' : '🔒'} ${esc(c.title)}</b>
          <small>보상: ${c.reward.credits.toLocaleString()} CR · ${c.reward.xp.toLocaleString()} XP${c.reward.car ? ' · 🚗 ' + esc(CAR_BY_ID[c.reward.car].name) : ''}</small>${goals}</div>
          ${state !== 'lock' ? `<button data-replay="${i}">대화 다시보기</button>` : ''}</div>`;
      }).join('')}</div>`;
    el.querySelectorAll('[data-rival]').forEach(b => b.onclick = () => this.startRival(this.chapter.goals[+b.dataset.rival]));
    el.querySelectorAll('[data-race]').forEach(b => b.onclick = () => {
      const m = this.g.events.markers.find(x => x.kind === 'race' && x.data.circuit.id === b.dataset.race);
      this.g.ui.closeMenu(); this.g.events.start(m);
    });
    el.querySelectorAll('[data-replay]').forEach(b => b.onclick = () => { const c = CHAPTERS[+b.dataset.replay]; this.g.ui.closeMenu(); this.dialog(+b.dataset.replay < ch ? [...c.intro, ...c.outro] : c.intro, c.title); });
  }
}
