/* Muscles, matériel et exercices. Textes par paires [français, anglais]. */
'use strict';
/* big : ordre de passage (les gros groupes d'abord) ; side : partie du corps pour répartir un programme */
const MUSCLE = {
  quads:      { n: ['Quadriceps', 'Quads'], big: 10, side: 'legs' },
  glutes:     { n: ['Fessiers', 'Glutes'], big: 9, side: 'legs' },
  hamstrings: { n: ['Ischios', 'Hamstrings'], big: 8, side: 'legs' },
  lats:       { n: ['Dorsaux', 'Lats'], big: 10, side: 'pull' },
  chest:      { n: ['Pectoraux', 'Chest'], big: 10, side: 'push' },
  shoulders:  { n: ['Épaules', 'Shoulders'], big: 7, side: 'push' },
  traps:      { n: ['Trapèzes', 'Traps'], big: 5, side: 'pull' },
  triceps:    { n: ['Triceps', 'Triceps'], big: 4, side: 'push' },
  biceps:     { n: ['Biceps', 'Biceps'], big: 4, side: 'pull' },
  lowerback:  { n: ['Lombaires', 'Lower back'], big: 5, side: 'legs' },
  adductors:  { n: ['Adducteurs', 'Adductors'], big: 3, side: 'legs' },
  calves:     { n: ['Mollets', 'Calves'], big: 3, side: 'legs' },
  abs:        { n: ['Abdos', 'Abs'], big: 3, side: 'core' },
  obliques:   { n: ['Obliques', 'Obliques'], big: 2, side: 'core' },
  forearms:   { n: ['Avant-bras', 'Forearms'], big: 2, side: 'pull' }
};
const EQUIP = {
  db:      ['Haltères', 'Dumbbells'],
  bar:     ['Barre et disques', 'Barbell and plates'],
  bench:   ['Banc', 'Bench'],
  kb:      ['Kettlebell', 'Kettlebell'],
  band:    ['Élastiques', 'Resistance bands'],
  pullup:  ['Barre de traction', 'Pull-up bar'],
  cable:   ['Poulie', 'Cable machine'],
  machine: ['Machines guidées', 'Gym machines'],
  box:     ['Caisse ou marche solide', 'Plyo box or solid step'],
  ball:    ['Médecine-ball', 'Medicine ball']
};
/* id, noms, muscles principaux, secondaires, matériel requis, niveau (1 à 3), polyarticulaire, unité (r : reps, s : secondes), consigne */
const EXOS = [
  ['pushup', ['Pompes', 'Push-ups'], ['chest'], ['triceps', 'shoulders', 'abs'], [], 1, 1, 'r', ['Corps gainé, poitrine près du sol, coudes à 45 degrés.', 'Body tight, chest close to the floor, elbows at 45 degrees.']],
  ['incpushup', ['Pompes mains surélevées', 'Incline push-ups'], ['chest'], ['triceps', 'shoulders'], [], 1, 1, 'r', ['Mains sur une table ou une chaise stable, corps droit.', 'Hands on a table or a stable chair, body straight.']],
  ['declinepush', ['Pompes pieds surélevés', 'Decline push-ups'], ['chest'], ['shoulders', 'triceps'], [], 2, 1, 'r', ['Pieds sur une chaise, descends lentement.', 'Feet on a chair, lower slowly.']],
  ['dbbench', ['Développé couché haltères', 'Dumbbell bench press'], ['chest'], ['triceps', 'shoulders'], ['db', 'bench'], 1, 1, 'r', ['Omoplates serrées, haltères au niveau des pectoraux.', 'Shoulder blades squeezed, dumbbells level with the chest.']],
  ['dbfloor', ['Développé au sol haltères', 'Dumbbell floor press'], ['chest'], ['triceps', 'shoulders'], ['db'], 1, 1, 'r', ['Allongé au sol, pose les coudes en douceur avant de pousser.', 'Lying on the floor, rest the elbows gently before pressing.']],
  ['dbincline', ['Développé incliné haltères', 'Incline dumbbell press'], ['chest'], ['shoulders', 'triceps'], ['db', 'bench'], 2, 1, 'r', ['Banc à 30 degrés, trajectoire verticale.', 'Bench at 30 degrees, press straight up.']],
  ['barbench', ['Développé couché barre', 'Barbell bench press'], ['chest'], ['triceps', 'shoulders'], ['bar', 'bench'], 2, 1, 'r', ['Pieds ancrés, barre au bas des pectoraux. Sécurités ou partenaire si c’est lourd.', 'Feet planted, bar to the lower chest. Use safeties or a spotter when heavy.']],
  ['dbfly', ['Écarté haltères', 'Dumbbell fly'], ['chest'], ['shoulders'], ['db', 'bench'], 2, 0, 'r', ['Coudes légèrement fléchis, ouvre jusqu’à l’étirement.', 'Elbows slightly bent, open until you feel the stretch.']],
  ['cablefly', ['Écarté à la poulie', 'Cable fly'], ['chest'], ['shoulders'], ['cable'], 1, 0, 'r', ['Un pas en avant, ramène les mains devant le sternum.', 'One step forward, bring the hands together in front of the sternum.']],
  ['chestmachine', ['Presse pectorale', 'Chest press machine'], ['chest'], ['triceps', 'shoulders'], ['machine'], 1, 1, 'r', ['Poignées au milieu des pectoraux, dos contre le dossier.', 'Handles at mid-chest, back against the pad.']],
  ['bandpress', ['Développé debout élastique', 'Standing band press'], ['chest'], ['triceps', 'shoulders'], ['band'], 1, 1, 'r', ['Élastique dans le dos ou accroché derrière toi, pousse droit devant.', 'Band behind your back or anchored behind you, press straight ahead.']],

  ['pike', ['Pompes piquées', 'Pike push-ups'], ['shoulders'], ['triceps', 'traps'], [], 2, 1, 'r', ['Bassin haut, la tête descend entre les mains.', 'Hips high, head goes down between the hands.']],
  ['taps', ['Planche, touches d’épaules', 'Plank shoulder taps'], ['shoulders'], ['abs', 'obliques'], [], 1, 0, 'r', ['Bassin immobile, une main touche l’épaule opposée.', 'Hips still, one hand taps the opposite shoulder.']],
  ['dbpress', ['Développé militaire haltères', 'Dumbbell shoulder press'], ['shoulders'], ['triceps', 'traps'], ['db'], 1, 1, 'r', ['Abdos serrés, ne cambre pas le dos.', 'Abs braced, do not arch your back.']],
  ['barpress', ['Développé militaire barre', 'Overhead barbell press'], ['shoulders'], ['triceps', 'traps', 'abs'], ['bar'], 2, 1, 'r', ['Fessiers contractés, la barre monte près du visage.', 'Glutes tight, the bar travels close to your face.']],
  ['lateral', ['Élévations latérales', 'Lateral raises'], ['shoulders'], ['traps'], ['db'], 1, 0, 'r', ['Monte les coudes jusqu’aux épaules, sans élan.', 'Raise the elbows to shoulder height, no swinging.']],
  ['bandlateral', ['Élévations latérales élastique', 'Band lateral raises'], ['shoulders'], ['traps'], ['band'], 1, 0, 'r', ['Pied sur l’élastique, freine la descente.', 'Foot on the band, control the way down.']],
  ['reardelt', ['Oiseau haltères', 'Rear delt fly'], ['shoulders'], ['traps'], ['db'], 1, 0, 'r', ['Buste penché, dos plat, ouvre les bras sur les côtés.', 'Torso hinged, flat back, open the arms to the sides.']],
  ['shouldermachine', ['Presse épaules', 'Shoulder press machine'], ['shoulders'], ['triceps'], ['machine'], 1, 1, 'r', ['Dos collé au dossier, ne verrouille pas les coudes.', 'Back on the pad, do not lock the elbows.']],
  ['kbpress', ['Développé kettlebell un bras', 'Single-arm kettlebell press'], ['shoulders'], ['triceps', 'obliques'], ['kb'], 2, 1, 'r', ['Poignet droit. Reps par côté.', 'Straight wrist. Reps per side.']],

  ['pullup', ['Tractions', 'Pull-ups'], ['lats'], ['biceps', 'traps', 'forearms'], ['pullup'], 2, 1, 'r', ['Pars bras tendus, tire les coudes vers les hanches.', 'Start with straight arms, drive the elbows to the hips.']],
  ['negpullup', ['Tractions négatives', 'Negative pull-ups'], ['lats'], ['biceps', 'forearms'], ['pullup'], 1, 1, 'r', ['Saute en haut, descends en 4 secondes.', 'Jump to the top, lower for 4 seconds.']],
  ['tablerow', ['Tirage sous une table', 'Table row'], ['lats'], ['biceps', 'traps'], [], 1, 1, 'r', ['Vérifie que la table ne bascule pas. Corps droit, poitrine vers le bord.', 'Check the table cannot tip. Body straight, chest to the edge.']],
  ['dbrow', ['Rowing haltère un bras', 'One-arm dumbbell row'], ['lats'], ['biceps', 'traps', 'forearms'], ['db'], 1, 1, 'r', ['Dos plat, le coude longe le corps. Reps par côté.', 'Flat back, elbow close to the body. Reps per side.']],
  ['barrow', ['Rowing barre', 'Barbell row'], ['lats'], ['traps', 'biceps', 'lowerback'], ['bar'], 2, 1, 'r', ['Buste penché, dos plat, barre vers le nombril.', 'Torso hinged, flat back, bar to the navel.']],
  ['pulldown', ['Tirage vertical', 'Lat pulldown'], ['lats'], ['biceps', 'traps'], ['cable'], 1, 1, 'r', ['Barre vers le haut des pectoraux, sans te pencher.', 'Bar to the upper chest, without leaning back.']],
  ['cablerow', ['Tirage horizontal', 'Seated cable row'], ['lats'], ['traps', 'biceps'], ['cable'], 1, 1, 'r', ['Poitrine sortie, serre les omoplates.', 'Chest up, squeeze the shoulder blades.']],
  ['bandrow', ['Rowing élastique', 'Band row'], ['lats'], ['traps', 'biceps'], ['band'], 1, 1, 'r', ['Assis, élastique autour des pieds, tire vers le ventre.', 'Seated, band around the feet, pull to the stomach.']],
  ['kbrow', ['Rowing kettlebell', 'Kettlebell row'], ['lats'], ['traps', 'biceps'], ['kb'], 1, 1, 'r', ['Appui sur une chaise, dos plat. Reps par côté.', 'Brace on a chair, flat back. Reps per side.']],

  ['ytraise', ['Y au sol', 'Prone Y raise'], ['traps'], ['shoulders', 'lowerback'], [], 1, 0, 'r', ['Sur le ventre, bras en Y, décolle les pouces vers le plafond.', 'Face down, arms in a Y, lift the thumbs to the ceiling.']],
  ['dbshrug', ['Shrugs haltères', 'Dumbbell shrugs'], ['traps'], ['forearms'], ['db'], 1, 0, 'r', ['Monte les épaules vers les oreilles, pause en haut.', 'Lift the shoulders to the ears, pause at the top.']],
  ['barshrug', ['Shrugs barre', 'Barbell shrugs'], ['traps'], ['forearms'], ['bar'], 1, 0, 'r', ['Bras tendus, mouvement vertical uniquement.', 'Straight arms, vertical movement only.']],
  ['facepull', ['Tirage visage', 'Face pull'], ['traps'], ['shoulders'], ['cable'], 1, 0, 'r', ['Tire vers le front, coudes hauts.', 'Pull to the forehead, elbows high.']],
  ['bandpull', ['Écarté élastique', 'Band pull-apart'], ['traps'], ['shoulders'], ['band'], 1, 0, 'r', ['Bras tendus devant toi, ouvre jusqu’à toucher la poitrine.', 'Arms straight in front, open until the band touches the chest.']],

  ['towelcurl', ['Curl serviette contre la jambe', 'Towel curl against the leg'], ['biceps'], ['forearms'], [], 1, 0, 'r', ['Serviette sous le pied, la jambe freine le bras. Reps par côté.', 'Towel under the foot, the leg resists the arm. Reps per side.']],
  ['dbcurl', ['Curl haltères', 'Dumbbell curl'], ['biceps'], ['forearms'], ['db'], 1, 0, 'r', ['Coudes fixes contre le corps.', 'Elbows fixed against your sides.']],
  ['hammer', ['Curl marteau', 'Hammer curl'], ['biceps', 'forearms'], [], ['db'], 1, 0, 'r', ['Pouces vers le haut, sans balancer.', 'Thumbs up, no swinging.']],
  ['barcurl', ['Curl barre', 'Barbell curl'], ['biceps'], ['forearms'], ['bar'], 1, 0, 'r', ['Buste immobile, contrôle la descente.', 'Torso still, control the way down.']],
  ['chinup', ['Tractions supination', 'Chin-ups'], ['biceps', 'lats'], ['forearms'], ['pullup'], 2, 1, 'r', ['Paumes vers toi, menton au-dessus de la barre.', 'Palms facing you, chin over the bar.']],
  ['bandcurl', ['Curl élastique', 'Band curl'], ['biceps'], ['forearms'], ['band'], 1, 0, 'r', ['Pieds sur l’élastique, coudes fixes.', 'Feet on the band, elbows fixed.']],
  ['cablecurl', ['Curl poulie basse', 'Cable curl'], ['biceps'], ['forearms'], ['cable'], 1, 0, 'r', ['Tension continue, ne relâche pas en bas.', 'Constant tension, do not relax at the bottom.']],

  ['chairdip', ['Dips sur chaise', 'Chair dips'], ['triceps'], ['chest', 'shoulders'], [], 1, 1, 'r', ['Chaise calée contre un mur, coudes vers l’arrière.', 'Chair braced against a wall, elbows pointing back.']],
  ['diamond', ['Pompes diamant', 'Diamond push-ups'], ['triceps'], ['chest', 'shoulders'], [], 2, 1, 'r', ['Mains jointes sous la poitrine, coudes serrés.', 'Hands together under the chest, elbows tucked.']],
  ['dbextension', ['Extension nuque haltère', 'Overhead dumbbell extension'], ['triceps'], [], ['db'], 1, 0, 'r', ['Coudes vers le plafond, seuls les avant-bras bougent.', 'Elbows to the ceiling, only the forearms move.']],
  ['skull', ['Barre au front', 'Skull crushers'], ['triceps'], [], ['bar', 'bench'], 2, 0, 'r', ['Descends vers le front, coudes fixes, charge modérée.', 'Lower to the forehead, elbows fixed, moderate load.']],
  ['pushdown', ['Extension à la poulie', 'Triceps pushdown'], ['triceps'], [], ['cable'], 1, 0, 'r', ['Coudes collés au corps, tends complètement.', 'Elbows glued to your sides, extend fully.']],
  ['bandtri', ['Extension triceps élastique', 'Band triceps extension'], ['triceps'], [], ['band'], 1, 0, 'r', ['Élastique accroché en hauteur, coudes fixes.', 'Band anchored high, elbows fixed.']],

  ['towelwring', ['Essorage de serviette', 'Towel wring'], ['forearms'], [], [], 1, 0, 's', ['Tords la serviette à fond, change de sens à mi-temps.', 'Twist the towel hard, switch direction halfway.']],
  ['wristcurl', ['Flexion des poignets haltères', 'Dumbbell wrist curl'], ['forearms'], [], ['db'], 1, 0, 'r', ['Avant-bras posés sur les cuisses.', 'Forearms resting on your thighs.']],
  ['farmer', ['Marche du fermier', 'Farmer’s walk'], ['forearms', 'traps'], ['abs', 'obliques'], ['db'], 1, 1, 's', ['Haltères lourds, épaules basses, marche droit.', 'Heavy dumbbells, shoulders down, walk tall.']],
  ['kbfarmer', ['Marche valise kettlebell', 'Kettlebell suitcase carry'], ['forearms', 'obliques'], ['traps'], ['kb'], 1, 1, 's', ['Un seul côté chargé, reste droit. Change à mi-temps.', 'Load on one side, stay upright. Switch halfway.']],
  ['deadhang', ['Suspension à la barre', 'Dead hang'], ['forearms'], ['lats'], ['pullup'], 1, 0, 's', ['Bras tendus, serre la barre, respire.', 'Straight arms, squeeze the bar, breathe.']],

  ['crunch', ['Crunch', 'Crunches'], ['abs'], [], [], 1, 0, 'r', ['Enroule le buste, le bas du dos reste au sol.', 'Curl the torso, lower back stays on the floor.']],
  ['plank', ['Planche', 'Plank'], ['abs'], ['obliques', 'shoulders'], [], 1, 0, 's', ['Bassin rentré, fessiers serrés.', 'Pelvis tucked, glutes tight.']],
  ['legraise', ['Relevé de jambes au sol', 'Lying leg raises'], ['abs'], ['obliques'], [], 2, 0, 'r', ['Bas du dos plaqué au sol, descends lentement.', 'Lower back pressed down, lower slowly.']],
  ['hangraise', ['Relevé de genoux suspendu', 'Hanging knee raises'], ['abs'], ['forearms', 'obliques'], ['pullup'], 2, 0, 'r', ['Enroule le bassin, sans balancer.', 'Curl the pelvis, no swinging.']],
  ['cablecrunch', ['Crunch à la poulie', 'Cable crunch'], ['abs'], ['obliques'], ['cable'], 1, 0, 'r', ['À genoux, enroule les côtes vers le bassin.', 'Kneeling, curl the ribs towards the pelvis.']],
  ['sideplank', ['Planche latérale', 'Side plank'], ['obliques'], ['abs', 'shoulders'], [], 1, 0, 's', ['Corps aligné, change de côté à mi-temps.', 'Body in line, switch sides halfway.']],
  ['twist', ['Rotations russes', 'Russian twists'], ['obliques'], ['abs'], [], 1, 0, 'r', ['Buste incliné, tourne les épaules, pas seulement les bras.', 'Lean back, turn the shoulders, not just the arms.']],
  ['bicycle', ['Crunch vélo', 'Bicycle crunch'], ['obliques', 'abs'], [], [], 1, 0, 'r', ['Coude vers genou opposé, rythme lent.', 'Elbow to opposite knee, slow tempo.']],
  ['woodchop', ['Bûcheron à la poulie', 'Cable woodchop'], ['obliques'], ['abs', 'shoulders'], ['cable'], 2, 0, 'r', ['Bras tendus, la rotation vient du buste. Reps par côté.', 'Arms straight, rotate from the torso. Reps per side.']],

  ['superman', ['Superman', 'Superman'], ['lowerback'], ['glutes', 'traps'], [], 1, 0, 'r', ['Décolle bras et jambes, pause de 2 secondes.', 'Lift arms and legs, pause for 2 seconds.']],
  ['birddog', ['Bird dog', 'Bird dog'], ['lowerback'], ['abs', 'glutes'], [], 1, 0, 'r', ['Bras et jambe opposés, bassin stable. Reps par côté.', 'Opposite arm and leg, stable hips. Reps per side.']],
  ['deadlift', ['Soulevé de terre', 'Deadlift'], ['lowerback', 'hamstrings', 'glutes'], ['quads', 'traps', 'forearms'], ['bar'], 2, 1, 'r', ['Dos plat, barre contre les tibias, pousse le sol.', 'Flat back, bar against the shins, push the floor away.']],
  ['backext', ['Extensions au banc à lombaires', 'Back extensions'], ['lowerback'], ['glutes', 'hamstrings'], ['machine'], 1, 0, 'r', ['Remonte jusqu’à l’alignement, pas plus haut.', 'Come up until the body is in line, no higher.']],

  ['squat', ['Squat', 'Bodyweight squat'], ['quads', 'glutes'], ['hamstrings', 'adductors'], [], 1, 1, 'r', ['Talons au sol, genoux dans l’axe des pieds.', 'Heels down, knees in line with the feet.']],
  ['goblet', ['Squat goblet haltère', 'Goblet squat'], ['quads', 'glutes'], ['adductors', 'abs'], ['db'], 1, 1, 'r', ['Haltère contre la poitrine, buste droit.', 'Dumbbell against the chest, torso upright.']],
  ['kbgoblet', ['Squat goblet kettlebell', 'Kettlebell goblet squat'], ['quads', 'glutes'], ['adductors', 'abs'], ['kb'], 1, 1, 'r', ['Kettlebell contre la poitrine, descends entre les genoux.', 'Kettlebell against the chest, sit between the knees.']],
  ['barsquat', ['Squat barre', 'Barbell squat'], ['quads', 'glutes'], ['hamstrings', 'lowerback', 'adductors'], ['bar'], 2, 1, 'r', ['Gaine avant de descendre. Utilise les sécurités.', 'Brace before you descend. Use the safeties.']],
  ['lunge', ['Fentes', 'Lunges'], ['quads', 'glutes'], ['hamstrings', 'adductors'], [], 1, 1, 'r', ['Grand pas, genou arrière vers le sol. Reps par jambe.', 'Long step, back knee to the floor. Reps per leg.']],
  ['dblunge', ['Fentes haltères', 'Dumbbell lunges'], ['quads', 'glutes'], ['hamstrings', 'adductors'], ['db'], 1, 1, 'r', ['Buste droit, pousse dans le talon avant. Reps par jambe.', 'Torso upright, push through the front heel. Reps per leg.']],
  ['bulgarian', ['Fentes bulgares', 'Bulgarian split squat'], ['quads', 'glutes'], ['hamstrings', 'adductors'], [], 2, 1, 'r', ['Pied arrière sur une chaise ou un banc. Reps par jambe.', 'Back foot on a chair or bench. Reps per leg.']],
  ['wallsit', ['Chaise contre un mur', 'Wall sit'], ['quads'], ['glutes'], [], 1, 0, 's', ['Genoux à 90 degrés, dos plaqué.', 'Knees at 90 degrees, back flat on the wall.']],
  ['legpress', ['Presse à cuisses', 'Leg press'], ['quads', 'glutes'], ['hamstrings', 'adductors'], ['machine'], 1, 1, 'r', ['Le bas du dos reste collé au dossier.', 'Lower back stays on the pad.']],
  ['legext', ['Leg extension', 'Leg extension'], ['quads'], [], ['machine'], 1, 0, 'r', ['Pause d’une seconde en haut.', 'Pause for one second at the top.']],

  ['bridge', ['Pont fessier', 'Glute bridge'], ['glutes'], ['hamstrings', 'lowerback'], [], 1, 0, 'r', ['Pousse dans les talons, serre 2 secondes en haut.', 'Push through the heels, squeeze for 2 seconds at the top.']],
  ['hipthrust', ['Hip thrust barre', 'Barbell hip thrust'], ['glutes'], ['hamstrings', 'quads'], ['bar', 'bench'], 2, 1, 'r', ['Omoplates sur le banc, menton rentré.', 'Shoulder blades on the bench, chin tucked.']],
  ['swing', ['Swing kettlebell', 'Kettlebell swing'], ['glutes', 'hamstrings'], ['lowerback', 'abs'], ['kb'], 2, 1, 'r', ['Mouvement de hanches explosif, les bras suivent.', 'Explosive hip drive, the arms just follow.']],
  ['cablekick', ['Kickback à la poulie', 'Cable kickback'], ['glutes'], ['hamstrings'], ['cable'], 1, 0, 'r', ['Sans cambrer. Reps par jambe.', 'No arching. Reps per leg.']],

  ['slidecurl', ['Leg curl glissé au sol', 'Sliding leg curl'], ['hamstrings'], ['glutes'], [], 1, 0, 'r', ['Talons sur une serviette, bassin haut.', 'Heels on a towel, hips high.']],
  ['singlehinge', ['Soulevé de terre une jambe', 'Single-leg deadlift'], ['hamstrings'], ['glutes', 'lowerback'], [], 2, 1, 'r', ['Dos plat, charnière à la hanche. Reps par jambe.', 'Flat back, hinge at the hip. Reps per leg.']],
  ['dbrdl', ['Soulevé roumain haltères', 'Dumbbell Romanian deadlift'], ['hamstrings'], ['glutes', 'lowerback'], ['db'], 1, 1, 'r', ['Recule les hanches, haltères le long des cuisses.', 'Push the hips back, dumbbells along the thighs.']],
  ['barrdl', ['Soulevé roumain barre', 'Barbell Romanian deadlift'], ['hamstrings'], ['glutes', 'lowerback', 'forearms'], ['bar'], 2, 1, 'r', ['Descends jusqu’à l’étirement, dos plat.', 'Lower until you feel the stretch, flat back.']],
  ['legcurl', ['Leg curl', 'Leg curl machine'], ['hamstrings'], ['calves'], ['machine'], 1, 0, 'r', ['Contrôle le retour sur 3 secondes.', 'Control the return for 3 seconds.']],
  ['kbrdl', ['Soulevé de terre kettlebell', 'Kettlebell deadlift'], ['hamstrings', 'glutes'], ['lowerback'], ['kb'], 1, 1, 'r', ['Kettlebell entre les pieds, dos plat.', 'Kettlebell between the feet, flat back.']],

  ['sumo', ['Squat sumo', 'Sumo squat'], ['adductors'], ['glutes', 'quads'], [], 1, 1, 'r', ['Pieds larges, pointes vers l’extérieur.', 'Wide stance, toes pointing out.']],
  ['dbsumo', ['Squat sumo haltère', 'Dumbbell sumo squat'], ['adductors', 'glutes'], ['quads'], ['db'], 1, 1, 'r', ['Haltère entre les jambes, buste droit.', 'Dumbbell between the legs, torso upright.']],
  ['sidelunge', ['Fentes latérales', 'Side lunges'], ['adductors'], ['quads', 'glutes'], [], 1, 1, 'r', ['Une jambe tendue, l’autre fléchit. Reps par côté.', 'One leg straight, the other bends. Reps per side.']],
  ['adductormach', ['Machine à adducteurs', 'Adductor machine'], ['adductors'], [], ['machine'], 1, 0, 'r', ['Serre lentement, freine l’ouverture.', 'Squeeze slowly, control the opening.']],

  ['calfraise', ['Extensions mollets', 'Calf raises'], ['calves'], [], [], 1, 0, 'r', ['Sur une marche, monte haut et descends bas.', 'On a step, go high and then low.']],
  ['dbcalf', ['Mollets haltères', 'Dumbbell calf raises'], ['calves'], [], ['db'], 1, 0, 'r', ['Pause d’une seconde en haut.', 'Pause for one second at the top.']],
  ['barcalf', ['Mollets barre', 'Barbell calf raises'], ['calves'], [], ['bar'], 2, 0, 'r', ['Genoux presque tendus, sans rebond.', 'Knees almost straight, no bouncing.']],
  ['calfmachine', ['Mollets à la machine', 'Calf raise machine'], ['calves'], [], ['machine'], 1, 0, 'r', ['Amplitude complète.', 'Full range of motion.']],
  ['jumprope', ['Corde à sauter', 'Jump rope'], ['calves'], ['shoulders', 'forearms'], [], 2, 1, 's', ['Petits sauts. Sans corde, ça marche aussi.', 'Small hops. It also works without a rope.']]
].map(([id, n, p, s, eq, lvl, comp, u, cue]) => ({ id, n, p, s, eq, lvl, comp, u, cue }));
/* exercices de musculation seuls : eux seuls remplissent les séances classiques */
const LIFTS = EXOS.slice();
/* Pliométrie (k: 'plyo'). imp : choc à la réception, de 0 (aucun) à 3 (saut en contrebas) ; même ordre de champs, puis imp */
const PLYO = [
  ['snapdown', ['Réception amortie', 'Landing practice'], ['quads', 'glutes'], ['calves'], [], 1, 1, 'r', ['Grandis-toi, descends d’un coup et fige-toi sans bruit.', 'Rise tall, drop fast and freeze without a sound.'], 1],
  ['pogo', ['Rebonds de chevilles', 'Ankle hops'], ['calves'], ['quads'], [], 1, 0, 's', ['Jambes presque tendues, contact le plus court possible.', 'Legs almost straight, shortest contact you can.'], 1],
  ['squatjump', ['Squat sauté', 'Squat jumps'], ['quads', 'glutes'], ['calves'], [], 1, 1, 'r', ['Saute haut, atterris en silence, replace-toi entre deux sauts.', 'Jump high, land quietly, reset between jumps.'], 2],
  ['broadjump', ['Saut en longueur', 'Broad jump'], ['glutes', 'quads'], ['hamstrings', 'calves'], [], 1, 1, 'r', ['Balance les bras, pousse loin devant et tiens la réception.', 'Swing the arms, push far forward and hold the landing.'], 2],
  ['skater', ['Bonds de patineur', 'Skater jumps'], ['glutes', 'adductors'], ['quads', 'calves'], [], 1, 1, 'r', ['Saute de côté sur une jambe, stabilise avant de repartir. Reps au total.', 'Leap sideways onto one leg, settle before going again. Total reps.'], 2],
  ['lateralhop', ['Sauts latéraux rapides', 'Quick side hops'], ['calves', 'quads'], ['adductors'], [], 1, 0, 's', ['Pieds joints, de part et d’autre d’une ligne, légers.', 'Feet together, over and back across a line, light.'], 1],
  ['highknees', ['Montées de genoux', 'High knees'], ['quads', 'calves'], ['abs'], [], 1, 1, 's', ['Genoux à hauteur de hanches, buste droit, bras actifs.', 'Knees to hip height, torso tall, arms driving.'], 1],
  ['jumplunge', ['Fentes sautées', 'Jumping lunges'], ['quads', 'glutes'], ['calves', 'hamstrings'], [], 2, 1, 'r', ['Change de jambe en l’air, amortis en fente. Reps au total.', 'Switch legs in the air, land in a lunge. Total reps.'], 2],
  ['tuckjump', ['Saut groupé', 'Tuck jumps'], ['quads', 'abs'], ['calves', 'glutes'], [], 2, 1, 'r', ['Monte les genoux vers la poitrine, sans plier le dos.', 'Drive the knees up to the chest without rounding the back.'], 2],
  ['bound', ['Foulées bondissantes', 'Bounding'], ['glutes', 'hamstrings'], ['calves', 'quads'], [], 2, 1, 's', ['Grandes foulées en l’air, cheville ferme à chaque appui.', 'Long strides through the air, firm ankle at each contact.'], 2],
  ['singlehop', ['Cloche-pied', 'Single-leg hops'], ['calves', 'quads'], ['glutes'], [], 2, 0, 's', ['Petits bonds sur un pied, genou stable. Change de côté à mi-temps.', 'Small hops on one foot, steady knee. Switch sides halfway.'], 2, 1],
  ['boxjump', ['Saut sur caisse', 'Box jumps'], ['quads', 'glutes'], ['calves'], ['box'], 1, 1, 'r', ['Monte d’un bond, redescends en marchant.', 'Jump up, step back down.'], 1],
  ['depthjump', ['Saut en contrebas', 'Depth jumps'], ['quads', 'calves'], ['glutes'], ['box'], 3, 1, 'r', ['Laisse-toi tomber, rebondis aussitôt le plus haut possible.', 'Step off, rebound at once as high as you can.'], 3],
  ['incplyopush', ['Pompe explosive surélevée', 'Explosive incline push-up'], ['chest', 'triceps'], ['shoulders'], [], 1, 1, 'r', ['Mains sur un support stable, pousse jusqu’à le quitter.', 'Hands on a stable support, push until you leave it.'], 0],
  ['plyopush', ['Pompe sautée', 'Plyo push-up'], ['chest', 'triceps'], ['shoulders', 'abs'], [], 2, 1, 'r', ['Les mains quittent le sol, réception coudes souples.', 'Hands leave the floor, land with soft elbows.'], 1],
  ['burpee', ['Burpee', 'Burpee'], ['quads', 'chest'], ['shoulders', 'abs', 'calves'], [], 2, 1, 'r', ['Planche, retour accroupi, saut. Dos gainé tout du long.', 'Plank, back to a crouch, jump. Keep the back braced.'], 2],
  ['mountain', ['Grimpeur', 'Mountain climbers'], ['abs', 'shoulders'], ['quads'], [], 1, 1, 's', ['Genoux vers la poitrine en rythme, bassin bas.', 'Knees to the chest in rhythm, hips low.'], 0],
  ['medslam', ['Ballon au sol', 'Ball slams'], ['lats', 'abs'], ['shoulders', 'triceps'], ['ball'], 1, 1, 'r', ['Grandis-toi, puis claque le ballon au sol avec tout le buste.', 'Reach tall, then slam the ball with your whole trunk.'], 0],
  ['medchest', ['Lancer de poitrine', 'Chest throw'], ['chest', 'triceps'], ['shoulders', 'abs'], ['ball'], 1, 1, 'r', ['Contre un mur solide, lance vite et droit devant.', 'Against a solid wall, throw fast and straight ahead.'], 0],
  ['medtwist', ['Lancer en rotation', 'Rotational throw'], ['obliques', 'abs'], ['shoulders', 'glutes'], ['ball'], 1, 1, 'r', ['La hanche tourne d’abord, les bras suivent. Reps par côté.', 'Hips turn first, arms follow. Reps per side.'], 0]
].map(([id, n, p, s, eq, lvl, comp, u, cue, imp, side]) => ({ id, n, p, s, eq, lvl, comp, u, cue, imp, side: side || 0, k: 'plyo' }));
/* Étirements et mobilité (k: 'flex'), toujours en secondes. dyn : 1 en mouvement (avant l'effort), 0 tenu (après) ; side : se fait d'un côté puis de l'autre */
const FLEX = [
  ['quadstretch', ['Quadriceps debout', 'Standing quad stretch'], ['quads'], [['Talon vers la fesse, genoux serrés, bassin rentré.', 'Heel to glute, knees together, pelvis tucked.']], 0, 1],
  ['hipflex', ['Fente basse', 'Low lunge'], ['quads', 'glutes'], [['Un genou au sol, avance le bassin sans cambrer.', 'One knee down, push the hips forward without arching.']], 0, 1],
  ['hamstretch', ['Ischios, talon devant', 'Heel-out hamstring stretch'], ['hamstrings'], [['Jambe avant tendue, penche-toi dos plat.', 'Front leg straight, lean forward with a flat back.']], 0, 1],
  ['seatedfold', ['Flexion avant assise', 'Seated forward fold'], ['hamstrings', 'lowerback'], [['Assis jambes tendues, avance la poitrine, pas la tête.', 'Sit with legs straight, lead with the chest, not the head.']], 0, 0],
  ['calfstretch', ['Mollet contre un mur', 'Wall calf stretch'], ['calves'], [['Talon arrière au sol, jambe tendue, pousse le mur.', 'Back heel down, leg straight, push the wall.']], 0, 1],
  ['butterfly', ['Papillon', 'Butterfly'], ['adductors'], [['Plantes de pieds jointes, laisse descendre les genoux.', 'Soles together, let the knees drop.']], 0, 0],
  ['figure4', ['Fessier allongé', 'Figure four'], ['glutes'], [['Cheville sur le genou opposé, ramène la cuisse vers toi.', 'Ankle on the opposite knee, pull the thigh towards you.']], 0, 1],
  ['lyingtwist', ['Torsion allongée', 'Lying twist'], ['obliques', 'lowerback', 'glutes'], [['Genoux d’un côté, épaules au sol, souffle longuement.', 'Knees to one side, shoulders down, breathe out slowly.']], 0, 1],
  ['childpose', ['Posture de l’enfant', 'Child’s pose'], ['lats', 'lowerback'], [['Fesses sur les talons, allonge les bras loin devant.', 'Sit back on your heels, reach the arms far forward.']], 0, 0],
  ['cobra', ['Cobra', 'Cobra'], ['abs'], [['Bassin au sol, monte la poitrine sans forcer dans le dos.', 'Hips down, lift the chest without forcing the back.']], 0, 0],
  ['chestdoor', ['Pectoraux au mur', 'Wall chest stretch'], ['chest', 'biceps'], [['Bras ouvert contre un mur, tourne le buste à l’opposé.', 'Arm open against a wall, turn the chest away.']], 0, 1],
  ['shouldercross', ['Épaule, bras croisé', 'Cross-body shoulder'], ['shoulders'], [['Ramène le bras tendu contre toi, épaule basse.', 'Bring the straight arm across, shoulder low.']], 0, 1],
  ['tristretch', ['Triceps derrière la tête', 'Overhead triceps'], ['triceps', 'lats'], [['Coude vers le plafond, main entre les omoplates.', 'Elbow to the ceiling, hand between the shoulder blades.']], 0, 1],
  ['sidebend', ['Inclinaison latérale', 'Side bend'], ['obliques', 'lats'], [['Bras au-dessus de la tête, penche-toi droit sur le côté.', 'Arm overhead, lean straight to the side.']], 0, 1],
  ['neckstretch', ['Nuque', 'Neck stretch'], ['traps'], [['Oreille vers l’épaule, l’autre épaule reste basse.', 'Ear to shoulder, keep the other shoulder low.']], 0, 1],
  ['wriststretch', ['Avant-bras', 'Forearm stretch'], ['forearms'], [['Bras tendu, paume devant, tire doucement les doigts.', 'Arm straight, palm forward, pull the fingers gently.']], 0, 1],
  ['armcircle', ['Cercles de bras', 'Arm circles'], ['shoulders', 'traps'], [['De petits cercles, puis de plus en plus grands.', 'Small circles, then bigger and bigger.']], 1, 0],
  ['legswing', ['Balancés de jambe', 'Leg swings'], ['hamstrings', 'quads'], [['Balance d’avant en arrière, buste immobile.', 'Swing front to back, torso still.']], 1, 1],
  ['catcow', ['Dos rond, dos creux', 'Cat-cow'], ['lowerback', 'abs'], [['À quatre pattes, enroule puis creuse, au rythme du souffle.', 'On all fours, round then arch, with your breath.']], 1, 0],
  ['greatest', ['Fente avec rotation', 'Lunge with rotation'], ['quads', 'adductors', 'obliques'], [['Grande fente, une main au sol, ouvre l’autre bras vers le ciel.', 'Long lunge, one hand down, open the other arm to the sky.']], 1, 1],
  ['deepsquat', ['Squat profond tenu', 'Deep squat hold'], ['adductors', 'glutes', 'calves'], [['Talons au sol, coudes contre les genoux, dos long.', 'Heels down, elbows against the knees, long back.']], 1, 0],
  ['inchworm', ['Chenille', 'Inchworm'], ['hamstrings', 'shoulders', 'abs'], [['Mains au sol, avance jusqu’à la planche, puis reviens.', 'Hands down, walk out to a plank, then back.']], 1, 0]
].map(([id, n, p, [cue], dyn, side]) => ({ id, n, p, s: [], eq: [], lvl: 1, comp: 0, u: 's', cue, dyn, side, k: 'flex' }));
EXOS.push(...PLYO, ...FLEX);
const isFlex = id => EXO[id].k === 'flex';
const EXO = Object.fromEntries(EXOS.map(e => [e.id, e]));
