const select = query => document.querySelector(query);
const all = query => document.querySelectorAll(query);
const scene = select('.scene');
const play = select('#play');
const tour = select('dialog');
const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
const quotes = [
  '“Build a bakery website. Include online payments.”',
  '“Please drop online payments. Add a newsletter signup.”',
  '“Keep payments for now. Add the newsletter signup.”'
];
let frame = 0;
let running = !motion.matches;
let timer;
function showFrame(index) {
  frame = index;
  scene.dataset.frame = String(frame);
  select('.sender strong').textContent = frame === 2 ? 'Your decision' : 'Client message';
  const text = select('#quote');
  text.textContent = quotes[frame];
  if (!motion.matches && text.animate) text.animate([{opacity:0, transform:'translateY(4px)'},{opacity:1,transform:'none'}], {duration:400});
  all('[data-scene]').forEach(button => button.setAttribute('aria-pressed', Number(button.dataset.scene) === frame));
}
function updatePlayback() {
  clearInterval(timer);
  play.classList.toggle('paused',!running);
  play.setAttribute('aria-label',running ? 'Pause animation' : 'Play animation');
  scene.classList.toggle('paused',!running || tour.open);
  if (running && !document.hidden && !tour.open) {
    timer = setInterval(() => showFrame((frame+1) % quotes.length), 5400);
  }
}
play.onclick = () => {
  running = !running;
  updatePlayback();
};
all('[data-scene]').forEach(button => {
  button.onclick = () => {
    running = false;
    updatePlayback();
    showFrame(Number(button.dataset.scene));
  };
});
motion.onchange = () => {
  running = !motion.matches;
  updatePlayback();
};
document.addEventListener('visibilitychange',updatePlayback);
updatePlayback();

scene.onpointermove = event => {
  if (motion.matches || event.pointerType !== 'mouse' || !running) return;
  const bounds = scene.getBoundingClientRect();
  const x = (event.clientX - bounds.left) / bounds.width - .5;
  const y = (event.clientY - bounds.top) / bounds.height - .5;
  scene.style.setProperty('--x', 14*x+'px');
  scene.style.setProperty('--y', 12*y+'px');
};
scene.onpointerleave = () => {
  scene.style.removeProperty('--x');
  scene.style.removeProperty('--y');
};

const titles = ['Trace a deliverable', 'Decide what changes', 'Confirm with the client'];
let step = 0;
function highlight(index) {
  all('mark').forEach((mark,i) => mark.classList.toggle('selected',i===index));
  all('[data-source]').forEach((button,i) => button.setAttribute('aria-pressed',i===index));
}
all('[data-source]').forEach((button,i) => { button.onclick = () => highlight(i); });
highlight(0);
function summarize() {
  const remove = select('#remove').checked;
  const add = select('#add').checked;
  const target = new URL(select('#launch').href);
  target.searchParams.set('review', String(Number(remove)) + String(Number(add)));
  select('#launch').href = target.href;
  const tasks = ['Website'];
  if (!remove) tasks.push('online payments');
  if (add) tasks.push('newsletter signup');
  select('#scope').textContent = 'Proposed scope · ' + tasks.join(', ');
  const payment = remove ? 'We’ll remove online payments.' : 'We’ll keep online payments in scope until we discuss the removal.';
  const newsletter = add ? 'We’ll include a newsletter signup.' : 'The newsletter signup is still open for discussion.';
  select('#draft').textContent = payment + ' ' + newsletter + '\n\nDoes that match your expectations?';
}
select('#add').onchange = select('#remove').onchange = summarize;
function navigate(index) {
  step = index;
  summarize();
  all('.page').forEach((page,i) => { page.hidden = i!==step; });
  all('.steps button').forEach((button,i) => button.setAttribute('aria-pressed',step===i));
  select('#tour-title').textContent = titles[step];
  select('#back').textContent = step ? 'Back' : 'Close';
  select('#next').textContent = step ? 'Preview confirmation' : 'Review changes';
  select('#next').hidden = step===2;
  select('#launch').hidden = step!==2;
  if (!tour.open) tour.showModal();
  tour.scrollTop = 0;
  select('#tour-title').focus({preventScroll:true});
  updatePlayback();
}
all('[data-step]').forEach(button => { button.onclick = () => navigate(Number(button.dataset.step)); });
select('#workflow').onclick = () => navigate(0);
select('#next').onclick = () => navigate(step+1);
select('#back').onclick = () => step ? navigate(step-1) : tour.close();
select('#close-tour').onclick = () => tour.close();
tour.onclose = updatePlayback;
if (location.hash === '#workflow') navigate(0);
