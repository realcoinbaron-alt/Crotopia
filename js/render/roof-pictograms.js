export const IVORY = "#fff4d6";
export const NAVY = "#173d52";
export const GREEN = "#245b43";

function path(c, d, fill = true) {
  const p = new Path2D(d);
  if (fill) c.fill(p);
  else c.stroke(p);
}
function stroke(c, d, width = 5) {
  c.lineWidth = width;
  c.stroke(new Path2D(d));
}
export function circle(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fill();
  c.fillStyle = IVORY;
}
function rect(c, x, y, w, h, color = IVORY) {
  c.fillStyle = color;
  c.fillRect(x, y, w, h);
  c.fillStyle = IVORY;
}
function rotated(c, angle, draw) {
  c.save();
  c.translate(50, 50);
  c.rotate(angle);
  c.translate(-50, -50);
  draw();
  c.restore();
}
function wheatStalk(c) {
  stroke(c, "M50 76 L50 29", 3.4);
  for (let i = 0; i < 4; i++) {
    const y = 34 + i * 9;
    for (const side of [-1, 1]) {
      c.beginPath();
      c.ellipse(50 + side * 5.2, y, 3.5, 6.6, side * 0.72, 0, Math.PI * 2);
      c.fill();
    }
  }
  c.beginPath();
  c.ellipse(50, 25, 3.6, 6.8, 0, 0, Math.PI * 2);
  c.fill();
}

