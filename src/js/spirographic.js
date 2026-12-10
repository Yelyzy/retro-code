// 1. PARAMÈTRES (modifiés ensuite par les boutons du panneau)

let params = {
  circles: 4, // NUMBER OF CIRCLES
  scale: 2, // chaque cercle est N fois plus petit que le précédent
  k: 2, // chaque cercle tourne k fois plus vite
  pen: 120, // centre du cercle
  turns: 10, // après combien de tours le dessin se referme
  speed: 5, // vitesse de l'animation
  thickness: 1, // épaisseur du trait en px
  colour: "#43ec8e", // couleur du trait
  showWheels: true, // afficher les roues
  outside: true, // ROLL ON THE OUTSIDE — rouler à l'extérieur (false = à l'intérieur)
};

// couleurs de l'interface
const BG = "#030b0e";
const GRID = "#0f3425"; // vert #43ec8e à 18 % sur le fond, comme la grille de la maquette
const WHEEL = "#f8fc81";

// 2. ÉTAT

let trail; // calque séparé pour le dessin (on ne l'efface jamais)
let exportLayer; // calque pour l'export en PNG
let playing = false; // l'animation est-elle en cours ?
let t = 0; // l'« horloge » du mécanisme : 1 tour = TWO_PI ≈ 6,28
let dt; // de combien l'horloge avance à chaque petit pas
let lastPen = null; // point précédent du stylo
let scrollMode = false; // mode « tourner avec la molette »

// Chaque image est faite de quatre couches

// 3. SETUP + DRAW : les couches d'une image
// setup() est appelé une fois au début, draw() est appelé en boucle (~60 fois par seconde)
function setup() {
  const holder = document.getElementById("canvas-holder");
  const canvas = createCanvas(
    max(holder.clientWidth, 1),
    max(holder.clientHeight, 1),
  );
  canvas.parent(holder); // le canvas va dans le cadre
  setupPanel(); // on branche les boutons du panneau
  setupTouchScroll(holder); // le doigt remplace la molette sur téléphone et tablette
  restart(false);

  // au démarrage la page n'est pas encore tout à fait en place : le cadre grandit ensuite.
  // on surveille donc la taille du cadre lui-même (pas seulement celle de la fenêtre)
  new ResizeObserver(windowResized).observe(holder);
}

function draw() {
  background(BG);
  drawGrid();

  if (playing) {
    advance(stepsPerFrame()); // seulement pendant l'animation, le stylo avance de quelques pas
  }

  image(trail, 0, 0); // le dessin
  if (params.showWheels) drawWheels(mechanism(t)); // si activé — calcule et dessine les roues par-dessus
}

// 4. GRILLE : une ligne tous les 30 px
function drawGrid() {
  stroke(GRID);
  strokeWeight(1);
  for (let x = 0; x < width; x += 30) line(x, 0, x, height);
  for (let y = 0; y < height; y += 30) line(0, y, width, y);
}

// 5. MÉCANISME : la chaîne de cercles

// C'est le cœur du programme. La fonction ne dessine rien, elle calcule seulement :
// où se trouvent chaque cercle et le stylo au moment time. Le grand cercle est
// fixe au centre. Un cercle plus petit roule dessus, puis un encore plus petit, etc.
// Chaque cercle suivant tourne k fois plus vite et dans l'autre sens.
// Le stylo est un point sur le dernier cercle.

