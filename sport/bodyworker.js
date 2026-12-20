/* Calcul du corps en 3D à part, pour que l'appli reste fluide pendant ce temps. Reçoit la silhouette (m, f ou n), renvoie un bloc de mémoire. */
importScripts('moves.js', 'body.js');
onmessage = e => { const buf = Body.pack(Body.geometry(e.data)); postMessage(buf, [buf]); };
