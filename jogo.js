(() => {
  const screen = document.querySelector('.game');
  const canvas = document.querySelector('#cena');
  const error = document.querySelector('#erro');
  const tutorialButton = document.querySelector('#meu-tutorial');
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const sounds = criarSonsAjenor();
  const tutorial = criarTutorial(document.querySelector('#tutorial'), pularTutorial);
  const sleepAfter = 30_000;
  const holdFor = 2000;
  const doubleTapWindow = 320;
  const tapRadius = 16;
  const lying = { wake: 1, stand: 0, sit: 0 };
  const poses = {
    sleeping: { ...lying, wake: 0 },
    lying,
    standing: { ...lying, stand: 1 },
    sitting: { ...lying, sit: 1 },
  };

  let renderer;
  let dog;
  let frameId;
  let firstFrame;
  let previousFrame;
  let posture = 'sleeping';
  let introPending = true;
  let sleepAt = Infinity;
  let frames = [{ time: 0, ...poses.sleeping }];
  let reactionStart = -Infinity;
  let lastContact = -Infinity;
  let pointer;
  let pendingTap;
  let impact;
  const location = { x: 0, z: 0, heading: 0 };
  let tilt = 0;
  let turn = 0;
  let targetTilt = 0;
  let targetTurn = 0;

  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const ease = value => value * value * (3 - 2 * value);
  const wave = (age, duration) => age > 0 && age < duration ? Math.sin(Math.PI * age / duration) : 0;
  const angleBetween = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

  function poseAt(now) {
    for (let index = 1; index < frames.length; index++) {
      const from = frames[index - 1];
      const to = frames[index];
      if (now > to.time) continue;
      const mix = ease(clamp((now - from.time) / (to.time - from.time), 0, 1));
      return {
        wake: from.wake + (to.wake - from.wake) * mix,
        stand: from.stand + (to.stand - from.stand) * mix,
        sit: from.sit + (to.sit - from.sit) * mix,
      };
    }
    return frames.at(-1);
  }

  function transition(now, ...steps) {
    let time = now;
    const speed = reducedMotion.matches ? 0.55 : 1;
    frames = [{ ...poseAt(now), time }, ...steps.map(([milliseconds, pose]) => ({
      ...poses[pose], time: time += milliseconds * speed,
    }))];
  }

  function wakeUp(now) {
    introPending = false;
    sleepAt = now + sleepAfter;
    if (tutorial.aberto) {
      posture = 'lying';
      transition(now, [750, 'lying']);
      return;
    }
    posture = 'standing';
    const { stand, sit } = poseAt(now);
    const wasDown = stand + sit < 0.02;
    if (wasDown) transition(now, [750, 'lying'], [850, 'standing']);
    else transition(now, [850, 'standing']);
  }

  function lieDownAndSleep(now) {
    posture = 'sleeping';
    sleepAt = Infinity;
    pendingTap = undefined;
    reactionStart = -Infinity;
    const { stand, sit } = poseAt(now);
    if (stand + sit > 0.02) transition(now, [850, 'lying'], [500, 'sleeping']);
    else transition(now, [500, 'sleeping']);
  }

  function changePosture(next, now) {
    if (posture === next || posture === 'sleeping') return;
    posture = next;
    if (next !== 'standing') impact = undefined;
    const { wake, stand, sit } = poseAt(now);
    const prepareToRise = wake < .97 || (tutorial.aberto && stand + sit > .02);
    if (next === 'standing' && prepareToRise) transition(now, [450, 'lying'], [850, next]);
    else transition(now, [850, next]);
  }

  function singleTap(now) {
    if (!tutorial.aberto && pendingTap.onBack) changePosture('standing', now);
    pendingTap = undefined;
  }

  function finishTap(now, onBack) {
    if (tutorial.aberto && tutorial.aceita('clicar')) {
      if (onBack) {
        changePosture('standing', now);
        tutorial.completar('clicar');
      }
      return;
    }
    if (!tutorial.aceita('duplo')) return;
    if (pendingTap && now <= pendingTap.until) {
      pendingTap = undefined;
      changePosture(posture === 'sitting' ? 'lying' : 'sitting', now);
      tutorial.completar('duplo');
      return;
    }
    if (pendingTap) singleTap(now);
    pendingTap = { until: now + (tutorial.aberto ? 450 : doubleTapWindow), onBack };
  }

  function contact(now) {
    lastContact = now;
    sleepAt = now + sleepAfter;
  }

  function pularTutorial(gesture) {
    const now = performance.now();
    pendingTap = undefined;
    if (gesture === 'clicar' && !introPending) changePosture('standing', now);
    contact(now);
  }

  tutorialButton.addEventListener('click', () => {
    if (!dog || tutorial.aberto) return;
    const now = performance.now();
    pendingTap = pointer = impact = undefined;
    introPending = false;
    posture = 'lying';
    transition(now, [560, 'lying']);
    contact(now);
    tutorial.reabrir();
  });

  function aimAt(event) {
    const bounds = canvas.getBoundingClientRect();
    targetTurn = clamp(2 * (event.clientX - bounds.left) / bounds.width - 1, -1, 1);
    targetTilt = clamp(5 * (event.clientY - bounds.top) / bounds.height - 2.5, -1, 1);
  }

  function markTouch(x, y, strong = false) {
    const mark = document.createElement('span');
    mark.className = strong ? 'marca-toque toc' : 'marca-toque';
    mark.setAttribute('aria-hidden', 'true');
    mark.style.left = `${x}px`;
    mark.style.top = `${y}px`;
    mark.addEventListener('animationend', () => mark.remove(), { once: true });
    screen.append(mark);
  }

  function knock(now) {
    if (!pointer || pointer.knock || now - pointer.start < holdFor || !tutorial.aceita('segurar')) return;
    const { clientX, clientY, type } = pointer;
    const [targetX, targetZ] = renderer.pontoNoChao(clientX, clientY);
    const dx = targetX - location.x;
    const dz = targetZ - location.z;
    const distance = Math.hypot(dx, dz);
    const towardX = distance > .12 ? dx / distance : 0;
    const towardZ = distance > .12 ? dz / distance : 0;
    const heading = distance > .12 ? Math.atan2(towardZ, -towardX) : location.heading;
    const ahead = location.x * towardX + location.z * towardZ;
    const room = -ahead + Math.sqrt(Math.max(0, ahead ** 2 + .83 ** 2 - location.x ** 2 - location.z ** 2));
    const travel = distance > .12 ? Math.max(0, Math.min(room, .74, distance - .10)) : 0;
    const { stand } = poseAt(now);
    const moveAt = stand > .97 || reducedMotion.matches ? 740 : 950;
    changePosture('standing', now);
    const barks = Math.random() < 1 / 3 ? (Math.random() < .5 ? 1 : 2) : 0;
    impact = pointer.knock = { now, origin: { ...location }, towardX, towardZ, heading, travel, moveAt,
      barks, played: sounds.tocar(barks) };
    tutorial.completar('segurar');
    contact(now);
    markTouch(clientX, clientY, true);

    if (type === 'touch') {
      impact.vibrated = navigator.vibrate?.(300);
      if (!reducedMotion.matches) {
        canvas.animate?.(['none', 'translate(-3px, 1px)', 'translate(3px, -1px)', 'translate(-2px, 1px)', 'translate(1px, 0)', 'none']
          .map(transform => ({ transform })), { duration: 300 });
      }
    }
  }

  function releaseFeedback(knock, type) {
    const ready = sounds.preparar();
    if (!knock || performance.now() - knock.now > 750) return;
    if (type === 'touch' && !knock.vibrated) knock.vibrated = navigator.vibrate?.(300);
    if (!knock.played) {
      knock.played = sounds.tocar(knock.barks);
      if (!knock.played) ready?.then(() => {
        if (performance.now() - knock.now <= 750) knock.played = sounds.tocar(knock.barks);
      });
    }
  }

  screen.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || !dog) return;
    const now = performance.now();
    sounds.preparar();
    if (posture === 'sleeping') wakeUp(now);
    contact(now);
    reactionStart = now;
    pointer = {
      id: event.pointerId, x: event.clientX, y: event.clientY, start: now, moved: false,
      clientX: event.clientX, clientY: event.clientY, type: event.pointerType,
      onBack: renderer.acerta(dog.costas, event.clientX, event.clientY),
    };
    screen.setPointerCapture(pointer.id);
    aimAt(event);
    markTouch(event.clientX, event.clientY);
  });

  function movedFar(event) {
    return Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) > tapRadius;
  }

  screen.addEventListener('pointermove', event => {
    if (event.pointerId !== pointer?.id) return;
    pointer.moved ||= movedFar(event);
    pointer.clientX = event.clientX;
    pointer.clientY = event.clientY;
    contact(performance.now());
    aimAt(event);
  });

  screen.addEventListener('pointerup', event => {
    if (event.pointerId !== pointer?.id) return;
    const now = performance.now();
    contact(now);
    knock(now);
    releaseFeedback(pointer.knock, pointer.type);
    if (!pointer.moved && !movedFar(event) && now - pointer.start <= 500) finishTap(now, pointer.onBack);
    pointer = undefined;
  });

  for (const type of ['pointercancel', 'lostpointercapture']) {
    screen.addEventListener(type, event => {
      if (event.pointerId !== pointer?.id) return;
      contact(performance.now());
      pointer = undefined;
    });
  }

  screen.addEventListener('contextmenu', event => event.preventDefault());

  function lookForSound(now, motion) {
    const age = now - impact.now;
    const { origin, heading, towardX, towardZ, travel, moveAt, barks } = impact;
    const rotate = ease(clamp((age - 210) / (moveAt - 185), 0, 1));
    const path = clamp((age - moveAt) / 980, 0, 1);
    const advance = ease(path) * travel;
    location.heading = origin.heading + angleBetween(origin.heading, heading) * rotate;
    location.x = origin.x + towardX * advance;
    location.z = origin.z + towardZ * advance;

    const alert = ease(clamp(age / 125, 0, 1)) * (1 - ease(clamp((age - 1720) / 510, 0, 1)));
    const searchTurn = clamp(angleBetween(location.heading, heading) / .95, -1, 1);
    const listenSide = clamp(angleBetween(origin.heading, heading) / .75, -1, 1);
    const tilt = listenSide * alert * (1 - .76 * path) * motion;
    const turningSteps = wave(age - 210, moveAt - 185) * Math.min(.32, Math.abs(angleBetween(origin.heading, heading)) * .16);
    const walkingSteps = wave(age - moveAt, 980) * Math.min(1, travel / .42);
    const step = (turningSteps + walkingSteps) * motion;
    let bark = 0;
    for (let index = 0; index < barks; index++) {
      bark += wave(age - sounds.atrasosLatido[index] * 1000, 130) * motion;
    }
    if (age >= 2230) impact = undefined;
    return { alert, tilt, turn: searchTurn * alert * motion, step, phase: rotate * .52 + path * 1.85, bark };
  }

  function animate(now) {
    firstFrame ??= now;
    const delta = clamp(now - (previousFrame ?? now), 0, 50);
    previousFrame = now;
    const elapsed = now - firstFrame;
    if (introPending && elapsed >= 2000) wakeUp(now);
    if (pendingTap && now > pendingTap.until) singleTap(now);
    if (!tutorial.aberto && !pointer && now >= sleepAt) lieDownAndSleep(now);
    knock(now);
    const motion = reducedMotion.matches ? 0.28 : 1;
    const { wake, stand, sit } = poseAt(now);
    const tapAge = Math.max(0, now - reactionStart);
    const tap = tapAge < 660 ? Math.sin(Math.PI * tapAge / 660) ** 1.6 * wake * motion : 0;
    const attention = pointer === undefined ? clamp(1 - (now - lastContact - 550) / 1500, 0, 1) : 1;
    const follow = 1 - Math.exp(-delta / 135);
    tilt += (targetTilt * attention - tilt) * follow;
    turn += (targetTurn * attention - turn) * follow;

    const blinkPhase = (elapsed + 1250) % 4450;
    const naturalBlink = blinkPhase < 180 ? Math.sin(Math.PI * blinkPhase / 180) ** 1.6 : 0;
    const blink = Math.max(1 - clamp((wake - 0.2) / 0.63, 0, 1), naturalBlink, tap * 0.38);
    const breath = Math.sin(elapsed * 0.0024) * motion;
    const wag = Math.sin(elapsed * 0.016) * Math.max(0.085, attention) * wake * motion;
    const search = impact ? lookForSound(now, motion) : undefined;
    dog.posar({ wake, stand, sit, breath, blink, tap, wag,
      tilt: search ? search.tilt : tilt * wake * motion, turn: search ? search.turn : turn * wake * motion,
      alert: search?.alert, step: search?.step, phase: search?.phase, bark: search?.bark,
      x: location.x, z: location.z, heading: location.heading });
    renderer.render(location.x, location.z, location.heading);
    if (tutorial.aberto) tutorial.apontar(...renderer.projeta(dog.costas));
    frameId = requestAnimationFrame(animate);
  }

  function start() {
    try {
      renderer = criarCena3D(canvas);
      if (!renderer) throw new Error('WebGL indisponível');
      dog = criarAjenor3D(renderer.api, renderer.scene);
      renderer.resize();
      tutorial.exibir();
      tutorialButton.hidden = false;
      previousFrame = undefined;
      error.hidden = true;
      frameId = requestAnimationFrame(animate);
    } catch (cause) {
      renderer = dog = undefined;
      error.hidden = false;
      console.error(cause);
    }
  }

  window.addEventListener('resize', () => renderer?.resize());
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault();
    cancelAnimationFrame(frameId);
    pointer = undefined;
    renderer = dog = undefined;
  });
  canvas.addEventListener('webglcontextrestored', start);
  start();
})();
