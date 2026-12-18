import { fieldInfo } from './fieldSyntax.ts';
export const templateNames = { character: 'Герой', location: 'Локация', world: 'Мир' } as const;
export type TemplateId = keyof typeof templateNames;
export const isTemplateId = (value: unknown): value is TemplateId => typeof value === 'string' && Object.hasOwn(templateNames, value);

const characterOverview = [
  'Как зовут героя и сколько ему лет?',
  'Какую роль он играет в истории?',
  'Чего он хочет больше всего?',
];

const questions: Record<TemplateId, string[]> = {
  character: [
    'Как он выглядит и что выделяет его среди других?',
    'Что мешает ему достичь цели?',
    'Чего он боится и что старается скрыть?',
    'Какие события прошлого сформировали его?',
    'В чём его сильные стороны и слабости?',
    'Кто ему близок, а с кем он конфликтует?',
    'Как он изменится к концу истории?',
  ],
  location: [
    'Как называется локация и где она находится?',
    'Как она выглядит при первом появлении?',
    'Какие звуки, запахи и ощущения здесь встречают героя?',
    'Кто здесь живёт или бывает чаще всего?',
    'Какова история этого места?',
    'Кто управляет локацией и какие здесь правила?',
    'Какие важные объекты и ориентиры здесь есть?',
    'Какие опасности или тайны скрывает это место?',
    'Как сюда попасть и как отсюда выбраться?',
    'Какие события истории здесь произойдут?',
  ],
  world: [
    'Как называется мир и в чём его главная особенность?',
    'Как устроены география и климат?',
    'Какие народы, виды и культуры его населяют?',
    'Какие события прошлого определили нынешний порядок?',
    'Как устроены власть, государства и законы?',
    'Какие религии, ценности и традиции важны жителям?',
    'Как работают магия, технологии или необычные законы мира?',
    'Как устроены экономика, ресурсы и повседневная жизнь?',
    'Какие конфликты и угрозы определяют настоящее?',
    'Как этот мир влияет на героев и сюжет?',
  ],
};

const answerField = (question: string) => `\`\`\`${fieldInfo(question)}\n\n\`\`\``;
const portrait = '![Портрет героя]()';
const portraitFrame = `${portrait}{image fit=cover width=180 height=240}`;

export function defaultTemplate(id: TemplateId): string {
  const fields = questions[id].map(answerField).join('\n\n');
  if (id !== 'character') return fields + '\n';
  return [
    ':::: columns',
    '::: column',
    '',
    characterOverview.map(answerField).join('\n\n'),
    '',
    ':::',
    '',
    '::: column width=180px',
    '',
    portraitFrame,
    '',
    ':::',
    '::::',
    '',
    fields,
    '',
  ].join('\n');
}

export function upgradeDefaultCharacterTemplate(content: string): string {
  const previous = defaultTemplate('character').replace(portraitFrame, portrait);
  return content.replaceAll('\r\n', '\n').trimEnd() === previous.trimEnd()
    ? content.replace(portrait, portraitFrame)
    : content;
}
