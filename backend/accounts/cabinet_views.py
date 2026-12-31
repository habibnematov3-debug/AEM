from django.http import Http404
from django.utils.decorators import method_decorator
from django.views.decorators.csrf import csrf_exempt
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from . import cabinet, cabinet_files, homework, reads, tutor_home
from .cabinet import CabinetError
from .models import AdminAuditLog, AEMUser, GroupPost, GroupPostFile, TaskAnswerFile
from .serializers import AdminUserSerializer, CurrentUserSerializer
from .views import auth_required_response, full_admin_required, get_session_user, log_admin_action


@method_decorator(csrf_exempt, name='dispatch')
class CabinetAPIView(APIView):
    """Signs the person in and turns refusals into answers. Methods get `self.user`."""

    authentication_classes = []
    permission_classes = []

    def initial(self, request, *args, **kwargs):
        super().initial(request, *args, **kwargs)
        self.user = get_session_user(request)
        if self.user is None:
            raise CabinetError('sign_in', 'Authentication required.', status.HTTP_401_UNAUTHORIZED)

    def handle_exception(self, exc):
        if isinstance(exc, CabinetError):
            if exc.status_code == status.HTTP_401_UNAUTHORIZED:
                return auth_required_response(self.request)
            return Response({'detail': str(exc), 'code': exc.code}, status=exc.status_code)
        return super().handle_exception(exc)

    def get_data(self):
        return self.request.data if isinstance(self.request.data, dict) else {}

    @staticmethod
    def get_names(data, key):
        if not isinstance(data.get(key), list):
            raise CabinetError('invalid', f'{key} must be a list.')
        return data[key]


class CabinetHomeAPIView(CabinetAPIView):
    """What a professor or a curator sent, and how many students each group has."""

    def get(self, request):
        groups = set(cabinet.get_curator_groups(self.user))
        if self.user.is_teacher:
            teaching = cabinet.get_teaching(self.user.teacher_name, cabinet.load_timetables())
            groups |= {name for audience in teaching.values() for name, _part in audience}
        elif not groups:
            raise CabinetError('no_cabinet', 'You do not have a cabinet.', 403)
        return Response(
            {
                'posts': homework.serialize_own_posts(cabinet.get_posts(author=self.user)),
                'member_counts': cabinet.get_member_counts(groups),
                'room_changes': cabinet.get_room_changes(),
            },
        )


class CabinetTeacherAPIView(CabinetAPIView):
    """"I am this professor": waits for a super admin. An empty name takes it back."""

    def put(self, request):
        cabinet.request_teacher(self.user, str(self.get_data().get('name') or '').strip())
        return Response({'user': CurrentUserSerializer(self.user).data})


class CabinetTutorAPIView(CabinetAPIView):
    """"I am the tutor of these groups": waits for a super admin. No groups take it back."""

    def get(self, request):
        return Response({'taken': cabinet.get_taken_groups(self.user)})

    def put(self, request):
        data = self.get_data()
        cabinet.request_tutor(self.user, self.get_names(data, 'groups'), data.get('telegram'))
        return Response({'user': CurrentUserSerializer(self.user).data})


class CabinetPostListAPIView(CabinetAPIView):
    def post(self, request):
        post = cabinet.save_post(self.user, self.get_data())
        return Response({'post': homework.serialize_own_posts([post])[0]}, status=status.HTTP_201_CREATED)


class CabinetPostAPIView(CabinetAPIView):
    def get_post(self, post_id):
        post = GroupPost.objects.filter(id=post_id, author=self.user).select_related('author', 'event').first()
        if post is None:
            raise Http404
        return post

    def put(self, request, post_id):
        post = cabinet.save_post(self.user, self.get_data(), self.get_post(post_id))
        return Response({'post': homework.serialize_own_posts([post])[0]})

    def delete(self, request, post_id):
        cabinet.delete_post(self.get_post(post_id))
        return Response(status=status.HTTP_204_NO_CONTENT)


class PostReaderListAPIView(CabinetPostAPIView):
    """Who has seen a message; POST reminds the others."""

    http_method_names = ['get', 'post', 'options']

    def get(self, request, post_id):
        return Response(reads.get_readers(self.get_post(post_id)))

    def post(self, request, post_id):
        post = self.get_post(post_id)
        count = reads.remind(post)
        return Response({'reminded': count, **reads.get_readers(post)})


class CabinetFileListAPIView(CabinetAPIView):
    """A one-time address for the browser to send one file to."""

    def get_folder(self):
        # Students add files only to homework they can hand in.
        task_id = self.get_data().get('task_id')
        if isinstance(task_id, int):
            homework.get_task(self.user, task_id)
            return cabinet_files.ANSWERS
        if not self.user.is_teacher and not cabinet.get_curator_groups(self.user):
            raise CabinetError('no_cabinet', 'You do not have a cabinet.', 403)
        return cabinet_files.POSTS

    def post(self, request):
        folder = self.get_folder()
        name, size = str(self.get_data().get('name') or ''), self.get_data().get('size')
        if not cabinet_files.get_extension(name):
            raise CabinetError('file_type', 'This type of file cannot be added.')
        if size == 0:
            raise CabinetError('file_empty', 'The file is empty.')
        if not isinstance(size, int) or not 0 < size <= cabinet_files.MAX_FILE_BYTES:
            raise CabinetError('file_size', 'The file is too large.')
        if not cabinet_files.files_configured():
            raise CabinetError('files_unavailable', 'File uploads are not set up yet.', 503)
        path = cabinet_files.make_path(self.user, name, folder)
        try:
            return Response({'path': path, 'upload_url': cabinet_files.get_upload_url(path)})
        except cabinet_files.FileStorageError as exc:
            raise CabinetError('files_unavailable', 'File storage is not reachable right now.', 503) from exc