function mechanism(time) {
  let list = []; // liste vide, on y rangera tous les cercles
  let r = bigRadius(); // rayon du grand cercle
  let x = width / 2; // le grand cercle est au centre du canvas
  let y = height / 2;
  let speed = 1; // vitesse du premier cercle (le grand) = 1 tour par tour de l'horloge

  list.push({ x: x, y: y, r: r }); // le grand cercle reste fixe au centre

  for (let i = 1; i < params.circles; i++) {
    // on répète pour chaque cercle après le grand (avec 4 cercles — 3 fois)
    let rChild = r / params.scale; //le nouveau cercle est "scale" fois plus petit
    let angle = time * speed + PI; // l'angle grandit avec le temps ; + PI = départ à gauche

    // distance entre les centres : dehors r + rChild, dedans r - rChild (dehors on additionne les rayons, dedans on soustrait)
    let d = params.outside ? r + rChild : r - rChild;
    x = x + d * cos(angle);
    y = y + d * sin(angle);

    list.push({ x: x, y: y, r: rChild }); // on ajoute le cercle à la liste
    r = rChild; //ce cercle devient le « précédent »ce cercle devient le « précédent »
    speed = speed * -params.k; // le suivant tourne k fois plus vite, dans l'autre sens
  }

  // stylo : un point sur le dernier cercle
  let penAngle = time * speed + PI; //angle du stylo : il tourne le plus vite
  let penDist = (r * params.pen) / 100; //distance au centre du dernier cercle : pen % de son rayon
  let pen = {
    // coordonnées du stylo
    x: x + penDist * cos(penAngle),
    y: y + penDist * sin(penAngle),
  };

  // ROTATION DU « PAPIER » : le papier tourne lentement, donc chaque
  // nouveau tour se pose à côté du précédent. paperSpin() = combien de fois
  // le papier tourne pendant tout le dessin (en général 1, voir plus bas).
  let rot = (time * paperSpin()) / params.turns;
  for (let c of list) rotateAround(c, rot);
  rotateAround(pen, rot);

  // tourne le point p autour du centre du canvas d'un angle a
  function rotateAround(p, a) {
    let dx = p.x - width / 2;
    let dy = p.y - height / 2;
    p.x = width / 2 + dx * cos(a) - dy * sin(a);
    p.y = height / 2 + dx * sin(a) + dy * cos(a);
  }

  return { circles: list, pen: pen };
}

// 6. ROTATION DU PAPIER

// Combien de fois faire tourner le papier pendant tout le dessin.
// En général 1 fois. Mais si (turns + 1) et (k + 1) ont un diviseur commun,
// la ligne se referme TROP TÔT : par ex. k = 2, turns = 8 → 8+1=9 et 2+1=3 sont
// divisibles par 3, le dessin est fini après 3 tours, et pendant
// les tours suivants le stylo repasse sur la même ligne. On prend alors un
// autre nombre de rotations (−1, 2, −2…) pour que le dessin se referme
// exactement après turns tours.
function paperSpin() {
  let n = params.turns;
  for (let a = 1; a < 50; a++) {
    // on cherche un petit nombre de tours à ajouter ou soustraire. on essaie dans l'ordre 1, −1, 2, −2, 3…
    for (let m of [a, -a]) {
      if (
        n + m !== 0 &&
        gcd(a, n) === 1 &&
        gcd(abs(n + m), params.k + 1) === 1
      ) {
        return m;
      }
    }
  }
  return 1;
}

// plus grand commun diviseur de deux nombres
function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a;
}

// 7. TAILLE ET ROUES

// bigRadius choisit la taille du grand cercle pour que tout le dessin tienne dans le canvas.
function bigRadius() {
  let sum = 0;
  for (let i = 1; i < params.circles; i++) {
    sum += 1 / pow(params.scale, i);
  }
  let room = (min(width, height) / 2) * 0.9;
  return params.outside ? room / (1 + 2 * sum) : room;
}

// dessine les roues, la tige et le stylo
function drawWheels(m) {
  noFill();
  stroke(WHEEL);
  strokeWeight(1);
  for (let c of m.circles) {
    circle(c.x, c.y, c.r * 2);
  }
  let last = m.circles[m.circles.length - 1];
  line(last.x, last.y, m.pen.x, m.pen.y); // la « tige » du centre du dernier cercle au stylo
  fill(WHEEL);
  noStroke();
  circle(m.pen.x, m.pen.y, 6); // le stylo lui-même
}
//Le calcul (mechanism) et le dessin (drawWheels) sont séparés : on peut cacher les roues avec la case à cocher, et le calcul pour la ligne continue.Le calcul (mechanism) et le dessin (drawWheels) sont séparés : on peut cacher les roues avec la case à cocher, et le calcul pour la ligne continue.

// 8. DESSIN DE LA LIGNE

// fait avancer le stylo de « steps » petits pas et trace la ligne
function advance(steps) {
  for (let i = 0; i < steps; i++) {
    t = min(t + dt, TWO_PI * params.turns);
    let pen = mechanism(t).pen;

    if (lastPen) {
      trail.stroke(currentColour());
      trail.strokeWeight(params.thickness);
      trail.line(lastPen.x, lastPen.y, pen.x, pen.y);
    }
    lastPen = pen;
    if (t >= TWO_PI * params.turns) {
      setPlaying(false, "CLOSED_");
      return;
    }
  }
}

// couleur actuelle du trait (arc-en-ciel = la teinte change avec le temps)
function currentColour() {
  if (params.colour === "rainbow") {
    let hue = floor((t / (TWO_PI * params.turns)) * 360);
    return color("hsl(" + hue + ", 100%, 50%)");
  }
  return params.colour;
}

