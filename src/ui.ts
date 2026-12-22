import { problems, schedule } from './content';

function el<K extends keyof HTMLElementTagNameMap>(tag: K, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export function buildUI(): void {
  const list = document.querySelector<HTMLUListElement>('#probs')!;
  const table = document.querySelector<HTMLTableElement>('#times')!;

  for (const problem of problems) {
    const li = el('li');
    li.append(el('h3', problem.title), el('p', problem.text));
    list.append(li);
  }

  for (const slot of schedule) {
    const row = table.insertRow();
    row.insertCell().textContent = slot.time;
    row.insertCell().textContent = slot.what;
  }
}
