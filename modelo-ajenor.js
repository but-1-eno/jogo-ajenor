function criarAjenor3D(api, scene) {
  const coat = '#ca894d';
  const cream = '#f4e5d2';
  const speckle = '#af7656';
  const dark = '#352726';
  const red = '#b63532';
  const metal = '#a98e6a';
  const fullTurn = 2 * Math.PI;
  const root = api.group(scene, {});

  function interpolate(rows, u) {
    const last = rows.length - 1;
    const end = rows[last][0];
    const start = rows[0][0];
    const x = Math.max(start, Math.min(end, u));
    let index = 0;
    while (index < last - 1 && x > rows[index + 1][0]) index++;

    const a = rows[Math.max(0, index - 1)];
    const b = rows[index];
    const c = rows[index + 1];
    const d = rows[Math.min(last, index + 2)];
    const interval = c[0] - b[0];
    const t = (x - b[0]) / interval;
    const smooth = t * t * (3 - 2 * t);
    return b.slice(1).map((beginning, offset) => {
      const column = offset + 1;
      const stop = c[column];
      const before = (stop - a[column]) / (c[0] - a[0]);
      const after = (d[column] - beginning) / (d[0] - b[0]);
      return beginning + (stop - beginning) * smooth +
        interval * t * (1 - t) * ((1 - t) * before - t * after);
    });
  }

  function unit(vector) {
    const length = Math.hypot(...vector) || 1;
    return vector.map(part => part / length);
  }

  function normalAt(surface, u, angle) {
    const before = surface(u - .001, angle);
    const after = surface(u + .001, angle);
    const left = surface(u, angle - .001);
    const right = surface(u, angle + .001);
    const [x, y, z] = after.map((part, index) => part - before[index]);
    const [a, b, c] = right.map((part, index) => part - left[index]);
    return unit([b * z - c * y, c * x - a * z, a * y - b * x]);
  }

  function makeSurface(parent, surface, { color, from, to, angleRange, rows = 30, columns = 40, offset = 0 }) {
    const positions = [];
    const normals = [];
    const indices = [];
    for (let row = 0; row <= rows; row++) {
      const t = row / rows;
      const u = from + (to - from) * t;
      const [left, right] = angleRange(t);
      for (let column = 0; column <= columns; column++) {
        const angle = left + (right - left) * column / columns;
        const point = surface(u, angle);
        const normal = normalAt(surface, u, angle);
        positions.push(...point.map((coordinate, index) => coordinate + offset * normal[index]));
        normals.push(...normal);
        if (column === columns || row === rows) continue;
        const index = row * (columns + 1) + column;
        const next = index + columns + 1;
        indices.push(index, index + 1, next, index + 1, next + 1, next);
      }
    }
    return api.mesh(parent, { positions, normals, indices, color });
  }

  function horizontalSurface(profile, flatten = 0) {
    return (x, angle) => {
      const [y, z, height, width] = interpolate(profile, x);
      const top = Math.cos(angle);
      const side = Math.sin(angle);
      return [
        x,
        y + Math.max(.002, height) * top,
        z + Math.max(.002, width) * side * (1 + flatten * top),
      ];
    };
  }

  function shell(parent, surface, profile, color, rows = 34, columns = 48) {
    return makeSurface(parent, surface, {
      color, rows, columns, from: profile[0][0], to: profile.at(-1)[0], angleRange: () => [0, fullTurn],
    });
  }

  function patch(parent, surface, from, to, outline, color, offset = .006, rows = 20, columns = 14) {
    return makeSurface(parent, surface, { color, from, to, angleRange: outline, offset, rows, columns });
  }

  function spot(parent, surface, x, angle, length, width, color, offset = .009) {
    patch(parent, surface, x - length, x + length, t => {
      const shape = Math.max(.014, Math.sin(Math.PI * t) ** .8);
      const irregularity = 1 + .14 * Math.sin(t * 17 + x * 6);
      const center = angle + width * .24 * Math.sin(t * 9 + angle);
      return [center - width * shape * irregularity, center + width * shape];
    }, color, offset, 13, 9);
  }

  function ball(parent, position, scale, color, rotation = [0, 0, 0]) {
    return api.ellipsoid(parent, { position, scale, color, rotation });
  }

  const torso = api.group(root, { position: [0, .12, 0] });
  const trunkProfile = [
    [-1.28, .39, 0, .009, .011], [-1.18, .435, 0, .205, .275],
    [-1.05, .465, 0, .341, .410], [-.90, .489, 0, .406, .493],
    [-.65, .512, -.005, .471, .55], [-.43, .516, -.015, .48, .561],
    [-.12, .51, -.03, .48, .57], [.37, .52, -.05, .57, .65],
    [.96, .49, -.07, .56, .64], [1.28, .44, -.06, .46, .54],
    [1.58, .36, -.10, .29, .37], [1.72, .30, -.10, .01, .012],
  ];
  const trunk = horizontalSurface(trunkProfile);
  shell(torso, trunk, trunkProfile, coat, 40, 52);
  patch(torso, trunk, -1.13, -.29, t => {
    const center = .13 + .14 * t;
    const width = Math.sin(t * Math.PI) ** 1.15 * (.46 - .17 * t) + .009;
    return [center - width + .021 * Math.sin(11 * t), center + width + .037 * Math.sin(26 * t)];
  }, cream, .006, 26, 16);
  patch(torso, trunk, -1.26, -.35, t => {
    const width = Math.sin(Math.PI * t) ** .72 * (1.2 - .4 * t) + .06;
    return [2.06 - width + .09 * Math.cos(t * 19), 2.55 + width];
  }, cream, .005, 26, 20);
  for (const [x, angle, length, width] of [
    [-1.035, 1.67, .051, .108], [-.89, 1.55, .045, .085],
    [-.97, 2.22, .06, .103], [-.754, 2.06, .054, .105],
    [-.69, 1.74, .025, .058], [-.81, 2.44, .036, .072],
    [-.62, 2.31, .038, .058], [-.64, 2.58, .039, .065],
  ]) spot(torso, trunk, x, angle, length, width, speckle, .013);

  function makeForeleg(z, forward) {
    const leg = api.group(root, { position: [-.76 + forward, .035, z] });
    const profile = [
      [-1.08, .08, .055, .005, .008], [-1.00, .091, .045, .06, .119],
      [-.88, .096, .03, .09, .157], [-.66, .109, .012, .097, .145],
      [-.40, .137, 0, .116, .129], [-.16, .197, -.014, .175, .154],
      [.10, .267, -.043, .225, .204], [.24, .255, -.088, .213, .181],
      [.38, .196, -.134, .146, .130], [.50, .125, -.153, .068, .072],
      [.56, .089, -.158, .008, .010],
    ];
    const surface = mirroredSurface(horizontalSurface(profile), Math.sign(z));
    shell(leg, surface, profile, coat, 28, 36);
    patch(leg, surface, -1.08, -.48, t => {
      const width = 3.13 * (1 - t ** 3) + .007;
      return [-width + .06 * Math.sin(22 * t), width + .095 * Math.sin(t * 24)];
    }, cream, .005, 18, 26);
    for (const angle of [-.62, .42]) {
      patch(leg, surface, -1.05, -.91, t => {
        const width = Math.sin(Math.PI * t) * .055 + .007;
        return [angle - width, angle + width];
      }, '#c39983', .011, 8, 5);
    }
    return leg;
  }

  const farLeg = makeForeleg(-.31, -.09);
  const nearLeg = makeForeleg(.33, .055);

  function mirroredSurface(surface, side) {
    return (x, angle) => {
      const [along, height, width] = surface(x, side * angle);
      return [along, height, side * width];
    };
  }

  function makePaw(side, color) {
    const paw = api.group(root, {});
    const profile = [
      [-.223, -.010, .017, .007, .012], [-.196, -.003, .015, .045, .091],
      [-.147, .006, .010, .069, .130], [-.075, .015, .006, .078, .145],
      [.012, .029, 0, .086, .131], [.079, .044, -.006, .086, .108],
      [.131, .054, -.009, .061, .074], [.164, .055, -.010, .019, .024],
      [.177, .053, -.010, .004, .005],
    ];
    const surface = mirroredSurface(horizontalSurface(profile), side);
    shell(paw, surface, profile, color, 21, 28);
    return paw;
  }

  const forePaws = [makePaw(1, cream), makePaw(-1, cream)];
  const haunchProfile = [
    [.42, .04, .61, .005, .008], [.48, .051, .62, .043, .09],
    [.60, .055, .64, .066, .151], [.76, .073, .63, .081, .17],
    [.90, .155, .568, .143, .208], [1.08, .258, .464, .238, .27],
    [1.26, .283, .371, .278, .317], [1.40, .318, .281, .231, .27],
    [1.49, .337, .205, .154, .184], [1.55, .342, .149, .071, .083],
    [1.59, .339, .120, .008, .009],
  ];
  const haunchSurface = horizontalSurface(haunchProfile);
  const hindLegs = [-1, 1].map(side => {
    const joint = api.group(root, { position: [1.25, .42, side * .43] });
    shell(joint, (x, angle) => {
      const [along, height, width] = haunchSurface(x, side * angle);
      return [along - 1.25, height - .30, side * (width - .43)];
    }, haunchProfile, coat, 30, 36);
    return joint;
  });
  const hindPaws = [-1, 1].map(side => makePaw(side, coat));

  const tail = api.group(root, { position: [1.36, .345, .24] });
  const curve = [
    [0, -.064, .046, -.080, .090], [.09, .112, .003, .027, .122],
    [.17, .245, -.058, .149, .132], [.31, .33, -.116, .385, .124], [.5, .19, -.151, .62, .11],
    [.67, -.05, -.174, .747, .09], [.88, -.35, -.173, .77, .065],
    [1, -.62, -.151, .725, .003],
  ];
  const tailSurface = (t, angle) => {
    const [x, y, z, radius] = interpolate(curve, t);
    const [previousX, , previousZ] = interpolate(curve, t - .002);
    const [nextX, , nextZ] = interpolate(curve, t + .002);
    const [sideX, , sideZ] = unit([previousZ - nextZ, 0, nextX - previousX]);
    const side = Math.sin(angle) * Math.max(.002, radius);
    return [x + side * sideX, y + Math.cos(angle) * radius, z + side * sideZ];
  };
  shell(tail, tailSurface, curve, '#c48750', 38, 33);

  const skull = api.group(root, { position: [-.82, .78, 0] });
  const faceProfile = [
    [-1.44, -.092, 0, .02, .03], [-1.36, -.10, 0, .127, .186],
    [-1.22, -.102, -.004, .169, .222], [-1.035, -.061, -.003, .203, .259],
    [-.885, .004, 0, .28, .31], [-.737, .062, 0, .36, .39],
    [-.542, .053, 0, .432, .462], [-.32, .015, 0, .456, .458],
    [-.16, -.066, 0, .457, .431], [-.06, -.138, 0, .407, .413],
    [.06, -.195, 0, .379, .408], [.18, -.237, 0, .356, .412],
    [.30, -.276, 0, .332, .356], [.43, -.326, 0, .256, .271],
    [.55, -.382, 0, .172, .175], [.63, -.426, 0, .077, .098],
    [.70, -.45, 0, .008, .014],
  ];
  const face = horizontalSurface(faceProfile);
  shell(skull, face, faceProfile, coat, 62, 62);
  const blaze = [
    [-1.43, 2.88, -.07], [-1.33, 2.32, .007], [-1.17, 1.97, .037],
    [-1.04, 1.52, .094], [-.96, 1.23, .085], [-.87, .69, .097],
    [-.79, .43, .014], [-.66, .33, -.049], [-.51, .28, -.09],
    [-.36, .22, -.13], [-.20, .114, -.18], [-.12, .008, -.19],
  ];
  patch(skull, face, -1.43, -.12, t => {
    const [width, center] = interpolate(blaze, -1.43 + t * 1.31);
    return [center - width + .025 * Math.sin(t * 24), center + width + .038 * Math.sin(t * 36)];
  }, cream, .006, 42, 30);
  const throat = [
    [-1.425, 2.60, 3.64], [-1.25, 1.98, 4.29], [-1.05, 2.03, 4.18],
    [-.85, 1.93, 4.31], [-.64, 1.99, 4.27], [-.41, 1.93, 4.21],
    [-.21, 1.67, 4.37], [-.03, 1.32, 4.48], [.15, 1.28, 4.44],
    [.29, 1.50, 4.06], [.43, 1.91, 3.64], [.55, 2.91, 2.93],
  ];
  patch(skull, face, -1.425, .55, t => {
    const [near, far] = interpolate(throat, -1.425 + t * 1.975);
    const fringe = Math.sin(24 * t) * Math.sin(Math.PI * t) * .049;
    return [near - fringe, far + fringe];
  }, cream, .006, 44, 26);
  patch(skull, face, -.10, .55, t => {
    const width = Math.sin(t * Math.PI) ** .92 * .29 + .015;
    return [.06 - width, .09 + width + Math.sin(26 * t) * .032];
  }, cream, .006, 25, 16);
  for (const [x, angle, length, width] of [
    [.13, 1.74, .024, .067], [.183, 2.00, .041, .112],
    [.242, 2.27, .035, .115], [.27, 1.81, .045, .095], [.34, 2.16, .03, .087],
  ]) spot(skull, face, x, angle, length, width, speckle, .013);
  for (const side of [-1, 1]) {
    patch(skull, face, -1.39, -.847, t => {
      const angle = side * (2.71 - .52 * t + .07 * Math.sin(5 * t));
      const width = .014 + .041 * Math.sin(Math.PI * t) ** .85;
      return [angle - width, angle + width];
    }, '#56403a', .013, 22, 6);
    for (const [x, theta, size] of [
      [-1.321, .93, .017], [-1.278, 1.20, .016], [-1.237, 1.54, .018],
      [-1.18, 1.75, .015], [-1.289, 1.65, .011], [-1.215, 1.29, .012],
    ]) spot(skull, face, x, side * theta, size, .052, '#86675b', .014);
  }

  const noseProfile = [
    [-1.55, -.10, 0, .007, .01], [-1.525, -.102, 0, .072, .111],
    [-1.487, -.097, 0, .105, .163], [-1.413, -.102, 0, .125, .186],
    [-1.348, -.103, 0, .105, .161], [-1.31, -.109, 0, .025, .052],
  ];
  const nose = horizontalSurface(noseProfile, .21);
  shell(skull, nose, noseProfile, dark, 30, 49);
  for (const side of [-1, 1]) {
    spot(skull, nose, -1.491, side * 1.96, .035, .39, '#201717', .005);
  }
  spot(skull, nose, -1.492, .31, .024, .42, '#685553', .004);

  function anchorOnFace(x, angle, roll = 0, offset = 0) {
    const point = face(x, angle);
    const normal = normalAt(face, x, angle);
    const anchor = api.group(skull, {
      position: point.map((part, index) => part + offset * normal[index]),
      rotation: [-Math.asin(normal[1]), Math.atan2(normal[0], normal[2]), 0],
    });
    return api.group(anchor, { rotation: [0, 0, roll] });
  }

  function makeEye(side) {
    const rim = anchorOnFace(-.79, side * 1.04, side * .12, .002);
    const eye = api.group(rim, {});
    ball(eye, [0, 0, -.035], [.185, .122, .088], '#9b6136');
    ball(eye, [0, 0, .008], [.169, .112, .062], '#362622');
    ball(eye, [.005, -.004, .023], [.132, .084, .059], '#e9d4bc');
    ball(eye, [side * -.019, .003, .062], [.106, .095, .055], '#80502e');
    ball(eye, [side * -.021, .006, .087], [.069, .073, .044], '#2d1a18');
    ball(eye, [side * -.044, .043, .122], [.028, .026, .011], '#fff6e7');
    ball(eye, [side * .009, -.025, .126], [.011, .01, .008], '#dfa474');

    const closed = api.group(rim, {});
    ball(closed, [0, -.013, .008], [.158, .066, .046], coat);
    ball(closed, [0, -.021, .043], [.135, .015, .018], dark);
    ball(closed, [side * .10, -.01, .043], [.039, .011, .013], dark, [0, 0, side * .26]);

    const brow = anchorOnFace(-.764, side * .65, side * .21);
    ball(brow, [0, 0, -.026], [.147, .042, .048], '#d8995a');
    return { eye, closed, brow };
  }
  const eyes = [-1, 1].map(makeEye);

  function makeEar(side) {
    const ear = api.group(skull, { position: [-.36, .243, side * .365] });
    const profile = [
      [0, .077, .092, .012, .019, .011], [.14, .051, .027, side * .08, .17, .075],
      [.29, .033, -.084, side * .164, .234, .099], [.49, .075, -.248, side * .208, .208, .087],
      [.69, .112, -.414, side * .168, .168, .065], [.86, .135, -.55, side * .124, .108, .051],
      [1, .123, -.616, side * .096, .005, .009],
    ];
    const surface = (t, angle) => {
      const [x, y, z, width, depth] = interpolate(profile, t);
      const crosswise = Math.cos(angle);
      return [x + width * crosswise, y - crosswise * .044, z + depth * Math.sin(angle) + side * crosswise * .04];
    };
    shell(ear, surface, profile, '#bb783f', 36, 42);
    patch(ear, surface, .22, .9, t => {
      const center = side * (1.06 + .16 * Math.sin(5 * t));
      const width = .73 * Math.sin(t * Math.PI) ** .78 + .009;
      return [center - width, center + width];
    }, '#9a5e36', .007, 24, 17);
    patch(ear, surface, .19, .63, t => {
      const center = side * .4;
      const width = Math.sin(t * Math.PI) * .225 + .010;
      return [center - width, center + width];
    }, '#cf8e51', .010, 16, 9);
    return ear;
  }
  const ears = [-1, 1].map(makeEar);

  const collarRig = api.group(skull, {});
  const collarProfile = [
    [-.068, -.13, 0, .348, .393], [-.047, -.147, 0, .398, .447],
    [-.026, -.155, 0, .413, .462], [.055, -.176, 0, .429, .468],
    [.085, -.188, 0, .422, .461], [.109, -.207, 0, .374, .419],
  ];
  const collar = horizontalSurface(collarProfile);
  shell(collarRig, collar, collarProfile, red, 16, 48);
  for (const x of [-.026, .072]) {
    patch(collarRig, collar, x - .008, x + .008, () => [0, fullTurn], '#d76150', .007, 5, 48);
  }
  const clasp = api.group(collarRig, { position: [-.002, -.235, .455], rotation: [0, -.21, -.12] });
  ball(clasp, [0, 0, 0], [.118, .097, .047], '#972927');
  ball(clasp, [.017, .01, .018], [.097, .074, .039], '#cd4940');

  function makeRing(parent, center, outer, thickness, color) {
    const ring = (u, v) => [
      center[0] + (outer + thickness * Math.cos(v)) * Math.cos(u),
      center[1] + (outer + thickness * Math.cos(v)) * Math.sin(u),
      center[2] - thickness * Math.sin(v),
    ];
    makeSurface(parent, ring, { color, from: 0, to: fullTurn, angleRange: () => [0, fullTurn], rows: 26, columns: 12 });
  }
  const tag = api.group(collarRig, { position: [-.207, -.407, .369], rotation: [.12, -.32, 0] });
  makeRing(tag, [0, .025, .01], .041, .012, metal);
  ball(tag, [0, -.102, .014], [.092, .098, .022], '#705e49');
  ball(tag, [0, -.102, .027], [.082, .088, .017], metal);
  ball(tag, [0, -.102, .037], [.066, .072, .008], '#bba382');

  function anklePosition(leg, x, y, z) {
    const [, yaw, pitch] = leg.rotation;
    const [sx, sy, sz] = leg.scale;
    const along = x * sx * Math.cos(yaw) + z * sz * Math.sin(yaw);
    const height = y * sy;
    return [
      leg.position[0] + along * Math.cos(pitch) - height * Math.sin(pitch),
      leg.position[1] + along * Math.sin(pitch) + height * Math.cos(pitch),
      leg.position[2] - x * sx * Math.sin(yaw) + z * sz * Math.cos(yaw),
    ];
  }

  function stride(phase, strength) {
    const cycle = phase % 1;
    const swing = cycle >= .62;
    const t = swing ? (cycle - .62) / .38 : cycle / .62;
    return {
      angle: Math.cos(Math.PI * t) * (swing ? 1 : -1) * strength * .145,
      lift: swing ? Math.sin(Math.PI * t) * strength * .145 : 0,
    };
  }

  function posar({ wake = 0, stand = 0, sit = 0, breath = 0, blink = 0, tap = 0, tilt = 0, turn = 0, wag = 0,
    alert = 0, step = 0, phase = 0, bark = 0, x = 0, z = 0, heading = 0 } = {}) {
    root.rotation[1] = heading;
    root.position[0] = x;
    root.position[2] = z;

    const stepping = step * stand;
    const bob = (.5 - .5 * Math.cos(phase * 4 * Math.PI)) * .036 * stepping;
    torso.position[0] = .12 * sit;
    torso.position[1] = .12 + .99 * stand + .435 * sit + bob;
    torso.rotation[2] = -.39 * sit;
    torso.scale[1] = 1 + breath * .025;
    torso.scale[2] = 1 + breath * .017;

    skull.position[0] = -.83 + wake * .04 + tap * .075 - .09 * stand + .205 * sit - bark * .065;
    skull.position[1] = .755 + wake * .423 + .96 * stand + .737 * sit + breath * .014 + tap * .055 + bark * .045 + alert * .055 + bob;
    skull.position[2] = -.025 + tap * .06;
    skull.rotation[0] = -.045 + tilt * .23 + tap * .035;
    skull.rotation[1] = .015 + wake * .26 + turn * (.30 + alert * .28);
    skull.rotation[2] = .31 - wake * .41 + .05 * stand - .04 * sit - tap * .115 + breath * .014 - bark * .11 - alert * .045;
    nearLeg.rotation[1] = -.085 - wake * .04 + tap * .065;
    farLeg.rotation[1] = .08 + wake * .04;
    nearLeg.position[0] = -.705 - wake * .055 + .17 * stand + .385 * sit;
    farLeg.position[0] = -.85 - wake * .02 + .17 * stand + .405 * sit;
    nearLeg.position[2] = .33 - .018 * stand - .035 * sit;
    farLeg.position[2] = -.31 + .018 * stand + .035 * sit;
    for (const [index, leg] of [nearLeg, farLeg].entries()) {
      const { angle, lift } = stride(phase + index * .5, stepping);
      const foreAngle = 1.43 * stand + 1.36 * sit + angle;
      const planted = Math.sin(foreAngle) ** 3;
      leg.rotation[2] = foreAngle;
      leg.position[1] = .035 + Math.sin(foreAngle) * .99 + (1 - Math.cos(foreAngle)) * .07 + lift;
      leg.scale[1] = 1 - .22 * (stand + sit);
      leg.scale[2] = 1 - .16 * (stand + sit);
      const paw = forePaws[index];
      const side = 1 - 2 * index;
      const [x, y, z] = anklePosition(leg, -.967, .095, side * .043);
      paw.position[0] = x - .045 * planted;
      paw.position[1] = Math.max(.066 + lift, y - .053);
      paw.position[2] = z;
      paw.rotation[1] = leg.rotation[1];
      paw.rotation[2] = -.22 * (1 - planted);
      paw.visible = planted > .08;
      paw.scale[0] = planted;
      paw.scale[1] = planted * .91;
      paw.scale[2] = planted * .96;
    }

    hindLegs.forEach((leg, index) => {
      const side = 2 * index - 1;
      const { angle, lift } = stride(phase + .25 + index * .5, stepping);
      leg.position[0] = 1.25 + .095 * (1 - index) * stand - .02 * sit;
      leg.position[1] = .42 + .87 * stand - .014 * sit +
        .026 * Math.sin(stand * Math.PI / 2) + .066 * stand * sit + lift + Math.max(0, angle) * .28;
      leg.position[2] = side * (.43 - .065 * stand - .025 * sit);
      leg.rotation[2] = 1.20 * stand + .13 * sit + angle;
      leg.scale[0] = 1 + .56 * stand;
      const paw = hindPaws[index];
      const [x, y, z] = anklePosition(leg, -.726, -.246, side * .19);
      paw.position[0] = x - .049 * stand;
      paw.position[1] = Math.max(.066 + lift, y - .052 - .034 * stand);
      paw.position[2] = z;
      paw.rotation[1] = side * -.045;
      paw.rotation[2] = -.22 * (1 - stand);
      paw.visible = stand > .16;
      paw.scale[0] = stand * .95;
      paw.scale[1] = stand * .87;
      paw.scale[2] = stand * .90;
    });
    tail.position[0] = 1.36 - .03 * stand - .13 * sit;
    tail.position[1] = .345 + .97 * stand + .045 * sit;
    tail.position[2] = .24 - .027 * stand - .035 * sit;
    tail.rotation[1] = wag * .17;
    tail.rotation[0] = Math.abs(wag) * -.08;
    tail.rotation[2] = breath * .025 + .21 * stand - .065 * sit;
    collarRig.position[1] = (1 - wake) * .035;
    collarRig.scale[2] = 1 + (1 - wake) * .151;
    tag.rotation[2] = .08 + tap * .29 - turn * .11;
    tag.rotation[1] = -.32 + wag * .05;

    const closure = Math.max(1 - wake * 1.24, blink, 0);
    eyes.forEach(({ eye, closed, brow }, index) => {
      const side = 2 * index - 1;
      eye.visible = closure < .93;
      eye.scale[1] = Math.max(.085, 1 - closure);
      closed.visible = closure > .77;
      brow.position[1] = (wake * .01 + tap * .023 + alert * .024) * (1 + side * tilt * .3);
      ears[index].rotation[0] = side * (.05 + wake * .10 - tilt * .16 + alert * .15);
      ears[index].rotation[2] = side * wag * .08 + tap * .13 - wake * .07 + alert * .1 + bark * .065;
    });
  }

  posar({});
  return { posar, costas: { node: torso, center: [.41, .78, -.035], radii: [1.16, .34, .57] } };
}