// le cercle le plus rapide tourne k^(cercles-1) fois plus vite que le premier,
// donc on prend un pas très petit pour que la ligne reste lisse
function computeStep() {
  dt = 0.03 / pow(params.k, params.circles - 1);
}

// combien de pas par image, pour que le dessin dure le temps voulu
function stepsPerFrame() {
  let totalSteps = (TWO_PI * params.turns) / dt;
  let seconds = 22 - params.speed * 2 + params.turns * 2;
  return ceil(totalSteps / (seconds * 60));
}

// 9. CONTRÔLE : RESTART ET TAILLE DE LA FENÊTRE

// efface le dessin et recommence depuis le début
function restart(shouldPlay = false) {
  if (trail) trail.remove(); // on supprime les calques précédents pour libérer la mémoire
  if (exportLayer) exportLayer.remove();
  trail = createGraphics(width, height); // nouveau calque vide et transparent, de la taille du canvas
  exportLayer = createGraphics(width, height);
  t = 0;
  lastPen = null;
  computeStep();
  setPlaying(shouldPlay);
}

// le cadre (ou la fenêtre) change de taille → on adapte le canvas au cadre
function windowResized() {
  const holder = document.getElementById("canvas-holder");
  if (!holder || holder.clientWidth === 0 || holder.clientHeight === 0) return; // canvas caché
  if (holder.clientWidth === width && holder.clientHeight === height) return; // déjà à la bonne taille
  resizeCanvas(holder.clientWidth, holder.clientHeight); //le canvas prend la nouvelle taille du cadre
  restart(false);
}

// 10. PANNEAU : FLÈCHES, COULEURS, CASES À COCHER

// id = id de l'input, key = nom dans params, min / max = limites,
// step = pas d'un clic, redraw = recommencer le dessin après le changement
const CONTROLS = [
  {
    id: "circles",
    key: "circles",
    min: 2,
    max: 5,
    step: 1,
    text: (v) => v,
    redraw: true,
  },
  {
    id: "ratio",
    key: "scale",
    min: 2,
    max: 6,
    step: 0.5,
    text: (v) => "x " + v,
    redraw: true,
  },
  {
    id: "speed-k",
    key: "k",
    min: 2,
    max: 6,
    step: 1,
    text: (v) => v,
    redraw: true,
  },
  {
    id: "pen",
    key: "pen",
    min: 0,
    max: 150,
    step: 10,
    text: (v) => v + "%",
    redraw: true,
  },
  {
    id: "thickness",
    key: "thickness",
    min: 1,
    max: 8,
    step: 1,
    text: (v) => v + " px",
    redraw: false,
  },
];

// couleurs des carrés (les mêmes que dans input-button.scss)
const COLOURS = {
  red: "#d4260e",
  blue: "#02d8fc",
  green: "#43ec8e",
  yellow: "#f8fc81",
  wine: "#722f37",
  navy: "#2e5090",
  sage: "#85b09a",
  rainbow: "rainbow",
};

// branche les flèches, les couleurs, les cases à cocher et les boutons
function setupPanel() {
  for (const c of CONTROLS) {
    const input = document.getElementById(c.id);
    const row = input.parentElement;

    // direction : -1 = flèche gauche, +1 = flèche droite
    const change = (direction) => {
      const next = constrain(params[c.key] + direction * c.step, c.min, c.max);
      if (next === params[c.key]) return; // déjà à la limite
      params[c.key] = next;
      input.value = c.text(next);
      if (c.redraw) restart(false);
    };

    input.value = c.text(params[c.key]);
    row
      .querySelector(".arrow-left")
      .addEventListener("click", () => change(-1));
    row
      .querySelector(".arrow-right")
      .addEventListener("click", () => change(1));
  }

  for (const radio of document.querySelectorAll('input[name="colour"]')) {
    if (radio.checked) params.colour = COLOURS[radio.value];
    radio.addEventListener("change", () => {
      params.colour = COLOURS[radio.value];
    });
  }

  createCheckbox("SHOW THE WHEELS", params.showWheels, (value) => {
    params.showWheels = value;
  });
  createCheckbox("ROLL ON THE OUTSIDE", params.outside, (value) => {
    params.outside = value;
    restart(false);
  });
  createCheckbox("TURN WITH THE SCROLL WHEEL", scrollMode, (value) => {
    scrollMode = value;
    // en mode scroll, un doigt sur le cadre ne fait plus défiler la page (voir le CSS)
    document
      .getElementById("canvas-holder")
      .classList.toggle("scroll-mode", value);
    setPlaying(false);
    document.getElementById("play").disabled = value;
    setStatus(value ? "SCROLL_" : "READY_");
  });

  document.getElementById("play").addEventListener("click", togglePlay);
  document
    .getElementById("restart")
    .addEventListener("click", () => restart(false));
  document.getElementById("export").addEventListener("click", exportImage);
}

