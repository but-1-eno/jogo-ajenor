function criarTutorial(view, onSkip) {
  const key = 'ajenor_tutorial_v2';
  const seconds = 3600;
  const steps = [
    { gesture: 'clicar', label: 'Clicar', text: 'Clique uma vez nas costas para o Ajenor levantar.' },
    { gesture: 'duplo', label: 'Clicar duas vezes', text: 'Dê dois toques rápidos para ele sentar. Mais dois fazem ele deitar.' },
    { gesture: 'segurar', label: 'Segurar', text: 'Segure por 2 segundos. O Ajenor vai ouvir um “toc” e investigar.' },
  ];
  const label = view.querySelector('[data-tutorial-alvo]');
  const progress = view.querySelector('[data-tutorial-etapa]');
  const instruction = view.querySelector('[data-tutorial-instrucao]');
  let step = 0;
  let opened = false;

  function hasCookie() {
    return document.cookie.split(';').some(cookie => cookie.trim() === `${key}=1`);
  }

  function wasShown() {
    try {
      if (hasCookie()) return true;
    } catch {
      // Alguns navegadores bloqueiam cookies em arquivos locais.
    }
    try {
      return Number(localStorage.getItem(key)) > Date.now();
    } catch {
      return false;
    }
  }

  function rememberOpening() {
    try {
      document.cookie = `${key}=1; Max-Age=${seconds}; SameSite=Lax`;
      if (hasCookie()) return;
    } catch {
      // O armazenamento local serve como alternativa ao cookie.
    }
    try {
      localStorage.setItem(key, String(Date.now() + seconds * 1000));
    } catch {
      // Sem armazenamento disponível, o tutorial pode aparecer de novo ao recarregar.
    }
  }

  function showStep() {
    label.textContent = steps[step].label;
    progress.textContent = `${step + 1} de ${steps.length}`;
    instruction.textContent = steps[step].text;
  }

  function pular() {
    if (view.hidden) return;
    view.hidden = true;
    onSkip(steps[step].gesture);
  }

  view.querySelector('button').addEventListener('click', pular);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape') pular();
  });

  function reabrir() {
    opened = true;
    step = 0;
    showStep();
    view.hidden = false;
  }

  function exibir() {
    if (opened || wasShown()) return;
    reabrir();
    rememberOpening();
  }

  function apontar(x, y) {
    view.style.setProperty('--alvo-x', `${Math.round(x)}px`);
    view.style.setProperty('--alvo-y', `${Math.round(y)}px`);
  }

  function aceita(gesture) {
    return view.hidden || steps[step].gesture === gesture;
  }

  function completar(gesture) {
    if (view.hidden || !aceita(gesture)) return;
    step++;
    if (step === steps.length) view.hidden = true;
    else showStep();
  }

  return { exibir, reabrir, apontar, aceita, completar, get aberto() { return !view.hidden; } };
}
