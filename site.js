import { ToyView, load } from './toy.js';
const $ = (s, from = document) => from.querySelector(s), $$ = (s, from = document) => [...from.querySelectorAll(s)];
const papers = { butter: '#f3dda0', mint: '#c3e0d0', sky: '#c3dbeb', blush: '#f3cfca', lilac: '#d9cfe9' };

/** Runs [set] once its section is near, and keeps the still picture if 3D fails. */
function near(el, set) {
  const watch = new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) return;
    watch.disconnect();
    set().catch(e => console.warn(e));
  }, { rootMargin: '400px' });
  watch.observe(el);
}

// The toy at the top, crocheting itself.
near($('#stand'), async () => {
  const hero = $('.hero'), now = $('#now'), bar = $('#bar');
  let words = '';
  const view = new ToyView($('#stand'), {
    onStitch({ part, round, stitch, total, done }) {
      const text = done ? `Finished: ${total.toLocaleString('en')} stitches` : `${part.name}, round ${round[0]}: ${round[1]} (${round[2]})`;
      if (text !== words) now.textContent = words = text;
      bar.style.transform = `scaleX(${stitch / total})`;
    },
  });
  let wanted;
  async function pick(name, done) {
    wanted = name;
    $$('#shelf button').forEach(b => b.setAttribute('aria-pressed', b.value === name));
    const toy = await load(name);
    if (wanted !== name) return;
    hero.style.setProperty('--paper', papers[toy.paper]);
    $('#stand').setAttribute('aria-label', `Crocheted ${name} in 3D. Turn it with the left and right arrow keys.`);
    view.show(toy, done);
  }
  $('#shelf').addEventListener('click', e => {
    const b = e.target.closest('button');
    if (b) pick(b.value, 0).catch(e => console.warn(e));
  });
  $('#again').addEventListener('click', () => { if (view.toy) { view.count = 0; view.crochetTo(1); } });
  await pick('bear', 0.36);
});

// The checker: a real mistake, the app's real words, and what fixing it does.
near($('#ball'), async () => {
  const rows = $$('#pattern li'), card = $('#check');
  const view = new ToyView($('#ball'), {
    onStitch({ round, done }) {
      rows.forEach(li => li.toggleAttribute('data-now', !done && card.dataset.state === 'right' && round[0] >= +li.dataset.from && round[0] <= +(li.dataset.to || li.dataset.from)));
    },
  });
  const toy = await load('ball');
  view.show(toy, 45 / toy.parts[0].n);
  const set = right => {
    card.dataset.state = right ? 'right' : 'wrong';
    $('#round4').textContent = right ? '(2 sc, inc) x6' : '(3 sc, inc) x6';
    view.crochetTo(right ? 1 : 36 / view.toy.total, right ? 4.5 : 1.5);
  };
  set(false);
  $('#fix').addEventListener('click', () => { set(true); $('#undo').focus({ preventScroll: true }); });
  $('#undo').addEventListener('click', () => { set(false); $('#fix').focus({ preventScroll: true }); });
});

// The yarn shelf.
near($('#octopus'), async () => {
  const yarns = await load('yarns'), room = $('.yarn'), name = $('#yarn');
  const view = new ToyView($('#octopus'));
  view.show(await load('octopus'), 1);
  view.count = view.goal;
  const choose = yarn => {
    view.dye(yarns[yarn]);
    room.style.setProperty('--yarn', '#' + yarns[yarn]);
    name.textContent = yarn;
    $$('#swatches button').forEach(b => b.setAttribute('aria-pressed', b.value === yarn));
  };
  $('#swatches').replaceChildren(...Object.entries(yarns).map(([yarn, hex]) => {
    const b = document.createElement('button');
    b.value = yarn; b.title = yarn; b.setAttribute('aria-label', yarn); b.style.background = '#' + hex;
    return b;
  }));
  $('#swatches').addEventListener('click', e => { if (e.target.value) choose(e.target.value); });
  choose('teal');
});

// The phone shows the screen that belongs to the words beside it.
const screens = $$('#phone img');
const steps = new IntersectionObserver(all => {
  for (const e of all) if (e.isIntersecting) {
    const i = $$('.step').indexOf(e.target);
    screens.forEach((s, k) => s.classList.toggle('on', k === i));
    $$('.step').forEach((s, k) => s.classList.toggle('on', k === i));
  }
}, { rootMargin: '-45% 0px -45% 0px' });
$$('.step').forEach(s => steps.observe(s));