// crée une case à cocher sous le canvas
function createCheckbox(label, initialValue, onChange) {
  const item = document.createElement("button");
  item.type = "button";
  item.className = "check";
  item.setAttribute("aria-pressed", String(initialValue));

  const box = document.createElement("span");
  box.className = "box";
  const text = document.createElement("span");
  text.textContent = label;
  item.append(box, text);
  document.getElementById("checks").append(item);

  let value = initialValue;
  item.addEventListener("click", () => {
    value = !value;
    item.classList.toggle("on", value);
    item.setAttribute("aria-pressed", String(value));
    onChange(value);
  });
  item.classList.toggle("on", value);
}

// 11. PLAY / PAUSE ET TEXTE D'ÉTAT

// lance / met en pause l'animation et met à jour le texte d'état
function setPlaying(value, status) {
  playing = value && !scrollMode;
  document.getElementById("play").textContent = playing ? "PAUSE" : "PLAY";
  if (status) {
    setStatus(status);
  } else if (playing) {
    setStatus("RUNNING_");
  } else if (t >= TWO_PI * params.turns) {
    setStatus("CLOSED_");
  } else {
    setStatus(scrollMode ? "SCROLL_" : "READY_");
  }
}

// écrit READY_, RUNNING_, CLOSED_… (caché à l'écran, lu par les lecteurs d'écran)
function setStatus(value) {
  document.getElementById("status").textContent = value;
}

// bouton PLAY / PAUSE
function togglePlay() {
  if (scrollMode) return;
  if (t >= TWO_PI * params.turns) restart(false); // dessin fini → on recommence
  setPlaying(!playing);
}

// 12. EXPORT

// bouton EXPORT : enregistre le dessin en PNG (fond + ligne, sans les roues)
function exportImage() {
  exportLayer.background(BG);
  exportLayer.image(trail, 0, 0);
  saveCanvas(exportLayer, "spirograph", "png");
}

// 14. MOLETTE DE LA SOURIS

// molette : fait avancer le dessin quand le mode « scroll » est actif
function mouseWheel(event) {
  const overCanvas =
    mouseX >= 0 && mouseX <= width && mouseY >= 0 && mouseY <= height;
  if (!scrollMode || !overCanvas) return;
  if (t >= TWO_PI * params.turns) restart(false);
  advance(ceil((abs(event.delta) / 30) * stepsPerFrame()));
  return false; // ne pas faire défiler la page
}

// 15. DOIGT (téléphone et tablette)

// il n'y a pas de molette : glisser le doigt dans le cadre fait avancer le dessin.
// En dehors du cadre, la page défile normalement.
function setupTouchScroll(holder) {
  let lastY = null; // position précédente du doigt (null = pas de geste en cours)
  let newGesture = false;

  holder.addEventListener("pointerdown", (event) => {
    if (event.pointerType === "mouse") return; // la souris garde la molette
    lastY = event.clientY;
    newGesture = true;
  });

  holder.addEventListener("pointermove", (event) => {
    if (!scrollMode || lastY === null || event.pointerType === "mouse") return;
    const distance = Math.abs(event.clientY - lastY);
    if (distance === 0) return;
    lastY = event.clientY;

    // dessin fini : seul un nouveau geste le recommence (pour ne pas l'effacer par accident)
    if (t >= TWO_PI * params.turns) {
      if (!newGesture) return;
      restart(false);
    }
    newGesture = false;
    // un doigt parcourt moins de distance qu'une molette, d'où le diviseur plus petit
    advance(ceil((distance / 7) * stepsPerFrame()));
  });

  const stop = () => (lastY = null);
  holder.addEventListener("pointerup", stop);
  holder.addEventListener("pointercancel", stop);
}

// 16. LIEN AVEC p5

// type="module" cache les fonctions dans le fichier — on les donne à p5 via window
window.setup = setup;
window.draw = draw;
window.windowResized = windowResized;
window.mouseWheel = mouseWheel;