// Every pictogram is a vector drawing, independent of device fonts and emoji.
export const ROOF_ICONS = {
  senate(c) {
    path(c, "M50 23 L77 37 L77 40 L23 40 L23 37 Z");
    circle(c, 50, 34.5, 2.4, NAVY);
    for (const x of [29, 41, 59, 71]) {
      rect(c, x - 3, 44, 6, 23);
      rect(c, x - 5, 43, 10, 4);
      rect(c, x - 5, 64, 10, 4);
    }
    rect(c, 23, 70, 54, 5);
    rect(c, 20, 77, 60, 3);
  },
  temple(c) {
    path(c, "M56 20 L29 54 L46 54 L40 81 L72 43 L54 43 L64 20 Z");
  },
  timber(c) {
    rotated(c, -0.55, () => {
      stroke(c, "M45 25 L45 79", 6);
      path(c, "M40 32 L51 32 C59 29 65 25 72 23 C76 35 76 49 71 58 C63 53 57 48 50 46 L37 46 Z");
    });
  },
  quarry(c) {
    rotated(c, -0.55, () => {
      stroke(c, "M50 32 L50 79", 6);
      path(c, "M20 52 C27 34 39 26 50 26 C63 26 73 35 81 48 C70 41 61 38 53 38 L51 40 L45 39 C35 39 28 44 20 52 Z");
    });
  },
  farm(c) {
    for (const angle of [-0.62, 0.62, 0]) {
      c.save();
      c.translate(50, 75);
      c.rotate(angle);
      c.translate(-50, -75);
      // Separate neighboring stalks with a dark keyline.
      c.lineWidth = 5;
      c.strokeStyle = NAVY;
      c.beginPath();
      c.ellipse(50, 40, 8, 18, 0, 0, Math.PI * 2);
      c.stroke();
      c.strokeStyle = IVORY;
      stroke(c, "M50 80 L50 27", 3);
      for (let i = 0; i < 3; i++) {
        const y = 34 + i * 9;
        for (const side of [-1, 1]) {
          c.beginPath();
          c.ellipse(50 + side * 5, y, 3.1, 5.7, side * 0.7, 0, Math.PI * 2);
          c.fill();
        }
      }
      c.beginPath();
      c.ellipse(50, 26, 3.2, 6, 0, 0, Math.PI * 2);
      c.fill();
      c.restore();
    }
    rect(c, 40, 66, 20, 5, "#f3c75f");
  },
  barracks(c) {
    for (const angle of [-0.78, 0.78]) {
      rotated(c, angle, () => {
        const sword = new Path2D(
          "M50 20 L55 30 L54 59 L64 59 L64 65 L53 65 L53 74 L55 77 L53 80 L47 80 L45 77 L47 74 L47 65 L36 65 L36 59 L46 59 L45 30 Z"
        );
        c.strokeStyle = NAVY;
        c.lineWidth = 4;
        c.stroke(sword);
        c.fillStyle = IVORY;
        c.fill(sword);
        c.strokeStyle = IVORY;
      });
    }
  },
  harbor(c) {
    c.lineWidth = 5;
    c.beginPath();
    c.arc(50, 27, 6, 0, Math.PI * 2);
    c.stroke();
    stroke(c, "M50 34 L50 75", 6);
    stroke(c, "M35 42 L65 42", 5.5);
    stroke(c, "M25 55 C26 70 37 77 50 77 C63 77 74 70 75 55", 5.5);
    path(c, "M21 62 L25 49 L34 59 Z M79 62 L75 49 L66 59 Z");
  },
  warehouse(c) {
    rect(c, 24, 25, 52, 51);
    rect(c, 30, 31, 40, 39, NAVY);
    stroke(c, "M31 32 L69 69 M69 31 L31 69", 6);
    stroke(c, "M24 50 L30 50 M70 50 L76 50", 4);
    for (const [x, y] of [[27, 28], [73, 28], [27, 73], [73, 73]]) circle(c, x, y, 1.3, NAVY);
  },
  academy(c) {
    path(c, "M29 25 L38 31 Q50 25 62 31 L71 25 L70 43 Q77 52 72 65 Q67 77 50 77 Q33 77 28 65 Q23 52 30 43 Z");
    circle(c, 40, 44, 9, NAVY);
    circle(c, 60, 44, 9, NAVY);
    circle(c, 40, 44, 4.2, IVORY);
    circle(c, 60, 44, 4.2, IVORY);
    circle(c, 40, 44, 2, NAVY);
    circle(c, 60, 44, 2, NAVY);
    path(c, "M45 53 L55 53 L50 61 Z", true);
    c.fillStyle = NAVY;
    path(c, "M45 52 L55 52 L50 61 Z");
    c.fillStyle = IVORY;
    c.strokeStyle = NAVY;
    stroke(c, "M32 56 Q34 68 43 72 M68 56 Q66 68 57 72 M43 65 L47 68 L50 65 L53 68 L57 65", 2.7);
    c.strokeStyle = IVORY;
    stroke(c, "M39 78 L37 81 M61 78 L63 81", 4);
  },
  marketplace(c) {
    stroke(c, "M50 26 L50 75 M37 77 L63 77 M25 35 L75 35", 4.5);
    circle(c, 50, 25, 4, IVORY);
    stroke(c, "M30 35 L21 57 L39 57 Z M70 35 L61 57 L79 57 Z", 2.8);
    path(c, "M19 57 L41 57 Q39 68 30 68 Q21 68 19 57 Z M59 57 L81 57 Q79 68 70 68 Q61 68 59 57 Z");
  },
  wall(c) {
    path(c, "M23 58 L23 29 L33 29 L33 37 L44 37 L44 29 L56 29 L56 37 L67 37 L67 29 L77 29 L77 74 L23 74 Z");
    c.strokeStyle = NAVY;
    stroke(c, "M23 47 L77 47 M23 60 L77 60 M39 37 L39 47 M61 37 L61 47 M31 47 L31 60 M50 47 L50 60 M69 47 L69 60 M40 60 L40 74 M60 60 L60 74", 3);
    c.strokeStyle = IVORY;
  },
  cave(c) {
    path(c, "M21 75 L23 53 L29 38 L41 26 L57 24 L70 34 L78 51 L80 75 Z");
    c.fillStyle = NAVY;
    path(c, "M34 76 L34 58 Q35 41 50 39 Q65 40 67 57 L67 76 Z");
    c.fillStyle = IVORY;
    circle(c, 45, 72, 5.5, "#f3c75f");
    circle(c, 56, 69, 5.5, "#f3c75f");
  },
  tower(c) {
    path(c, "M27 25 L36 25 L36 32 L45 32 L45 25 L55 25 L55 32 L64 32 L64 25 L73 25 L73 43 L27 43 Z");
    rect(c, 29, 43, 42, 4);
    path(c, "M33 49 L67 49 L71 78 L29 78 Z");
    c.fillStyle = NAVY;
    path(c, "M45 79 L45 67 Q50 59 55 67 L55 79 Z");
    rect(c, 47, 51, 6, 8, NAVY);
  },
  village(c) {
    path(c, "M50 23 L80 48 L74 53 L50 33 L26 53 L20 48 Z");
    path(c, "M50 22 L79 47 L21 47 Z");
    rect(c, 29, 51, 42, 27);
    c.fillStyle = GREEN;
    path(c, "M44 79 L44 62 Q50 55 56 62 L56 79 Z");
    c.fillStyle = IVORY;
    rect(c, 33, 57, 7, 7, GREEN);
    rect(c, 60, 57, 7, 7, GREEN);
  },
};

