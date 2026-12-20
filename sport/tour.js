/* Tutoriel : une bulle à la fois, sur les vrais boutons. Passe une seule fois, se relance dans Réglages.
   at : élément montré ; t, d : titre et texte ; pick : avance quand un muscle est touché ; free : l'élément répond pour de vrai ; on : préparation de l'étape */
'use strict';
const TOURS = {
  home: [
    { at: '#stage', pick: 1, t: ['Voici ton double', 'Meet your double'], d: ['Sa tête est brouillée : c’est toi. Touche un de ses muscles pour l’allumer.', 'The head is scrambled: it is you. Tap one of its muscles to light it up.'], on() { ui.sel.clear(); render(); if (body) body.gesture('wave'); } },
    { at: '.tray .go', t: ['L’appli fait la séance', 'The app builds the session'], d: ['Elle choisit les exercices pour les muscles allumés, selon ton matériel et ton niveau.', 'It picks exercises for the lit muscles, based on your equipment and level.'], on() { if (!ui.sel.size) { ui.sel = new Set(PRESETS.upper[1]); render(); } } },
    { at: '.tray .go', t: ['Ta séance du jour', 'Your session of the day'], d: ['Sans rien choisir, ce bouton lance la prochaine séance de ton programme. C’est le plus simple.', 'Without choosing anything, this button starts the next session of your programme. It is the simplest way.'], on() { ui.sel.clear(); ui.last = null; render(); } },
    { at: '[data-act="special"]', t: ['Sauts, étirements, sport', 'Jumps, stretches, sport'], d: ['Des séances toutes prêtes, à faire en plus ou les jours de repos.', 'Ready-made sessions, to add on or for rest days.'] },
    { at: '#nav [data-v="cardio"]', t: ['Course et cardio', 'Running and cardio'], d: ['Sorties, fractionné et test de 6 minutes. Le plan se cale autour de ta muscu.', 'Runs, intervals and a 6-minute test. The plan fits around your lifting.'] },
    { at: '.quests', t: ['Trois quêtes par semaine', 'Three quests a week'], d: ['Elles changent chaque lundi et rapportent de l’XP. Touche-les pour voir le détail.', 'They change every Monday and earn XP. Tap them for details.'], on() { ui.sel.clear(); ui.last = null; render(); } },
    { at: '.streak', t: ['Ta série', 'Your streak'], d: ['Elle monte à chaque jour prévu tenu. Un repos conseillé par l’appli ne la casse pas.', 'It grows with each planned day you keep. A rest advised by the app does not break it.'] },
    { at: '[data-act="gear"]', t: ['Ton matériel change ?', 'Different equipment?'], d: ['Passe de la maison à la salle ici : les exercices s’adaptent tout de suite.', 'Switch from home to gym here: exercises adapt right away.'] },
    { at: '#nav [data-v="plan"]', t: ['Un programme qui évolue', 'A programme that evolves'], d: ['Quand un exercice stagne, l’appli change les reps ou le mouvement, et t’explique pourquoi.', 'When an exercise stalls, the app changes the reps or the move, and tells you why.'], end: ['Voir ma séance', 'See my session'], then() { if (S.plan) ACT.next(); else ACT['plan-sheet'](); } }
  ],
  run: [
    { at: '#stage', t: ['Regarde le mouvement', 'Watch the move'], d: ['Ton double le répète en boucle. Le bouton Technique montre aussi l’erreur à éviter.', 'Your double repeats it. The Technique button also shows the mistake to avoid.'] },
    { at: '.dials', t: ['Règle ta série', 'Set up your set'], d: ['L’appli propose une cible. Corrige si tu fais plus ou moins.', 'The app suggests a target. Change it if you do more or less.'] },
    { at: '.run > .go', t: ['Un seul bouton orange', 'One orange button'], d: ['Il lance le chrono, ou valide la série que tu viens de faire. Ensuite, c’est toi qui lances le repos, et un signal t’avertit à la fin.', 'It starts the timer, or logs the set you just did. Then you start the rest yourself, and a signal tells you when it ends.'], end: ['C’est parti', 'Let’s go'] }
  ],
  rest: [{ at: '.effort', free: 1, t: ['La question qui compte', 'The question that matters'], d: ['Dis combien de reps il te restait. C’est ce qui règle ta prochaine charge et repère le surmenage.', 'Say how many reps you had left. It sets your next load and spots overtraining.'], end: ['Compris', 'Got it'] }]
};
const Tour = (() => {
  const el = document.getElementById('tour'); let key = null, i = 0, at = 0;
  const step = () => TOURS[key][i];
  setInterval(place, 400);                 /* suit l'élément si la page bouge */
  function close(done) { if (!key) return; const s = step(); S.seen[key] = 1; save(); key = null; el.hidden = true; el.innerHTML = ''; if (done && s.then) s.then(); }
  function show() {
    const s = step(), last = i === TOURS[key].length - 1; at = performance.now(); if (s.on) s.on();
    el.hidden = false; el.innerHTML = `<div class="veil"></div><i class="spot" aria-hidden="true" ${s.pick || s.free ? '' : 'data-act="tour-next"'}></i><div class="say" tabindex="-1"><p class="dim small">${i + 1}/${TOURS[key].length}</p><h2 id="tour-t">${tr(s.t)}</h2><p>${tr(s.d)}</p><div class="row between">${last ? '<span></span>' : btn('tour-skip', t('Passer', 'Skip'), 'txt')}${btn('tour-next', last ? tr(s.end) : t('Suivant', 'Next'), 'alt')}</div></div>`;
    place(); el.querySelector('.say').focus({ preventScroll: true });
  }
  /* le voile a un trou autour de l'élément : lui seul reste net et touchable */
  function place() {
    if (!key || !el.firstChild) return; const s = step(), e = document.querySelector(s.at); if (!e || !e.offsetParent) { if (key !== 'home') close(); return; }
    const W = innerWidth, H = innerHeight, r = e.getBoundingClientRect(), m = s.at === '#stage' ? 0 : 6, x = Math.max(4, r.left - m), y = Math.max(4, r.top - m), w = Math.min(W - 4, r.right + m) - x, h = Math.min(H - 4, r.bottom + m) - y, say = el.querySelector('.say'), spot = el.querySelector('.spot');
    el.querySelector('.veil').style.clipPath = `path(evenodd,"M0 0H${W}V${H}H0ZM${x} ${y}h${w}v${h}h${-w}Z")`; spot.style.cssText = `left:${x}px;top:${y}px;width:${w}px;height:${h}px`;
    const b = say.offsetHeight, bw = say.offsetWidth, under = y + h + 12, over = y - b - 12; say.style.left = `${Math.max(12, Math.min(W - bw - 12, x + w / 2 - bw / 2))}px`; say.style.top = `${under + b < H - 8 ? under : over > 8 ? over : H - b - 12}px`;
  }
  addEventListener('resize', place);
  return {
    on: () => !!key, place, close,
    start(k, again) { if (key || sheet.open || (S.seen[k] && !again)) return; key = k; i = 0; show(); },
    next() { if (!key) return; if (i === TOURS[key].length - 1) return close(true); i++; show(); },
    picked() { if (key && step().pick && performance.now() - at > 300) { i++; show(); } }
  };
})();
document.addEventListener('keydown', e => { if (e.key === 'Escape' && Tour.on()) Tour.close(); });
