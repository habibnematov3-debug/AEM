// Surveys people send often. A question is [kind, text, options?]; kinds are
// those of utils/surveys.js.
export const surveyTemplates = {
  en: [
    {
      name: 'A class',
      title: 'How was the class?',
      isAnonymous: true,
      questions: [
        ['rating', 'How clear were the explanations?'],
        ['one', 'How was the pace?', ['Too slow', 'Just right', 'Too fast']],
        ['many', 'What helps you most?', ['Examples', 'Slides', 'Practice', 'Group work', 'Homework']],
        ['text', 'What should we change?'],
      ],
    },
    {
      name: 'After an event',
      title: 'How was the event?',
      isAnonymous: true,
      questions: [
        ['rating', 'How did you like the event?'],
        ['many', 'What was good?', ['Topic', 'Speakers', 'Organisation', 'Meeting people']],
        ['one', 'Would you come again?', ['Yes', 'Maybe', 'No']],
        ['text', 'What should we improve?'],
      ],
    },
    {
      name: 'Who is coming',
      title: 'Are you coming?',
      isAnonymous: false,
      questions: [
        ['one', 'Are you coming?', ['Yes', 'Not sure yet', 'No']],
        ['text', 'Is there anything we should know?'],
      ],
    },
    {
      name: 'Life in the group',
      title: 'How are things in the group?',
      isAnonymous: true,
      questions: [
        ['rating', 'How comfortable do you feel in the group?'],
        ['many', 'What makes studying harder?', ['Subjects', 'Language', 'The way here', 'Work', 'Money', 'Nothing']],
        ['text', 'What would you like to tell your curator?'],
      ],
    },
  ],
  ru: [
    {
      name: 'О занятии',
      title: 'Как прошло занятие?',
      isAnonymous: true,
      questions: [
        ['rating', 'Насколько понятно объясняли?'],
        ['one', 'Какой был темп?', ['Слишком медленный', 'Подходящий', 'Слишком быстрый']],
        ['many', 'Что помогает вам больше всего?', ['Примеры', 'Слайды', 'Практика', 'Работа в группе', 'Домашние задания']],
        ['text', 'Что нам изменить?'],
      ],
    },
    {
      name: 'После события',
      title: 'Как вам событие?',
      isAnonymous: true,
      questions: [
        ['rating', 'Как вам событие?'],
        ['many', 'Что было хорошо?', ['Тема', 'Спикеры', 'Организация', 'Общение']],
        ['one', 'Пришли бы вы ещё раз?', ['Да', 'Возможно', 'Нет']],
        ['text', 'Что нам улучшить?'],
      ],
    },
    {
      name: 'Кто придёт',
      title: 'Вы придёте?',
      isAnonymous: false,
      questions: [
        ['one', 'Вы придёте?', ['Да', 'Пока не знаю', 'Нет']],
        ['text', 'Что нам нужно знать?'],
      ],
    },
    {
      name: 'Жизнь группы',
      title: 'Как дела в группе?',
      isAnonymous: true,
      questions: [
        ['rating', 'Насколько вам комфортно в группе?'],
        ['many', 'Что мешает учиться?', ['Предметы', 'Язык', 'Дорога', 'Работа', 'Деньги', 'Ничего']],
        ['text', 'Что вы хотели бы сказать куратору?'],
      ],
    },
  ],
  uz: [
    {
      name: 'Dars haqida',
      title: 'Dars qanday o‘tdi?',
      isAnonymous: true,
      questions: [
        ['rating', 'Mavzu qanchalik tushunarli bo‘ldi?'],
        ['one', 'Dars tezligi qanday edi?', ['Juda sekin', 'O‘rtacha, yaxshi', 'Juda tez']],
        ['many', 'Sizga eng ko‘p nima yordam beradi?', ['Misollar', 'Slaydlar', 'Amaliyot', 'Guruhda ishlash', 'Uy vazifasi']],
        ['text', 'Nimani o‘zgartirsak yaxshi bo‘ladi?'],
      ],
    },
    {
      name: 'Tadbirdan keyin',
      title: 'Tadbir sizga yoqdimi?',
      isAnonymous: true,
      questions: [
        ['rating', 'Tadbirga necha baho berasiz?'],
        ['many', 'Nima yaxshi bo‘ldi?', ['Mavzu', 'Ma’ruzachilar', 'Tashkil etilishi', 'Yangi tanishlar']],
        ['one', 'Yana kelarmidingiz?', ['Ha', 'Balki', 'Yo‘q']],
        ['text', 'Nimani yaxshilasak bo‘ladi?'],
      ],
    },
    {
      name: 'Kim boradi',
      title: 'Siz borasizmi?',
      isAnonymous: false,
      questions: [
        ['one', 'Siz borasizmi?', ['Ha', 'Hali bilmayman', 'Yo‘q']],
        ['text', 'Biz bilishimiz kerak bo‘lgan narsa bormi?'],
      ],
    },
    {
      name: 'Guruhdagi ahvol',
      title: 'Guruhda ishlar qanday?',
      isAnonymous: true,
      questions: [
        ['rating', 'Guruhda o‘zingizni qanchalik qulay his qilasiz?'],
        ['many', 'O‘qishga nima xalaqit beryapti?', ['Fanlar', 'Til', 'Yo‘l', 'Ish', 'Pul', 'Hech narsa']],
        ['text', 'Kuratoringizga nima demoqchisiz?'],
      ],
    },
  ],
}
