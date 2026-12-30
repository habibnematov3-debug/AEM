"""Texts of the sign-up and password-reset emails.

They never repeat anything the requester typed (such as a name): anyone can
enter someone else's address, and the message would carry their words to it.
"""
from .notifications import send_notification_email


SITE_URL = 'https://www.eventajou.uz'

SIGNUP_CODE = 'signup_code'
SIGNUP_ACCOUNT_EXISTS = 'signup_account_exists'
RESET_CODE = 'reset_code'
RESET_NO_ACCOUNT = 'reset_no_account'

# kind -> language -> (subject, message)
_TEXTS = {
    SIGNUP_CODE: {
        'en': (
            '{code} is your AEM sign-up code',
            'Your code to finish creating an AEM account: {code}\n\n'
            'Enter it on the page where you signed up. It works for {minutes} minutes.\n\n'
            'If you did not sign up at {site}, ignore this email and do not give the code to anyone. '
            'No account is created without it.',
        ),
        'ru': (
            '{code} — код для регистрации в AEM',
            'Ваш код, чтобы завершить регистрацию в AEM: {code}\n\n'
            'Введите его на странице, где вы регистрировались. Код действует {minutes} минут.\n\n'
            'Если вы не регистрировались на {site}, не отвечайте на это письмо и никому не сообщайте код. '
            'Без него аккаунт не появится.',
        ),
        'uz': (
            '{code} — AEM’da ro‘yxatdan o‘tish kodingiz',
            'AEM’da ro‘yxatdan o‘tishni yakunlash uchun kodingiz: {code}\n\n'
            'Uni ro‘yxatdan o‘tayotgan sahifangizga kiriting. Kod {minutes} daqiqa ishlaydi.\n\n'
            'Agar {site} saytida ro‘yxatdan o‘tmagan bo‘lsangiz, bu xatga e’tibor bermang va kodni hech kimga '
            'aytmang. Kodsiz akkaunt yaratilmaydi.',
        ),
    },
    SIGNUP_ACCOUNT_EXISTS: {
        'en': (
            'You already have an AEM account',
            'Someone tried to create an AEM account with this address. It already has one, so nothing was changed.\n\n'
            'If it was you, sign in at {site}/auth. If you do not remember the password, '
            'choose “Forgot your password?” there.\n\n'
            'If it was not you, ignore this email.',
        ),
        'ru': (
            'У вас уже есть аккаунт AEM',
            'Кто-то пытался создать аккаунт AEM с этим адресом. Аккаунт уже есть, поэтому ничего не изменилось.\n\n'
            'Если это были вы, войдите на {site}/auth. Если не помните пароль, нажмите там «Забыли пароль?».\n\n'
            'Если это были не вы, ничего делать не нужно.',
        ),
        'uz': (
            'Sizda AEM akkaunti bor',
            'Kimdir shu email bilan AEM akkaunti yaratmoqchi bo‘ldi. Akkaunt allaqachon bor, shuning uchun hech narsa '
            'o‘zgarmadi.\n\n'
            'Bu siz bo‘lsangiz, {site}/auth sahifasida kiring. Parol esingizda bo‘lmasa, o‘sha yerda '
            '“Parolni unutdingizmi?” tugmasini bosing.\n\n'
            'Bu siz bo‘lmasangiz, xatga e’tibor bermang.',
        ),
    },
    RESET_CODE: {
        'en': (
            '{code} is your AEM password code',
            'Your code to set a new AEM password: {code}\n\n'
            'Enter it on the page where you asked for it. It works for {minutes} minutes. '
            'After the change you will be signed out on your other devices.\n\n'
            'If you did not ask for this, ignore this email and do not give the code to anyone. '
            'Your password stays the same.',
        ),
        'ru': (
            '{code} — код для нового пароля AEM',
            'Ваш код, чтобы задать новый пароль AEM: {code}\n\n'
            'Введите его на странице, где вы его запросили. Код действует {minutes} минут. '
            'После смены пароля на других устройствах нужно будет войти заново.\n\n'
            'Если вы этого не просили, ничего не делайте и никому не сообщайте код. Пароль останется прежним.',
        ),
        'uz': (
            '{code} — AEM parolini yangilash kodi',
            'Yangi AEM parolini o‘rnatish uchun kodingiz: {code}\n\n'
            'Uni kod so‘ragan sahifangizga kiriting. Kod {minutes} daqiqa ishlaydi. '
            'Parol o‘zgargach, boshqa qurilmalarda qaytadan kirish kerak bo‘ladi.\n\n'
            'Agar buni siz so‘ramagan bo‘lsangiz, xatga e’tibor bermang va kodni hech kimga aytmang. '
            'Parolingiz o‘zgarmaydi.',
        ),
    },
    RESET_NO_ACCOUNT: {
        'en': (
            'No AEM account uses this address',
            'Someone asked for a new AEM password for this address, but no account uses it.\n\n'
            'If it was you, try your other email address, or create an account at {site}/auth?mode=signup.\n\n'
            'If it was not you, ignore this email.',
        ),
        'ru': (
            'С этим адресом нет аккаунта AEM',
            'Кто-то запросил новый пароль AEM для этого адреса, но аккаунта с ним нет.\n\n'
            'Если это были вы, попробуйте другую свою почту или создайте аккаунт: {site}/auth?mode=signup.\n\n'
            'Если это были не вы, ничего делать не нужно.',
        ),
        'uz': (
            'Bu email bilan AEM akkaunti yo‘q',
            'Kimdir shu email uchun yangi AEM paroli so‘radi, lekin bunday akkaunt yo‘q.\n\n'
            'Bu siz bo‘lsangiz, boshqa emailingizni sinab ko‘ring yoki akkaunt yarating: {site}/auth?mode=signup.\n\n'
            'Bu siz bo‘lmasangiz, xatga e’tibor bermang.',
        ),
    },
}


def send_auth_email(kind, *, recipient, language_code, code='', minutes=0):
    texts = _TEXTS[kind]
    subject, message = texts.get(language_code) or texts['en']
    values = {'code': code, 'minutes': minutes, 'site': SITE_URL}
    return send_notification_email(
        subject=subject.format(**values),
        message=message.format(**values),
        recipient=recipient,
    )
