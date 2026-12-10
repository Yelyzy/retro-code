// Aperçu du spirographe pour la page d'accueil (p5 en « instance mode » :
// tout vit dans la fonction sketch, rien n'est global → pas de conflit)

const holder = document.getElementById("preview-holder");

if (holder) {
  new p5((p) => {
    const params = {
      circles: 4,
      scale: 2,
      k: 2,
      pen: 100,
      turns: 5,
      speed: 15,
      thickness: 1,
      colour: "rainbow",
      showWheels: false,
      outside: true,
    };

    const BG = "#030b0e";
    const GRID = "#0f3425";
    const WHEEL = "#f8fc81";

    let trail; // calque du dessin
    let t = 0; // horloge du mécanisme
    let dt;
    let lastPen = null;
    let finishedAt = null; // moment où le dessin est fini (pour recommencer)

    p.setup = () => {
      const c = p.createCanvas(
        Math.max(holder.clientWidth, 1),
        Math.max(holder.clientHeight, 1),
      );
      c.parent(holder);
      restart();
      new ResizeObserver(resize).observe(holder);
    };

    p.draw = () => {
      p.clear;

      if (finishedAt === null) {
        advance(stepsPerFrame());
      } else if (p.millis() - finishedAt > 2000) {
        restart(); // pause de 2s puis on recommence
      }

      p.image(trail, 0, 0);
      if (params.showWheels && finishedAt === null) drawWheels(mechanism(t));
    };

    function drawGrid() {
      p.stroke(GRID);
      p.strokeWeight(1);
      for (let x = 0; x < p.width; x += 30) p.line(x, 0, x, p.height);
      for (let y = 0; y < p.height; y += 30) p.line(0, y, p.width, y);
    }

    function mechanism(time) {
      const list = [];
      let r = bigRadius();
      let x = p.width / 2;
      let y = p.height / 2;
      let speed = 1;

      list.push({ x, y, r });

      for (let i = 1; i < params.circles; i++) {
        const rChild = r / params.scale;
        const angle = time * speed + p.PI;
        const d = params.outside ? r + rChild : r - rChild;
        x = x + d * p.cos(angle);
        y = y + d * p.sin(angle);
        list.push({ x, y, r: rChild });
        r = rChild;
        speed = speed * -params.k;
      }

      const penAngle = time * speed + p.PI;
      const penDist = (r * params.pen) / 100;
      const pen = {
        x: x + penDist * p.cos(penAngle),
        y: y + penDist * p.sin(penAngle),
      };

      const rot = (time * paperSpin()) / params.turns;
      for (const c of list) rotateAround(c, rot);
      rotateAround(pen, rot);

      function rotateAround(pt, a) {
        const dx = pt.x - p.width / 2;
        const dy = pt.y - p.height / 2;
        pt.x = p.width / 2 + dx * p.cos(a) - dy * p.sin(a);
        pt.y = p.height / 2 + dx * p.sin(a) + dy * p.cos(a);
      }

      return { circles: list, pen };
    }

    function paperSpin() {
      const n = params.turns;
      for (let a = 1; a < 50; a++) {
        for (const m of [a, -a]) {
          if (
            n + m !== 0 &&
            gcd(a, n) === 1 &&
            gcd(Math.abs(n + m), params.k + 1) === 1
          ) {
            return m;
          }
        }
      }
      return 1;
    }

    function gcd(a, b) {
      while (b) [a, b] = [b, a % b];
      return a;
    }

    function bigRadius() {
      let sum = 0;
      for (let i = 1; i < params.circles; i++) {
        sum += 1 / Math.pow(params.scale, i);
      }
      const room = (Math.min(p.width, p.height) / 2) * 0.9;
      return params.outside ? room / (1 + 2 * sum) : room;
    }

    function drawWheels(m) {
      p.noFill();
      p.stroke(WHEEL);
      p.strokeWeight(1);
      for (const c of m.circles) p.circle(c.x, c.y, c.r * 2);
      const last = m.circles[m.circles.length - 1];
      p.line(last.x, last.y, m.pen.x, m.pen.y);
      p.fill(WHEEL);
      p.noStroke();
      p.circle(m.pen.x, m.pen.y, 6);
    }

    function advance(steps) {
      const end = p.TWO_PI * params.turns;
      for (let i = 0; i < steps; i++) {
        t = Math.min(t + dt, end);
        const pen = mechanism(t).pen;
        if (lastPen) {
          trail.stroke(currentColour());
          trail.strokeWeight(params.thickness);
          trail.line(lastPen.x, lastPen.y, pen.x, pen.y);
        }
        lastPen = pen;
        if (t >= end) {
          finishedAt = p.millis();
          return;
        }
      }
    }

    function currentColour() {
      if (params.colour === "rainbow") {
        const hue = Math.floor((t / (p.TWO_PI * params.turns)) * 360);
        return p.color("hsl(" + hue + ", 100%, 50%)");
      }
      return params.colour;
    }

    let frame = 0;

    function stepsPerFrame() {
      const end = p.TWO_PI * params.turns;
      const seconds = 22 - params.speed * 2 + params.turns * 2;

      frame++;
      const progress = Math.min(frame / (seconds * 60), 1); // от 0 до 1
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out

      // combien de pas il manque pour atteindre le point souhaité
      return Math.max(0, Math.ceil((end * eased - t) / dt));
    }


    function restart() {
      if (trail) trail.remove();
      trail = p.createGraphics(p.width, p.height);
      t = 0;
      frame = 0;
      lastPen = null;
      finishedAt = null;
      dt = 0.03 / Math.pow(params.k, params.circles - 1);
    }

    function resize() {
      if (holder.clientWidth === 0 || holder.clientHeight === 0) return;
      if (holder.clientWidth === p.width && holder.clientHeight === p.height)
        return;
      p.resizeCanvas(holder.clientWidth, holder.clientHeight);
      restart();
    }
  });
}
