import { problems, schedule } from './content';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function buildUI(onPick: (index: number) => void): void {
  const list = document.querySelector<HTMLUListElement>('#probs')!;
  const table = document.querySelector<HTMLTableElement>('#times')!;

  const select = (index: number) => {
    [...list.children].forEach((li, i) => li.classList.toggle('on', i === index));
    onPick(index);
  };

  problems.forEach((problem, i) => {
    const li = el('li');
    const button = el('button');
    button.append(el('h3', `${i + 1}. ${problem.title}`));
    button.addEventListener('click', () => select(i));
    li.append(button, el('p', problem.text));
    list.append(li);
  });

  for (const slot of schedule) {
    const row = table.insertRow();
    row.insertCell().textContent = slot.time;
    row.insertCell().textContent = slot.what;
  }

  select(0);
}