class CabinetFileAPIView(CabinetAPIView):
    """A link to one file for its author and for the students it was sent to."""

    def get_file(self, file_id):
        file = GroupPostFile.objects.filter(id=file_id).select_related('post').first()
        if file is None or not (file.post.author_id == self.user.id or cabinet.is_reader(file.post, self.user)):
            raise Http404
        return file

    def get(self, request, file_id):
        file = self.get_file(file_id)
        try:
            return Response({'url': cabinet_files.get_download_url(file.path, file.name)})
        except cabinet_files.FileStorageError as exc:
            raise CabinetError('files_unavailable', 'File storage is not reachable right now.', 503) from exc


class AnswerFileAPIView(CabinetFileAPIView):
    """A link to a file of somebody's homework for that student and for the professor."""

    def get_file(self, file_id):
        file = TaskAnswerFile.objects.filter(id=file_id).select_related('answer__post').first()
        if file is None or self.user.id not in (file.answer.user_id, file.answer.post.author_id):
            raise Http404
        return file


class TaskAnswerListAPIView(CabinetPostAPIView):
    """Homework: students PUT their own answer, the professor reads everybody's."""

    http_method_names = ['get', 'put', 'options']

    def get(self, request, post_id):
        return Response({'students': homework.get_roster(self.get_post(post_id))})

    def put(self, request, post_id):
        answer = homework.save_answer(self.user, homework.get_task(self.user, post_id), self.get_data())
        return Response({'answer': homework.serialize_answer(answer)})


class AnswerGradeAPIView(CabinetAPIView):
    def put(self, request, answer_id):
        answer = homework.grade_answer(self.user, answer_id, self.get_data())
        return Response({'answer': homework.serialize_answer(answer)})


class GroupFeedAPIView(CabinetAPIView):
    """What professors and the curator sent to the student's own group."""

    def get(self, request):
        posts = homework.serialize_feed(self.user, cabinet.get_feed(self.user))
        return Response({'group': self.user.study_group or '', 'posts': posts})


class GroupFeedReadAPIView(CabinetAPIView):
    """The student has opened these messages."""

    def post(self, request):
        reads.mark_read(self.user, self.get_data().get('ids'))
        return Response(status=status.HTTP_204_NO_CONTENT)


class TutorHomeAPIView(CabinetAPIView):
    def get(self, request):
        return Response(tutor_home.get_home(self.user))


class CuratorGroupAPIView(CabinetAPIView):
    def get(self, request, group_name):
        cabinet.require_curator(self.user, group_name)
        return Response({'members': cabinet.get_group_members(group_name)})

    def patch(self, request, group_name):
        """Confirms the members whose ids are given."""
        cabinet.require_curator(self.user, group_name)
        ids = self.get_data().get('confirm')
        if not isinstance(ids, list) or not all(isinstance(item, int) for item in ids):
            raise CabinetError('invalid', 'confirm must be a list of ids.')
        cabinet.confirm_members(group_name, ids)
        return Response({'members': cabinet.get_group_members(group_name)})


class CuratorGroupMemberAPIView(CabinetAPIView):
    def delete(self, request, group_name, user_id):
        cabinet.require_curator(self.user, group_name)
        cabinet.remove_member(group_name, user_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminUserCabinetAPIView(CabinetAPIView):
    """Super admins open and close cabinets."""

    def put(self, request, user_id):
        refusal = full_admin_required(self.user)
        if refusal:
            return refusal
        person = AEMUser.objects.filter(id=user_id).select_related('settings').first()
        if person is None:
            raise Http404
        data = self.get_data()
        details = {'name': person.full_name, 'email': person.email}

        def log(action, **values):
            log_admin_action(self.user, action, 'user', person.id, {**details, **values})

        if 'teacher_name' in data:
            old_name, name = person.teacher_name, str(data['teacher_name'] or '').strip()
            result = cabinet.set_teacher(person, name)
            if result:
                log(AdminAuditLog.Actions(result), teacher=name or old_name)

        def log_groups(added, removed):
            if added:
                log(AdminAuditLog.Actions.CURATOR_ASSIGNED, groups=', '.join(added))
            if removed:
                log(AdminAuditLog.Actions.CURATOR_REMOVED, groups=', '.join(removed))

        if 'curator_groups' in data:
            log_groups(*cabinet.set_curator_groups(person, self.get_names(data, 'curator_groups')))
        # The answer to what the person asked for: some of those groups, or none.
        if 'tutor_groups' in data:
            asked = ', '.join(person.tutor_request)
            added, removed = cabinet.answer_tutor(person, self.get_names(data, 'tutor_groups'))
            log_groups(added, removed)
            if not added and not removed:
                log(AdminAuditLog.Actions.CURATOR_REJECTED, groups=asked)
        return Response({'user': AdminUserSerializer(person).data})
