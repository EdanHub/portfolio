/* Écrans du cardio : onglet, préparation, séance en direct (chrono, temps, GPS, voix) et saisie.
   Chargé avant app.js, qui reprend ces écrans (CardioUI.screens) et actions (CardioUI.acts).
   Le GPS sert à additionner des mètres : les positions ne sont ni enregistrées ni envoyées. */
'use strict';
const CardioUI = (() => {
  const C = Cardio, num1 = v => v.toLocaleString(LANG === 'en' ? 'en-GB' : 'fr-FR', { maximumFractionDigits: 1 }), low = s => s.charAt(0).toLowerCase() + s.slice(1);
  const parse = v => Math.max(0, parseFloat(String(v).replace(',', '.')) || 0), wide = () => { const cs = getComputedStyle(view); return Math.floor(view.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)); };
  const EFFORT = [[2, ['Très facile', 'Very easy']], [4, ['Facile', 'Easy']], [6, ['Modéré', 'Moderate']], [8, ['Dur', 'Hard']], [10, ['À fond', 'All out']]];
  const feltAs = e => tr(EFFORT.reduce((a, b) => Math.abs(b[0] - e) < Math.abs(a[0] - e) ? b : a)[1]);

  /* ---------- Morceaux communs ---------- */
  /* silhouette d'une séance : largeur = durée, hauteur = intensité ; cur : temps en cours */
  const profile = (ph, cur = -1) => `<div class="prof" aria-hidden="true">${ph.map((p, i) => `<i class="a${C.PHASES[p.k].a}${i === cur ? ' cur' : i < cur ? ' past' : ''}" style="flex-grow:${p.s};height:${C.PHASES[p.k].i * 100}%"></i>`).join('')}</div>`;
  /* la même en une phrase */
  function recipe(ph) {
    const name = k => low(tr(C.PHASES[k].n)), one = p => `${C.label(p.s)} ${name(p.k)}`, i = ph.findIndex(p => ['fast', 'tempo', 'jog', 'test'].includes(p.k)); if (ph.length < 2 || i < 0) return ph.map(one).join(', ');
    const n = ph.filter(p => p.k === ph[i].k).length, gap = n > 1 ? ph[i + 1] : null, last = ph[ph.length - 1];
    return [...(i ? [one(ph[0])] : []), n > 1 ? `${n} × ${one(ph[i])}${gap ? t(', séparés par ', ', with ') + one(gap) + t('', ' between') : ''}` : one(ph[i]), ...(last.k === 'cool' ? [one(last)] : [])].join(', ');
  }
  const range = a => `${C.clockText(a[1])} ${t('à', 'to')} ${C.clockText(a[0])}\u00a0/km`, beats = z => { const top = C.pulseMax(); if (!top) return ''; const r = S.cardio.rest || 62, [a, b] = { easy: [0.58, 0.74], tempo: [0.8, 0.87], fast: [0.9, 0.97] }[z]; return `${Math.round(r + (top - r) * a)} ${t('à', 'to')} ${Math.round(r + (top - r) * b)} bpm`; };
  /* consigne d'allure : chiffrée pour la course une fois l'allure mesurée, sinon au ressenti */
  const cue = (z, k) => !z ? '' : [tr(C.TALK[z]), k === 'run' && C.fitness() ? `${range(C.paces()[z])}.` : '', beats(z) ? `${beats(z)}.` : ''].filter(Boolean).join(' ');
  const whenText = d => d === iso() ? t('aujourd’hui', 'today') : d === addDays(iso(), 1) ? t('demain', 'tomorrow') : dayName(d);
  /* semaine : une ligne musculation, une ligne cardio ; l'onglet Programme utilise la même */
  function week() {
    const wk = monday(iso()), today = iso(), w = C.week(), both = !!w || S.sessions.some(s => s.cardio && s.date >= wk);
    const cell = (x, i) => {
      const d = addDays(wk, i), gym = S.sessions.some(s => !s.cardio && s.date === d), slot = isSlot(d) && !S.paused, first = S.sessions.length && S.sessions[0].date < d, a = gym ? 'done' : slot && d < today && !held(d) && first ? 'miss' : slot && d >= today ? 'plan' : '', sl = w && w.slots.find(s => s.d === d), b = C.onDay(d) ? 'done' : sl && sl.missed ? 'miss' : sl && !sl.done ? 'plan' : '';
      const say = { done: t('fait', 'done'), miss: t('manqué', 'missed'), plan: t('prévu', 'planned') };
      return `<div class="${d === today ? 'now' : ''}" role="img" aria-label="${tr(DAYS[x])}, ${t('muscu', 'lifting')} : ${say[a] || t('repos', 'rest')}${both ? `, cardio : ${say[b] || t('repos', 'rest')}` : ''}">${tr(DAYS[x]).slice(0, 3)}<i class="${a}"></i>${both ? `<i class="run ${b}"></i>` : ''}</div>`;
    };
    return `<div class="week">${WEEK.map(cell).join('')}</div>${both ? `<p class="wkey small" aria-hidden="true"><span><i class="done"></i>${t('Muscu', 'Lifting')}</span><span><i class="run done"></i>Cardio</span><span><i class="plan"></i>${t('Prévu', 'Planned')}</span></p>` : ''}`;
  }

  /* ---------- Onglet ---------- */
  const tabs = () => `<div class="tabs" role="tablist">${[['go', t('Séances', 'Sessions')], ['form', t('Progrès', 'Progress')], ['plan', t('Mon plan', 'My plan')]].map(([k, n]) => `<button type="button" role="tab" aria-selected="${ui.ctab === k}" data-act="c-tab" data-v="${k}">${n}</button>`).join('')}</div>`;
  function cardio() { ui.ctab = ui.ctab || 'go'; return tabs() + { go: sessions, form, plan }[ui.ctab](); }
  const resume = () => `<div class="next"><h2>${t('Séance en cours', 'Session in progress')}</h2><p class="dim" style="margin:6px 0 14px">${tr(S.cardio.live.n)}</p>${btn('c-resume', t('Reprendre', 'Resume'), 'go sun')}</div>`;
  const more = () => `<section><h2>${t('Autres séances', 'Other sessions')}</h2><ul class="exos">${[['c-free', t('Sortie libre', 'Free session'), t('Course, vélo, natation… un chrono et la distance.', 'Run, bike, swim… a timer and the distance.')], ['c-int', t('Fractionné', 'Intervals'), t('Compose tes efforts et tes récupérations.', 'Set your own efforts and recoveries.')], ['c-add', t('Saisir une séance déjà faite', 'Enter a past session'), t('Faite avec une montre, sur tapis, ou hier.', 'Done with a watch, on a treadmill, or yesterday.')]].map(([a, n, d]) => `<li><button type="button" class="nm" data-act="${a}"><b>${n}</b><span class="dim">${d}</span></button></li>`).join('')}</ul></section>`;
  const tips = l => l.length ? `<ul class="dots sun">${l.map(x => `<li>${x.txt}</li>`).join('')}</ul>` : '';
  function sessions() {
    const w = C.week();
    if (!w) return `<h1>${t('Cours, roule, récupère', 'Run, ride, recover')}</h1><p style="margin:10px 0 18px">${t('Un plan cardio placé autour de ta muscu : loin des jours de jambes, jamais trop, et compté dans la même récupération.', 'A cardio plan built around your lifting: away from leg days, never too much, and counted in the same recovery.')}</p>${S.cardio.live ? resume() : btn('c-setup', t('Créer mon plan cardio', 'Build my cardio plan'), 'go sun')}${more()}${week()}`;
    const n = C.next(), done = w.slots.filter(s => s.done).length, mins = Math.round(C.minutesIn(w.d, addDays(w.d, 6)));
    return `<h1>${t('Cette semaine', 'This week')}</h1><p class="dim" style="margin-top:6px">${w.slots.length ? t(`${done} séance${done > 1 ? 's' : ''} cardio sur ${w.slots.length}, ${mins} min sur ${w.min}.`, `${done} of ${w.slots.length} cardio session${w.slots.length > 1 ? 's' : ''}, ${mins} of ${w.min} min.`) : t('Ton plan commence à la prochaine séance.', 'Your plan starts with the next session.')}${w.light ? ' ' + t('Semaine allégée, pour absorber le travail.', 'Lighter week, to absorb the work.') : ''}</p>${week()}
      ${S.cardio.live ? resume() : n ? `<div class="next"><p class="dim">${t('Prochaine séance', 'Next session')}, ${whenText(n.d)}</p><h2>${tr(n.n)}, ${Math.round(C.lenOf(n.phases) / 60)} min</h2>${profile(n.phases)}<p class="dim" style="margin:10px 0">${tr(C.TYPES[n.ty].d)}</p>${tips(C.advice(n, n.d).slice(0, 2))}${btn('c-next', n.d === iso() ? t('Préparer la séance', 'Get ready') : t('La faire maintenant', 'Do it now'), 'go sun')}</div>` : ''}
      ${w.slots.length ? `<ul class="exos plain">${w.slots.map(s => `<li><b>${tr(s.n)}</b><span class="dim">${tr(DAYS[weekday(s.d)])}, ${s.min} min</span><span class="q small">${s.done ? t('Fait', 'Done') : s.missed ? t('Passé', 'Missed') : ''}</span></li>`).join('')}</ul>` : ''}${more()}`;
  }
  const testRow = () => { const l = C.runs().filter(s => s.cardio.ty === 'test'), x = l[l.length - 1]; return `<p class="dim" style="margin:14px 0">${x ? t(`Dernier test le ${shortDay(x.at)} : ${nb(x.cardio.tm)} m en 6 minutes. À refaire toutes les 6 à 8 semaines.`, `Last test on ${shortDay(x.at)}: ${nb(x.cardio.tm)} m in 6 minutes. Take it again every 6 to 8 weeks.`) : t('Un test de 6 minutes cale tes allures et mesure tes progrès.', 'A 6-minute test sets your paces and measures your progress.')}</p>${btn('c-test', x ? t('Refaire le test', 'Take it again') : t('Faire le test, 6 min', 'Take the test, 6 min'), 'alt wide')}`; };
  const DISTN = { far: ['Plus longue distance', 'Longest distance'], time: ['Plus longue durée', 'Longest time'], k1: ['Meilleur kilomètre', 'Best kilometre'], k5: C.DIST.k5[1], k10: C.DIST.k10[1], k21: C.DIST.k21[1] };
  function form() {
    Chart.reset(); const l = C.all(), f = C.fitness(), w = wide(), wk = C.weekly(c => c.s / 60), b = C.bests(), h = Math.round(C.habit()); if (!l.length) return `<h1>${t('Ton cœur progresse ici', 'Your heart’s progress')}</h1><p class="dim" style="margin-top:8px">${t('Après ta première séance : VO2max estimée, allures, temps possibles sur 5 et 10 km, records.', 'After your first session: estimated VO2max, paces, likely 5 and 10 km times, records.')}</p>${testRow()}`;
    const P = C.paces(), row = (n, v, d) => `<div><dt>${n}</dt><dd><b>${v}</b><span class="dim small">${d}</span></dd></div>`;
    return `<h1>${t('Progrès', 'Progress')}</h1>${f ? `<section class="first" style="margin-top:14px"><p class="lead"><b class="num">${num1(f.v)}</b><span class="dim">${t('VO2max estimée', 'estimated VO2max')}<br>${t('mL d’oxygène par kg et par minute', 'mL of oxygen per kg per minute')}</span></p>${f.list.length > 1 ? `<div class="sunny">${Chart.make(f.list, { w, fmt: num1, label: 'VO2max' })}</div>` : ''}<p class="dim small" style="margin-top:8px">${f.idle ? t('En légère baisse : plus de 10 jours sans cardio. Elle revient vite. ', 'Slightly down: over 10 days without cardio. It comes back fast. ') : ''}${f.sure ? t('Calculée sur tes courses. Une montre ou un labo peut donner un autre chiffre : regarde surtout la pente.', 'Worked out from your runs. A watch or a lab may give another number: watch the trend.') : t('Première estimation, encore large. Un test de 6 minutes la précise.', 'First estimate, still rough. A 6-minute test sharpens it.')}</p>${testRow()}</section>
      <section><h2>${t('Tes allures', 'Your paces')}</h2><dl class="zones">${row(t('Facile', 'Easy'), range(P.easy), [tr(C.TALK.easy), beats('easy')].filter(Boolean).join(' '))}${row(t('Soutenu', 'Tempo'), range(P.tempo), [tr(C.TALK.tempo), beats('tempo')].filter(Boolean).join(' '))}${row(t('Fractionné', 'Intervals'), range(P.fast), [tr(C.TALK.fast), beats('fast')].filter(Boolean).join(' '))}${row(t('VMA', 'Max aerobic speed'), `${num1(C.topSpeed())} km/h`, t('Ta vitesse quand le souffle est au maximum.', 'Your speed when your breathing is at its limit.'))}</dl></section>
      <section><h2>${t('Possible aujourd’hui', 'Possible today')}</h2><dl class="trio">${Object.values(C.DIST).map(([m, n]) => `<div><dt>${tr(n)}</dt><dd>${C.clockText(C.raceTime(f.v, m))}</dd></div>`).join('')}</dl><p class="dim small" style="margin-top:8px">${t('En course, reposé et entraîné pour la distance.', 'In a race, rested and trained for the distance.')}</p></section>` : `<section class="first" style="margin-top:14px"><p class="dim">${t('VO2max et allures arrivent dès une course de 8 minutes avec distance et effort notés, ou après le test.', 'VO2max and paces appear after a run of 8 minutes with distance and effort, or after the test.')}</p>${testRow()}</section>`}
      <section><h2>${t('Minutes par semaine', 'Minutes a week')}</h2><p class="lead"><b class="num">${h}</b><span class="dim">${t('min par semaine ce mois-ci', 'min a week this month')}<br>${t('repère santé : 150', 'health guideline: 150')}</span></p><div class="sunny">${Chart.make(wk, { w, fmt: v => `${nb(Math.round(v))} min`, tick: v => nb(v), label: t('Minutes par semaine', 'Minutes a week'), bars: true, note: wk.length > 1 ? t('La semaine en cours est en plus clair.', 'The current week is lighter.') : '' })}</div><p class="dim small">${t('L’effort intense compte double dans la moyenne.', 'Hard effort counts double in the average.')}</p></section>
      ${Object.keys(b).length ? `<section><h2>${t('Records à pied', 'Running records')}</h2><ul class="exos plain">${Object.keys(DISTN).filter(k => b[k]).map(k => `<li><b>${tr(DISTN[k])}</b><span class="dim">${shortDay(+day(b[k].d))}</span><span class="q">${k === 'far' ? `${C.km(b[k].v)} km` : C.clockText(b[k].v)}</span></li>`).join('')}</ul></section>` : ''}`;
  }

  /* ---------- Plan ---------- */
  const F2 = {
    aim: () => `<div class="opts wide">${Object.entries(C.AIMS).map(([k, a]) => opt('c-aim', k, tr(a.n), S.cardio.aim === k, tr(a.d))).join('')}</div>`,
    kind: () => `<div class="opts">${Object.entries(C.KINDS).filter(([k]) => k !== 'other').map(([k, x]) => opt('c-kind', k, tr(x.n), S.cardio.k === k)).join('')}</div>`,
    can: () => `<div class="opts half">${C.CAN.map((n, i) => opt('c-can', i, tr(n), S.cardio.can === i)).join('')}</div>`,
    days: () => { const L = C.lifts(addDays(monday(iso()), 7)); return `<div class="opts even">${WEEK.map((d, i) => `<button type="button" class="opt" data-act="c-day" data-v="${d}" aria-pressed="${S.cardio.days.includes(d)}" aria-label="${tr(DAYS[d])}${L[i] ? `, ${t('muscu', 'lifting')} : ${tr(L[i].n)}` : ''}">${tr(DAYS[d]).slice(0, 2)}<small>${L[i] ? C.legDay(L[i]) ? t('jambes', 'legs') : t('muscu', 'lift') : '&nbsp;'}</small></button>`).join('')}</div>${btn('c-best', t('Choisir les meilleurs jours pour moi', 'Pick the best days for me'), 'txt')}`; },
    heart: () => `<div class="row size"><label>${t('Âge', 'Age')}<input type="number" inputmode="numeric" min="8" max="100" data-cset="age" value="${S.cardio.age || ''}"></label><label>${t('Pouls au repos', 'Resting pulse')}<input type="number" inputmode="numeric" min="30" max="110" data-cset="rest" value="${S.cardio.rest || ''}"></label></div>`
  };
  const ask5 = () => S.cardio.k === 'run' ? t('Combien de temps peux-tu courir sans marcher ?', 'How long can you run without walking?') : t('Combien de temps tiens-tu sans pause ?', 'How long can you go without a break?');
  const fieldsOf = () => `${field(t('But', 'Goal'), F2.aim())}${field(t('Activité principale', 'Main activity'), F2.kind(), t('Tu pourras en changer à chaque séance.', 'You can change it at any session.'))}${field(ask5(), F2.can())}${field(t('Jours de cardio', 'Cardio days'), F2.days(), t('Muscu et cardio le même jour : c’est possible, muscu d’abord. Le plan évite les efforts durs autour des jambes.', 'Lifting and cardio on the same day is fine, lifting first. The plan keeps hard efforts away from leg days.'))}${field(t('Pouls, facultatif', 'Heart rate, optional'), F2.heart(), t('Pour afficher tes zones en battements par minute.', 'To show your zones in beats per minute.'))}`;
  const gymForRun = () => field(t('Muscu pour la course', 'Lifting for running'), `<div class="opts wide">${opt('sport', S.prof.sport === 'run' ? '' : 'run', t('Adapter ma muscu à la course', 'Adapt my lifting to running'), S.prof.sport === 'run', t('Mollets, ischios, hanches et petits sauts : une foulée plus économe et moins de blessures.', 'Calves, hamstrings, hips and small jumps: a more economical stride and fewer injuries.'))}</div>`);
  const safe = () => `<p class="safe">${t('Problème de cœur, douleur dans la poitrine à l’effort, grossesse ou reprise après un long arrêt : demande d’abord l’avis d’un médecin.', 'Heart condition, chest pain on effort, pregnancy or a return after a long break: ask a doctor first.')}</p>`;
  function plan() {
    if (!S.cardio.on) return `<h1>${t('Mon plan cardio', 'My cardio plan')}</h1><p class="dim" style="margin:8px 0 18px">${t('Quatre questions, et l’appli cale tes séances autour de ta muscu.', 'Four questions, and the app fits your sessions around your lifting.')}</p>${btn('c-setup', t('Créer mon plan cardio', 'Build my cardio plan'), 'go sun')}`;
    return `<h1>${t('Mon plan cardio', 'My cardio plan')}</h1><p class="dim" style="margin-top:8px">${t('Le volume monte de 10 % par semaine au plus, à partir de ce que tu as vraiment fait, et baisse une semaine sur quatre.', 'Volume rises by 10% a week at most, based on what you really did, and drops one week in four.')}</p>${fieldsOf()}${S.cardio.k === 'run' ? gymForRun() : ''}<div style="margin-top:28px">${btn('c-off', t('Arrêter le plan', 'Stop the plan'), 'txt danger')}</div>`;
  }
  function setup() { if (!S.cardio.days.length) S.cardio.days = C.bestDays(C.AIMS[S.cardio.aim].days); openSheet(t('Mon plan cardio', 'My cardio plan'), fieldsOf() + safe(), btn('c-start', t('Créer le plan', 'Build the plan'), 'go sun', S.cardio.days.length ? '' : 'disabled')); ui.again = setup; }
  const changed = () => { save(); refresh(); };

  /* ---------- Préparation ---------- */
  const sheetFor = x => { ui.cgo = Object.assign({ k: S.cardio.k, gps: S.cardio.gps !== false, auto: S.cardio.auto }, x); launch(); };
  function launch() {
    const x = ui.cgo, K = C.KINDS[x.k], ph = x.phases, adv = ph ? C.advice(x) : [], bad = C.sore(), hot = adv.some(a => a.hot) || recovery().state !== 'go', z = ph && (ph.find(p => ['fast', 'tempo'].includes(p.k)) || ph.find(p => C.PHASES[p.k].z)), kinds = Object.entries(C.KINDS).filter(([k]) => x.ty !== 'rw' && x.ty !== 'test' || k === 'run');
    openSheet(tr(x.n), `${ph ? `${profile(ph)}<p style="margin:10px 0 6px"><b>${Math.round(C.lenOf(ph) / 60)} min</b> : ${recipe(ph)}.</p>` : ''}<p class="dim">${tr(C.TYPES[x.ty].d)}</p>${x.ty === 'test' ? safe() : ''}
      ${z ? `<p class="target"><span class="dim">${tr(C.PHASES[z.k].n)}${t(' :', ':')}</span> ${cue(C.PHASES[z.k].z, x.k)}</p>` : ''}${adv.length ? `<h3 class="gap">${t('Avec ta muscu', 'With your lifting')}</h3>${tips(adv)}` : ''}
      ${bad.length && K.hit ? `<p class="safe">${t(`Douleur signalée (${bad.map(b => tr(ZONES[b].n)).join(', ').toLowerCase()}) : évite les chocs, choisis le vélo, la natation ou l’elliptique.`, `Reported pain (${bad.map(b => tr(ZONES[b].n)).join(', ').toLowerCase()}): avoid impact, choose the bike, swimming or the elliptical.`)}</p>` : ''}
      ${hot && ph && !x.soft && x.ty !== 'test' && x.ty !== 'easy' ? btn('c-soft', t('Passer en version douce', 'Switch to the gentle version'), 'alt wide gap') : ''}
      ${kinds.length > 1 ? `<h3 class="gap">${t('Activité', 'Activity')}</h3><div class="opts gap">${kinds.map(([k, n]) => opt('c-k', k, tr(n.n), x.k === k)).join('')}</div>` : ''}
      ${K.gps ? `<h3 class="gap">${t('Distance', 'Distance')}</h3><div class="opts even gap">${opt('c-gps', 1, t('GPS, dehors', 'GPS, outdoors'), x.gps)}${opt('c-gps', '', t('Sans GPS, tapis', 'No GPS, treadmill'), !x.gps)}</div>${x.gps ? `<p class="dim small" style="margin-top:8px">${t('Garde l’écran allumé : verrouillé, le téléphone coupe le GPS d’une page web. Un verrou tactile évite les appuis dans la poche. Ta position reste ici.', 'Keep the screen on: once locked, the phone cuts GPS for web pages. A touch lock prevents taps in your pocket. Your position stays here.')}</p>` : ''}` : ''}
      ${ph && ph.length > 1 ? `<h3 class="gap">${t('Changement de temps', 'Changing phase')}</h3><div class="opts even gap">${opt('c-auto', 1, t('Enchaîné', 'Chained'), x.auto, t('signal et voix', 'sound and voice'))}${opt('c-auto', '', t('J’appuie', 'I tap'), !x.auto, t('rien ne change sans moi', 'nothing moves without me'))}</div>` : ''}`, btn('c-go', t('Démarrer', 'Start'), 'go sun'));
    ui.again = launch;
  }
  /* fractionné sur mesure */
  function builder() {
    const c = ui.cint = ui.cint || { n: 8, a: 60, b: 60, w: 10 }, x = C.intervals(c.n, c.a, c.b, c.w, c.w ? 5 : 0), d = (k, label, step, v) => `<div class="dial"><button type="button" data-act="c-dial" data-v="${k}:-${step}" aria-label="${t('Moins', 'Less')}, ${label}">−</button><p><span class="dim small">${label}</span><b class="num">${v}</b></p><button type="button" data-act="c-dial" data-v="${k}:${step}" aria-label="${t('Plus', 'More')}, ${label}">+</button></div>`;
    openSheet(t('Fractionné', 'Intervals'), `<div class="opts" style="margin-bottom:14px">${[[12, 30, 30], [10, 60, 60], [6, 120, 90], [5, 180, 120], [4, 240, 180]].map(([n, a, b]) => opt('c-preset', [n, a, b].join(), `${n} × ${C.label(a)}`, c.n === n && c.a === a && c.b === b)).join('')}</div><div class="dials col">${d('n', t('Répétitions', 'Reps'), 1, c.n)}${d('a', t('Effort', 'Effort'), 15, C.clockText(c.a))}${d('b', t('Récupération', 'Recovery'), 15, C.clockText(c.b))}${d('w', t('Échauffement', 'Warm-up'), 5, `${c.w} min`)}</div>${profile(x.phases)}<p class="dim" style="margin-top:10px">${t(`${Math.round(C.lenOf(x.phases) / 60)} min en tout, dont ${Math.round(c.n * c.a / 60)} min d’effort.`, `${Math.round(C.lenOf(x.phases) / 60)} min in all, ${Math.round(c.n * c.a / 60)} min of effort.`)}${c.w ? '' : ' ' + t('Sans échauffement, le risque de blessure monte.', 'Without a warm-up, the risk of injury goes up.')}</p>`, btn('c-int-go', t('Continuer', 'Continue'), 'go sun')); ui.again = builder;
  }

  /* ---------- Séance en direct ---------- */
  const live = () => S.cardio.live, past = (l = live()) => l.t + (l.run ? Math.max(0, +clock() - l.run) / 1000 : 0), phase = l => l.phases && l.phases[l.i];
  let watch = null, anchor = null, calm = null, trail = [], gpsAt = 0, saved = 0, beeped = -1;
  /* voix : annonce les temps et les kilomètres, muette si le son est coupé */
  function say(txt) { try { if (!S.prof.sound || !window.speechSynthesis) return; const u = new SpeechSynthesisUtterance(txt); u.lang = LANG === 'en' ? 'en-GB' : 'fr-FR'; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { /* non pris en charge */ } }
  const spoken = s => { s = Math.round(s); const m = Math.floor(s / 60), r = s % 60, a = m ? pl(m, 'minute', 'minutes') : '', b = r ? pl(r, t('seconde', 'second'), t('secondes', 'seconds')) : ''; return [a, b].filter(Boolean).join(' '); };
  const announce = p => `${tr(C.PHASES[p.k].n)}, ${spoken(p.s)}`;
  /* distance entre deux points, en mètres */
  const gap = (a, b) => { const r = Math.PI / 180, x = (b.lon - a.lon) * r * Math.cos((a.lat + b.lat) / 2 * r), y = (b.lat - a.lat) * r; return Math.hypot(x, y) * 6371008; };
  /* filtre de Kalman simplifié : un point flou pèse peu, un point net ou après une coupure pèse beaucoup */
  function smooth(q, speed) {
    if (!calm) { calm = { ...q, v: q.acc * q.acc }; return calm; } const dt = Math.max(0.2, (q.at - calm.at) / 1000), w = speed >= 0 && speed !== null ? Math.max(0.8, speed * 1.6) : 4.5, v = calm.v + dt * w * w, k = v / (v + q.acc * q.acc);
    calm = { lat: calm.lat + k * (q.lat - calm.lat), lon: calm.lon + k * (q.lon - calm.lon), acc: q.acc, at: q.at, v: (1 - k) * v }; return calm;
  }
  /* un point : on avance seulement d'un déplacement plus grand que le flou du GPS, à une vitesse possible */
  function point(p) {
    const l = live(); if (!l || !l.gps) return; const c = p.coords; let q = { lat: c.latitude, lon: c.longitude, acc: Math.max(3, c.accuracy), at: +clock() }; l.sig = c.accuracy <= 30 ? 2 : 1; if (c.accuracy > 35) return; gpsAt = q.at; q = smooth(q, c.speed); if (!l.run) { anchor = null; return; }
    if (!anchor) { anchor = q; return; } const d = gap(anchor, q), dt = (q.at - anchor.at) / 1000; if (d < Math.max(7, Math.min(14, q.acc * 0.8))) { if (dt > 12) anchor.at = q.at - 4000; return; }
    if (dt <= 0 || d / dt > C.KINDS[l.k].vmax) { if (dt > 20) anchor = q; return; }
    if (dt > 25) l.gap = (l.gap || 0) + Math.round(dt); const was = Math.floor(l.m / 1000); l.m += d; anchor = q; trail.push([past(l), l.m]); while (trail.length > 2 && trail[0][0] < past(l) - 30) trail.shift();
    if (Math.floor(l.m / 1000) > was && Math.floor(l.m / 1000) - was === 1) { const e = past(l), s = e - (l.kmAt || 0); l.sp.push(Math.round(s)); l.kmAt = e; if (!phase(l) || C.PHASES[phase(l).k].a < 2) say(`${pl(Math.floor(l.m / 1000), t('kilomètre', 'kilometre'), t('kilomètres', 'kilometres'))}, ${spoken(s)}`); }
  }
  function track(on) {
    if (watch !== null) { navigator.geolocation.clearWatch(watch); watch = null; } anchor = calm = null; trail = []; const l = live(); if (!on || !l || !l.gps) return; if (!navigator.geolocation) { l.gps = false; return; }
    watch = navigator.geolocation.watchPosition(point, e => { const x = live(); if (!x) return; if (e.code === 1) { x.gps = false; x.sig = 0; track(false); save(); toast(t('Localisation refusée : tu saisiras la distance à la fin', 'Location denied: you will enter the distance at the end')); if (ui.screen === 'live') render(); } else x.sig = 0; }, { enableHighAccuracy: true, maximumAge: 1000, timeout: 20000 });
  }
  const pace = l => { const a = trail[0], b = trail[trail.length - 1]; return a && b && b[0] - a[0] >= 8 && past(l) - b[0] < 12 ? C.paceText(b[1] - a[1], b[0] - a[0], l.k) : ''; };
  function start() {
    const x = ui.cgo; if (S.active) return toast(t('Termine d’abord ta séance de muscu en cours', 'Finish your current lifting session first')); if (live()) { closeSheet(); return go('live'); }
    S.cardio.gps = x.gps; S.cardio.auto = !!x.auto; const gps = !!(C.KINDS[x.k].gps && x.gps);
    S.cardio.live = { k: x.k, ty: x.ty, n: x.n, phases: x.phases || null, auto: !!x.auto, want: x.phases ? C.lenOf(x.phases) : 0, t0: +clock(), t: 0, run: +clock(), i: 0, pt: 0, pm: 0, m: 0, sp: [], laps: [], gps, sig: 0, seen: +clock(), lite: gps };
    closeSheet(); unpeek(); wakeAudio(); save(); track(gps); beeped = -1; const p = phase(live()); say(p ? announce(p) : t('C’est parti', 'Let’s go')); beep([523, 784]); buzz(60); go('live'); awake(true); if (body) body.scan();
  }
  /* passe au temps suivant ; at : instant exact du changement, en secondes de séance */
  function step(l, at, quiet) {
    const p = phase(l); l.laps.push({ k: p.k, s: Math.round(at - l.pt), m: Math.round(l.m - l.pm) }); if (p.k === 'test' && !l.tm) { l.tm = Math.round(l.m - l.pm); l.ts = Math.round(at - l.pt); }
    l.pt = at; l.pm = l.m; l.i++; l.over = 0; beeped = -1; if (quiet) return; const q = phase(l); beep(C.PHASES[q.k].a === 2 ? [660, 880, 1175] : [880, 587]); buzz([120, 60, 120]); say(announce(q)); if (document.hidden) notify(tr(C.PHASES[q.k].n), C.label(q.s), 'cardio');
  }
  function tick() {
    const l = live(); if (!l) return; const e = past(l), p = phase(l); let moved = false;
    if (l.run && p) {
      let left = p.s - (e - l.pt);
      if (left <= 0 && l.auto && l.i < l.phases.length - 1) { while (left <= 0 && l.i < l.phases.length - 1) { const at = l.pt + phase(l).s; left += l.phases[l.i + 1].s; step(l, at, left <= 0); } moved = true; }
      else if (left <= 0 && !l.over) { l.over = 1; if (p.k === 'test' && !l.tm) { l.tm = Math.round(l.m - l.pm); l.ts = Math.round(e - l.pt); } beep([660, 880]); buzz([120, 60, 120]); say(l.i === l.phases.length - 1 ? t('Séance terminée, bravo. Arrête quand tu veux.', 'Session complete, well done. Stop whenever you like.') : t('Temps atteint', 'Time reached')); moved = true; }
      else if (left > 0 && left <= 3.1 && Math.ceil(left) !== beeped) { beeped = Math.ceil(left); beep([440]); }
    }
    if (l.run && (moved || +clock() - saved > 1e4)) { saved = l.seen = +clock(); save(); }
    if (ui.screen !== 'live') return; if (moved) { render(); aim(); } paint(l);
  }
  const put = (id, v) => { const e = document.getElementById(id); if (e && e.textContent !== v) e.textContent = v; };
  function paint(l) {
    const e = past(l), p = phase(l), left = p ? p.s - (e - l.pt) : 0; put('clock', p ? left > 0 ? mmss(left) : '+' + C.clockText(Math.floor(-left)) : C.clockText(Math.floor(e))); const b = $('#clockbar'); if (b && p) b.style.setProperty('--v', Math.min(1, 1 - left / p.s).toFixed(4));
    put('ctot', C.clockText(Math.floor(e))); put('cdist', C.km(l.m)); put('cpace', pace(l).replace(/ .*/, '') || '--'); put('cavg', l.m > 200 ? C.paceText(l.m, e, l.k).replace(/ .*/, '') : '--');
    const g = $('#cgps'); if (g) { const weak = !l.sig || +clock() - gpsAt > 15000; g.hidden = !weak || !l.run; }
  }
  function liveScreen() {
    const l = live(); if (!l) return cardio(); const p = phase(l), P = p && C.PHASES[p.k], on = !!l.run, nx = l.phases && l.phases[l.i + 1], fact = (id, n, u) => `<div><b class="num" id="${id}">--</b><span>${n}<br>${u}</span></div>`, unit = l.k === 'bike' ? 'km/h' : 'min/km', end = p && !nx && l.over;
    return `<div class="run live ${P ? 'a' + P.a : 'a1'}"><div class="row between"><span class="dim">${tr(l.n)}</span>${btn('c-lite', l.lite ? t('Voir mon double', 'Show my double') : t('Masquer mon double', 'Hide my double'), 'txt')}</div>${l.phases ? profile(l.phases, l.i) : ''}
      <div class="clock"><h2 aria-live="polite">${!on ? t('En pause', 'Paused') : p ? tr(P.n) : tr(C.KINDS[l.k].n)}</h2><span class="num" id="clock" role="timer"></span>${p ? '<span class="bar"><i id="clockbar"></i></span>' : ''}<p class="dim">${p && l.over ? nx ? t('Temps atteint. Appuie pour passer à la suite.', 'Time reached. Tap to move on.') : t('C’est fait. Termine quand tu veux, le chrono continue.', 'Done. Finish whenever you like, the timer goes on.') : P && P.z ? cue(P.z, l.k) : ''}${nx && !l.over ? ` ${t('Ensuite : ', 'Next: ')}${low(tr(C.PHASES[nx.k].n))}, ${C.label(nx.s)}.` : ''}</p></div>
      <div class="facts">${l.phases ? fact('ctot', t('durée', 'time'), t('en tout', 'in all')) : l.gps ? fact('cavg', t('moyenne', 'average'), unit) : ''}${l.gps ? fact('cdist', t('distance', 'distance'), 'km') + fact('cpace', l.k === 'bike' ? t('vitesse', 'speed') : t('allure', 'pace'), unit) : ''}</div>${l.gps ? `<p class="amb small" id="cgps" role="status" hidden>${t('Recherche du signal GPS. Le chrono tourne, la distance suivra.', 'Looking for a GPS signal. The timer is running, distance will follow.')}</p>` : ''}
      ${!on ? btn('c-play', t('Reprendre', 'Resume'), 'go sun') : end ? btn('c-end', t('Terminer la séance', 'Finish the session'), 'go sun') : l.over && nx ? btn('c-step', `${t('Passer à : ', 'Move on to: ')}${low(tr(C.PHASES[nx.k].n))}`, 'go sun') : btn('c-pause', t('Pause', 'Pause'), 'go sun')}
      <div class="row" style="margin-top:12px">${on && !end ? nx && !l.over ? btn('c-step', t('Temps suivant', 'Next phase')) : '' : ''}${end ? '' : btn('c-end', t('Terminer', 'Finish'))}${on ? btn('c-lock', t('Verrouiller', 'Lock')) : ''}</div></div>`;
  }
  /* verrou : seul un appui long déverrouille, pour courir avec le téléphone en poche */
  function lockScreen(on) {
    const o = $('#clock-lock'); if (!on) { if (o) o.remove(); return; } if (o) return; const d = document.createElement('div'); d.id = 'clock-lock'; d.innerHTML = `<button type="button"><b>${t('Écran verrouillé', 'Screen locked')}</b><span>${t('Maintiens ici 1 seconde pour déverrouiller', 'Hold here for 1 second to unlock')}</span></button>`; app.append(d); const b = d.firstChild; let T = 0; const off = () => { clearTimeout(T); b.classList.remove('hold'); };
    b.addEventListener('pointerdown', () => { b.classList.add('hold'); T = setTimeout(() => { lockScreen(false); buzz(40); }, 1000); }); ['pointerup', 'pointerleave', 'pointercancel'].forEach(n => b.addEventListener(n, off)); b.addEventListener('contextmenu', e => e.preventDefault()); b.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); lockScreen(false); } }); b.focus();
  }
  const pause = () => { const l = live(); if (!l || !l.run) return; l.t = past(l); l.run = 0; l.seen = +clock(); anchor = null; trail = []; save(); };
  function play() { const l = live(); if (!l || l.run) return; l.run = l.seen = +clock(); anchor = null; trail = []; if (watch === null) track(l.gps); wakeAudio(); awake(true); save(); beep([523, 784]); render(); aim(); paint(l); }
  /* au lancement de l'appli : une séance restée ouverte reprend, mais un long oubli ne compte pas */
  function boot() { const l = live(); if (!l) return; if (l.run && +clock() - (l.seen || l.run) > 9e5) { l.t = Math.max(l.t, l.t + (l.seen - l.run) / 1000); l.run = 0; save(); } if (l.run) track(l.gps); }

  /* ---------- Saisie : fin de séance, ou séance faite ailleurs ---------- */
  function entry() {
    const x = ui.cform, K = C.KINDS[x.k], far = ['run', 'walk', 'bike', 'row', 'swim', 'ellip'].includes(x.k), inp = (k, label, v, extra = '') => `<label>${label}<input type="number" inputmode="decimal" min="0" step="any" data-cin="${k}" value="${v}" ${extra}></label>`;
    openSheet(x.live ? t('Bien joué', 'Well done') : t('Séance déjà faite', 'Past session'), `${x.live ? `<p class="dim">${t('Vérifie, dis comment c’était, et c’est enregistré.', 'Check, say how it felt, and it is saved.')}</p>` : `<div class="opts">${Object.entries(C.KINDS).map(([k, n]) => opt('c-fk', k, tr(n.n), x.k === k)).join('')}</div>`}
      <h3 class="gap">${t('C’était comment ?', 'How was it?')}</h3><div class="opts fat gap">${EFFORT.map(([v, n]) => opt('c-fe', v, tr(n), x.e === v)).join('')}</div>
      <div class="row size gap">${inp('min', t('Durée, en minutes', 'Time, in minutes'), x.min)}${far ? inp('km', t('Distance, en km', 'Distance, in km'), x.km) : ''}</div>${x.gap > 60 ? `<p class="amb small" style="margin-top:6px">${t(`GPS coupé pendant environ ${Math.round(x.gap / 60)} min : la distance peut être trop courte. Corrige-la si besoin.`, `GPS was off for about ${Math.round(x.gap / 60)} min: the distance may be too short. Correct it if needed.`)}</p>` : ''}
      ${x.ty === 'test' ? `<div class="row size gap">${inp('tm', t('Distance du test, en mètres', 'Test distance, in metres'), x.tm || '')}</div><p class="dim small" style="margin-top:6px">${t('Seulement les 6 minutes à fond.', 'Only the 6 minutes all out.')}</p>` : ''}
      <div class="row size gap">${inp('hr', t('Pouls moyen, facultatif', 'Average pulse, optional'), x.hr || '')}${x.live ? '' : `<label>${t('Date', 'Date')}<input type="date" data-cin="date" max="${iso()}" min="${addDays(iso(), -365)}" value="${x.date}"></label>`}</div>${x.live || x.k !== 'run' ? '' : `<h3 class="gap">${t('Type', 'Type')}</h3><div class="opts gap">${['free', 'easy', 'long', 'tempo', 'int'].map(k => opt('c-fty', k, tr(C.TYPES[k].n), x.ty === k)).join('')}</div>`}`,
      `<div class="stack">${btn('c-save', t('Enregistrer', 'Save'), 'go sun', x.e ? '' : 'disabled')}${x.live ? `<div class="row">${btn('close', t('Continuer la séance', 'Continue the session'))}${btn('c-drop', t('Abandonner', 'Discard'))}</div>` : ''}</div>`); ui.again = entry;
  }
  function end() {
    pause(); const l = live(); lockScreen(false); render(); const s = past(l); ui.cform = { live: 1, k: l.k, ty: l.ty, n: l.n, s, min: Math.round(s / 6) / 10, km: l.m > 50 ? Math.round(l.m / 10) / 100 : '', m0: l.m, gps: l.gps, sp: l.sp, gap: l.gap || 0, tm: l.tm || '', ts: l.ts || 360, want: l.want, date: iso(), e: 0, laps: l.phases ? [...l.laps, { k: phase(l).k, s: Math.round(s - l.pt), m: Math.round(l.m - l.pm) }] : [] }; entry();
  }
  function store() {
    const x = ui.cform, min = parse(x.min), km = parse(x.km); if (!(min >= 1 && min <= 1440)) return toast(t('Durée entre 1 et 1440 minutes', 'Time between 1 and 1440 minutes')); if (km && km * 60 / min > ({ bike: 70, run: 24, walk: 10 }[x.k] || 40)) return toast(t('Distance trop grande pour cette durée, vérifie', 'Distance too long for that time, please check'));
    const same = x.live && Math.abs(min * 60 - x.s) < 4, m = x.live && x.m0 > 50 && Math.abs(km * 1000 - x.m0) < 6 ? x.m0 : km * 1000, date = /^\d{4}-\d{2}-\d{2}$/.test(x.date) && x.date <= iso() ? x.date : iso();
    const c = { k: x.k, ty: x.ty, s: Math.round(same ? x.s : min * 60), m: Math.round(m), e: x.e, hr: parse(x.hr), sp: x.sp || [], laps: (x.laps || []).slice(0, 80) }; if (x.gps) c.gps = 1; if (x.ty === 'test') { c.tm = Math.round(parse(x.tm)); c.ts = x.ts || 360; } if (x.ty === 'test' && c.tm > 2600) return toast(t('Distance du test trop grande, vérifie', 'Test distance too long, please check'));
    if (x.live) { S.cardio.live = null; track(false); } ui.cform = null; closeSheet(); awake(false); const o = C.finish(c, { date, n: x.n, want: x.want || 0 }); o.ms = date === iso() && ['run', 'walk', 'bike', 'rope'].includes(c.k) ? ['calves', 'quads', 'hamstrings', 'glutes'] : []; ui.end = o; XP.stop(o.from); ui.sel.clear(); ui.last = null; go('end'); countUp(); if (body) { body.scan(); body.whole(0.25); body.gesture('win'); } beep([523, 659]); buzz([60, 40, 60, 40, 200]); if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  }
  /* bilan : ce que l'écran de fin ajoute pour du cardio */
  function summary(o) {
    const c = o.cardio, v = o.vo; if (!c) return ''; const fast = (c.laps || []).filter(l => ['fast', 'tempo'].includes(l.k) && l.m > 60);
    return `<dl class="trio" style="margin-top:18px"><div><dt>${t('Durée', 'Time')}</dt><dd>${C.clockText(c.s)}</dd></div>${c.m ? `<div><dt>${t('Distance', 'Distance')}</dt><dd>${C.km(c.m)} km</dd></div><div><dt>${c.k === 'bike' ? t('Vitesse', 'Speed') : t('Allure', 'Pace')}</dt><dd>${C.paceText(c.m, c.s, c.k)}</dd></div>` : `<div><dt>${t('Effort', 'Effort')}</dt><dd>${feltAs(C.effortOf(c))}</dd></div>`}</dl>${fast.length ? `<p class="dim" style="margin-top:10px">${t('Tes efforts : ', 'Your efforts: ')}${C.paceText(fast.reduce((n, l) => n + l.m, 0), fast.reduce((n, l) => n + l.s, 0), c.k)} ${t('en moyenne', 'on average')}.</p>` : ''}${v ? `<p class="win sun"><b>${t('VO2max estimée : ', 'Estimated VO2max: ')}${num1(v.b)}</b><br>${v.a ? v.b > v.a ? t(`Elle était à ${num1(v.a)}. Ton cœur pompe mieux.`, `It was ${num1(v.a)}. Your heart pumps better.`) : t(`Elle était à ${num1(v.a)}. Fatigue, chaleur ou dénivelé la font bouger d’un jour à l’autre.`, `It was ${num1(v.a)}. Tiredness, heat or hills move it from day to day.`) : t('Première mesure : tes allures sont prêtes dans Cardio, Progrès.', 'First measure: your paces are ready in Cardio, Progress.')}</p>` : ''}${o.wins.map(([a, b]) => `<p class="win"><b>${a}</b><br>${b}</p>`).join('')}`;
  }
  const history = s => { const c = s.cardio, r = (a, b) => `<li><b>${a}</b><span class="q">${b}</span></li>`; return `<ul class="exos plain">${r(t('Durée', 'Time'), C.clockText(c.s))}${c.m ? r(t('Distance', 'Distance'), `${C.km(c.m)} km`) + r(c.k === 'bike' ? t('Vitesse', 'Speed') : t('Allure', 'Pace'), C.paceText(c.m, c.s, c.k)) : ''}${c.tm ? r(t('Test de 6 minutes', '6-minute test'), `${nb(c.tm)} m`) : ''}${r(t('Effort', 'Effort'), feltAs(C.effortOf(c)))}${c.hr ? r(t('Pouls moyen', 'Average pulse'), `${c.hr} bpm`) : ''}${c.sp.length ? r(t('Par km', 'Per km'), `<small>${c.sp.slice(0, 42).map(C.clockText).join(', ')}</small>`) : ''}</ul>`; };
  /* accueil : la prochaine séance cardio, à côté des séances en plus */
  const homeLine = () => { const n = S.cardio.on && C.next(); if (!n) return ''; const now = n.d === iso(); return `<button type="button" data-act="${now ? 'c-next' : 'tab'}" data-v="cardio"><span class="dim">Cardio, ${whenText(n.d)}</span><b class="${now ? 'sunt' : ''}">${tr(n.n)}</b></button>`; };
  /* bouton principal de l'accueil quand le cardio est la seule séance du jour */
  const homeGo = () => { if (live()) return btn('c-resume', t('Reprendre la séance cardio', 'Resume your cardio session'), 'go sun'); const s = C.todaySlot(); return s && !S.active && !dueToday() ? btn('c-next', `<span>${t('Lancer : ', 'Start: ') + tr(s.n)}<br><small>Cardio, ${s.min} min</small></span>`, 'go sun') : ''; };
  /* avant une séance de muscu : ce que le cardio récent change */
  const forLift = items => { if (!C.legDay({ items })) return ''; const l = C.all().filter(s => +clock() - s.at < 1.2 * DAY && s.cardio.k !== 'swim' && C.units(s) >= 7).pop(); return l ? `<p class="safe">${t(`${tr(C.KINDS[l.cardio.k].n)} de ${Math.round(l.cardio.s / 60)} min il y a moins de 30 h : garde 1 ou 2 reps de plus en réserve sur les jambes.`, `${tr(C.KINDS[l.cardio.k].n)} of ${Math.round(l.cardio.s / 60)} min less than 30 h ago: keep 1 or 2 more reps in reserve on leg exercises.`)}</p>` : ''; };

  /* corps : allure du moment et battements */
  const move = () => { const l = live(); if (!l || !l.run) return null; const mv = C.KINDS[l.k].mv, p = phase(l); return mv ? mv[p ? C.PHASES[p.k].a : 1] : null; };
  const pulse = () => { const l = live(); if (!l || !l.run) return 96; const p = phase(l); return p ? [118, 146, 178][C.PHASES[p.k].a] : 142; };

  /* question de l'accueil guidé */
  const helloField = () => `<div class="opts wide">${opt('c-wish', '', t('Non, seulement la muscu', 'No, just lifting'), !S.cardio.wish, t('Tu pourras l’ajouter quand tu veux, onglet Cardio', 'Add it whenever you like, Cardio tab'))}${Object.entries(C.AIMS).map(([k, a]) => opt('c-wish', k, tr(a.n), S.cardio.wish && S.cardio.aim === k, tr(a.d))).join('')}</div>${S.cardio.wish ? `<h3 class="gap">${ask5()}</h3><div class="gap">${F2.can()}</div>` : ''}`;
  const settle = () => { if (!S.cardio.wish) return; delete S.cardio.wish; S.cardio.days = C.bestDays(C.AIMS[S.cardio.aim].days); S.cardio.at = iso(); S.cardio.on = true; };

  const set = (k, f) => v => { f ? f(v) : S.cardio[k] = v; changed(); }, pick = (k, f = v => v) => v => { ui.cgo[k] = f(v); keepSheet(launch); }, fill = (k, f = v => v) => v => { ui.cform[k] = f(v); keepSheet(entry); };
  const acts = {
    'c-tab'(v) { ui.ctab = v; go('cardio'); }, 'c-setup': setup, 'c-aim': set('aim', v => { const c = S.cardio, n = C.AIMS[v].days; if (c.days.length < n || !c.on) c.days = C.bestDays(n); c.aim = v; }), 'c-kind': set('k'), 'c-can': set('can', v => { S.cardio.can = +v; }),
    'c-day': set('', v => { const c = S.cardio, n = +v; if (c.days.includes(n) && c.days.length === 1) return toast(t('Garde au moins un jour', 'Keep at least one day')); if (!c.days.includes(n) && c.days.length > 4) return toast(t('5 jours au plus, pour récupérer', '5 days at most, to recover')); c.days = c.days.includes(n) ? c.days.filter(x => x !== n) : [...c.days, n]; }), 'c-best': set('', () => { S.cardio.days = C.bestDays(S.cardio.days.length || C.AIMS[S.cardio.aim].days); }),
    'c-start'() { const c = S.cardio; c.on = true; c.at = iso(); c.week = null; save(); closeSheet(); ui.ctab = 'go'; go('cardio'); toast(t('Plan cardio créé', 'Cardio plan ready')); },
    'c-off': () => ask(t('Arrêter le plan cardio ?', 'Stop the cardio plan?'), t('Tes séances et tes records restent. Tu peux recréer un plan quand tu veux.', 'Your sessions and records stay. You can build a new plan whenever you like.'), 'c-off-go', t('Arrêter', 'Stop')), 'c-off-go'() { S.cardio.on = false; S.cardio.week = null; save(); closeSheet(); go('cardio'); },
    'c-next'() { const n = C.next(); if (n) sheetFor({ ty: n.ty, n: n.n, phases: n.phases, soft: n.soft }); }, 'c-free': () => sheetFor({ ty: 'free', n: C.TYPES.free.n, phases: null }), 'c-test': () => sheetFor({ ...C.make('test'), k: 'run' }), 'c-int': builder,
    'c-int-go'() { const c = ui.cint; sheetFor(C.intervals(c.n, c.a, c.b, c.w, c.w ? 5 : 0)); }, 'c-preset'(v) { const [n, a, b] = v.split(',').map(Number); Object.assign(ui.cint, { n, a, b }); keepSheet(builder); },
    'c-dial'(v) { const [k, d] = v.split(':'), c = ui.cint, L = { n: [2, 30], a: [15, 1200], b: [15, 600], w: [0, 20] }[k]; c[k] = Math.max(L[0], Math.min(L[1], c[k] + +d)); keepSheet(builder); const b = sheet.querySelector(`[data-v="${v}"]`); if (b) b.focus({ preventScroll: true }); },
    'c-k': pick('k'), 'c-gps': pick('gps', v => !!v), 'c-auto': pick('auto', v => !!v), 'c-soft'() { const s = C.softer(ui.cgo); Object.assign(ui.cgo, s); keepSheet(launch); }, 'c-go': start,
    'c-resume'() { closeSheet(); go('live'); wakeAudio(); awake(!!live().run); paint(live()); }, 'c-pause'() { pause(); beep([587, 440]); render(); aim(); paint(live()); }, 'c-play': play, 'c-step'() { const l = live(); step(l, past(l)); save(); render(); aim(); paint(l); }, 'c-lite'() { const l = live(); l.lite = !l.lite; save(); render(); aim(); paint(l); }, 'c-lock': () => lockScreen(true),
    'c-end': end, 'c-drop'() { S.cardio.live = null; track(false); save(); closeSheet(); awake(false); go('cardio'); toast(t('Séance abandonnée', 'Session discarded')); },
    'c-add'() { ui.cform = { k: S.cardio.k, ty: 'free', min: '', km: '', hr: '', date: iso(), e: 0 }; entry(); }, 'c-fk': fill('k'), 'c-fe': fill('e', Number), 'c-fty': fill('ty'), 'c-save': store,
    'c-wish'(v) { S.cardio.wish = !!v; if (v) S.cardio.aim = v; save(); keepScroll(render); const q = v && $('#view .gap'); if (q) q.scrollIntoView({ block: 'center', behavior: still ? 'auto' : 'smooth' }); }
  };
  document.addEventListener('input', e => { const k = e.target.dataset.cin; if (k && ui.cform) ui.cform[k] = e.target.value; });
  document.addEventListener('change', e => { const k = e.target.dataset.cset; if (!k) return; const [a, b] = k === 'age' ? [8, 100] : [30, 110], v = Math.round(parse(e.target.value)); if (v && (v < a || v > b)) { e.target.value = S.cardio[k] || ''; return toast(t(`Entre ${a} et ${b}`, `Between ${a} and ${b}`)); } S.cardio[k] = v; save(); });
  return { screens: { cardio, live: liveScreen }, acts, tick, boot, week, summary, history, homeLine, homeGo, forLift, move, pulse, helloField, settle, paint: () => live() && paint(live()), running: () => !!(live() && live().run) };
})();
