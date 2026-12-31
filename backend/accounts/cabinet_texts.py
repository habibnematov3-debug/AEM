"""What people read in notifications from the cabinets, in their own language."""

_MONTHS = {
    'en': ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'],
    'ru': ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'],
    'uz': ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'],
}

# kind -> language -> (title, message)
_TEXTS = {
    'task': {
        'en': ('New homework: {title}', '{subject}, {author}. Due {due}.'),
        'ru': ('Новое задание: {title}', '{subject}, {author}. Сдать до {due}.'),
        'uz': ('Yangi vazifa: {title}', '{subject}, {author}. Muddati: {due}.'),
    },
    'task_due': {
        'en': ('New due date: {title}', '{subject}, {author}. Now due {due}.'),
        'ru': ('Новый срок: {title}', '{subject}, {author}. Теперь сдать до {due}.'),
        'uz': ('Vazifa muddati o‘zgardi: {title}', '{subject}, {author}. Yangi muddat: {due}.'),
    },
    'task_graded': {
        'en': ('Your grade is {grade} of 100: {title}', '{subject}, {author}. {feedback}'),
        'ru': ('Ваша оценка {grade} из 100: {title}', '{subject}, {author}. {feedback}'),
        'uz': ('Bahoyingiz 100 dan {grade}: {title}', '{subject}, {author}. {feedback}'),
    },
    'task_feedback': {
        'en': ('Comment on your homework: {title}', '{author}: {feedback}'),
        'ru': ('Комментарий к вашему заданию: {title}', '{author}: {feedback}'),
        'uz': ('Vazifangizga izoh: {title}', '{author}: {feedback}'),
    },
    'material': {
        'en': ('New lesson files: {title}', '{subject}, {author}.'),
        'ru': ('Новые материалы: {title}', '{subject}, {author}.'),
        'uz': ('Yangi dars materiali: {title}', '{subject}, {author}.'),
    },
    'cancelled': {
        'en': ('Class cancelled: {subject}', '{when}. {author}. {note}'),
        'ru': ('Занятие отменено: {subject}', '{when}. {author}. {note}'),
        'uz': ('Dars bekor bo‘ldi: {subject}', '{when}. {author}. {note}'),
    },
    'room': {
        'en': ('Room changed: {subject}', '{when}, now in {room}. {author}. {note}'),
        'ru': ('Другая аудитория: {subject}', '{when}, теперь {room}. {author}. {note}'),
        'uz': ('Xona o‘zgardi: {subject}', '{when}, yangi xona: {room}. {author}. {note}'),
    },
    'moved': {
        'en': ('Class moved: {subject}', 'Instead of {when}: {new_when}, {room}. {author}. {note}'),
        'ru': ('Занятие перенесено: {subject}', 'Вместо {when}: {new_when}, {room}. {author}. {note}'),
        'uz': ('Dars ko‘chdi: {subject}', '{when} o‘rniga {new_when}, {room}. {author}. {note}'),
    },
    'as_planned': {
        'en': ('Class goes as planned: {subject}', '{when}. {author}.'),
        'ru': ('Занятие пройдёт по расписанию: {subject}', '{when}. {author}.'),
        'uz': ('Dars jadval bo‘yicha o‘tadi: {subject}', '{when}. {author}.'),
    },
    'message': {
        'en': ('From your tutor: {title}', '{body}'),
        'ru': ('От тьютора: {title}', '{body}'),
        'uz': ('Tutordan: {title}', '{body}'),
    },
    'invitation': {
        'en': ('Your tutor invites you: {title}', '{when}, {place}. {body}'),
        'ru': ('Тьютор приглашает: {title}', '{when}, {place}. {body}'),
        'uz': ('Tutor taklif qildi: {title}', '{when}, {place}. {body}'),
    },
    'message_reminder': {
        'en': ('You have not opened this yet: {title}', '{author}. {body}'),
        'ru': ('Вы ещё не открыли: {title}', '{author}. {body}'),
        'uz': ('Hali ochmagan e’loningiz: {title}', '{author}. {body}'),
    },
    'left_group': {
        'en': ('Choose your group again', 'The tutor of {group} removed you from the group list.'),
        'ru': ('Выберите группу заново', 'Тьютор группы {group} убрал вас из списка.'),
        'uz': ('Guruhingizni qayta tanlang', '{group} tutori sizni guruh ro‘yxatidan chiqardi.'),
    },
    'teacher_confirmed': {
        'en': ('Your professor cabinet is open', 'You can now give homework, upload files and change lessons.'),
        'ru': ('Кабинет профессора открыт', 'Теперь можно давать задания, загружать файлы и менять занятия.'),
        'uz': ('Professor kabinetingiz ochildi', 'Endi vazifa berish, fayl yuklash va darsni o‘zgartirish mumkin.'),
    },
    'teacher_rejected': {
        'en': ('Your professor request was declined', 'If this is a mistake, contact the administration.'),
        'ru': ('Запрос профессора отклонён', 'Если это ошибка, обратитесь в администрацию.'),
        'uz': ('Professorlik so‘rovingiz tasdiqlanmadi', 'Xato bo‘lsa, administratsiyaga murojaat qiling.'),
    },
    'teacher_removed': {
        'en': ('Your professor cabinet is closed', 'If this is a mistake, contact the administration.'),
        'ru': ('Кабинет профессора закрыт', 'Если это ошибка, обратитесь в администрацию.'),
        'uz': ('Professor kabinetingiz yopildi', 'Xato bo‘lsa, administratsiyaga murojaat qiling.'),
    },
    'curator_assigned': {
        'en': ('Your tutor workspace is open', 'Your groups: {groups}.'),
        'ru': ('Кабинет тьютора открыт', 'Ваши группы: {groups}.'),
        'uz': ('Tutor kabinetingiz ochildi', 'Guruhlaringiz: {groups}.'),
    },
    'curator_changed': {
        'en': ('Your groups have changed', 'Your groups now: {groups}.'),
        'ru': ('Список ваших групп изменён', 'Ваши группы теперь: {groups}.'),
        'uz': ('Guruhlaringiz o‘zgardi', 'Endi guruhlaringiz: {groups}.'),
    },
    'curator_rejected': {
        'en': ('Your tutor request was declined', 'If this is a mistake, contact the administration.'),
        'ru': ('Запрос тьютора отклонён', 'Если это ошибка, обратитесь в администрацию.'),
        'uz': ('Tutorlik so‘rovingiz tasdiqlanmadi', 'Xato bo‘lsa, administratsiyaga murojaat qiling.'),
    },
    'survey_new': {
        'en': ('New survey: {title}', '{author}. {questions}, open until {due}.'),
        'ru': ('Новый опрос: {title}', '{author}. {questions}, открыт до {due}.'),
        'uz': ('Yangi so‘rovnoma: {title}', '{author}. {questions}, muddati: {due}.'),
    },
    'survey_reminder': {
        'en': ('Your answer is still needed: {title}', '{author}. {questions}, open until {due}.'),
        'ru': ('Ждём ваш ответ: {title}', '{author}. {questions}, открыт до {due}.'),
        'uz': ('Javobingiz kutilmoqda: {title}', '{author}. {questions}, muddati: {due}.'),
    },
    'survey_last_day': {
        'en': ('Last day to answer: {title}', '{author}. {questions}.'),
        'ru': ('Последний день опроса: {title}', '{author}. {questions}.'),
        'uz': ('So‘rovnomaning oxirgi kuni: {title}', '{author}. {questions}.'),
    },
    'survey_closed': {
        'en': ('The survey has ended: {title}', 'Answers: {count}. See the results and tell students what comes next.'),
        'ru': ('Опрос завершён: {title}', 'Ответов: {count}. Посмотрите итоги и расскажите студентам, что дальше.'),
        'uz': ('So‘rovnoma tugadi: {title}', 'Javoblar: {count}. Natijani ko‘ring va talabalarga nima o‘zgarishini yozing.'),
    },
    'survey_conclusion': {
        'en': ('What your answers changed: {title}', '{conclusion}'),
        'ru': ('Что изменили ваши ответы: {title}', '{conclusion}'),
        'uz': ('Javoblaringizdan keyin: {title}', '{conclusion}'),
    },
}


def format_questions(count, language):
    if language == 'uz':
        return f'{count} ta savol'
    if language == 'en':
        return f'{count} question' + ('' if count == 1 else 's')
    tens, ones = count % 100, count % 10
    if ones == 1 and tens != 11:
        return f'{count} вопрос'
    return f'{count} вопроса' if 2 <= ones <= 4 and not 12 <= tens <= 14 else f'{count} вопросов'


def format_day(day, language):
    month = _MONTHS[language][day.month - 1]
    if language == 'uz':
        return f'{day.day}-{month}'
    return f'{month} {day.day}' if language == 'en' else f'{day.day} {month}'


def format_when(day, start, end, language):
    return f'{format_day(day, language)}, {start}–{end}'


def get_text(kind, language, **values):
    texts = _TEXTS[kind]
    title, message = texts.get(language) or texts['en']
    return title.format(**values)[:200], ' '.join(message.format(**values).split())
