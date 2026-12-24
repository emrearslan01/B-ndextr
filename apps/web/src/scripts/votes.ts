import type { VotesResponse } from '@bindex/shared';
import { isEn, t } from './i18n';
import { apiFetch, postJson } from './shop/api';

const REFRESH_MS = 4000;
const STORE = 'bindex.votes.v1';

/** This browser's random id and its answers (question id → yes). Written only when someone votes. */
interface Mine {
  voter: string;
  answers: Record<string, boolean>;
}
let mine: Mine | null = null;
function load(): Mine | null {
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) ?? 'null') as Mine | null;
    return saved?.voter && saved.answers ? saved : null;
  } catch {
    return null;
  }
}
function save(): void {
  try {
    localStorage.setItem(STORE, JSON.stringify(mine));
  } catch {
    /* storage blocked: the answer is remembered until the page closes */
  }
}

/** Shows the results and refreshes them while the questions are on screen. */
export function initVotes(root: HTMLElement | null): void {
  if (!root) return;
  const boxes = [...root.querySelectorAll<HTMLElement>('[data-vote]')];
  const status = root.querySelector<HTMLElement>('[data-vote-status]')!;
  const percent = (n: number): string => (isEn ? `${n}%` : `%${n}`);
  let current: VotesResponse | null = null;
  let version = 0; // a refresh that started before a vote must not overwrite its result
  let visible = false;
  let timer = 0;
  mine = load();

  function show(data: VotesResponse): void {
    current = data;
    boxes.forEach((box, i) => {
      const q = data.questions[i];
      if (!q) return;
      const total = q.yes + q.no;
      const yes = total ? Math.round((q.yes / total) * 100) : 0;
      const answer = mine?.answers[q.id];
      box.classList.toggle('has-votes', total > 0);
      box.style.setProperty('--yes', String(yes / 100));
      box.querySelectorAll<HTMLButtonElement>('[data-answer]').forEach((b) => {
        const isYes = b.dataset['answer'] === 'yes';
        b.setAttribute('aria-pressed', String(answer === isYes));
        b.querySelector('[data-share]')!.textContent = total ? percent(isYes ? yes : 100 - yes) : '–';
      });
      box.querySelector('[data-count]')!.textContent = total
        ? isEn ? `${total.toLocaleString('en')} ${total === 1 ? 'vote' : 'votes'}` : `${total.toLocaleString('tr')} oy`
        : t('İlk oyu sen ver', 'Be the first to vote');
    });
  }

  async function refresh(): Promise<void> {
    clearTimeout(timer);
    if (!visible || document.hidden) return;
    const started = version;
    try {
      const data = await apiFetch<VotesResponse>('/api/votes');
      if (started === version) show(data);
    } catch {
      /* keep what is shown and try again */
    }
    clearTimeout(timer);
    timer = window.setTimeout(() => void refresh(), REFRESH_MS);
  }

  boxes.forEach((box, i) => {
    box.querySelectorAll<HTMLButtonElement>('[data-answer]').forEach((button) => {
      button.addEventListener('click', async () => {
        if (box.ariaBusy === 'true') return;
        const yes = button.dataset['answer'] === 'yes';
        const id = current?.questions[i]?.id;
        if (id && mine?.answers[id] === yes) return;
        mine ??= { voter: crypto.randomUUID(), answers: {} };
        box.ariaBusy = 'true';
        version++;
        try {
          const data = await postJson<VotesResponse>('/api/votes', { question: i + 1, voter: mine.voter, yes });
          version++;
          mine.answers[data.questions[i]!.id] = yes;
          save();
          show(data);
          status.textContent = t('Oyun kaydedildi.', 'Your vote is saved.');
        } catch {
          const message = t('Oyun kaydedilemedi, biraz sonra tekrar dene.', 'Your vote was not saved, try again in a moment.');
          box.querySelector('[data-count]')!.textContent = message;
          status.textContent = message;
        } finally {
          box.ariaBusy = 'false';
        }
      });
    });
  });

  new IntersectionObserver(
    (entries) => {
      visible = entries.at(-1)!.isIntersecting;
      void refresh();
    },
    { rootMargin: '200px 0px' },
  ).observe(root);
  document.addEventListener('visibilitychange', () => void refresh());
}
