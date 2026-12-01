function criarSonsAjenor() {
  let audio;
  let toc;
  let latido;
  const circle = Math.PI * 2;
  const atrasosLatido = [.25, .25 + galgoSom1.duration + .13];

  function buffer(seconds, synthesize) {
    const clip = audio.createBuffer(1, Math.ceil(seconds * audio.sampleRate), audio.sampleRate);
    const samples = clip.getChannelData(0);
    for (let index = 0; index < samples.length; index++) {
      samples[index] = synthesize(index / audio.sampleRate);
    }
    return clip;
  }

  function createToc() {
    return buffer(.13, t => {
      const edge = Math.min(1, t * 2700);
      const thud = Math.sin(circle * 230 * t) * Math.exp(-t * 53);
      const wood = Math.sin(circle * 680 * t) * Math.exp(-t * 108);
      const knock = (2 * Math.random() - 1) * Math.exp(-t * 320);
      return edge * (.39 * thud + .21 * wood + .12 * knock);
    });
  }

  function createBark() {
    const bytes = atob(galgoSom1.pcm);
    const clip = audio.createBuffer(1, bytes.length / 2, galgoSom1.sampleRate);
    const samples = clip.getChannelData(0);
    for (let index = 0; index < samples.length; index++) {
      const word = bytes.charCodeAt(index * 2) | (bytes.charCodeAt(index * 2 + 1) << 8);
      samples[index] = (word >= 0x8000 ? word - 0x10000 : word) / 32768;
    }
    return clip;
  }

  function preparar() {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    try {
      audio ??= new Audio();
      if (audio.state !== 'running') return audio.resume().catch(() => {});
    } catch {
      // A animação continua quando o navegador bloqueia o áudio.
    }
  }

  function play(clip, time) {
    const source = audio.createBufferSource();
    source.buffer = clip;
    source.connect(audio.destination);
    source.start(time);
  }

  function tocar(barks) {
    if (audio?.state !== 'running') return false;
    try {
      toc ??= createToc();
      if (barks) latido ??= createBark();
      const now = audio.currentTime;
      play(toc, now);
      for (let index = 0; index < barks; index++) play(latido, now + atrasosLatido[index]);
      return true;
    } catch {
      return false;
    }
  }

  return { preparar, tocar, atrasosLatido };
}
